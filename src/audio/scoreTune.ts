/**
 * Game score labels (emoji tiers) and the short piano tune the app plays at game over to match the score.
 * Tiers come from his own playing: about 15,000 in Note Rush / Chord Rush when really trying = the top. The falling
 * games score much higher (streak multipliers), so their thresholds are 4x.
 */
import * as Tone from 'tone';
import type { Level } from '../types';

export interface Tier {
  emoji: string;
  /** Lowest score (prompt games) for this tier. */
  min: number;
  /** What the piano plays, shown under the score. */
  tune: string;
}

/** Worst to best (his order). */
export const TIERS: Tier[] = [
  { emoji: '😬', min: 0, tune: 'Twinkle Twinkle… oops' },
  { emoji: '😅', min: 1000, tune: 'Twinkle Twinkle (a bit wobbly)' },
  { emoji: '🙂', min: 2500, tune: 'Twinkle Twinkle' },
  { emoji: '😁', min: 4500, tune: 'Bach: Prelude in C major' },
  { emoji: '🥳', min: 7000, tune: 'Beethoven: Für Elise' },
  { emoji: '😎', min: 9500, tune: 'Mozart: Piano Sonata No. 16 in C' },
  { emoji: '🫨', min: 12000, tune: 'Joplin: Maple Leaf Rag' },
  { emoji: '🤯', min: 15000, tune: 'Chopin: Ballade No. 1 in G minor' },
];
/** The falling games' scores run about 4x higher than the prompt games'. */
export const FALL_SCALE = 4;

/** Tier index (0-7) for a score in this game. */
export function tierIndex(score: number, game?: Level['game']): number {
  const scale = game === 'fall' ? FALL_SCALE : 1;
  let i = 0;
  TIERS.forEach((t, k) => {
    if (score >= t.min * scale) i = k;
  });
  return i;
}
/** The emoji for a score in this game. */
export const scoreEmoji = (score: number, game?: Level['game']) => TIERS[tierIndex(score, game)].emoji;

/** One note of a tune: start and length in beats, MIDI note, loudness 0-1. */
export type TuneNote = [t: number, d: number, m: number, v: number];
export interface Tune {
  bpm: number;
  notes: TuneNote[];
}

/** Helpers: a run of equal notes from `t`, every `step` beats, each lasting `d` beats. */
const run = (t: number, step: number, ms: number[], v: number, d = step): TuneNote[] => ms.map((m, i) => [t + i * step, d, m, v]);
const chord = (t: number, d: number, ms: number[], v: number): TuneNote[] => ms.map((m) => [t, d, m, v]);

// Notes (MIDI): C4 = 60.
const C3 = 48, F3 = 53, F4 = 65, C4 = 60, D4 = 62, E4 = 64, G4 = 67, Gs4 = 68, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, Ds5 = 75, E5 = 76, F5 = 77, G5 = 79;

/** Twinkle Twinkle, first 2 bars: C C G G | A A G. */
const TWINKLE: [number, number, number][] = [
  [0, 1, C4], [1, 1, C4], [2, 1, G4], [3, 1, G4], [4, 1, A4], [5, 1, A4], [6, 2, G4],
];

