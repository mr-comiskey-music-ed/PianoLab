import { Chord, KeyDef, Quality, chordName, chordPcs, diatonic, keyById, matchesChord, parseChord, voicing } from './chords';
import type { BarInfo, TimedHit, Timeline } from './patternEngine';
import { pc, pcOf } from './music';
import type { PianoSpec } from './pianoPart';

/**
 * Songs lesson: graded YouTube play-alongs (his plan). The app can't hear the video, so each song level carries a chart:
 * where bar 1 starts in the video, the tempo, and the chords bar by bar. Grading is bar by bar (his pick): a bar counts
 * if the student played the right thing somewhere in it, in any rhythm.
 */
/** 'piano' = the real piano part from a MIDI file (`piano`), graded note by note. */
export type SongPart = 'chords' | 'bass' | 'melody' | 'piano';

export interface SongChart {
  /** The YouTube link or 11-character video id. */
  video: string;
  /** Seconds into the video where bar 1's beat 1 lands. */
  beat1: number;
  bpm: number;
  /** Beats per bar (default 4). 3 = 3/4; 6 = 6/8, counted in 8th notes (then `bpm` is the 8th-note tempo). */
  beats?: number;
  /** Where the video starts when Start is pressed (seconds). Default: two bars before bar 1. */
  start?: number;
  /** The song's key ("Am", "D"): numerals, and the notes that count for a melody. */
  key: string;
  /** What the student plays: the chords, the bass (each chord's root), or a melody in the key. */
  part: SongPart;
  /**
   * The chords, one per bar: "Am F C G". "Am*2" = two bars of Am; "C,G" = two chords sharing a bar (half each);
   * "(Am F C G)x4" repeats a group; "%" repeats the last bar; "N.C." = no chord (not graded); "[C . . . . Dm . Em]"
   * = a bar in 8th notes; "Verse:" labels a section. See parseChartFull.
   */
  chart: string;
  /**
   * Songs not recorded to a click (his Lean On Me): the video time (seconds) of every bar's beat 1, tapped in Chart a
   * song. When set, the song follows these instead of one steady tempo (`bpm` and `beat1` are then just the average and
   * the first bar). Beats inside a bar are spread evenly.
   */
  bars?: number[];
  /** Songs with the real piano part (part 'piano'): the MIDI file, and how it lines up. */
  piano?: PianoSpec;
  /** Melody parts: which scale counts (a Jam Room scale id: "penta-minor", "blues"...). Default: the key's own scale. */
  scale?: string;
}

/** One graded stretch of the song: usually a bar, half a bar when two chords share it. */
export interface SongUnit {
  bar: number;
  /** Beats from bar 1's beat 1. */
  at: number;
  len: number;
  /** As written ("Am7", "C/E"), and the chord it means; null = no chord (not graded for chords/bass). */
  text: string;
  chord: Chord | null;
}

