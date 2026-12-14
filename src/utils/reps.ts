import type { Pattern, Rhythm } from '../data/pattern';
import { KEYS, KeyDef, keyById } from './chords';
import type { HitResult } from './timing';
import { summarize } from './timing';
import type { Timeline } from './patternEngine';

/**
 * Reps (his request): drill one thing over and over in the Practice Room: a chord loop or a major scale, looped in time
 * with the falling blocks, until a goal is met (5 clean loops, or 45 seconds...). Each loop is graded like a timed level;
 * a loop is "clean" at CLEAN_PCT. Every finished set goes into a practice log in this browser (dates, no name), which the
 * Grade Report code carries (key `r`) so the teacher's batch grader shows who practised on which days.
 */
export const CLEAN_PCT = 80;
/** A "5 clean loops" set stops when it gets there, or after this many loops at most. */
export const MAX_LOOPS_FACTOR = 3;

export interface RepsProg {
  id: string;
  label: string;
  numerals: string[];
  /** 7th chords: 4 keys at once. */
  sevenths?: boolean;
}
/** Chord loops, easiest first. Ids are saved in logs, codes and links: never rename or remove one. */
export const REPS_PROGS: RepsProg[] = [
  { id: '145', label: 'I – IV – V – I', numerals: ['I', 'IV', 'V', 'I'] },
  { id: 'pop', label: 'I – V – vi – IV', numerals: ['I', 'V', 'vi', 'IV'] },
  { id: '50s', label: 'I – vi – IV – V', numerals: ['I', 'vi', 'IV', 'V'] },
  { id: 'six', label: 'All six: I – vi – ii – V – I – iii – IV – V', numerals: ['I', 'vi', 'ii', 'V', 'I', 'iii', 'IV', 'V'] },
  { id: '251', label: '7ths: ii7 – V7 – Imaj7', numerals: ['ii7', 'V7', 'Imaj7', 'Imaj7'], sevenths: true },
  { id: 'rnb', label: '7ths: Imaj7 – vi7 – ii7 – V7', numerals: ['Imaj7', 'vi7', 'ii7', 'V7'], sevenths: true },
];

/** Which keys a drill may use. */
export type KeySet = 'C' | 'CGF' | 'CGFDA' | 'all';
export const KEY_SETS: { id: KeySet; label: string }[] = [
  { id: 'C', label: 'C major only' },
  { id: 'CGF', label: 'C, G and F' },
  { id: 'CGFDA', label: 'C, G, F, D and A' },
  { id: 'all', label: 'All 12 keys' },
];
const MAJORS = KEYS.filter((k) => k.mode === 'major').sort((a, b) => a.tonic - b.tonic);
export const keysIn = (set: KeySet): KeyDef[] => (set === 'C' ? [keyById('C')] : set === 'CGF' ? ['C', 'G', 'F'].map(keyById) : set === 'CGFDA' ? ['C', 'G', 'F', 'D', 'A'].map(keyById) : MAJORS);

/** Chord-loop rhythms, easiest first (his list). The first letter is saved in logs and links: keep them distinct. */
export type RepsRhythm = 'whole' | 'half' | 'quarter' | 'eighths' | 'tresillo' | 'upbeats';
export const RHYTHMS: { id: RepsRhythm; label: string; name: string; pattern: Rhythm }[] = [
  { id: 'whole', label: 'Whole', name: 'whole notes', pattern: 'whole' },
  { id: 'half', label: 'Half', name: 'half notes', pattern: 'half' },
  { id: 'quarter', label: 'Quarter', name: 'quarter notes', pattern: 'quarter' },
  { id: 'eighths', label: '8th', name: '8th notes', pattern: 'eighths' },
  { id: 'tresillo', label: 'Tresillo', name: 'tresillo', pattern: 'sync:tresillo' },
  { id: 'upbeats', label: 'Upbeats', name: 'upbeats', pattern: 'sync:offbeats' },
];
export const rhythmById = (id: string) => RHYTHMS.find((r) => r.id === id) ?? RHYTHMS[0];
export const rhythmFromLetter = (c: string): RepsRhythm => RHYTHMS.find((r) => r.id[0] === c)?.id ?? 'whole';

