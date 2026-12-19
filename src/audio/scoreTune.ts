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
  { emoji: '🤯', min: 15000, tune: 'Chopin: Étude Op. 25 No. 12 (“Ocean”)' },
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
/** Chopin, Étude Op. 25 No. 12 ("Ocean"), the first 4 bars, from the MIDI file he sent: [16th, note]. Both hands
 *  sweep up and down the keyboard in C minor, every 16th note at 152 BPM. */
const OCEAN: [number, number][] = [[0,36],[0,51],[1,43],[1,55],[2,48],[2,63],[3,48],[3,63],[4,55],[4,67],[5,60],[5,75],[6,60],[6,75],[7,67],[7,79],[8,72],[8,87],[9,67],[9,79],[10,60],[10,75],[11,60],[11,75],[12,55],[12,67],[13,48],[13,63],[14,48],[14,63],[15,43],[15,55],[16,36],[16,50],[17,41],[17,56],[18,48],[18,62],[19,48],[19,62],[20,53],[20,68],[21,60],[21,74],[22,60],[22,74],[23,65],[23,80],[24,72],[24,86],[25,65],[25,80],[26,60],[26,74],[27,60],[27,74],[28,53],[28,68],[29,48],[29,62],[30,48],[30,62],[31,41],[31,56],[32,36],[32,53],[33,44],[33,60],[34,48],[34,65],[35,48],[35,65],[36,56],[36,72],[37,60],[37,77],[38,60],[38,77],[39,68],[39,84],[40,72],[40,89],[41,68],[41,84],[42,60],[42,77],[43,60],[43,77],[44,56],[44,72],[45,48],[45,65],[46,48],[46,65],[47,44],[47,60],[48,36],[48,51],[49,43],[49,55],[50,48],[50,63],[51,48],[51,63],[52,55],[52,67],[53,60],[53,75],[54,60],[54,75],[55,67],[55,79],[56,72],[56,87],[57,67],[57,79],[58,60],[58,75],[59,60],[59,75],[60,55],[60,67],[61,48],[61,63],[62,48],[62,63],[63,43],[63,55]];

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
    default: {
      // Chopin's "Ocean" Étude, bars 1-4 (his pick for 🤯), louder toward the top of each wave; it lands on the low C
      // that starts bar 5. Beats = 16th notes, each one a 16th long (his note: ringing on sounded key-bashy).
      const notes: TuneNote[] = OCEAN.map(([t, m]) => [t, 1, m, 0.4 + ((m - 36) / 51) * 0.22] as TuneNote);
      notes.push([64, 6, 36, 0.55]);
      return { bpm: 608, notes };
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
