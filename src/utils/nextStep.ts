import type { Lesson } from '../types';
import type { Assignment } from './assignment';

/**
 * Where an assignment sends the student next (his request: "really make sure students are directed through the site to
 * the next thing assigned and then to the code generation. A lot of students thought they were done before they were").
 * The steps, in his order: lesson by lesson, its Learn then its Challenges; then Reps; then the Jam Room (or a Practice
 * Room recording); last, copying the code on the Grade Report.
 */
export type NextMode = 'learn' | 'challenge' | 'jam' | 'sandbox' | 'report';
export interface NextStep {
  mode: NextMode;
  /** The lesson to open (Learn, Challenges). */
  lessonId?: string;
  /** Practice Room: open on Reps. */
  reps?: boolean;
  /** Practice Room: open on Songs. */
  songs?: boolean;
  /** "Lesson 3 Learn", "Reps in the Practice Room"... */
  label: string;
}
export interface StepItem extends NextStep {
  done: boolean;
  /** Short name for the banner's checklist ("L3 Learn"). */
  short: string;
}

export interface Progress {
  learnDone: (lessonId: string) => boolean;
  levelPassed: (levelId: string) => boolean;
  /** A Jam Room / Practice Room performance was saved (its code or link copied, or the .mid downloaded). */
  saved: (mode: 'jam' | 'sandbox') => boolean;
  /** Today's Reps reached the routine's goal. */
  repsDone: boolean;
  /** The song task is done (chords passed, or the piano part played). */
  songDone?: boolean;
  /** The Grade Report code was copied once everything else was done. */
  codeCopied: boolean;
}

/** Every step of the assignment, in order, with what is done. The last one is always the code. */
export function assignmentSteps(a: Assignment, shown: Lesson[], p: Progress): StepItem[] {
  const out: StepItem[] = [];
  for (const l of shown) {
    if (a.learn?.includes(l.id)) out.push({ mode: 'learn', lessonId: l.id, label: `Lesson ${l.number} Learn`, short: `Lesson ${l.number} Learn`, done: p.learnDone(l.id) });
    const mine = l.levels.filter((v) => a.levels.includes(v.id));
    if (mine.length)
      out.push({ mode: 'challenge', lessonId: l.id, label: `Lesson ${l.number} Challenges`, short: `Lesson ${l.number} Challenges`, done: mine.every((v) => p.levelPassed(v.id)) });
  }
  if (a.reps) out.push({ mode: 'sandbox', reps: true, label: 'Reps in the Practice Room', short: 'Reps', done: p.repsDone });
  if (a.song) out.push({ mode: 'sandbox', songs: true, label: 'a song in the Practice Room', short: 'Song', done: !!p.songDone });
  if (a.jam) out.push({ mode: 'jam', label: 'the Jam Room (save your performance)', short: 'Jam Room', done: p.saved('jam') });
  if (!a.reps && !a.song && a.open === 'sandbox') out.push({ mode: 'sandbox', label: 'the Practice Room (save your recording)', short: 'Recording', done: p.saved('sandbox') });
  const rest = out.every((s) => s.done);
  out.push({ mode: 'report', label: 'get your code on the Grade Report', short: 'Get your code', done: rest && p.codeCopied });
  return out;
}

/** Where the student is now (the tab, its lesson, and whether the Practice Room is on Reps). */
export interface Spot {
  mode: string;
  lessonId?: string;
  reps?: boolean;
  songs?: boolean;
}
const at = (s: NextStep, w: Spot) =>
  s.mode === w.mode && (s.lessonId === undefined || s.lessonId === w.lessonId) && (s.mode !== 'sandbox' || (!!s.reps === !!w.reps && !!s.songs === !!w.songs));

/**
 * The next unfinished step, looking forward from where the student is (his call: the end of a lesson's Challenges goes on
 * to the next lesson or to Reps, not back to Learn); unfinished earlier steps come after those. Then the code.
 */
export function nextStep(a: Assignment, shown: Lesson[], p: Progress, from?: Spot): NextStep {
  const all = assignmentSteps(a, shown, p);
  const work = all.slice(0, -1);
  const i = from ? work.findIndex((s) => at(s, from)) : -1;
  const pick = work.slice(Math.max(0, i)).find((s) => !s.done) ?? work.find((s) => !s.done) ?? all[all.length - 1];
  return { mode: pick.mode, lessonId: pick.lessonId, reps: pick.reps, songs: pick.songs, label: pick.label };
}

/** True when the student is already where the step points (no need for a button to it). */
export const isHere = (s: NextStep, mode: string, lessonId: string, repsOn: boolean, songsOn = false) => at(s, { mode, lessonId, reps: repsOn, songs: songsOn });