/** Grooves a set can play over (none swung: the chords are judged on a straight grid; no Trap: its chords last 2 bars). */
export const REPS_GROOVES = ['pop', 'rock', 'ballad', 'funk', 'bossa', 'reggae', 'reggaeton', 'disco', 'house'];

/** What counts as done: a number of clean loops. (Time goals were tried and dropped, his call: old links with one get 5.) */
export type Goal = { loops: number };
export const GOALS: { id: string; label: string; goal: Goal }[] = [
  { id: 'l3', label: '3 clean loops', goal: { loops: 3 } },
  { id: 'l5', label: '5 clean loops', goal: { loops: 5 } },
  { id: 'l10', label: '10 clean loops', goal: { loops: 10 } },
];
export const goalById = (id: string) => GOALS.find((g) => g.id === id) ?? GOALS[1];

export interface Drill {
  kind: 'chords' | 'scale';
  /** A REPS_PROGS id (chords). */
  prog: string;
  /** Root position, or smooth moves with inversions. */
  shape: 'root' | 'close';
  rhythm: RepsRhythm;
  keySet: KeySet;
  /** The key being played now (one of the key set). */
  key: string;
  goal: string;
}
export const DEFAULT_DRILL: Drill = { kind: 'chords', prog: '145', shape: 'root', rhythm: 'whole', keySet: 'C', key: 'C', goal: 'l5' };

export const progById = (id: string) => REPS_PROGS.find((p) => p.id === id) ?? REPS_PROGS[0];
/** Bars in one loop: the progression (one chord a bar), or 4 for a scale (up and back down). */
export const loopBars = (d: Drill) => (d.kind === 'scale' ? 4 : progById(d.prog).numerals.length);
/** How many loops the run holds: room to reach the clean-loop goal (it stops as soon as it gets there). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function loopsFor(d: Drill, _tempo?: number): number {
  return goalById(d.goal).goal.loops * MAX_LOOPS_FACTOR;
}

/** The drill as a timed pattern (the same engine as the Challenges' timed levels). */
export function drillPattern(d: Drill, tempo: number): Pattern {
  const loops = loopsFor(d, tempo);
  const bars = loopBars(d) * loops;
  if (d.kind === 'scale') return { id: 'reps', key: d.key, mode: 'major', progression: ['I'], texture: 'scale', rhythm: 'quarter', voicing: 'root', tempo, bars };
  return {
    id: 'reps',
    key: d.key,
    mode: 'major',
    progression: progById(d.prog).numerals,
    texture: 'block',
    rhythm: rhythmById(d.rhythm).pattern,
    voicing: d.shape,
    tempo,
    bars,
    ...(d.shape === 'close' ? { startInv: 2 } : {}),
  };
}

/** Each loop's score (0-100), for the loops that were played to the end. */
export function loopScores(d: Drill, timeline: Timeline, results: (HitResult | undefined)[], upTo = Infinity): number[] {
  const per = loopBars(d);
  const out: number[] = [];
  const loops = Math.ceil(timeline.bars.length / per);
  for (let l = 0; l < loops; l++) {
    const idx = timeline.hits.map((h, i) => (Math.floor(h.bar / per) === l ? i : -1)).filter((i) => i >= 0);
    if (!idx.length || idx.some((i) => !results[i]) || l >= upTo) break;
    out.push(summarize(idx.map((i) => results[i])).raw);
  }
  return out;
}

/** "I – IV – V – I · inversions · G major" (short, for the log and the batch grader). */
export function drillName(d: Pick<Drill, 'kind' | 'prog' | 'shape' | 'rhythm' | 'key'>): string {
  const k = keyById(d.key).label;
  if (d.kind === 'scale') return `${k} scale`;
  const parts = [progById(d.prog).label.replace(/^7ths: |^All six: /, ''), d.shape === 'close' ? 'inversions' : 'root position'];
  if (d.rhythm !== 'whole') parts.push(rhythmById(d.rhythm).name);
  return `${parts.join(' · ')} · ${k}`;
}

