import { describe, expect, it } from 'vitest';
import { viewShift } from '../components/Waterfall';

describe('waterfall chords off the keys on screen', () => {
  it('move a chord by whole octaves so it keeps its shape', () => {
    // G3 B3 D4 with the view on C2-C4: the whole chord drops an octave (G2 B2 D3), not D3 G3 B3.
    expect(viewShift([55, 59, 62], 36)).toBe(-12);
    expect(viewShift([55, 59, 62], 48)).toBe(0);
    // View on C4-C6: up an octave.
    expect(viewShift([48, 52, 55], 60)).toBe(12);
  });
});

describe('a part with chords moves as one piece', () => {
  it('keeps the root under its chord and every chord in the same octave', async () => {
    const { timelineShift } = await import('../components/Waterfall');
    // Lesson 3 doo-wop: C3 root, then C E G; A3, then A C E; F3, F A C; G3, G B D.
    const hits = [[48], [48, 52, 55], [57], [57, 60, 64], [53], [53, 57, 60], [55], [55, 59, 62]].map((notes) => ({ notes }));
    expect(timelineShift(hits, 36)).toBe(-12); // view C2-C4: everything down one octave together
    expect(timelineShift(hits, 48)).toBe(0);
    expect(timelineShift(hits, 60)).toBe(12);
    expect(timelineShift([{ notes: [36] }, { notes: [48] }], 48)).toBe(12); // an octave line (C2, C3) keeps its octave: C3, C4
  });
});
