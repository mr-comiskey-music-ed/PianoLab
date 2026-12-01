import type { Lesson } from '../types';
import type { Assignment } from './assignment';

/**
 * Where an assignment sends the student next (his request: "make sure it directs them to the next step for completion").
 * The parts come in this order: each assigned lesson's Learn, then its assigned levels (lesson by lesson), the Jam Room,
 * Reps (or a Practice Room recording), and last, turning in the code on the Grade Report. The first part not finished yet
 * is the next step.
 */
export type NextMode = 'learn' | 'challenge' | 'jam' | 'sandbox' | 'report';
export interface NextStep {
  mode: NextMode;
  /** The lesson to open (Learn, Challenges). */
  lessonId?: string;
  /** Practice Room: open on Reps. */
  reps?: boolean;
  /** "Lesson 3 Learn", "Reps in the Practice Room"... */
  label: string;
}

export interface Progress {
  learnDone: (lessonId: string) => boolean;
  levelPassed: (levelId: string) => boolean;
  /** The Jam Room / a Practice Room recording counts once opened (what they make there goes in a saved performance). */
  visited: (mode: 'jam' | 'sandbox') => boolean;
  /** Today's Reps reached the routine's goal. */
  repsDone: boolean;
}

/** The parts in order: where a "from" sits decides where the search starts. */
const ORDER: Record<NextMode, number> = { learn: 0, challenge: 1, jam: 2, sandbox: 3, report: 4 };

/**
 * `shown` = the lessons as the assignment shows them (applyAssignment: only assigned levels, in lesson order).
 * `from` = where the student is now: the next step is the first unfinished part from there on (his call: the end of the
 * Challenges goes on to Reps, not back to Learn); earlier parts left unfinished come after those, before the code.
 */
export function nextStep(a: Assignment, shown: Lesson[], p: Progress, from?: NextMode): NextStep {
  const todo: NextStep[] = [];
  for (const l of shown) if (a.learn?.includes(l.id) && !p.learnDone(l.id)) todo.push({ mode: 'learn', lessonId: l.id, label: `Lesson ${l.number} Learn` });
  for (const l of shown) if (l.levels.some((v) => a.levels.includes(v.id) && !p.levelPassed(v.id))) todo.push({ mode: 'challenge', lessonId: l.id, label: `Lesson ${l.number} Challenges` });
  if (a.jam && !p.visited('jam')) todo.push({ mode: 'jam', label: 'the Jam Room' });
  if (a.reps && !p.repsDone) todo.push({ mode: 'sandbox', reps: true, label: 'Reps in the Practice Room' });
  if (!a.reps && a.open === 'sandbox' && !p.visited('sandbox')) todo.push({ mode: 'sandbox', label: 'the Practice Room' });
  const start = from ? ORDER[from] : 0;
  return todo.find((t) => ORDER[t.mode] >= start) ?? todo[0] ?? { mode: 'report', label: 'get your code on the Grade Report' };
}

/** True when the student is already where the step points (no need for a button to it). */
export const isHere = (s: NextStep, mode: string, lessonId: string, repsOn: boolean) =>
  s.mode === mode && (s.lessonId === undefined || s.lessonId === lessonId) && (s.mode !== 'sandbox' || !!s.reps === repsOn);
