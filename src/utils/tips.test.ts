import { describe, expect, it } from 'vitest';
import { choiceTip, findTip, whereIs } from './tips';
import { ALL_LESSONS } from './batch';

describe('wrong-answer tips', () => {
  it('Find It says what was played and where the asked-for note is', () => {
    expect(findTip(64, 'C')).toBe('That is E. C is the white piano key just left of the 2 black keys.');
    expect(findTip(61, 'F#')).toBe('That is C♯/D♭. F♯/G♭ is the 1st black key of the 3.');
  });

  it('every pitch has a place', () => {
    for (let p = 0; p < 12; p++) expect(whereIs(p).length).toBeGreaterThan(10);
  });

  it('Name It describes the wrong pick, never the lit answer', () => {
    const t = choiceTip({ type: 'nameIt', text: 'What is the name of the lit key?' }, 'F');
    expect(t).toContain('Not F.');
    expect(choiceTip({ type: 'nameIt', text: 'Which black key is lit?' }, 'C♯/D♭')).toContain('1st black key of the 2');
  });

  it('chord, numeral, inversion and 7th picks get their own tips', () => {
    expect(choiceTip({ type: 'nameChord', text: 'Which triad is lit?', chord: 'D' }, 'Dm')).toBe('Not Dm: Dm is D F A. Read the lit notes from the bottom up.');
    expect(choiceTip({ type: 'nameChord', text: 'Which numeral is lit (in C)?', chord: 'C' }, 'ii')).toBe('Not ii. In C, ii is Dm: D F A.');
    expect(choiceTip({ type: 'nameChord', text: 'Which inversion is lit?', chord: 'C', }, 'Root position')).toContain('E (the 3rd) = 1st inversion');
    expect(choiceTip({ type: 'nameChord', text: 'Which kind?', chord: 'G7' }, 'Major 7th')).toContain('half step below the octave');
  });

  it("a question's own tip wins", () => {
    expect(choiceTip({ type: 'quiz', text: 'What is ii in G major?', tip: 'In G major: ii = Am.' }, 'A')).toBe('Not quite. In G major: ii = Am.');
  });

  it('every choice in every level gets a real tip (not the plain "Try again")', () => {
    for (const lesson of ALL_LESSONS)
      for (const level of lesson.levels) {
        if (!['nameIt', 'nameChord', 'earCheck', 'quiz'].includes(level.type)) continue;
        for (const p of level.prompts) {
          const choices = p.choices ?? level.choices ?? (level.type === 'nameIt' ? ['A', 'B', 'C', 'D', 'E', 'F', 'G'] : []);
          for (const c of choices) {
            if ((p.answer ?? []).includes(c)) continue;
            const tip = choiceTip({ type: level.type, text: p.text, chord: p.chord, tip: p.tip }, c);
            expect(tip, `${level.id}: ${c}`).not.toBe('Not quite. Try again.');
          }
        }
      }
  });
});