/** The notes for a tier. Random parts (the crash, the wobble) change each time. */
export function tuneFor(tier: number): Tune {
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  switch (tier) {
    case 0: {
      // Twinkle's first 3 notes, a wrong note, a pause, then hands smashed down 4 times.
      const notes: TuneNote[] = [[0, 0.9, C4, 0.7], [1, 0.9, C4, 0.7], [2, 0.9, G4, 0.7], [3, 1.2, Gs4, 0.75]];
      let t = 4.6;
      for (let k = 0; k < 4; k++) {
        const low = 40 + Math.floor(r(0, 12));
        const high = 62 + Math.floor(r(0, 12));
        const hand = (base: number) => Array.from({ length: 5 }, (_, i) => base + i + Math.floor(r(0, 2)));
        notes.push(...chord(t, 0.6, [...hand(low), ...hand(high)], r(0.85, 1)));
        t += r(0.45, 0.8);
      }
      return { bpm: 100, notes };
    }
    case 1:
      // Right notes, wobbly rhythm and uneven loudness.
      return {
        bpm: 96,
        notes: TWINKLE.map(([t, d, m], i) => [Math.max(0, t + (i ? r(-0.25, 0.35) : 0)), d * r(0.6, 1.1), m, r(0.45, 0.95)] as TuneNote),
      };
    case 2:
      return { bpm: 100, notes: [...TWINKLE.map(([t, d, m]) => [t, d * 0.95, m, 0.72] as TuneNote), [0, 4, C3, 0.55], [4, 2, F3, 0.55], [6, 2, C3, 0.55]] };
    case 3: {
      // Bach, WTC I Prelude in C, bars 1-2. Each half bar: bass, held note, then the 6-note figure.
      const notes: TuneNote[] = [];
      const half = (t: number, a: number, b: number, fig: number[]) => {
        notes.push([t, 2, a, 0.6], [t + 0.25, 1.75, b, 0.55]);
        notes.push(...run(t + 0.5, 0.25, [...fig, ...fig], 0.6));
      };
      [0, 2].forEach((t) => half(t, C4, E4, [G4, C5, E5]));
      [4, 6].forEach((t) => half(t, C4, D4, [A4, D5, F5]));
      return { bpm: 72, notes };
    }
    case 4: {
      // Für Elise, right hand, first phrase (8 bars of 3/8). Beats here = 16th notes.
      const s = (t: number, ms: number[]) => run(t, 1, ms, 0.62, 1.1);
      const notes: TuneNote[] = [
        ...s(0, [E5, Ds5]),
        ...s(2, [E5, Ds5, E5, B4, D5, C5]),
        [8, 3, A4, 0.68], ...s(11, [C4, E4, A4]),
        [14, 3, B4, 0.68], ...s(17, [E4, Gs4, B4]),
        [20, 3, C5, 0.68], ...s(23, [E4, E5, Ds5]),
        ...s(26, [E5, Ds5, E5, B4, D5, C5]),
        [32, 3, A4, 0.68], ...s(35, [C4, E4, A4]),
        [38, 3, B4, 0.68], ...s(41, [E4, C5, B4]),
        [44, 5, A4, 0.6],
      ];
      return { bpm: 420, notes };
    }
    case 5: {
      // Mozart, Sonata K. 545, bars 1-2: the tune over the Alberti bass.
      const lh = (t: number, ms: number[]) => run(t, 0.5, ms, 0.42, 0.45);
      return {
        bpm: 126,
        notes: [
          [0, 2, C5, 0.75], [2, 1, E5, 0.72], [3, 1, G5, 0.75],
          [4, 1.5, B4, 0.72], [5.5, 0.25, C5, 0.65], [5.75, 0.25, D5, 0.65], [6, 2, C5, 0.7],
          ...lh(0, [C4, G4, E4, G4, C4, G4, E4, G4]),
          ...lh(4, [D4, G4, F4, G4, C4, G4, E4, G4]),
        ],
      };
    }
    case 6: {
      // Maple Leaf Rag (Joplin), a close version of the opening: syncopated A-flat figures over a stride left hand.
      // Beats here = 16th notes.
      const notes: TuneNote[] = [];
      const rh = (t: number, ms: (number | number[])[], v = 0.68) =>
        ms.forEach((m, i) => (Array.isArray(m) ? m : [m]).forEach((x) => x && notes.push([t + i, 1, x, v])));
      // Syncopated tops: the 4th and 7th 16ths of each bar ring on.
      rh(1, [56, 63, [68, 75], 60, 63, [67, 75]]);
      notes.push([7, 2, 75, 0.72]);
      rh(9, [56, 63, [68, 75], 60, 63, [67, 75]]);
      notes.push([15, 2, 75, 0.72]);
      rh(17, [55, 61, [67, 73], 58, 61, [65, 73]]);
      notes.push([23, 2, 73, 0.72]);
      rh(25, [[72, 80], 75, 72, 68, 63, 60]);
      notes.push([31, 3, 68, 0.7]);
      // Stride: low octave, chord, low octave, chord.
      const stride = (t: number, lo1: number, lo2: number, ch: number[]) => {
        notes.push([t, 1.8, lo1, 0.6], [t, 1.8, lo1 + 12, 0.6], [t + 4, 1.8, lo2, 0.6], [t + 4, 1.8, lo2 + 12, 0.6]);
        ch.forEach((m) => notes.push([t + 2, 1.6, m, 0.45], [t + 6, 1.6, m, 0.45]));
      };
      stride(0, 44, 39, [51, 56, 60]);
      stride(8, 44, 39, [51, 56, 60]);
      stride(16, 39, 46, [49, 55, 58]);
      stride(24, 44, 39, [51, 56, 60]);
      notes.push([32, 3, 32, 0.65], [32, 3, 44, 0.65]);
      return { bpm: 330, notes };
    }
    default: {
      // Chopin, Ballade No. 1 in G minor, a near version of the coda's storm: a G minor sweep up over pounding
      // octaves, a chromatic run crashing down in octaves in both hands, then hammered chords.
      const notes: TuneNote[] = [];
      const up = [55, 58, 62, 67, 70, 74, 79, 82, 86, 91];
      up.forEach((m, i) => notes.push([i * 0.25, 0.3, m, 0.6 + i * 0.03]));
      [0, 1].forEach((t) => notes.push([t, 0.9, 31, 0.8], [t, 0.9, 43, 0.8]));
      const down = [91, 90, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80, 79, 78, 77, 76, 75, 74, 73, 72, 71, 70, 69, 68, 67, 66, 65, 64, 63, 62, 61, 60, 59, 58, 57, 56, 55];
      down.forEach((m, i) => {
        const t = 2.5 + i * 0.125;
        const v = Math.min(1, 0.7 + i * 0.008);
        notes.push([t, 0.16, m, v], [t, 0.16, m - 12, v], [t, 0.16, m - 24, v * 0.9]);
      });
      notes.push(...chord(7.5, 0.7, [31, 43, 67, 70, 74, 79], 1), ...chord(8.25, 0.7, [38, 50, 66, 69, 72, 78], 0.95));
      notes.push(...chord(9, 0.7, [31, 43, 67, 70, 74, 79], 1), ...chord(9.75, 0.7, [38, 50, 66, 69, 72, 78], 0.95));
      notes.push(...chord(10.5, 3, [31, 43, 55, 67, 70, 74, 79, 86], 1));
      return { bpm: 120, notes };
    }
  }
}

interface Player {
  noteOn(midi: number, v: number, at?: number): void;
  noteOff(midi: number, at?: number): void;
  allOff(): void;
}

/**
 * Play a tune on the student's current sound. Notes are put on the audio clock a little ahead of time (a short
 * look-ahead loop), so stopping (the returned function) only lets the next fraction of a second through.
 */
export function playTune(engine: Player, tune: Tune): () => void {
  const spb = 60 / tune.bpm;
  const start = Tone.immediate() + 0.15;
  const notes = [...tune.notes].sort((a, b) => a[0] - b[0]);
  let i = 0;
  let stopped = false;
  const pump = () => {
    const until = Tone.immediate() + 0.25;
    while (i < notes.length && start + notes[i][0] * spb < until) {
      const [t, d, m, v] = notes[i++];
      const at = start + t * spb;
      engine.noteOn(m, v, at);
      // A touch short, so a repeat of the same key never gets cut off by this one's release.
      engine.noteOff(m, at + Math.max(0.05, d * spb * 0.96));
    }
    if (i >= notes.length) clearInterval(id);
  };
  const id = setInterval(pump, 60);
  pump();
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(id);
    engine.allOff();
  };
}
