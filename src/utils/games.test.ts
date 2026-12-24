import { describe, expect, it } from 'vitest';
import { decodeSubmission, encodeSubmission } from './codec';
import { applyAssignment, decodeAssignment, encodeAssignment } from './assignment';
import { ALL_LESSONS, ALL_LEVELS, leaderboards, parseBatch } from './batch';
import { bestByLevel, points, resultPassed } from './grading';
import { cleanSnapshot, mergeWork } from './autosave';
import { LIVES, PER_LEVEL, PROMPT_BARS, answerKeys, levelBpm, promptPoints } from '../components/GameLevel';
import { HEALTH_START, SEGMENT_BEATS, buildSegment, fallPoints, fallSpeed, multiplier, nextHealth } from '../components/FallGame';

const known = ALL_LEVELS.map((l) => l.id);
const game = (id: string) => ALL_LEVELS.find((l) => l.id === id)!;

describe('Note Rush / Chord Rush', () => {
  it('has a Play it and a Name it game in Lessons 1 and 2, with no pass mark', () => {
    for (const id of ['l1-game-play', 'l1-game-name', 'l1-game-fall', 'l2-game-play', 'l2-game-name', 'l2-game-fall']) {
      expect(game(id).type).toBe('game');
      expect(game(id).pass).toBe(0);
    }
    expect(game('l1-game-name').labels).toBe('off');
    expect(game('l2-game-name').labels).toBe('off');
  });
  it('gives 2 bars per prompt, faster every level, and scores more for higher levels, quick answers and streaks', () => {
    expect(LIVES).toBe(3);
    expect(PER_LEVEL).toBeGreaterThan(1);
    expect(PROMPT_BARS).toBe(2);
    for (let lv = 1; lv < 20; lv++) expect(levelBpm(lv)).toBeGreaterThan(levelBpm(lv - 1));
    expect(levelBpm(0)).toBe(70);
    expect(promptPoints(0, 0)).toBe(100);
    expect(promptPoints(0, 1)).toBe(150);
    expect(promptPoints(0, 1, 5)).toBe(300);
    expect(promptPoints(4, 0.5)).toBeGreaterThan(promptPoints(0, 1));
    expect(points(12450)).toBe('12,450');
  });
  it('shows the right answer on the piano keys in view after a miss', () => {
    expect(answerKeys({ text: 'Play G', answer: ['G'] }, 48)).toEqual([67]);
    expect(answerKeys({ text: 'Am', chord: 'Am' }, 48)).toEqual([57, 60, 64]);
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
  it('falling games: busier, then faster; notes every beat at most, triads every 2 beats', () => {
    expect([0, 1, 2, 3, 4].map((s) => fallSpeed(s, false))).toEqual([{ bpm: 72, every: 4 }, { bpm: 72, every: 2 }, { bpm: 72, every: 1 }, { bpm: 80, every: 1 }, { bpm: 88, every: 1 }]);
    // Chords: whole notes getting faster, then half notes from a slower tempo; never a big jump in the time between chords.
    expect([0, 1, 6, 7, 8].map((s) => fallSpeed(s, true))).toEqual([{ bpm: 72, every: 4 }, { bpm: 78, every: 4 }, { bpm: 119, every: 4 }, { bpm: 65, every: 2 }, { bpm: 70, every: 2 }]);
    for (let s = 1; s < 30; s++) {
      const gap = (x: { bpm: number; every: number }) => (x.every * 60) / x.bpm;
      const r = gap(fallSpeed(s, true)) / gap(fallSpeed(s - 1, true));
      expect(r).toBeGreaterThan(0.88);
      expect(r).toBeLessThan(0.96);
    }
  });
  it('falling games: notes and triads land on the keys in view, never the same twice in a row', () => {
    for (const id of ['l1-game-fall', 'l2-game-fall']) {
      for (let k = 0; k < 30; k++) {
        const tl = buildSegment(game(id).prompts, id.startsWith('l1') ? 1 : 2, 80, 48);
        expect(tl.hits.length).toBe(SEGMENT_BEATS / (id.startsWith('l1') ? 1 : 2));
        for (const h of tl.hits) for (const n of h.notes) expect(n >= 48 && n < 73).toBe(true);
        for (let i = 1; i < tl.bars.length; i++) expect(tl.bars[i].symbol).not.toBe(tl.bars[i - 1].symbol);
      }
    }
  });
  it('falling games: health, streak multiplier and points', () => {
    expect(nextHealth(HEALTH_START, { status: 'perfect', notesRight: true })).toBe(HEALTH_START + 5);
    expect(nextHealth(10, { status: 'miss', notesRight: false })).toBe(0);
    expect(nextHealth(10, { status: 'perfect', notesRight: false })).toBe(0); // wrong notes = a miss
    expect(nextHealth(99, { status: 'perfect', notesRight: true })).toBe(100);
    expect([0, 7, 8, 16, 24, 99].map(multiplier)).toEqual([1, 1, 2, 3, 4, 4]);
    expect(fallPoints('perfect', 0, 0)).toBe(30);
    expect(fallPoints('good', 4, 8)).toBe(96);
    // A Perfect streak (5 Perfects in a row) doubles a Perfect's points.
    expect(fallPoints('perfect', 0, 4, 4)).toBe(30);
    expect(fallPoints('perfect', 0, 4, 5)).toBe(60);
  });
});

describe('score emoji and tunes', () => {
  it('his tiers: 12k = 🫨, 15k = 🤯', async () => {
    const { scoreEmoji, tierIndex, TIERS, tuneFor } = await import('../audio/scoreTune');
    expect(TIERS.map((t) => t.emoji).join('')).toBe('😬😅🙂😁🥳😎🫨🤯');
    expect(scoreEmoji(0)).toBe('😬');
    expect(scoreEmoji(11999)).toBe('😎');
    expect(scoreEmoji(12000)).toBe('🫨');
    expect(scoreEmoji(15000)).toBe('🤯');
    for (let i = 0; i < TIERS.length; i++) {
      expect(tierIndex(TIERS[i].min)).toBe(i);
      const t = tuneFor(i);
      expect(t.notes.length).toBeGreaterThan(5);
      for (const [s, d, m, v] of t.notes) {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(d).toBeGreaterThan(0);
        expect(m).toBeGreaterThanOrEqual(21);
        expect(m).toBeLessThanOrEqual(108);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('level end', () => {
  it("the level's last prompt answered: next level at the next bar line", async () => {
    const { turnEnd } = await import('../components/GameLevel');
    const t = { from: 1000, to: 5000, last: true };
    expect(turnEnd({ ...t }, 2000)).toBe(5000); // not answered: the full 2 bars
    expect(turnEnd({ ...t, at: 1500 }, 2000)).toBe(3000); // answered in bar 1: on at bar 2
    expect(turnEnd({ ...t, at: 3500 }, 2000)).toBe(5000);
    expect(turnEnd({ ...t, last: false, at: 1500 }, 2000)).toBe(5000); // other prompts keep their 2 bars
  });
});

describe('game grooves', () => {
  it('straight grooves only, a new one each level, each game starting on its own', async () => {
    const { gameDrums, GAME_GROOVES } = await import('../components/GameLevel');
    expect(GAME_GROOVES).toEqual(['rock', 'house', 'disco', 'funk', 'pop']);
    expect(gameDrums('l1-game-play', 0).id).toBe('rock');
    expect(gameDrums('l1-game-play', 1).id).toBe('house');
    expect(gameDrums('l1-game-name', 0).id).toBe('house');
    expect(gameDrums('l2-game-fall', 0).id).toBe('rock');
    for (let n = 0; n < 10; n++) {
      const d = gameDrums('l2-game-play', n);
      expect(d.bass).toEqual([]);
      expect(d.swing ?? 0).toBe(0);
    }
  });
});

describe('games in Lessons 4, 5 and 11', () => {
  it('Black Key Rush: black keys only, both names asked', async () => {
    const { pcOf } = await import('./music');
    for (const id of ['l4-game-play', 'l4-game-name', 'l4-game-fall']) expect(game(id).type).toBe('game');
    const asked = game('l4-game-play').prompts.map((p) => p.text);
    expect(asked).toContain('Play C♯');
    expect(asked).toContain('Play D♭');
    for (const p of game('l4-game-fall').prompts) expect([1, 3, 6, 8, 10]).toContain(pcOf(p.answer![0]));
  });
  it('Chord Rush and 7th Rush: Easy ⊂ Medium ⊂ Hard, chords from the keys, every chord fits the keys on screen', async () => {
    const { parseChord, voicing, chordPcs } = await import('./chords');
    for (const pre of ['l5', 'l8']) {
      const set = (t: string) => game(`${pre}-game-${t}-play`).prompts.map((p) => p.chord!);
      const easy = set('easy'), med = set('med'), hard = set('hard');
      for (const c of easy) expect(med).toContain(c);
      for (const c of med) expect(hard).toContain(c);
      expect(game(`${pre}-game-hard-fall`).prompts.map((p) => p.chord)).toEqual(hard);
      for (const c of hard) {
        const ch = parseChord(c);
        expect(ch, c).not.toBeNull();
        expect(chordPcs(ch!).length).toBe(pre === 'l8' ? 4 : 3);
        const v = voicing(ch!, 0, 48 + ((ch!.root + 12) % 12));
        expect(v[v.length - 1]).toBeLessThan(48 + 25);
      }
    }
    // F♯m is too tricky a shape for Easy (his round): it comes in at Medium.
    expect(game('l5-game-easy-play').prompts.map((p) => p.chord)).toEqual(['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'G', 'Bm', 'D', 'Em', 'A']);
    expect(game('l8-game-easy-play').prompts.map((p) => p.chord)).toContain('C7');
    expect(game('l8-game-easy-play').prompts.map((p) => p.chord)).not.toContain('F#m7');
    expect(game('l5-game-med-play').prompts.map((p) => p.chord)).toContain('F#m');
  });
  it('Speed Rounds are scored games: 40 (Lesson 5) or 30 (Lesson 11) right = 15,000 = 🤯', async () => {
    const { speedPoints } = await import('../components/SpeedGame');
    const { scoreEmoji } = await import('../audio/scoreTune');
    expect(game('l5-speed-game').game).toBe('speed');
    expect(40 * speedPoints(game('l5-speed-game').top)).toBe(15000);
    for (const t of ['easy', 'med', 'hard']) expect(30 * speedPoints(game(`l8-speed-${t}`).top)).toBe(15000);
    expect(scoreEmoji(40 * speedPoints(40))).toBe('🤯');
    // The old % Speed Round stays (old codes) but is unlisted; an old link gets the new one.
    expect(game('l5-speed').unlisted).toBe(true);
    const a = await decodeAssignment(await encodeAssignment({ title: 'Old', levels: ['l5-speed'] }), known);
    expect(a?.levels).toEqual(['l5-speed-game']);
  });
});

describe('round 8: chord spelling on falling blocks, chord scoring', () => {
  it('chords are spelled from their root: flats in flat-key chords', async () => {
    const { parseChord, spellChord } = await import('./chords');
    const sp = (s: string) => spellChord(parseChord(s)!).join(' ');
    expect(sp('Gm')).toBe('G B♭ D');
    expect(sp('Cm')).toBe('C E♭ G');
    expect(sp('Fm')).toBe('F A♭ C');
    expect(sp('Bb')).toBe('B♭ D F');
    expect(sp('Ebm')).toBe('E♭ G♭ B♭');
    expect(sp('F#m')).toBe('F♯ A C♯');
    expect(sp('D#m')).toBe('D♯ F♯ A♯');
    expect(sp('Ebmaj7')).toBe('E♭ G B♭ D');
    expect(sp('Bb7')).toBe('B♭ D F A♭');
    expect(sp('C')).toBe('C E G');
  });
  it('the falling blocks carry those names, and Black Key Rush blocks the name asked for', () => {
    const tl = buildSegment([{ text: 'G♭', chord: 'Gb' }], 4, 72, 48);
    expect(tl.hits[0].names).toEqual(['G♭', 'B♭', 'D♭']);
    const bk = buildSegment([{ text: 'D♭', answer: ['C#'] }], 4, 72, 48);
    expect(bk.hits[0].name).toBe('D♭');
  });
  it('chord hits in the falling games count 3x (his 5,000 Easy run = 15,000)', async () => {
    const { CHORD_SCALE } = await import('../components/FallGame');
    expect(CHORD_SCALE).toBe(3);
    expect(fallPoints('perfect', 0, 0, 0, CHORD_SCALE)).toBe(3 * fallPoints('perfect', 0, 0));
  });
});
