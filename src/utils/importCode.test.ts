import { describe, expect, it } from 'vitest';
import { mergeWork } from './autosave';

describe('Bring in a code (mergeWork)', () => {
  it('keeps the better score per level and marks lessons finished', () => {
    const here = [
      { levelId: 'a', raw: 90, labels: 'off' as const, at: 1 },
      { levelId: 'b', raw: 40, labels: 'all' as const, at: 1 },
    ];
    const code = [
      { levelId: 'a', raw: 70, labels: 'all' as const, at: 2 },
      { levelId: 'b', raw: 85, labels: 'c' as const, at: 2 },
      { levelId: 'c', raw: 100, labels: 'off' as const, at: 2 },
    ];
    const m = mergeWork(here, { 'lesson-2': { done: false, step: 3, max: 4 } }, { results: code, learned: ['lesson-1', 'lesson-2'] });
    const by = Object.fromEntries(m.results.map((r) => [r.levelId, r.raw]));
    expect(by).toEqual({ a: 90, b: 85, c: 100 });
    expect(m.learn['lesson-1']).toEqual({ step: 0, done: true });
    expect(m.learn['lesson-2']).toEqual({ step: 3, max: 4, done: true });
  });
});