/** The drill as a short id for the log: "145.c.w.G", or "s.G" for a scale. */
export const drillKey = (d: Drill) => (d.kind === 'scale' ? `s.${d.key}` : `${d.prog}.${d.shape === 'close' ? 'c' : 'r'}.${d.rhythm[0]}.${d.key}`);
export function drillFromKey(k: string): Pick<Drill, 'kind' | 'prog' | 'shape' | 'rhythm' | 'key'> | null {
  const p = k.split('.');
  if (p[0] === 's' && p.length === 2) return { kind: 'scale', prog: '145', shape: 'root', rhythm: 'whole', key: p[1] };
  if (p.length !== 4 || !REPS_PROGS.some((x) => x.id === p[0])) return null;
  return { kind: 'chords', prog: p[0], shape: p[1] === 'c' ? 'close' : 'root', rhythm: rhythmFromLetter(p[2]), key: p[3] };
}

/**
 * "Ready for more?" after a strong set (every loop clean, or the goal met fast): the next steps up, easiest change
 * first. Each one is a change to the drill (or the tempo / what shows), and the student taps it to take it.
 */
export type Step = { label: string; drill?: Partial<Drill>; tempo?: number; screen?: 'names' };
export function nextSteps(d: Drill, tempo: number, screen: 'blocks' | 'names'): Step[] {
  const out: Step[] = [];
  if (tempo < 160) out.push({ label: `Faster: ${tempo + 10} BPM`, tempo: tempo + 10 });
  if (tempo < 150) out.push({ label: `Much faster: ${tempo + 20} BPM`, tempo: tempo + 20 });
  if (d.kind === 'chords' && screen === 'blocks') out.push({ label: 'Chord names only', screen: 'names' });
  if (d.kind === 'chords' && d.shape === 'root') out.push({ label: 'Smooth moves with inversions', drill: { shape: 'close' } });
  const ri = RHYTHMS.findIndex((r) => r.id === d.rhythm);
  if (d.kind === 'chords' && ri < RHYTHMS.length - 1) out.push({ label: `Rhythm: ${RHYTHMS[ri + 1].name}`, drill: { rhythm: RHYTHMS[ri + 1].id } });
  const ki = KEY_SETS.findIndex((k) => k.id === d.keySet);
  if (ki < KEY_SETS.length - 1) out.push({ label: `More keys: ${KEY_SETS[ki + 1].label}`, drill: { keySet: KEY_SETS[ki + 1].id } });
  const i = REPS_PROGS.findIndex((p) => p.id === d.prog);
  if (d.kind === 'chords' && i >= 0 && i < REPS_PROGS.length - 1) out.push({ label: `Next loop: ${REPS_PROGS[i + 1].label.replace(/^All six: /, 'all six')}`, drill: { prog: REPS_PROGS[i + 1].id } });
  return out;
}

// ---------- The practice log (this browser only; no name) ----------
export const REPS_KEY = 'pianolab:v1:reps';
/** One drill on one day: sets finished, clean loops, loops played, seconds played, best tempo, best loop score. */
export type DayEntry = [sets: number, clean: number, loops: number, secs: number, tempo: number, best: number];
export type RepsLog = Record<string, Record<string, DayEntry>>;
/** Days kept (older ones drop off) and days carried in a code. */
const KEEP_DAYS = 120;
const CODE_DAYS = 60;

/** The student's own calendar day ("2026-11-30"). */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (ymd: string) => Math.round(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) / 86400000);
const fromDayNum = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10);

export function loadLog(): RepsLog {
  try {
    const d = JSON.parse(window.localStorage.getItem(REPS_KEY) || '{}');
    return cleanLog(d);
  } catch {
    return {};
  }
}

function cleanLog(d: unknown): RepsLog {
  const out: RepsLog = {};
  if (typeof d !== 'object' || d === null) return out;
  for (const [day, drills] of Object.entries(d as Record<string, unknown>)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || typeof drills !== 'object' || drills === null) continue;
    for (const [k, v] of Object.entries(drills as Record<string, unknown>)) {
      if (!drillFromKey(k) || !Array.isArray(v) || v.length !== 6) continue;
      (out[day] ??= {})[k] = v.map((x) => Math.max(0, Math.round(Number(x) || 0))) as DayEntry;
    }
  }
  return out;
}

