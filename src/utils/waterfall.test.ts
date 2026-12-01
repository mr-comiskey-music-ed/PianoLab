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
