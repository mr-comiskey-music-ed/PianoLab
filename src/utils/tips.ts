import { BLACK_NAMES, letterOf, pc, pcOf, pretty } from './music';
import { INVERSION_NAMES, keyById, parseChord, parseNumeral, spellChord } from './chords';

/**
 * Tips for wrong answers in Challenges (his round after the design look-through: a red box with a tip, like Learn).
 * A tip says what the student played or picked and how to find it; it never lights or names the lit answer.
 */

/** Where a note sits among the black keys, e.g. "F is the white piano key just left of the 3 black keys." */
export function whereIs(p: number): string {
  switch (((p % 12) + 12) % 12) {
    case 0: return 'C is the white piano key just left of the 2 black keys.';
    case 1: return `${BLACK_NAMES[1]} is the 1st black key of the 2.`;
    case 2: return 'D is the white piano key in the middle of the 2 black keys.';
    case 3: return `${BLACK_NAMES[3]} is the 2nd black key of the 2.`;
    case 4: return 'E is the white piano key just right of the 2 black keys.';
    case 5: return 'F is the white piano key just left of the 3 black keys.';
    case 6: return `${BLACK_NAMES[6]} is the 1st black key of the 3.`;
    case 7: return 'G is the white piano key between the 1st and 2nd of the 3 black keys.';
    case 8: return `${BLACK_NAMES[8]} is the 2nd black key of the 3.`;
    case 9: return 'A is the white piano key between the 2nd and 3rd of the 3 black keys.';
    case 10: return `${BLACK_NAMES[10]} is the 3rd black key of the 3.`;
    default: return 'B is the white piano key just right of the 3 black keys.';
  }
}

/** The name of a played key: "E", or both names for a black key ("F♯/G♭"). */
export const playedName = (midi: number) => BLACK_NAMES[pc(midi)] ?? pretty(letterOf(midi));

/** Find It, wrong key: what was played, then where the asked-for note sits. */
export function findTip(midi: number, want: string): string {
  const w = pcOf(want);
  return `That is ${playedName(midi)}. ${w === null ? 'Try again.' : whereIs(w)}`;
}

/** The 7th chord kinds (Lesson 11's "Which kind of 7th?"). */
const SEVENTH_KIND: Record<string, string> = {
  'Major 7th': 'A major 7th is a major chord plus the note a half step below the octave.',
  'Minor 7th': 'A minor 7th is a minor chord plus the note a whole step below the octave.',
  'Dominant 7th': 'A dominant 7th is a major chord plus the note a whole step below the octave.',
};

export interface ChoiceQuestion {
  /** The level's type: nameIt, nameChord, earCheck, quiz. */
  type: string;
  text: string;
  chord?: string;
  tip?: string;
}

/**
 * A wrong choice button: why that pick is wrong and what to check. The question's own `tip` wins. The lit answer is
 * never named (only the pick is described).
 */
export function choiceTip(q: ChoiceQuestion, pick: string): string {
  if (q.tip) return `Not quite. ${q.tip}`;
  const shown = pretty(pick);
  // Name the lit key: a letter (Lesson 1) or a black key's two names (Lesson 4).
  if (q.type === 'nameIt') {
    const p = pcOf(pick.split('/')[0].replace('♯', '#').replace('♭', 'b'));
    return p === null ? 'Not quite. Try again.' : `Not ${shown}. ${whereIs(p)} Look at the black keys next to the lit one.`;
  }
  if (q.type === 'earCheck') return 'Listen again: major sounds bright, minor sounds darker.';
  if (q.type === 'nameChord') {
    if (SEVENTH_KIND[pick]) return `Not a ${pick.toLowerCase()}. ${SEVENTH_KIND[pick]}`;
    const inv = (INVERSION_NAMES as readonly string[]).indexOf(pick);
    const lit = parseChord(q.chord ?? '');
    if (inv >= 0 && lit) {
      const [root, third, fifth] = spellChord(lit);
      return `Not ${pick.toLowerCase()}. Look at the lowest lit note: ${root} (the root) = root position, ${third} (the 3rd) = 1st inversion, ${fifth} (the 5th) = 2nd inversion.`;
    }
    // A numeral (Lesson 3: "Which numeral is lit (in C)?").
    const key = q.text.match(/\(in ([A-G][#b♯♭]?)\)/);
    const num = parseNumeral(keyById(key ? key[1].replace('♯', '#').replace('♭', 'b') : 'C'), pick);
    if (num && !parseChord(pick)) return `Not ${pick}. In ${key ? pretty(key[1]) : 'C'}, ${pick} is ${pretty(num.chord.rootName)}${num.chord.quality === 'min' ? 'm' : ''}: ${spellChord(num.chord).join(' ')}.`;
    const c = parseChord(pick);
    if (c) return `Not ${shown}: ${shown} is ${spellChord(c).join(' ')}. Read the lit notes from the bottom up.`;
  }
  return 'Not quite. Try again.';
}