/** Read one chord as charts write it: slash chords by their chord, sus/add/odd ones as their plain triad. */
export function chartChord(tok: string): Chord | null {
  const t = tok.replace(/[()]/g, '').split('/')[0];
  const c = parseChord(t);
  if (c) return c;
  const m = t.match(/^([A-G][#b♯♭]?)(.*)$/);
  if (!m) return null;
  return parseChord(m[1] + (/^(m(?!aj)|min|-)/.test(m[2]) ? 'm' : ''));
}

/** The bass note a slash chord asks for ("G/B" -> B's pitch class), or null. */
export function chartBass(tok: string): number | null {
  const m = tok.replace(/[()]/g, '').match(/\/([A-G][#b♯♭]?)$/);
  return m ? pcOf(m[1]) : null;
}

/** Notes to play a chart chord (Chart a song's playback): the chord from F3 up, with a slash chord's bass under it. */
export function chartVoicing(tok: string, c: Chord): number[] {
  const notes = voicing(c, 0, 53);
  const b = chartBass(tok);
  return b === null ? notes : [41 + ((b - 5 + 12) % 12), ...notes];
}

/** Expand "(Am F)x2" groups (one level deep is plenty for a chart). */
function expandRepeats(text: string): string {
  return text.replace(/\(([^()]*)\)\s*[x×*](\d+)/gi, (_, inner: string, n: string) => Array(Math.min(64, Number(n))).fill(inner).join(' '));
}

/** Split a chart into tokens: words, and whole "[C . . . Dm . Em .]" groups (with any "*2" after them). */
function chartTokens(text: string): string[] {
  const out: string[] = [];
  const t = expandRepeats(text);
  let i = 0;
  while (i < t.length) {
    const ch = t[i];
    if (/[\s|]/.test(ch)) {
      i++;
      continue;
    }
    let j = i;
    if (ch === '[') {
      const close = t.indexOf(']', i);
      j = close < 0 ? t.length : close + 1;
    }
    while (j < t.length && !/[\s|]/.test(t[j])) j++;
    out.push(t.slice(i, j));
    i = j;
  }
  return out;
}

const NO_CHORD = /^(N\.?C\.?|-|x)$/i;
const tidy = (p: string) => p.replace('#', '♯').replace(/^([A-G])b/, '$1♭');

/** A chart's section labels ("Verse:", "Chorus:"), each before the chord it starts on. */
export interface ChartSection {
  name: string;
  /** Index of the first unit in the section. */
  unit: number;
}

/**
 * The chart, bar by bar and chord by chord, with its section labels. Besides the plain forms (`C`, `C*2`, `G,D`, `%`,
 * `(…)x4`, `N.C.`), a bar can be written in slots (his 8th-note request): `[C . . . . Dm . Em]` = 8 slots, one per 8th
 * note ("1 & 2 & 3 & 4 &"); a chord name starts a chord there and a dot holds whatever is sounding. However many slots
 * are written share the bar (4 = quarter notes, 16 = 16ths). A bar starting with dots holds the chord from the bar
 * before (`[.]` = hold it the whole bar), and a chord pushed in early (on the last "&") runs on into the next bar when
 * that bar starts with the same chord. `Verse:` (one word, `_` for a space) labels a section.
 */
export function parseChartFull(text: string, beatsPerBar = 4): { units: SongUnit[]; sections: ChartSection[] } {
  const units: SongUnit[] = [];
  const sections: ChartSection[] = [];
  let bar = 0;
  let last: string | null = null;
  const add = (p: string, at: number, len: number) => {
    const nc = NO_CHORD.test(p);
    units.push({ bar: Math.floor(at / beatsPerBar + 1e-9), at, len, text: nc ? 'N.C.' : tidy(p), chord: nc ? null : chartChord(p) });
  };
  /** Hold the last chord on (or start a no-chord stretch if there's nothing before). */
  const hold = (at: number, len: number) => {
    const u = units[units.length - 1];
    if (u && Math.abs(u.at + u.len - at) < 1e-6) u.len += len;
    else add('N.C.', at, len);
  };
  const oneBar = (tok: string) => {
    const start = bar * beatsPerBar;
    if (tok.startsWith('[')) {
      const slots = tok.replace(/^\[|\]$/g, '').split(/\s+/).filter(Boolean);
      const n = Math.max(1, slots.length);
      const len = beatsPerBar / n;
      slots.forEach((p, k) => (p === '.' ? hold(start + k * len, len) : p === '_' ? units.push({ bar, at: start + k * len, len, text: '_', chord: null }) : add(p, start + k * len, len)));
      if (!slots.length) hold(start, beatsPerBar);
    } else {
      const parts = tok.split(',').filter(Boolean);
      const len = beatsPerBar / parts.length;
      parts.forEach((p, k) => {
        const prev = units[units.length - 1];
        // A push: the same chord came in early on the bar before (not on its beat 1), so it just keeps going.
        if (k === 0 && prev && prev.text === tidy(p) && !NO_CHORD.test(p) && Math.abs(prev.at + prev.len - start) < 1e-6 && Math.abs(prev.at % beatsPerBar) > 1e-6) prev.len += len;
        else add(p, start + k * len, len);
      });
    }
    bar++;
  };
  for (const raw of chartTokens(text)) {
    if (/^[^\s:[\]]+:$/.test(raw)) {
      sections.push({ name: raw.slice(0, -1).replace(/_/g, ' '), unit: units.length });
      continue;
    }
    let tok = raw;
    let times = 1;
    const rep = tok.match(/^(.+)\*(\d+)$/);
    if (rep) {
      tok = rep[1];
      times = Math.min(64, Number(rep[2]));
    }
    if (tok === '%' && last) tok = last;
    last = tok;
    for (let r = 0; r < times; r++) oneBar(tok);
    if (bar > 400) break;
  }
  // "_" = the chart ends here (part way through its last bar). Anywhere else it reads as no chord.
  while (units.length && units[units.length - 1].text === '_') units.pop();
  units.forEach((u) => {
    if (u.text === '_') u.text = 'N.C.';
  });
  return { units, sections };
}

/** The chart, bar by bar and chord by chord. */
export function parseChart(text: string, beatsPerBar = 4): SongUnit[] {
  return parseChartFull(text, beatsPerBar).units;
}

/**
 * Write units (and sections) back as chart text, the way the Chart a song timeline keeps its text box in step: a bar
 * that is one chord is just its name; anything else is written in slots, as few as fit (8th notes usually). Sections
 * start a new line. Units must run on from each other from beat 0, as parseChart makes them.
 */
export function writeChart(units: SongUnit[], sections: ChartSection[] = [], beatsPerBar = 4): string {
  if (!units.length) return sections.map((s) => `${s.name.replace(/\s+/g, '_')}:`).join(' ');
  const end = units[units.length - 1].at + units[units.length - 1].len;
  const bars = Math.ceil(end / beatsPerBar - 1e-9);
  const lines: string[][] = [[]];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  for (let b = 0; b < bars; b++) {
    const s0 = b * beatsPerBar;
    const s1 = s0 + beatsPerBar;
    // Section labels for units starting in this bar go before it.
    units.forEach((u, i) => {
      if (u.at >= s0 - 1e-6 && u.at < s1 - 1e-6)
        sections.filter((sec) => sec.unit === i).forEach((sec) => {
          if (lines[lines.length - 1].length) lines.push([]);
          lines[lines.length - 1].push(`${sec.name.replace(/\s+/g, '_')}:`);
        });
    });
    const starts = units.filter((u) => u.at >= s0 - 1e-6 && u.at < s1 - 1e-6);
    const name = (u: SongUnit) => (u.chord ? u.text.replace('♯', '#').replace('♭', 'b') : 'N.C.');
    // The chart may end part way through its last bar ("_" from there on).
    const stop = end < s1 - 1e-6 ? end : null;
    let tok: string;
    if (starts.length === 1 && near(starts[0].at, s0) && stop === null) tok = name(starts[0]);
    else if (!starts.length && stop === null) tok = '[.]';
    else {
      const marks = [...starts.map((u) => u.at - s0), ...(stop !== null ? [stop - s0] : [])];
      const n = [1, 2, 3, 4, 6, 8, 12, 16, 24].find((k) => marks.every((m) => near((m * k) / beatsPerBar, Math.round((m * k) / beatsPerBar)))) ?? 24;
      const slots = Array.from({ length: n }, () => '.');
      starts.forEach((u) => (slots[Math.round(((u.at - s0) * n) / beatsPerBar)] = name(u)));
      if (stop !== null) for (let k = Math.round(((stop - s0) * n) / beatsPerBar); k < n; k++) slots[k] = '_';
      tok = `[${slots.join(' ')}]`;
    }
    lines[lines.length - 1].push(tok);
  }
  // A label added after the last chord (the next chords will follow it).
  sections.filter((sec) => sec.unit >= units.length).forEach((sec) => lines.push([`${sec.name.replace(/\s+/g, '_')}:`]));
  return lines.map((l) => l.join(' ')).join('\n');
}

/** "Am – F – C – G × 4 · 16 bars" for the start screen. */
export function chartSummary(units: SongUnit[]): string {
  const bars: string[] = [];
  units.forEach((u) => {
    const s = u.chord ? chordName(u.chord) : 'N.C.';
    if (bars[u.bar] === undefined) bars[u.bar] = s;
    else bars[u.bar] += `, ${s}`;
  });
  // A bar that only holds the chord before it ([.]) reads as that chord.
  for (let i = 0; i < bars.length; i++) if (bars[i] === undefined && i > 0) bars[i] = bars[i - 1].split(', ').pop()!;
  const n = bars.length;
  for (const size of [1, 2, 4, 8]) {
    if (n % size || n === size) continue;
    const loop = bars.slice(0, size);
    if (bars.every((b, i) => b === loop[i % size])) return `${loop.join(' – ')} × ${n / size} · ${n} bars`;
  }
  const shown = bars.slice(0, 8).join(' – ');
  return `${shown}${n > 8 ? ' …' : ''} · ${n} bars`;
}

const TRIAD_OF: Partial<Record<Quality, Quality>> = { dom7: 'maj', maj7: 'maj', min7: 'min', hdim7: 'dim', dim7: 'dim' };
/** Right chord: exactly its notes (any octave or inversion), or for a 7th chord its plain triad too. */
export function chordOk(held: number[], c: Chord): boolean {
  if (matchesChord(held, c)) return true;
  const t = TRIAD_OF[c.quality];
  return !!t && matchesChord(held, { ...c, quality: t });
}

/** The notes that count in a melody part. */
export function melodyPcs(song: SongChart, steps?: number[]): number[] {
  const k: KeyDef = keyById(song.key);
  const s = steps ?? (k.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]);
  return s.map((x) => pc(k.tonic + x));
}

/** A melody bar counts if something was played in it and at least this share of its notes were in the scale. */
export const MELODY_IN_KEY = 0.75;
/** A chord or root played this much of a beat before a bar starts counts for that bar (players lean in early). */
export const EARLY_BEATS = 0.25;

/** What happened in one unit, filled in during the run. */
export interface UnitTally {
  ok: boolean;
  /** Melody: notes played, and how many were in the scale. */
  notes: number;
  inKey: number;
}
export const emptyTally = (): UnitTally => ({ ok: false, notes: 0, inKey: 0 });

/** Which unit a moment in the song belongs to (beats from bar 1), leaning early by EARLY_BEATS. -1 before the start. */
export function unitAt(units: SongUnit[], beat: number): number {
  const b = beat + EARLY_BEATS;
  for (let i = 0; i < units.length; i++) if (b >= units[i].at && b < units[i].at + units[i].len) return i;
  return -1;
}

/**
 * Songs not on a click (tapped bars) are graded more loosely (his call): a chord played up to half a beat early or late
 * still counts, and quick passing chords (shorter than a beat) aren't graded at all.
 */
export const LOOSE_BEATS = 0.5;
export const isLoose = (song: Pick<SongChart, 'bars'>) => !!song.bars && song.bars.length >= 2;

/** Is this unit graded at all? (No-chord bars are skipped for chords and bass; loose songs skip passing chords.) */
export const graded = (part: SongPart, u: SongUnit, loose = false) => (part === 'melody' || !!u.chord) && !(loose && u.len < 1 - 1e-6);

/** The units a moment can count for: the one playing (leaning early), and on loose songs the ones half a beat either side. */
export function unitsNear(units: SongUnit[], beat: number, loose: boolean): number[] {
  const early = loose ? LOOSE_BEATS : EARLY_BEATS;
  const late = loose ? LOOSE_BEATS : 0;
  const out: number[] = [];
  units.forEach((u, i) => {
    if (beat + early >= u.at && beat - late < u.at + u.len) out.push(i);
  });
  return out;
}

/** Final score: the share of graded beats that were right (a half-bar chord counts half a bar). */
export function songScore(part: SongPart, units: SongUnit[], tallies: UnitTally[], loose = false): { raw: number; right: number; total: number } {
  let got = 0;
  let all = 0;
  let right = 0;
  let total = 0;
  units.forEach((u, i) => {
    if (!graded(part, u, loose)) return;
    all += u.len;
    total++;
    const t = tallies[i] ?? emptyTally();
    const ok = part === 'melody' ? t.notes > 0 && t.inKey / t.notes >= MELODY_IN_KEY : t.ok;
    if (ok) {
      got += u.len;
      right++;
    }
  });
  return { raw: all ? Math.round((got / all) * 100) : 0, right, total };
}

/** Did a melody unit pass (for the ✓ marks during the run)? */
export const melodyOk = (t: UnitTally) => t.notes > 0 && t.inKey / t.notes >= MELODY_IN_KEY;

/**
 * The teacher's tap-along (Chart a song): taps on the beat, as video times in seconds, the first one on bar 1's beat 1.
 * A missed beat is fine (each tap is placed on its nearest beat) and a double tap is dropped. The tempo and bar 1 come
 * from a straight-line fit through all the taps, so more taps = more exact. Null with fewer than 4 taps.
 */
export function fitTaps(taps: number[]): { bpm: number; beat1: number; spreadMs: number; beats: number } | null {
  if (taps.length < 4) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).filter((g) => g > 0.15).sort((a, b) => a - b);
  if (!gaps.length) return null;
  let period = gaps[Math.floor(gaps.length / 2)];
  const pts: { i: number; t: number }[] = [];
  for (const t of taps) {
    const i = Math.round((t - taps[0]) / period);
    if (pts.length && i === pts[pts.length - 1].i) continue; // a double tap
    pts.push({ i, t });
  }
  if (pts.length < 4) return null;
  // Least squares: t = beat1 + i * period.
  const n = pts.length;
  const mi = pts.reduce((s, p) => s + p.i, 0) / n;
  const mt = pts.reduce((s, p) => s + p.t, 0) / n;
  const cov = pts.reduce((s, p) => s + (p.i - mi) * (p.t - mt), 0);
  const vi = pts.reduce((s, p) => s + (p.i - mi) ** 2, 0);
  period = cov / vi;
  const beat1 = mt - period * mi;
  const errs = pts.map((p) => Math.abs(p.t - (beat1 + p.i * period)) * 1000).sort((a, b) => a - b);
  return { bpm: 60 / period, beat1, spreadMs: Math.round(errs[Math.floor(errs.length * 0.9)] ?? 0), beats: pts[pts.length - 1].i + 1 };
}

/**
 * A song's clock: video seconds <-> beats from bar 1's beat 1. One steady tempo, or (with `bars`) the tapped bar times,
 * spreading each bar's beats evenly between its tap and the next. Before the first tap and after the last, the nearest
 * bar's tempo carries on.
 */
export function songClock(song: { bpm: number; beat1: number; beats?: number; bars?: number[] }) {
  const beats = song.beats ?? 4;
  const bars = song.bars && song.bars.length >= 2 ? song.bars : null;
  if (!bars) {
    const spb = 60 / song.bpm;
    return { beatAt: (sec: number) => (sec - song.beat1) / spb, secAt: (beat: number) => song.beat1 + beat * spb };
  }
  const n = bars.length;
  return {
    beatAt(sec: number) {
      let i = 0;
      if (sec >= bars[n - 1]) i = n - 2;
      else while (i < n - 2 && sec >= bars[i + 1]) i++;
      return (i + (sec - bars[i]) / (bars[i + 1] - bars[i])) * beats;
    },
    secAt(beat: number) {
      const b = beat / beats;
      const i = Math.max(0, Math.min(n - 2, Math.floor(b)));
      return bars[i] + (b - i) * (bars[i + 1] - bars[i]);
    },
  };
}

/**
 * Chart a song, "tap every bar 1" (songs not on a click): tidy the taps (video seconds). A double tap (closer than
 * 40% of a usual bar) is dropped, and a missed bar (a gap near two or more usual bars) is filled in evenly. Null with
 * fewer than 3 taps. `minBpm`/`maxBpm`: the slowest and fastest bars, to see how much the band drifts.
 */
export function tidyBarTaps(taps: number[], beatsPerBar = 4): { bars: number[]; bpm: number; minBpm: number; maxBpm: number; filled: number } | null {
  const t = [...taps].sort((a, b) => a - b);
  if (t.length < 3) return null;
  const gaps = t.slice(1).map((x, i) => x - t[i]).filter((g) => g > 0.3).sort((a, b) => a - b);
  if (!gaps.length) return null;
  const usual = gaps[Math.floor(gaps.length / 2)];
  const bars: number[] = [t[0]];
  let filled = 0;
  for (const x of t.slice(1)) {
    const prev = bars[bars.length - 1];
    const gap = x - prev;
    if (gap < usual * 0.4) continue;
    const k = Math.round(gap / usual);
    for (let j = 1; j < k; j++) {
      bars.push(prev + (gap * j) / k);
      filled++;
    }
    bars.push(x);
  }
  if (bars.length < 3) return null;
  const bpms = bars.slice(1).map((x, i) => (60 * beatsPerBar) / (x - bars[i]));
  const bpm = (60 * beatsPerBar * (bars.length - 1)) / (bars[bars.length - 1] - bars[0]);
  return { bars, bpm, minBpm: Math.min(...bpms), maxBpm: Math.max(...bpms), filled };
}

/**
 * The chords as falling notes (his "less educational" view: the blocks show the keys, so you can do well without
 * knowing the chords). Every chord as written, 8th-note chords too, in root position (his call: Lean On Me has no
 * inversions), except a slash chord, which puts its bass note on the bottom (G/B). Kept on the keys in view (low..high),
 * around middle of the view.
 */
export function chartTimeline(units: SongUnit[], key: KeyDef, low: number, high: number, bpm: number, meter = 4): Timeline {
  const dia = diatonic(key);
  const hits: TimedHit[] = [];
  // One "bar" entry per chord (the waterfall colours each block and draws each change from these).
  const bars: BarInfo[] = [];
  units.forEach((u) => {
    if (!u.chord) return;
    const pcs = chordPcs(u.chord);
    const b = chartBass(u.text);
    const inv = b === null ? 0 : Math.max(0, pcs.indexOf(b));
    // The lowest note around the middle of the view (C4 on 25 keys), an octave lower when it would run off the top.
    let notes = voicing(u.chord, inv, low + 12);
    while (notes[notes.length - 1] > high && notes[0] - 12 >= low) notes = notes.map((n) => n - 12);
    const d = dia.find((x) => x.chord.root === u.chord!.root);
    bars.push({ bar: bars.length, beat: u.at, symbol: u.text, numeral: d?.numeral ?? '', color: d?.color ?? '#66584a' });
    hits.push({ beat: u.at, dur: u.len, notes, pcs, kind: 'chord', bar: bars.length - 1, chordPcs: pcs });
  });
  const end = units.length ? units[units.length - 1].at + units[units.length - 1].len : meter;
  const nBars = Math.max(1, Math.ceil(end / meter - 1e-6));
  return { key, hits, bars, beats: nBars * meter, tempo: bpm, meter };
}
