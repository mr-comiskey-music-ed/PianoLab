import { describe, expect, it } from 'vitest';
import { detectChord, keyById } from './chords';
import { intervalOf, outsideChords, respell, stripSlotVoicing, teacherNumeral } from './teacher';

describe('Teacher Mode', () => {
  it('names intervals', () => {
    expect(intervalOf([60, 64])).toEqual({ name: 'Major 3rd', halfSteps: 4 });
    expect(intervalOf([67, 60])).toEqual({ name: 'Perfect 5th', halfSteps: 7 });
    expect(intervalOf([60, 72])?.name).toBe('Octave');
    expect(intervalOf([60, 76])?.name).toBe('Major 3rd + an octave');
    expect(intervalOf([60, 64, 67])).toBeNull();
    expect(intervalOf([60, 60])).toBeNull();
  });

  it('lines up the outside chords under their scale steps', () => {
    const c = outsideChords(keyById('C')).map((d) => (d ? `${d.chord.rootName}${d.chord.quality}:${d.numeral}` : null));
    expect(c).toEqual(['Cmin:i', 'Dmaj:II', 'Emaj:III', 'Fmin:iv', 'Gmin:v', 'A♭maj:♭VI', 'B♭maj:♭VII']);
    const am = outsideChords(keyById('Am')).map((d) => (d ? `${d.chord.root}${d.chord.quality}:${d.numeral}` : null));
    expect(am).toEqual(['9maj:I', '10maj:♭II', null, '2maj:IV', '4maj:V', null, '8dim:vii°']);
  });

  it('plays the row below from the low I upward', () => {
    expect(stripSlotVoicing(keyById('C'), 13)).toEqual([58, 62, 65]); // B♭ D F
  });

  it('gives outside chords their numeral', () => {
    const c = keyById('C');
    expect(teacherNumeral(detectChord([58, 62, 65], c)!, c)?.numeral).toBe('♭VII');
    expect(teacherNumeral(detectChord([60, 64, 67], c)!, c)?.numeral).toBe('I');
    expect(teacherNumeral(detectChord([61, 65, 68], c)!, c)).toBeNull(); // D♭: not in the row
  });

  it('spells outside chords as chords', () => {
    const c = keyById('C');
    const bb = respell(detectChord([58, 62, 65], c)!, c);
    expect(bb.det.symbol).toBe('B♭');
    expect(Object.values(bb.names)).toEqual(expect.arrayContaining(['B♭', 'D', 'F']));
    expect(Object.values(respell(detectChord([53, 56, 60], c)!, c).names)).toEqual(expect.arrayContaining(['F', 'A♭', 'C']));
    const f = keyById('F');
    expect(Object.values(respell(detectChord([57, 61, 64], f)!, f).names)).toEqual(expect.arrayContaining(['A', 'C♯', 'E']));
  });
});
