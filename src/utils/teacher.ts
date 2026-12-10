import { Detected, Diatonic, KeyDef, chordPcs, diatonic, parseNumeral, stripVoicing, voicing } from './chords';

/**
 * Teacher Mode helpers (his request, 2026-12-10): the big readout under the piano (interval names for two keys) and the
 * chord strip's second row of common chords from outside the key. Nothing here is saved anywhere.
 */

const INTERVALS = ['Unison', 'Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave'];

/** Two different piano keys held: "Major 3rd" and its size in half steps. Null for anything else. */
export function intervalOf(held: number[]): { name: string; halfSteps: number } | null {
  const keys = Array.from(new Set(held)).sort((a, b) => a - b);
  if (keys.length !== 2) return null;
  const halfSteps = keys[1] - keys[0];
  if (halfSteps <= 12) return { name: INTERVALS[halfSteps], halfSteps };
  const octaves = Math.floor(halfSteps / 12);
  const rest = halfSteps % 12;
  const more = octaves === 1 ? 'an octave' : `${octaves} octaves`;
  return { name: rest === 0 ? `${octaves} octaves` : `${INTERVALS[rest]} + ${more}`, halfSteps };
}

/**
 * The chords from outside the key, each under the key's own chord on the same scale step (his layout): in a major key
 * i, II, III, iv, v, ♭VI, ♭VII (borrowed from the minor key, plus the two "V of" chords II and III). In a minor key: the
 * major I (Picardy), ♭II, IV and V, and the raised vii°; nothing under III and VI.
 */
const MAJOR_ROW = ['i', 'II', 'III', 'iv', 'v', '♭VI', '♭VII'];
const MINOR_ROW = ['I', '♭II', null, 'IV', 'V', null, '#vii°'];

export function outsideChords(k: KeyDef): (Diatonic | null)[] {
  return (k.mode === 'major' ? MAJOR_ROW : MINOR_ROW).map((text) => {
    if (!text) return null;
    const d = parseNumeral(k, text);
    // The minor key's vii° is written plain (the raised 7th is understood), as in class.
    return d && text === '#vii°' ? { ...d, numeral: 'vii°' } : d;
  });
}

/** The strip's chords by slot: 0-6 = the key's own chords, 7-13 = the row under them. */
export function stripEntry(k: KeyDef, slot: number): Diatonic | null {
  return slot < 7 ? (diatonic(k)[slot] ?? null) : (outsideChords(k)[slot - 7] ?? null);
}

/** How a strip slot is played: the key's own chords as before; the row below from the same low I, its root climbing. */
export function stripSlotVoicing(k: KeyDef, slot: number): number[] {
  if (slot < 7) return stripVoicing(k, slot);
  const d = stripEntry(k, slot);
  return d ? voicing(d.chord, 0, 48 + k.tonic + ((d.chord.root - k.tonic + 12) % 12)) : [];
}

/** A Roman numeral for what is held: the detector's own (the key's chords), or one from the row of outside chords (triads only). */
export function teacherNumeral(det: Detected, k: KeyDef): { numeral: string; color?: string } | null {
  if (det.numeral) return { numeral: det.numeral, color: det.color };
  if (!det.triad) return null;
  const d = outsideChords(k).find((o) => o && o.chord.root === det.chord.root && o.chord.quality === det.chord.quality);
  return d ? { numeral: d.numeral, color: d.color } : null;
}

const LETTERS = 'CDEFGAB';
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const ACC: Record<number, string> = { [-2]: '𝄫', [-1]: '♭', 0: '', 1: '♯', 2: '𝄪' };

/**
 * Chords from outside the key, spelled as chords (root, 3rd, 5th on every other letter): in C, ♭VII is B♭ D F and iv is
 * F A♭ C, not A♯ D F or F G♯ C as the key's own sharps/flats would give. Other chords come back as they are.
 */
export function respell(det: Detected, k: KeyDef): { det: Detected; names: Record<number, string> } {
  if (det.numeral || !det.triad) return { det, names: {} };
  const o = outsideChords(k).find((x) => x && x.chord.root === det.chord.root && x.chord.quality === det.chord.quality);
  if (!o) return { det, names: {} };
  const rootName = o.chord.rootName;
  const li = LETTERS.indexOf(rootName[0]);
  const names: Record<number, string> = {};
  chordPcs(o.chord).forEach((p, i) => {
    const letter = (li + 2 * i) % 7;
    const diff = ((((p - LETTER_PC[letter]) % 12) + 18) % 12) - 6;
    names[p] = LETTERS[letter] + (ACC[diff] ?? '');
  });
  const old = det.chord.rootName;
  return {
    det: { ...det, chord: { ...det.chord, rootName }, symbol: rootName + det.symbol.slice(old.length), longName: rootName + det.longName.slice(old.length) },
    names,
  };
}