/** Add a finished set to today's log and save it. Returns the new log. */
export function logSet(set: { key: string; clean: number; loops: number; secs: number; tempo: number; best: number }, day = today()): RepsLog {
  const log = loadLog();
  const e: DayEntry = log[day]?.[set.key] ?? [0, 0, 0, 0, 0, 0];
  const next: DayEntry = [e[0] + 1, e[1] + set.clean, e[2] + set.loops, e[3] + Math.round(set.secs), Math.max(e[4], set.tempo), Math.max(e[5], set.best)];
  (log[day] ??= {})[set.key] = next;
  const keep = Object.keys(log).sort().slice(-KEEP_DAYS);
  const trimmed: RepsLog = {};
  keep.forEach((k) => (trimmed[k] = log[k]));
  try {
    window.localStorage.setItem(REPS_KEY, JSON.stringify(trimmed));
  } catch {
    /* storage full or blocked: the set still shows, it just isn't kept */
  }
  return trimmed;
}

/** The log in a code (key `r`): [[day number, drill key, ...DayEntry], ...], the last CODE_DAYS days. */
export function logToCode(log: RepsLog): unknown[] {
  return Object.keys(log)
    .sort()
    .slice(-CODE_DAYS)
    .flatMap((day) => Object.entries(log[day]).map(([k, e]) => [dayNum(day), k, ...e]));
}
export function logFromCode(r: unknown): RepsLog {
  if (!Array.isArray(r)) return {};
  const raw: Record<string, Record<string, number[]>> = {};
  for (const row of r.slice(0, 2000)) {
    if (!Array.isArray(row) || row.length !== 8 || typeof row[1] !== 'string') continue;
    const n = Number(row[0]);
    if (!Number.isFinite(n) || n < 15000 || n > 40000) continue;
    (raw[fromDayNum(n)] ??= {})[row[1]] = row.slice(2).map(Number);
  }
  return cleanLog(raw);
}

/** Totals for one day, or a range of days. */
export function dayTotals(log: RepsLog, days: string[]) {
  let sets = 0;
  let clean = 0;
  let secs = 0;
  days.forEach((d) =>
    Object.values(log[d] ?? {}).forEach((e) => {
      sets += e[0];
      clean += e[1];
      secs += e[3];
    }),
  );
  return { sets, clean, secs };
}
/** The last `n` calendar days ending today (oldest first). */
export function lastDays(n: number, end = today()): string[] {
  const e = dayNum(end);
  return Array.from({ length: n }, (_, i) => fromDayNum(e - (n - 1 - i)));
}
// ---------- School weeks (his call: the strip skips weekends; 15 boxes = 3 school weeks) ----------
/** Weekend practice is added to that week's Friday (never lost, never a gap). */
export function schoolDay(ymd: string): string {
  const n = dayNum(ymd);
  const wd = new Date(n * 86400000).getUTCDay(); // 0 Sun ... 6 Sat
  return wd === 6 ? fromDayNum(n - 1) : wd === 0 ? fromDayNum(n - 2) : ymd;
}
/** The last `n` school days (Mon-Fri) up to `end` (a weekend `end` counts as its Friday), oldest first. */
export function lastSchoolDays(n: number, end = today()): string[] {
  const out: string[] = [];
  let d = dayNum(schoolDay(end));
  while (out.length < n) {
    const wd = new Date(d * 86400000).getUTCDay();
    if (wd !== 0 && wd !== 6) out.unshift(fromDayNum(d));
    d--;
  }
  return out;
}
/** Clean loops (and sets) for one school day, its weekend included when it is a Friday. */
export function schoolDayTotals(log: RepsLog, day: string) {
  const days = Object.keys(log).filter((d) => schoolDay(d) === day);
  return dayTotals(log, days);
}
/** School days in a row with practice, ending today (or the last school day before, so the streak isn't "lost" before
 *  today's practice). Weekends never break it. */
