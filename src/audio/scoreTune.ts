/**
 * Game score labels (emoji tiers) and the short piano tune the app plays at game over to match the score.
 * Tiers come from his own playing: about 15,000 in Note Rush / Chord Rush when really trying = the top. The falling
 * games' points are scaled to match (FallGame.tsx), so every game uses the same tiers.
 */
import * as Tone from 'tone';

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
  { emoji: '🤯', min: 15000, tune: 'Chopin: Étude Op. 10 No. 1 (“Waterfall”)' },
];
/** Tier index (0-7) for a score in this game. */
export function tierIndex(score: number): number {
  let i = 0;
  TIERS.forEach((t, k) => {
    if (score >= t.min) i = k;
  });
  return i;
}
/** The emoji for a score in this game. */
export const scoreEmoji = (score: number) => TIERS[tierIndex(score)].emoji;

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
const F4 = 65, C4 = 60, D4 = 62, E4 = 64, G4 = 67, Gs4 = 68, A4 = 69, B4 = 71;
const C5 = 72, D5 = 74, Ds5 = 75, E5 = 76, G5 = 79;

/** Twinkle Twinkle, first 2 bars: C C G G | A A G. */
const TWINKLE: [number, number, number][] = [
  [0, 1, C4], [1, 1, C4], [2, 1, G4], [3, 1, G4], [4, 1, A4], [5, 1, A4], [6, 2, G4],
];

/** Maple Leaf Rag (Joplin, 1899), from the MIDI file he sent: [16th, length in 16ths, note]. The opening strain (from
 *  the pickup). */
const MLR_OPEN: [number, number, number][] = [[0,2.0,39],[0,2.0,51],[2,2.0,44],[2,2.0,56],[3,1.0,68],[4,1.0,63],[4,1.0,75],[4,2.0,51],[4,2.0,56],[4,2.0,60],[5,1.0,68],[6,1.0,72],[6,2.0,51],[6,2.0,56],[6,2.0,60],[7,1.0,63],[7,1.0,75],[8,2.0,45],[8,2.0,57],[9,1.0,67],[10,1.0,63],[10,1.0,75],[10,2.0,46],[10,2.0,58],[11,1.0,67],[12,1.0,70],[12,2.0,51],[12,2.0,55],[12,2.0,61],[13,1.0,63],[13,1.0,75],[14,2.0,51],[14,2.0,55],[14,2.0,61],[16,2.0,39],[16,2.0,51],[18,2.0,44],[18,2.0,56],[19,1.0,68],[20,1.0,63],[20,1.0,75],[20,2.0,51],[20,2.0,56],[20,2.0,60],[21,1.0,68],[22,1.0,72],[22,2.0,51],[22,2.0,56],[22,2.0,60],[23,1.0,63],[23,1.0,75],[24,2.0,45],[24,2.0,57],[25,1.0,67],[26,1.0,63],[26,1.0,75],[26,2.0,46],[26,2.0,58],[27,1.0,67],[28,1.0,70],[28,2.0,51],[28,2.0,55],[28,2.0,61],[29,1.0,63],[29,1.0,75],[30,2.0,51],[30,2.0,55],[30,2.0,61],[32,2.0,39],[32,2.0,51]];
/** Chopin, Étude Op. 10 No. 1 ("Waterfall"), the last 3 bars, from the MIDI file he sent: [16th, length in 16ths, note].
 *  A C major arpeggio sweeping up over 4 octaves, back down, and the low C octave. 176 BPM, lengths as in the file. */
const WATERFALL: [number, number, number][] = [[0,32,24],[0,32,36],[1,15,43],[2,14,52],[3,2,55],[4,12,60],[5,11,55],[6,10,64],[7,2,67],[8,8,72],[9,7,67],[10,6,76],[11,2,79],[12,4,84],[13,3,79],[14,2,88],[15,1,91],[16,16,96],[17,15,91],[18,14,88],[19,2,79],[20,12,84],[21,11,79],[22,10,76],[23,2,67],[24,8,72],[25,7,67],[26,6,64],[27,2,55],[28,4,60],[29,3,55],[30,2,52],[31,1,43],[32,16,24],[32,16,36]];

