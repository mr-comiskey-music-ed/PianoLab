import { describe, expect, it } from 'vitest';
import { lastSchoolDays, schoolDay, schoolDayTotals, schoolStreak, tierOf, tierLabels, nudge, DEFAULT_DRILL, Drill, KEY_SETS, REPS_PROGS, RHYTHMS, drillFromKey, drillKey, drillPattern, keysIn, logFromCode, logToCode, loopBars, loopScores, loopsFor, nextSteps, streak, RepsLog } from './reps';
import { buildTimeline } from './patternEngine';
import { HitResult } from './timing';
import { validatePattern } from '../data/pattern';

const d = (x: Partial<Drill>): Drill => ({ ...DEFAULT_DRILL, ...x });

describe('reps drills', () => {
  it('every progression, shape, rhythm and key builds a pattern that fits the 25 keys', () => {
    expect(KEY_SETS.flatMap((s) => keysIn(s.id)).every((k) => keysIn('all').includes(k))).toBe(true);
    for (const k of keysIn('all'))
        for (const p of REPS_PROGS)
          for (const shape of ['root', 'close'] as const)
            for (const { id: rhythm } of RHYTHMS) {
              const pat = drillPattern(d({ prog: p.id, shape, rhythm, key: k.id }), 80);
              expect(validatePattern(pat)).toEqual([]);
              const tl = buildTimeline(pat, 80);
              for (const h of tl.hits) for (const n of h.notes) expect(n >= 48 && n <= 72, `${p.id} ${shape} ${k.id} ${n}`).toBe(true);
              if (p.sevenths) expect(tl.hits[0].notes.length).toBe(4);
            }
    for (const k of keysIn('all')) {
      const tl = buildTimeline(drillPattern(d({ kind: 'scale', key: k.id }), 80), 80);
      expect(tl.hits.every((h) => h.notes.every((n) => n >= 48 && n <= 72))).toBe(true);
    }
  }, 30000);
  it('a clean-loop goal leaves room for misses; no time goals', () => {
    expect(loopsFor(d({ goal: 'l5' }), 80)).toBe(15);
    expect(loopsFor(d({ goal: 's45' }), 80)).toBe(15); // old time goal ids fall back to 5 clean loops
    expect(loopBars(d({ kind: 'scale' }))).toBe(4);
  });
  it('scores each finished loop', () => {
    const drill = d({ goal: 'l3' });
    const tl = buildTimeline({ ...drillPattern(drill, 80), bars: 16 }, 80); // 4 loops of 4 whole-note chords
    const hit = (ok: boolean): HitResult => ({ status: ok ? 'perfect' : 'miss', notesRight: ok, ...(ok ? { dt: 0 } : {}) }) as HitResult;
    const results = tl.hits.map((h) => (h.bar < 4 ? hit(true) : h.bar < 8 ? hit(h.bar !== 5) : undefined));
    expect(loopScores(drill, tl, results)).toEqual([100, 75]);
  });
  it('drill keys round-trip', () => {
    expect(new Set(RHYTHMS.map((r) => r.id[0])).size).toBe(RHYTHMS.length);
    for (const x of [d({}), ...RHYTHMS.map((r) => d({ prog: '251', shape: 'close', rhythm: r.id, key: 'Bb' })), d({ kind: 'scale', key: 'F#' })]) {
      const back = drillFromKey(drillKey(x))!;
      expect(back.kind).toBe(x.kind);
      expect(back.key).toBe(x.key);
      if (x.kind === 'chords') expect([back.prog, back.shape, back.rhythm]).toEqual([x.prog, x.shape, x.rhythm]);
    }
    expect(drillFromKey('nope')).toBeNull();
  });
  it('the practice log survives a code and drops junk', () => {
    const log: RepsLog = { '2026-11-29': { '145.r.w.C': [2, 9, 11, 140, 84, 100] }, '2026-11-30': { 's.G': [1, 3, 4, 48, 70, 92] } };
    const back = logFromCode(JSON.parse(JSON.stringify(logToCode(log))));
    expect(back).toEqual(log);
    expect(logFromCode([[20000, 'bad.key', 1, 1, 1, 1, 1, 1], 'x', [1]])).toEqual({});
  });
  it('counts a streak of days in a row, ending today or yesterday', () => {
    const e: [number, number, number, number, number, number] = [1, 5, 5, 60, 80, 90];
    const log: RepsLog = { '2026-11-27': { 's.C': e }, '2026-11-28': { 's.C': e }, '2026-11-29': { 's.C': e } };
    expect(streak(log, '2026-11-29')).toBe(3);
    expect(streak(log, '2026-11-30')).toBe(3);
    expect(streak(log, '2026-12-01')).toBe(0);
  });
  it('school weeks: 15 weekday boxes, weekends fold into Friday, the streak skips weekends', () => {
    // 2026-12-01 is a Tuesday.
    const days = lastSchoolDays(15, '2026-12-01');
    expect(days.length).toBe(15);
    expect(days[14]).toBe('2026-12-01');
    expect(days.every((d) => ![0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay()))).toBe(true);
    expect(schoolDay('2026-11-29')).toBe('2026-11-27'); // Sunday -> Friday
    expect(lastSchoolDays(1, '2026-11-28')).toEqual(['2026-11-27']);
    const e = (clean: number): [number, number, number, number, number, number] => [1, clean, clean, 60, 80, 90];
    const log: RepsLog = { '2026-11-26': { 's.C': e(3) }, '2026-11-27': { 's.C': e(2) }, '2026-11-29': { 's.G': e(4) }, '2026-11-30': { 's.C': e(1) } };
    expect(schoolDayTotals(log, '2026-11-27').clean).toBe(6); // Friday + Sunday
    expect(schoolStreak(log, '2026-11-30')).toBe(3); // Thu, Fri, Mon: the weekend doesn't break it
    expect(schoolStreak(log, '2026-12-01')).toBe(3); // nothing yet today: counted from Monday
    expect(schoolStreak(log, '2026-12-02')).toBe(0);
    expect([0, 1, 4, 5, 9, 10, 20, 50].map((c) => tierOf(c))).toEqual([0, 1, 1, 2, 2, 3, 4, 4]);
    expect(nudge(0, 3, 0)).toMatch(/Keep your 3-day streak/);
    expect(nudge(3, 0, 0)).toBe('2 more clean loops and today is done ✓');
    expect(nudge(18, 2, 20)).toMatch(/3 more beats your best \(20\)/);
    expect(nudge(25, 2, 25)).toMatch(/Gold/);
    // The routine's goal sets "done": 3 -> green at 3; 10 -> green at 10, strong 20, gold 40.
    expect([2, 3, 9, 10].map((c) => tierOf(c, 3))).toEqual([1, 2, 2, 3]);
    expect([9, 10, 20, 40].map((c) => tierOf(c, 10))).toEqual([1, 2, 3, 4]);
    expect(tierLabels(10)).toEqual(['1-9', '10+ done', '20+', '40+ gold']);
    expect(nudge(1, 0, 0, 3)).toBe('2 more clean loops and today is done ✓');
  });
  it('suggests harder steps', () => {
    const s = nextSteps(d({}), 80, 'blocks').map((x) => x.label);
    expect(s[0]).toBe('Faster: 90 BPM');
    expect(s[1]).toBe('Much faster: 100 BPM');
    expect(s).toContain('Smooth moves with inversions');
    expect(s).toContain('More keys: C, G and F');
    expect(s).toContain('Rhythm: half notes');
    expect(nextSteps(d({ keySet: 'CGF', rhythm: 'eighths' }), 80, 'blocks').map((x) => x.label)).toEqual(expect.arrayContaining(['More keys: C, G, F, D and A', 'Rhythm: tresillo']));
    expect(keysIn('CGFDA').map((k) => k.id)).toEqual(['C', 'G', 'F', 'D', 'A']);
  });
});
