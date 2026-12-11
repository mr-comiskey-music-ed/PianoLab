import { KeyDef } from './chords';
import { keyCount } from './music';
import { MidiImport } from './midiImport';
import { MidiSong, midiTimeline, pickPart } from './midiSong';
import { PerfNote } from './performance';
import { Timeline } from './patternEngine';

/**
 * Songs with a piano part (his Imagine request): besides the chords, a song can come with a MIDI file of the real piano
 * part. Students play the right hand, the left hand, or both (when both fit on 25 keys), over the video, graded note by
 * note like the timed Challenges. The file's beats follow the song's own clock (so a live band's drift is followed too).
 */
export interface PianoSpec {
  /** The MIDI file (in public/songs/). */
  midi: string;
  /** Which bar of the MIDI file is the song's bar 1 (1-based). Default: the bar of the first note. */
  bar1?: number;
  /** Left hand = notes below this one (MIDI number). Default: worked out from the gap between the hands. */
  split?: number;
  /** Which track of the file (name, or 1-based number). Default: the busiest. */
  track?: string | number;
}
export type Hand = 'right' | 'left' | 'both';
export const HAND_LABEL: Record<Hand, string> = { right: 'Right hand', left: 'Left hand', both: 'Both hands' };

/** The part's notes on the file's own clock (ms, 0 = the file's bar 1), from one track. */
export function pianoNotes(imp: MidiImport, track?: string | number): PerfNote[] {
  const idx = pickPart(imp, track);
  return imp.notes.filter((_, i) => imp.trackOf[i] === idx).map((n) => ({ ...n, t: n.t + imp.lead }));
}

/** Where the hands split: the widest gap between notes used, in the middle of the piano; C4 if there's no clear gap. */
export function autoSplit(notes: PerfNote[]): number {
  const used = [...new Set(notes.map((n) => n.m))].sort((a, b) => a - b);
  let best = 60;
  let gap = 2;
  for (let i = 1; i < used.length; i++) {
    const g = used[i] - used[i - 1];
    if (used[i - 1] >= 36 && used[i] <= 74 && g > gap) {
      gap = g;
      best = used[i];
    }
  }
  return best;
}

/** The bar (1-based) the first note is in. */
export function firstBar(notes: PerfNote[], bpm: number, beats = 4): number {
  if (!notes.length) return 1;
  const t = Math.min(...notes.map((n) => n.t));
  return Math.floor(t / (60000 / bpm) / beats + 1e-6) + 1;
}

export const handNotes = (notes: PerfNote[], split: number, hand: Hand) => notes.filter((n) => hand === 'both' || (hand === 'right' ? n.m >= split : n.m < split));

/** Does this hand fit on the keys on screen (25 = two octaves; more with a bigger Piano size) without moving the view? */
export function handFits(notes: PerfNote[], split: number, hand: Hand, keys = keyCount()): boolean {
  const ms = handNotes(notes, split, hand).map((n) => n.m);
  return ms.length > 0 && Math.max(...ms) - Math.min(...ms) <= keys - 1;
}

/** Shift the part so the MIDI's `bar1` is the song's beat 0. */
export function shiftToBar1(notes: PerfNote[], bpm: number, bar1: number, beats = 4): PerfNote[] {
  const ms = (bar1 - 1) * beats * (60000 / bpm);
  return notes.map((n) => ({ ...n, t: n.t - ms }));
}

/** One hand as a timed level's timeline, in SONG beats (beat 0 = the song's bar 1). */
export function pianoTimeline(notes: PerfNote[], bpm: number, key: KeyDef, opts: { bar1: number; split: number; hand: Hand; beats?: number }): Timeline {
  const part = shiftToBar1(handNotes(notes, opts.split, opts.hand), bpm, opts.bar1, opts.beats);
  const song: MidiSong = { part, band: [], drums: [], bpm, key, partName: '' };
  return midiTimeline(song, bpm);
}