export function schoolStreak(log: RepsLog, end = today()): number {
  const days = lastSchoolDays(120, end);
  let i = days.length - 1;
  if (!schoolDayTotals(log, days[i]).sets) i--;
  let n = 0;
  while (i >= 0 && schoolDayTotals(log, days[i]).sets) {
    n++;
    i--;
  }
  return n;
}
/** Day boxes by clean loops (his call: under 5 is started but not done = red; 5+ green; 10+ darker; 20+ gold). The Reps
 *  panel and the batch grader share them. */
export const TIER_BOX = ['bg-line text-muted', 'bg-[#e9b3a4] text-[#7a2618]', 'bg-[#b5d69a] text-[#2f4b17]', 'bg-[#4f7a2c] text-white', 'bg-[#d9a441] text-[#2a1e08]'];
/** Clean loops a day for each colour, from the routine's goal (his call: "done" = the goal): started (1), done (goal),
 *  strong (10, or twice the goal), gold (20, or four times the goal). Goal 5 -> 1 / 5 / 10 / 20. */
export const DONE_LOOPS = 5;
export const tiersFor = (goal = DONE_LOOPS): number[] => [1, goal, Math.max(10, goal * 2), Math.max(20, goal * 4)];
export const tierOf = (clean: number, goal = DONE_LOOPS) => tiersFor(goal).filter((t) => clean >= t).length;
/** The key under the boxes (one short line): "1-4 · 5+ done · 10+ · 20+ gold". */
export function tierLabels(goal = DONE_LOOPS): string[] {
  const [, done, strong, gold] = tiersFor(goal);
  return [done > 2 ? `1-${done - 1}` : '1', `${done}+ done`, `${strong}+`, `${gold}+ gold`];
}

/** The line under the boxes (his call: something that makes them want to keep going, not just "go darker"). Changes with
 *  the day: keep the streak alive, finish today's box, then beat your own best day, then gold. */
export function nudge(today: number, streakDays: number, bestDay: number, goal = DONE_LOOPS): string {
  const [, done, strong, gold] = tiersFor(goal);
  const left = done - today;
  if (today === 0) return streakDays > 0 ? `Keep your ${streakDays}-day streak: ${done} clean loops!` : `${done} clean loops turns today green.`;
  if (today < done) return `${left} more clean loop${left === 1 ? '' : 's'} and today is done ✓`;
  if (bestDay > today && bestDay - today <= 5) return `Done ✓ ${bestDay - today + 1} more beats your best (${bestDay})!`;
  if (today < strong) return `Done ✓ ${strong - today} more for a strong day.`;
  if (today < gold) return bestDay < today ? `New best! ${gold - today} more turns it gold.` : `Strong day! ${gold - today} more turns it gold.`;
  return "Gold day! That's how players get good.";
}

/** Days in a row with at least one set, ending today (or yesterday, so a streak isn't "lost" before today's practice). */
export function streak(log: RepsLog, end = today()): number {
  let n = 0;
  let d = dayNum(end);
  if (!log[fromDayNum(d)]) d--;
  while (log[fromDayNum(d)]) {
    n++;
    d--;
  }
  return n;
}
export const fmtSecs = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`);

/** Add a log from a code (a student moving to another computer) to this browser's log and save it. Each day's drill
 *  keeps the bigger number of the two, so bringing in the same code twice doesn't count the practice twice. */
export function mergeLog(add: RepsLog): RepsLog {
  const log = loadLog();
  for (const [day, drills] of Object.entries(add))
    for (const [k, e] of Object.entries(drills)) {
      const old = log[day]?.[k];
      (log[day] ??= {})[k] = (old ? e.map((x, i) => Math.max(x, old[i])) : [...e]) as DayEntry;
    }
  const keep = Object.keys(log).sort().slice(-KEEP_DAYS);
  const trimmed: RepsLog = {};
  keep.forEach((k) => (trimmed[k] = log[k]));
  try {
    window.localStorage.setItem(REPS_KEY, JSON.stringify(trimmed));
  } catch {
    /* storage full or blocked */
  }
  return trimmed;
}
