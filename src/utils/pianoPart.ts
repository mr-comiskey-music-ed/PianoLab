import { KeyDef, chordPcs, diatonic, pcName } from './chords';
import { keyCount } from './music';
import { MidiImport } from './midiImport';
import { MidiSong, midiTimeline, pickPart } from './midiSong';
import { PerfNote } from './performance';
import { BarInfo, Timeline } from './patternEngine';
import type { SongUnit } from './song';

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
  /** The file is a loop this many bars long (from bar1): it repeats to the end of the chart. */
  loop?: number;
}

/** A looped piano part (his Champagne Problems MIDI: 8 bars that repeat): the notes again every `bars` bars, up to `upTo` bars. */
export function loopNotes(notes: PerfNote[], bars: number, beats: number, bpm: number, upTo: number): PerfNote[] {
  if (!(bars > 0) || !notes.length) return notes;
  const period = (bars * beats * 60000) / bpm;
  const out: PerfNote[] = [];
  for (let k = 0; k * bars < upTo; k++) for (const n of notes) out.push({ ...n, t: n.t + k * period });
  return out;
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
  return { ...midiTimeline(song, bpm), meter: opts.beats ?? 4 };
}

/**
 * Name the piano part's chords from the song's chord chart (his call: chords read from the MIDI alone were all over the
 * place, "Am7/G", "Dm9/F"), made more exact by what the piano really plays in each chart chord: a 7th held for at least
 * half of the chord makes it a 7th chord (C -> Cmaj7), and a chord tone other than the root in the bass at the
 * start makes it a slash chord (C/E). Anything else (passing notes, runs) is left out of the name.
 */
export function chartChordName(u: SongUnit, notes: { m: number; beat: number; len: number }[], flats = false): string {
  const c = u.chord;
  if (!c) return '';
  const start = u.at;
  const end = u.at + u.len;
  const tones = chordPcs(c);
  const held = new Map<number, number>();
  for (const n of notes) {
    const o = Math.min(end, n.beat + n.len) - Math.max(start, n.beat);
    if (o > 0) held.set(((n.m % 12) + 12) % 12, (held.get(((n.m % 12) + 12) % 12) ?? 0) + o);
  }
  let name = u.text;
  const plain = !/[0-9/]|maj|sus|add|dim|°|ø|\+/.test(u.text);
  if (plain) {
    const has = (step: number) => (held.get((c.root + step) % 12) ?? 0) >= u.len * 0.5;
    const minor = c.quality === 'min';
    if (c.quality === 'maj' && has(11)) name = `${u.text}maj7`;
    else if (c.quality === 'maj' && has(10)) name = `${u.text}7`;
    else if (minor && has(10)) name = `${u.text}7`;
    // The bass: the lowest note sounding near the chord's start.
    const early = notes.filter((n) => n.beat < start + Math.min(1, u.len / 2) && n.beat + n.len > start + 0.05);
    if (early.length) {
      const low = ((Math.min(...early.map((n) => n.m)) % 12) + 12) % 12;
      if (low !== c.root && tones.includes(low)) name = `${name}/${pcName(low, flats)}`;
    }
  }
  return name;
}

/** The piano part's waterfall labelled and coloured by the chart's chords (one entry per chart chord). */
export function labelFromChart(t: Timeline, units: SongUnit[], allNotes: PerfNote[], bpm: number, bar1: number, key: KeyDef, beatsPerBar = 4): Timeline {
  if (!units.length) return t;
  const bm = 60000 / bpm;
  const off = (bar1 - 1) * beatsPerBar;
  const notes = allNotes.map((n) => ({ m: n.m, beat: n.t / bm - off, len: n.d / bm }));
  const dia = diatonic(key);
  const bars: BarInfo[] = units.map((u, i) => {
    const d = u.chord ? dia.find((x) => x.chord.root === u.chord!.root) : undefined;
    return { bar: i, beat: u.at, symbol: chartChordName(u, notes, key.flats), numeral: d?.numeral ?? '', color: d?.color ?? (u.chord ? '#66584a' : '#3a2f24') };
  });
  const at = (beat: number) => {
    const b = beat + 0.1;
    const i = units.findIndex((u) => b >= u.at && b < u.at + u.len);
    return i < 0 ? (b < units[0].at ? 0 : units.length - 1) : i;
  };
  return { ...t, bars, hits: t.hits.map((h) => ({ ...h, bar: at(h.beat) })) };
}
