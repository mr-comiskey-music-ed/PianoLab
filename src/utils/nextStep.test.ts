import { describe, expect, it } from 'vitest';
import { Progress, assignmentSteps, nextStep } from './nextStep';
import { applyAssignment, Assignment } from './assignment';
import { ALL_LESSONS } from './batch';

const a = (x: Partial<Assignment>): Assignment => ({ title: 'T', levels: [], ...x }) as Assignment;
const none: Progress = { learnDone: () => false, levelPassed: () => false, saved: () => false, repsDone: false, codeCopied: false };

describe('assignment steps', () => {
  const L1 = ALL_LESSONS[0];
  const L3 = ALL_LESSONS[2];
  const reps = { drill: { kind: 'scale', prog: '145', shape: 'root', rhythm: 'whole', keySet: 'C', goal: 'l5' } } as Assignment['reps'];
  const jam = { source: 'groove' } as Assignment['jam'];
  const as = a({ learn: [L1.id, L3.id], levels: [L1.levels[0].id, L3.levels[0].id], reps, jam });
  const shown = applyAssignment(ALL_LESSONS, as);

  it('lesson by lesson (Learn, then Challenges), then Reps, then the Jam Room, then the code', () => {
    expect(assignmentSteps(as, shown, none).map((s) => s.short)).toEqual(['Lesson 1 Learn', 'Lesson 1 Challenges', 'Lesson 3 Learn', 'Lesson 3 Challenges', 'Reps', 'Jam Room', 'Get your code']);
  });
  it('walks forward step by step', () => {
    const learned = new Set<string>();
    const passedL = new Set<string>();
    const p = (x: Partial<Progress> = {}): Progress => ({ ...none, learnDone: (id) => learned.has(id), levelPassed: (id) => passedL.has(id), ...x });
    expect(nextStep(as, shown, p())).toMatchObject({ mode: 'learn', lessonId: L1.id });
    learned.add(L1.id);
    expect(nextStep(as, shown, p(), { mode: 'learn', lessonId: L1.id })).toMatchObject({ mode: 'challenge', lessonId: L1.id });
    passedL.add(L1.levels[0].id);
    expect(nextStep(as, shown, p(), { mode: 'challenge', lessonId: L1.id })).toMatchObject({ mode: 'learn', lessonId: L3.id });
    learned.add(L3.id);
    passedL.add(L3.levels[0].id);
    expect(nextStep(as, shown, p(), { mode: 'challenge', lessonId: L3.id })).toMatchObject({ mode: 'sandbox', reps: true });
    expect(nextStep(as, shown, p({ repsDone: true }), { mode: 'sandbox', reps: true })).toMatchObject({ mode: 'jam' });
    expect(nextStep(as, shown, p({ repsDone: true, saved: () => true }), { mode: 'jam' })).toMatchObject({ mode: 'report' });
  });
  it('looks forward first: the end of a lesson\'s Challenges goes on, unfinished Learn comes after', () => {
    const p: Progress = { ...none, levelPassed: () => true };
    expect(nextStep(as, shown, p, { mode: 'challenge', lessonId: L3.id })).toMatchObject({ mode: 'sandbox', reps: true });
    expect(nextStep(as, shown, { ...p, repsDone: true, saved: () => true }, { mode: 'jam' })).toMatchObject({ mode: 'learn', lessonId: L1.id });
  });
  it('the code step is done only once copied after everything else', () => {
    const all: Progress = { learnDone: () => true, levelPassed: () => true, saved: () => true, repsDone: true, codeCopied: true };
    expect(assignmentSteps(as, shown, all).every((s) => s.done)).toBe(true);
    expect(assignmentSteps(as, shown, { ...all, repsDone: false }).at(-1)!.done).toBe(false);
  });
});

describe('song task', () => {
  it('adds a song step in the Practice Room, done when the song is', () => {
    const a = { title: 'Song week', levels: [], song: { what: 'chords' as const } };
    expect(nextStep(a, [], none)).toMatchObject({ mode: 'sandbox', songs: true });
    expect(nextStep(a, [], { ...none, songDone: true })).toMatchObject({ mode: 'report' });
  });
});
