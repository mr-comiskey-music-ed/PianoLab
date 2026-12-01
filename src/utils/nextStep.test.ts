import { describe, expect, it } from 'vitest';
import { nextStep } from './nextStep';
import { applyAssignment, Assignment } from './assignment';
import { ALL_LESSONS } from './batch';

const a = (x: Partial<Assignment>): Assignment => ({ title: 'T', levels: [], ...x }) as Assignment;
const none = { learnDone: () => false, levelPassed: () => false, visited: () => false, repsDone: false };

describe('assignment next step', () => {
  const L1 = ALL_LESSONS[0];
  const L3 = ALL_LESSONS[2];
  const reps = { drill: { kind: 'scale', prog: '145', shape: 'root', rhythm: 'whole', keySet: 'C', goal: 'l5' } } as Assignment['reps'];
  it('Learn, then levels, then Reps, then the code', () => {
    const as = a({ learn: [L1.id, L3.id], levels: [L3.levels[0].id], reps });
    const shown = applyAssignment(ALL_LESSONS, as);
    expect(nextStep(as, shown, none)).toMatchObject({ mode: 'learn', lessonId: L1.id });
    const learned = { ...none, learnDone: () => true };
    expect(nextStep(as, shown, learned)).toMatchObject({ mode: 'challenge', lessonId: L3.id });
    const passedAll = { ...learned, levelPassed: () => true };
    expect(nextStep(as, shown, passedAll)).toMatchObject({ mode: 'sandbox', reps: true });
    expect(nextStep(as, shown, { ...passedAll, repsDone: true })).toMatchObject({ mode: 'report' });
  });
  it('Learn + Reps: the end of Learn sends them to Reps', () => {
    const as = a({ learn: [L3.id], reps });
    expect(nextStep(as, applyAssignment(ALL_LESSONS, as), { ...none, learnDone: () => true })).toMatchObject({ mode: 'sandbox', reps: true, label: 'Reps in the Practice Room' });
  });
  it('looks forward from where the student is: the end of the Challenges goes to Reps, then back to unfinished Learn', () => {
    const as = a({ learn: [L3.id], levels: [L3.levels[0].id], reps });
    const shown = applyAssignment(ALL_LESSONS, as);
    const passedAll = { ...none, levelPassed: () => true };
    expect(nextStep(as, shown, passedAll, 'challenge')).toMatchObject({ mode: 'sandbox', reps: true });
    expect(nextStep(as, shown, { ...passedAll, repsDone: true }, 'sandbox')).toMatchObject({ mode: 'learn', lessonId: L3.id });
    expect(nextStep(as, shown, passedAll, 'learn')).toMatchObject({ mode: 'learn' });
  });
  it('a Jam Room assignment counts once visited', () => {
    const as = a({ jam: { source: 'groove' } as Assignment['jam'] });
    expect(nextStep(as, applyAssignment(ALL_LESSONS, as), none).mode).toBe('jam');
    expect(nextStep(as, applyAssignment(ALL_LESSONS, as), { ...none, visited: () => true }).mode).toBe('report');
  });
});
