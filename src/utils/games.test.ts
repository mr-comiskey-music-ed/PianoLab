import { describe, expect, it } from 'vitest';
import { decodeSubmission, encodeSubmission } from './codec';
import { applyAssignment, decodeAssignment, encodeAssignment } from './assignment';
import { ALL_LESSONS, ALL_LEVELS, leaderboards, parseBatch } from './batch';
import { bestByLevel, points, resultPassed } from './grading';
import { cleanSnapshot, mergeWork } from './autosave';
import { LIVES, PER_SPEED, promptPoints, speedAt } from '../components/GameLevel';

const known = ALL_LEVELS.map((l) => l.id);
const game = (id: string) => ALL_LEVELS.find((l) => l.id === id)!;

describe('Note Rush / Chord Rush', () => {
  it('has a Play it and a Name it game in Lessons 1 and 2, with no pass mark', () => {
    for (const id of ['l1-game-play', 'l1-game-name', 'l2-game-play', 'l2-game-name']) {
      expect(game(id).type).toBe('game');
      expect(game(id).pass).toBe(0);
    }
    expect(game('l1-game-name').labels).toBe('off');
    expect(game('l2-game-name').labels).toBe('off');
  });
  it('speeds up and scores more at higher speeds and for quicker answers', () => {
    expect(LIVES).toBe(3);
    expect(PER_SPEED).toBeGreaterThan(1);
    const ms = (s: number) => (speedAt(s).bars * 4 * 60000) / speedAt(s).bpm;
    for (let s = 1; s < 20; s++) expect(ms(s)).toBeLessThan(ms(s - 1));
    expect(promptPoints(0, 0)).toBe(100);
    expect(promptPoints(0, 1)).toBe(150);
    expect(promptPoints(4, 0.5)).toBeGreaterThan(promptPoints(0, 1));
    expect(points(12450)).toBe('12,450');
  });
  it('keeps the score in the code (older codes still decode)', async () => {
    const code = await encodeSubmission({ name: 'Ana', assignment: 'open', timestamp: 1_760_000_000_000, learnDone: false, results: [{ levelId: 'l1-game-play', raw: 100, labels: 'c', at: 0, score: 4350 }, { levelId: 'l1-find-fc', raw: 90, labels: 'all', at: 0 }] });
    const back = await decodeSubmission(code);
    expect(back?.results.find((r) => r.levelId === 'l1-game-play')?.score).toBe(4350);
    expect(back?.results.find((r) => r.levelId === 'l1-find-fc')?.score).toBeUndefined();
  });
  it('keeps the higher score (autosave, Bring in a code, best per level)', () => {
    const a = { levelId: 'l2-game-name', raw: 100, labels: 'off' as const, at: 0, score: 900 };
    const b = { ...a, score: 2500 };
    expect(bestByLevel([a, b, a])['l2-game-name'].score).toBe(2500);
    expect(mergeWork([b], {}, { results: [a], learned: [] }).results[0].score).toBe(2500);
    expect(cleanSnapshot({ results: [b], learn: {} })?.results[0].score).toBe(2500);
  });
  it('an assignment link can set a target score', async () => {
    const t = await encodeAssignment({ title: 'Games', levels: ['l1-game-play', 'l1-find-fc'], targets: { 'l1-game-play': 1500, 'l2-game-play': 900 } });
    const a = await decodeAssignment(t, known);
    expect(a?.targets).toEqual({ 'l1-game-play': 1500 });
    const lv = applyAssignment(ALL_LESSONS, a)[0].levels.find((l) => l.id === 'l1-game-play')!;
    expect(lv.target).toBe(1500);
    const r = { levelId: lv.id, raw: 100, labels: 'c' as const, at: 0 };
    expect(resultPassed({ ...r, score: 1400 }, lv)).toBe(false);
    expect(resultPassed({ ...r, score: 1500 }, lv)).toBe(true);
    expect(resultPassed({ ...r, score: 10 }, game('l1-game-play'))).toBe(true);
  });
  it('makes class leaderboards from pasted codes, best per student, games out of the % average', async () => {
    const mk = (name: string, score: number) =>
      encodeSubmission({ name, assignment: 'open', timestamp: 1_760_000_000_000, learnDone: false, results: [{ levelId: 'l2-game-play', raw: 100, labels: 'c', at: 0, score }, { levelId: 'l2-build-cfg', raw: 80, labels: 'all', at: 0 }] });
    const codes = await Promise.all([mk('Ana Ruiz', 3200), mk('Ben Ode', 5100), mk('ana ruiz', 4000), mk('Cy Li', 3200)]);
    const res = await parseBatch(codes.join('\n'));
    expect(res.entries[0].headline).toBe(80);
    const [board] = leaderboards(res.entries);
    expect(board.levelId).toBe('l2-game-play');
    expect(board.rows.map((r) => [r.rank, r.name, r.score])).toEqual([
      [1, 'Ben Ode', 5100],
      [2, 'ana ruiz', 4000],
      [3, 'Cy Li', 3200],
    ]);
  });
});
