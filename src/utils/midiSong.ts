import { KeyDef, detectChord, diatonic, makeKey } from './chords';
import { MidiImport, readMidiFile } from './midiImport';
import { PerfNote } from './performance';
import { pc, pcOf } from './music';
import { BarInfo, TimedHit, Timeline } from './patternEngine';
import type { BackingTrack } from '../audio/groove';

/**
 * His MIDI backing tracks (tracks.json entries with `midi: true`): one part of the file is the student's (it falls onto the
 * keys and is graded note by note in the Songs lesson), every other part is the band (plays along, drums included).
 * Times here are in ms on the FILE's clock (0 = bar 1, beat 1), at the file's own tempo.
 */
export interface MidiSong {
  part: PerfNote[];
  band: PerfNote[];
  drums: { t: number; m: number; v: number }[];
  /** The file's tempo (or the track's `bpm`). */
  bpm: number;
  key: KeyDef;
  partName: string;
}

/** Which part is the student's: by track name (any case), or a 1-based number; else the busiest part. */
export function pickPart(imp: MidiImport, want?: string | number): number {
  if (typeof want === 'number') return imp.tracks[want - 1]?.index ?? imp.tracks[0]?.index ?? 0;
  if (want) {
    const w = want.trim().toLowerCase();
    const t = imp.tracks.find((x) => x.name.trim().toLowerCase() === w) ?? imp.tracks.find((x) => x.name.toLowerCase().includes(w));
    if (t) return t.index;
  }
  return [...imp.tracks].sort((a, b) => b.count - a.count)[0]?.index ?? 0;
}

export function splitMidi(imp: MidiImport, track: Pick<BackingTrack, 'part' | 'bpm' | 'key' | 'mode'>): MidiSong {
  const idx = pickPart(imp, track.part);
  // Back on the file's clock: bar 1 is the file's time 0 (the reader trims leading silence; put it back).
  const at = (n: PerfNote) => ({ ...n, t: n.t + imp.lead });
  const part = imp.notes.filter((_, i) => imp.trackOf[i] === idx).map(at);
  const band = imp.notes.filter((_, i) => imp.trackOf[i] !== idx).map(at);
  const tonic = pcOf(track.key) ?? 0;
  return {
    part,
    band,
    drums: imp.drums.map((d) => ({ ...d, t: d.t + imp.lead })),
    bpm: track.bpm || imp.bpm,
    key: makeKey(tonic, track.mode === 'minor' ? 'minor' : 'major'),
    partName: imp.tracks.find((t) => t.index === idx)?.name ?? 'Part',
  };
}

/** Fetch and read one of his MIDI tracks (only when a student opens it). */
export async function loadMidiSong(track: BackingTrack): Promise<MidiSong> {
  const res = await fetch(track.url);
  if (!res.ok) throw new Error('That track could not be loaded.');
  return splitMidi(readMidiFile(await res.arrayBuffer()), track);
}

/** Notes that start this close together are one chord (one hit). */
const CHORD_MS = 40;

/**
 * The student's part as a timed level's timeline (the same falling blocks and note-by-note grading as the timed
 * Challenges). Beats come from the file's tempo; `tempo` is what the student plays at (slower = a bigger beat).
 */
export function midiTimeline(song: MidiSong, tempo: number): Timeline {
  const beatMs = 60000 / song.bpm;
  const notes = [...song.part].sort((a, b) => a.t - b.t || a.m - b.m);
  const groups: PerfNote[][] = [];
  for (const n of notes) {
    const g = groups[groups.length - 1];
    if (g && n.t - g[0].t <= CHORD_MS) g.push(n);
    else groups.push([n]);
  }
  const hits: TimedHit[] = groups.map((g, i) => {
    const beat = g[0].t / beatMs;
    const next = groups[i + 1] ? groups[i + 1][0].t / beatMs : Infinity;
    const len = Math.max(...g.map((n) => n.d)) / beatMs;
    const ms = [...new Set(g.map((n) => n.m))].sort((a, b) => a - b);
    const pcs = [...new Set(ms.map(pc))];
    return { beat, dur: Math.max(0.25, Math.min(next - beat, len)), notes: ms, pcs, kind: ms.length > 1 ? 'chord' : 'note', bar: Math.floor(beat / 4), chordPcs: pcs };
  });
  const lastBeat = hits.length ? Math.max(...hits.map((h) => h.beat + h.dur)) : 4;
  const nBars = Math.max(1, Math.ceil(lastBeat / 4 - 1e-6));
  const dia = diatonic(song.key);
  const bars: BarInfo[] = Array.from({ length: nBars }, (_, bar) => {
    // A chord part names each bar's first chord; a melody gets no label.
    const first = hits.find((h) => h.bar === bar && h.kind === 'chord');
    const det = first ? detectChord(first.notes, song.key) : null;
    const d = det ? dia.find((x) => x.chord.root === det.chord.root) : undefined;
    return { bar, beat: bar * 4, symbol: det ? det.symbol : '', numeral: det?.numeral ?? '', color: d?.color ?? (first ? '#66584a' : '#d9a441') };
  });
  return { key: song.key, hits, bars, beats: nBars * 4, tempo, scale: !hits.some((h) => h.kind === 'chord') };
}