/** A passed Challenge level (his round after the design look-through: passing should feel like a win, like game over).
 *  A quick run up C E G to the high C; 100% lands on a full chord as well. */
export function passTune(perfect: boolean): Tune {
  const notes: TuneNote[] = [...run(0, 0.5, [C4, E4, G4], 0.6), [1.5, perfect ? 1 : 2, C5, 0.7]];
  if (perfect) notes.push(...chord(2.5, 2.5, [C4, G4, C5, E5], 0.5));
  return { bpm: 160, notes };
}

/** The notes for a tier. Random parts (the crash, the wobble) change each time. */
export function tuneFor(tier: number): Tune {
  const r = (a: number, b: number) => a + Math.random() * (b - a);
  switch (tier) {
    case 0: {
      // Twinkle's first 3 notes, a wrong note, a pause, then hands smashed down 4 times.
      const notes: TuneNote[] = [[0, 0.9, C4, 0.7], [1, 0.9, C4, 0.7], [2, 0.9, G4, 0.7], [3, 1.2, Gs4, 0.75]];
      let t = 5.43; // a stunned pause after the wrong note (half a second longer: his call)
      for (let k = 0; k < 4; k++) {
        const low = 40 + Math.floor(r(0, 12));
        const high = 62 + Math.floor(r(0, 12));
        // 3 notes a hand, played softer than they look: 10 loud notes at once peaked (his test).
        const hand = (base: number) => Array.from({ length: 3 }, (_, i) => base + i * 2 + Math.floor(r(0, 2)));
        notes.push(...chord(t, 0.6, [...hand(low), ...hand(high)], r(0.38, 0.48)));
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
      // Played well: just the tune (his call: no left hand).
      return { bpm: 100, notes: TWINKLE.map(([t, d, m]) => [t, d * 0.95, m, 0.72] as TuneNote) };
    case 3: {
      // Bach, WTC I Prelude in C, bar 1 (his call: half as long). Each half bar: bass, held note, then the 6-note figure.
      const notes: TuneNote[] = [];
      const half = (t: number, a: number, b: number, fig: number[]) => {
        notes.push([t, 2, a, 0.6], [t + 0.25, 1.75, b, 0.55]);
        notes.push(...run(t + 0.5, 0.25, [...fig, ...fig], 0.6));
      };
      [0, 2].forEach((t) => half(t, C4, E4, [G4, C5, E5]));
      return { bpm: 72, notes };
    }
    case 4: {
      // Für Elise, right hand, the first half of the first phrase (his call: half as long), ending on C. Beats = 16ths.
      const s = (t: number, ms: number[]) => run(t, 1, ms, 0.62, 1.1);
      const notes: TuneNote[] = [
        ...s(0, [E5, Ds5]),
        ...s(2, [E5, Ds5, E5, B4, D5, C5]),
        [8, 3, A4, 0.68], ...s(11, [C4, E4, A4]),
        [14, 3, B4, 0.68], ...s(17, [E4, Gs4, B4]),
        [20, 5, C5, 0.66],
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
    case 6:
      // Maple Leaf Rag, the opening strain (the real notes, from his MIDI file). Beats = 16th notes, at 110 BPM.
      return { bpm: 440, notes: MLR_OPEN.map(([t, d, m]) => [t, d * 0.95, m, m < 60 ? 0.5 : 0.64] as TuneNote) };
    default:
      // Chopin's "Waterfall" Étude, the last 3 bars (his pick for 🤯), a little louder toward the top of the sweep.
      // Beats = 16th notes.
      return { bpm: 704, notes: WATERFALL.map(([t, d, m]) => [t, d, m, m <= 36 ? 0.55 : 0.36 + ((m - 43) / 53) * 0.2] as TuneNote) };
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
