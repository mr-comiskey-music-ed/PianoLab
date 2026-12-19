import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chordWatcher } from './chordInput';

describe('chord watcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const setup = () => {
    let held: number[] = [];
    const got: number[][] = [];
    const w = chordWatcher(() => held, (h) => {
      got.push(h);
    });
    const down = (m: number) => {
      held = [...held, m];
      w.handle({ midi: m, on: true } as never);
    };
    const up = (m: number) => {
      held = held.filter((x) => x !== m);
      w.handle({ midi: m, on: false } as never);
    };
    return { down, up, got };
  };
  it('a held chord is judged once it settles', () => {
    const { down, up, got } = setup();
    [60, 64, 67].forEach(down);
    vi.advanceTimersByTime(100);
    expect(got).toEqual([[60, 64, 67]]);
    [60, 64, 67].forEach(up);
    expect(got.length).toBe(1);
  });
  it('a quick tap (let go after 40 ms) still counts, once (his report)', () => {
    const { down, up, got } = setup();
    [60, 64, 67].forEach(down);
    vi.advanceTimersByTime(40);
    [60, 64, 67].forEach(up);
    vi.advanceTimersByTime(200);
    expect(got).toEqual([[60, 64, 67]]);
    // The next tap is a new answer.
    [62, 65, 69].forEach(down);
    vi.advanceTimersByTime(30);
    [62, 65, 69].forEach(up);
    expect(got).toEqual([[60, 64, 67], [62, 65, 69]]);
  });
  it('two keys tapped are not a chord', () => {
    const { down, up, got } = setup();
    [60, 64].forEach(down);
    [60, 64].forEach(up);
    vi.advanceTimersByTime(200);
    expect(got).toEqual([]);
  });
});
