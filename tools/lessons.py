import json, sys
p = 'src/data/lessons.json'
d = json.load(open(p))
d['lessons'] = [l for l in d['lessons'] if l['id'] == 'lesson-1']
L1 = d['lessons'][0]
# Wording rule: "piano key" wherever "key" could mean a musical key (design look-through). Lesson 1's levels live in
# the JSON itself, so the fix is made here each run (it changes nothing the second time).
for _lv in L1['levels']:
    if _lv.get('blurb', '').startswith('A key lights up'):
        _lv['blurb'] = 'A piano key' + _lv['blurb'][len('A key'):]
    for _p in _lv.get('prompts', []):
        if _p.get('text') == 'What is the name of the lit key?':
            _p['text'] = 'What is the name of the lit piano key?'
L1['practice'] = 'Play anything you like. Notice the pattern of 2 and 3 black keys. Try to find every C, then every F, without looking at the labels.'

def step(id, section, title, say, **kw):
    s = {'id': id, 'section': section, 'title': title, 'say': say, 'need': kw.pop('need', 0 if kw.get('show') else 1)}
    s.update(kw)
    return s

def level(id, title, blurb, type, labels, prompts, **kw):
    l = {'id': id, 'title': title, 'blurb': blurb, 'type': type, 'octave': 'any', 'pass': 80, 'labels': labels, 'prompts': prompts}
    l.update(kw)
    return l

def build(chords, inv=None, text=None):
    out = []
    for c in chords:
        name = c.replace('#', '♯').replace('b', '♭') if len(c) > 1 and c[1] in '#b' else c
        pr = {'text': (text or 'Play {}.').format(name), 'chord': c}
        if inv is not None:
            pr['inv'] = inv
        out.append(pr)
    return out

CMAJ = ['C', 'Dm', 'Em', 'F', 'G', 'Am']
LONG = {'C': 'C major', 'Dm': 'D minor', 'Em': 'E minor', 'F': 'F major', 'G': 'G major', 'Am': 'A minor'}

# ---------------- Lesson 2 ----------------
def build_hint(root, name):
    an = 'an' if root[0] in 'AEF' else 'a'
    return f'Find {an} {root} and build the triad up from there: skip a white key, play the next one, skip one, play one.'

L2 = {
  'id': 'lesson-2', 'number': 2, 'title': 'White-key triads', 'key': 'C',
  'practice': 'Build triads on different white keys: play one, skip one, play one, skip one, play one. Watch the chord name and numeral change.',
  'learn': [
    step('l2-thirds', 'Stacking thirds', 'Skip a key, play a key', 'Play a white key, skip the next one, and play the one after it. That jump is called a third. Stack two thirds (play, skip, play, skip, play) and you get a triad: a chord made of 3 notes. The bottom note is the root, the middle note is the 3rd, and the top note is the 5th. A triad is named after its root.', demo=['C3', 'E3', 'G3', 'C3+E3+G3'], tags={'C3': 'Root', 'E3': '3rd', 'G3': '5th'}, show=True, labels='all'),
    step('l2-try-any', 'Stacking thirds', 'Build your own triads', 'Pick any white key as the root. Play it, skip one, play one (the 3rd), skip one, play one (the 5th), all at the same time.', tryText='Build 4 triads on white keys, each starting on a different key.', tryTriad=True, need=4, hint='Root, skip a white key, 3rd, skip a white key, 5th. Hold all three down together.'),
    step('l2-key', 'Chords in a key', 'Chords in a key', 'Build a triad on every white key from C up to B and you get the chords in the key of C major: C, Dm, Em, F, G, Am and B°. The "m" means minor, a darker sound. B° (diminished) is the odd one out; it comes back later.', demo=['C3+E3+G3', 'D3+F3+A3', 'E3+G3+B3', 'F3+A3+C4', 'G3+B3+D4', 'A3+C4+E4', 'B3+D4+F4', 'C4+E4+G4'], strip=['C'], show=True, labels='all'),
    step('l2-try-f', 'Chords in a key', 'Now F', 'F is the root. Its 3rd is A and its 5th is C.', tryText='Play an F triad.', tryChord=['F'], hint=build_hint('F', 'F')),
    step('l2-try-g', 'Chords in a key', 'Now G', 'G is the root. Its 3rd is B and its 5th is D.', tryText='Play a G triad.', tryChord=['G'], hint=build_hint('G', 'G')),
    step('l2-try-dm', 'Chords in a key', 'A minor triad', 'D is the root of D minor (Dm). Its 3rd is F and its 5th is A.', tryText='Play D minor (Dm).', tryChord=['Dm'], hint=build_hint('D', 'Dm')),
    step('l2-aminor', 'Chords in A minor', 'Same keys, new home', 'A minor uses the same white keys as C major, but A is home. Its chords are Am, B°, C, Dm, Em, F and G.', demo=['A3+C4+E4', 'D3+F3+A3', 'E3+G3+B3', 'A3+C4+E4'], strip=['Am'], show=True, labels='all'),
    step('l2-try-am', 'Chords in A minor', 'Home in A minor', 'A is the root of A minor (Am). Its 3rd is C and its 5th is E.', tryText='Play A minor (Am).', tryChord=['Am'], hint=build_hint('A', 'Am')),
    step('l2-try-em', 'Chords in A minor', 'One more', 'E is the root of E minor (Em). Its 3rd is G and its 5th is B.', tryText='Play E minor (Em).', tryChord=['Em'], hint=build_hint('E', 'Em')),
  ],
  'levels': [
    level('l2-name-cfg', 'Name C, F and G', 'A triad lights up. Is it C, F or G?', 'nameChord', 'off', [{'text': 'Which triad is lit?', 'chord': c, 'answer': [c]} for c in ['C', 'F', 'G', 'C', 'G', 'F', 'G', 'C']], choices=['C', 'F', 'G']),
    level('l2-build-cfg', 'Build C, F and G', 'Play the triad. Any octave, any order of notes.', 'buildIt', 'all', build(['C', 'F', 'G', 'C', 'G', 'F', 'C', 'G'])),
    level('l2-name', 'Name all white-key triads', 'A triad lights up. Which one is it?', 'nameChord', 'off', [{'text': 'Which triad is lit?', 'chord': c, 'answer': [c]} for c in CMAJ + ['C', 'F', 'G', 'Am']], choices=CMAJ),
    level('l2-build-all', 'Build all white-key triads', 'Play the triad. Any octave, any order of notes.', 'buildIt', 'c', build(CMAJ * 2)),
  ],
}

# ---------------- Lesson 3 ----------------
NUM = {'I': 'C', 'ii': 'Dm', 'iii': 'Em', 'IV': 'F', 'V': 'G', 'vi': 'Am', 'vii°': 'Bdim'}
MINOR_NUM = {'i': 'Am', 'iv': 'Dm', 'v': 'Em', 'VI': 'F', 'VII': 'G', 'III': 'C'}
KEY_CHORDS = {'C': ['C', 'Dm', 'Em', 'F', 'G', 'Am'], 'G': ['G', 'Am', 'Bm', 'C', 'D', 'Em'], 'F': ['F', 'Gm', 'Am', 'B♭', 'C', 'Dm'], 'D': ['D', 'Em', 'F♯m', 'G', 'A', 'Bm']}
NUMS = ['I', 'ii', 'iii', 'IV', 'V', 'vi']
def key_tip(k):
    return f'In {k} major: ' + ', '.join(f'{n} = {c}' for n, c in zip(NUMS, KEY_CHORDS[k])) + '.'
def flip(c):
    return c[:-1] if c.endswith('m') else c + 'm'
def chord_choices(k, i):
    ans = KEY_CHORDS[k][i]
    pool = [ans, flip(ans), KEY_CHORDS['C'][i] if k != 'C' else KEY_CHORDS['G'][i], KEY_CHORDS[k][(i + 1) % 6], KEY_CHORDS[k][(i + 3) % 6]]
    out = []
    for c in pool:
        if c not in out: out.append(c)
    return sorted(out[:4], key=lambda c: ('ABCDEFG'.index(c[0]), c))
KEY_QS = [('G', 1), ('F', 3), ('D', 4), ('C', 5), ('G', 4), ('F', 1), ('D', 5), ('G', 2), ('C', 3), ('D', 1), ('F', 5), ('G', 3)]
NUM_QS = [('G', 5), ('F', 3), ('D', 1), ('C', 2), ('G', 3), ('F', 4), ('D', 5), ('G', 1), ('C', 4), ('F', 5), ('D', 2), ('G', 4)]
L3 = {
  'id': 'lesson-3', 'number': 3, 'title': 'Roman numerals', 'key': 'C', 'numerals': True,
  'practice': 'Play the chords of C major and watch their Roman numerals. Try a loop like I – IV – V – I, or I – V – vi – IV.',
  'learn': [
    step('l3-numerals', 'Roman numerals', 'Chords get numbers', 'Each triad in a key gets a Roman numeral for the scale note it is built on. Capital numerals (I, IV, V) are major. Lower-case numerals (ii, iii, vi) are minor. In C major: I = C, ii = Dm, iii = Em, IV = F, V = G, vi = Am, vii° = B°.', demo=['C3+E3+G3', 'D3+F3+A3', 'E3+G3+B3', 'F3+A3+C4', 'G3+B3+D4', 'A3+C4+E4', 'B3+D4+F4'], strip=['C'], show=True, labels='all'),
    step('l3-try-iv', 'Roman numerals', 'Play the IV', 'IV is built on the 4th note of the scale: count C, D, E, F.', tryText='Play the IV chord in C.', tryChord=['F'], hint='Count up four from C: C (I), D (ii), E (iii), F (IV). Find an F and build the triad up from there.'),
    step('l3-try-vi', 'Roman numerals', 'Play the vi', 'vi is built on the 6th note of the scale, and it is minor.', tryText='Play the vi chord in C.', tryChord=['Am'], hint='The 6th note of C major is A. Find an A and build the triad up from there.'),
    step('l3-loop', 'Progressions', 'Numerals tell a story', 'Songs move from chord to chord. That pattern is called a progression. I – V – vi – IV is one of the most-used progressions in pop music. Listen to it in C major.', demo=['C3+E3+G3', 'G3+B3+D4', 'A3+C4+E4', 'F3+A3+C4', 'C3+E3+G3'], demoSlow=2, strip=['C'], show=True, labels='all'),
    step('l3-loop-g', 'Progressions', 'Same numerals, new key', 'Now the same I – V – vi – IV in G major: G, D, Em, C. The chords are different, but the pattern is the same. In both keys, I is home: the progression keeps coming back to it.', demo=['C3+E3+G3', 'G3+B3+D4', 'A3+C4+E4', 'F3+A3+C4', '_*4.5', 'G3+B3+D4', 'D4+F#4+A4', 'E3+G3+B3', 'C4+E4+G4'], demoKeys=['C', 'C', 'C', 'C', 'G', 'G', 'G', 'G', 'G'], demoSlow=2, strip=['C', 'G'], show=True, labels='all'),
    step('l3-try-prog', 'Progressions', 'Play the progression', 'Play each chord, let go, then play the next.', tryText='Play I – V – vi – IV in C, one chord after another.', tryProgression=['C', 'G', 'Am', 'F'], tryKey='C', reveal=True, hint='In C: I = C, V = G, vi = Am, IV = F.'),
    step('l3-try-prog2', 'Progressions', 'Another favorite', 'I – vi – IV – V is the sound of 1950s doo-wop and lots of songs since.', tryText='Play I – vi – IV – V in C, one chord after another.', tryProgression=['C', 'Am', 'F', 'G'], tryKey='C', reveal=True, hint='In C: I = C, vi = Am, IV = F, V = G.'),
    step('l3-minor', 'Minor keys', 'Numerals in A minor', 'In a minor key the numerals count from the minor home chord. In A minor: i = Am, ii° = B°, III = C, iv = Dm, v = Em, VI = F, VII = G. Same white keys as C major, but now Am is home.', demo=['A2+C3+E3', 'B2+D3+F3', 'C3+E3+G3', 'D3+F3+A3', 'E3+G3+B3', 'F3+A3+C4', 'G3+B3+D4', 'A3+C4+E4'], demoFixed=True, strip=['Am'], show=True, labels='all'),
    step('l3-try-minor-prog', 'Minor keys', 'A minor progression', 'i – VI – III – VII is a favorite in minor keys: dark, then lifting.', tryText='Play i – VI – III – VII in A minor, one chord after another.', tryProgression=['Am', 'F', 'C', 'G'], tryKey='Am', reveal=True, hint='In A minor: i = Am, VI = F, III = C, VII = G.'),
  ],
  'levels': [
    level('l3-play-numeral', 'Play the numeral', 'Play the chord for each numeral in C major.', 'buildIt', 'c', [{'text': f'Play the {n} chord in C.', 'chord': NUM[n]} for n in ['I', 'IV', 'V', 'vi', 'ii', 'iii', 'V', 'IV', 'I', 'vi']]),
    level('l3-name-numeral', 'Name the numeral', 'A chord in C lights up. Which numeral is it?', 'nameChord', 'c', [{'text': 'Which numeral is lit (in C)?', 'chord': NUM[n], 'answer': [n]} for n in ['I', 'IV', 'V', 'vi', 'ii', 'iii', 'V', 'IV', 'vi', 'I']], choices=['I', 'ii', 'iii', 'IV', 'V', 'vi']),
    level('l3-play-minor', 'Numerals in A minor', 'Play the chord for each numeral in A minor.', 'buildIt', 'c', [{'text': f'Play the {n} chord in A minor.', 'chord': MINOR_NUM[n]} for n in ['i', 'iv', 'v', 'VI', 'VII', 'III', 'i', 'iv', 'VI', 'v']]),
    level('l3-key-chord', 'Chords in other keys', 'A numeral and a key: which chord is it? Count up the scale from the key\'s name. Stuck? The chord chart has every answer, but each question you open it on takes 2% off your score for this level.', 'quiz', 'c', [{'text': f'What is {NUMS[i]} in {k} major?', 'answer': [KEY_CHORDS[k][i]], 'choices': chord_choices(k, i), 'tip': key_tip(k)} for k, i in KEY_QS], count=10, chart=True),
    level('l3-key-numeral', 'Numerals, other keys', 'A chord and a key: which numeral is it? Count up the scale from the key\'s name. Stuck? The chord chart has every answer, but each question you open it on takes 2% off your score for this level.', 'quiz', 'c', [{'text': f'What is {KEY_CHORDS[k][i]} in {k} major?', 'answer': [NUMS[i]], 'tip': key_tip(k)} for k, i in NUM_QS], choices=NUMS, count=10, chart=True),
  ],
}

# ---------------- Lesson 4 ----------------
def fx(x):
    return x.replace('#', '♯').replace('b', '♭') if len(x) > 1 else x
BL = ['C#', 'D#', 'F#', 'G#', 'A#']
FL = {'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb'}
BLACK_CHOICES = ['C♯/D♭', 'D♯/E♭', 'F♯/G♭', 'G♯/A♭', 'A♯/B♭']
BC = dict(zip(BL, BLACK_CHOICES))
L4 = {
  'id': 'lesson-4', 'number': 4, 'title': 'Black keys and half steps', 'key': 'C', 'numerals': True, 'blackKeys': True,
  'practice': 'Find every black piano key and say both of its names. Then walk up the keyboard in half steps, black and white.',
  'learn': [
    step('l4-names', 'Black-key names', 'Two names for one piano key', 'Black piano keys are named after the white piano keys on either side of them: the one to the left or the one to the right, depending on the music. Sharp (♯) means one piano key higher. Flat (♭) means one piano key lower. The black piano key between C and D is C♯, and it is also D♭. Same piano key, two names.', demo=['C4', 'C#4', 'D4', 'Db4'], show=True, labels='all'),
    step('l4-try-fs', 'Black-key names', 'Find F♯', 'F♯ is one piano key above F: the first black key of the group of 3.', tryText='Play an F♯ (also called G♭).', tryAnswer=['F#'], need=2, hint='Find F, then play the black piano key just to its right.'),
    step('l4-try-bb', 'Black-key names', 'Find B♭', 'B♭ is one piano key below B: the last black key of the group of 3.', tryText='Play a B♭ (also called A♯).', tryAnswer=['A#'], need=2, hint='Find B, then play the black piano key just to its left.'),
    step('l4-half', 'Half steps', 'The smallest step', 'A half step is a move to the very next piano key, up or down, black or white, with no skipping. E to F and B to C are half steps too: there is no black key between them.', demo=['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4'], show=True, labels='all'),
    step('l4-try-up', 'Half steps', 'A half step up', 'Up means to the right.', tryText='Play the piano key a half step up from E.', tryAnswer=['F'], need=2, hint='There is no black key right of E, so the next piano key up is F.'),
    step('l4-try-down', 'Half steps', 'A half step down', 'Down means to the left.', tryText='Play the piano key a half step down from D.', tryAnswer=['C#'], need=2, hint='The very next piano key left of D is the black key C♯ (D♭).'),
  ],
  'levels': [
    level('l4-half-steps', 'Half steps', 'A piano key lights up. Play the piano key a half step away.', 'halfStep', 'c', [{'text': f'Play the piano key a half step {"UP" if s > 0 else "DOWN"} from the lit key.', 'show': x, 'step': s} for x, s in [('E', 1), ('C', -1), ('F', 1), ('B', 1), ('F', -1), ('G', 1), ('D', -1), ('A', 1), ('C', 1), ('E', -1), ('B', -1), ('G', -1)]]),
    level('l4-find-black', 'Find the black keys', 'Play the piano key you are asked for. Any octave counts.', 'findIt', 'c', [{'text': f'Play {"an" if x[0] in "AEF" else "a"} {fx(x)}.', 'answer': [x if '#' in x else {v: k for k, v in FL.items()}[x]]} for x in ['F#', 'Bb', 'C#', 'Eb', 'G#', 'Db', 'A#', 'Gb', 'D#', 'Ab']]),
    level('l4-name-black', 'Name the black key', 'A black piano key lights up. Pick its names.', 'nameIt', 'off', [{'text': 'Which black key is lit?', 'show': x, 'answer': [BC[x]]} for x in ['F#', 'C#', 'A#', 'D#', 'G#', 'C#', 'F#', 'A#', 'G#', 'D#']], choices=BLACK_CHOICES),
  ],
}

# ---------------- Lesson 5 ----------------
import random as _r
_rng = _r.Random(5)
def sym(c):  # "F#m" -> "F♯m" (shorthand chord names, as taught in Lesson 5)
    return c.replace('#', '♯').replace('b', '♭') if len(c) > 1 and c[1] in '#b' else c
RTF = {'C4': 'Root', 'E4': '3rd', 'G4': '5th'}
POOL = ['C', 'Cm', 'D', 'Dm', 'E', 'Em', 'F', 'Fm', 'G', 'Gm', 'A', 'Am', 'Bb', 'Bbm', 'Eb', 'Ebm', 'F#', 'F#m', 'Ab', 'Abm', 'C#m', 'B', 'Bm']
PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def pc_of(c):
    return (PC[c[0]] + (1 if c[1:2] == '#' else -1 if c[1:2] == 'b' else 0)) % 12
def a_to_g(c):  # A, B♭, B, C, C♯ ... G♯, majors before minors on the same root
    return ((pc_of(c) - 9) % 12, c.endswith('m'))
MAJ_POOL = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb']
MIN_POOL = ['Cm', 'Dm', 'Em', 'Fm', 'Gm', 'Am', 'Bm', 'F#m']
def choices_for(ans, pool, n=4, opposite=False):
    """n answer buttons in A-G order: the answer, (for the mixed level) the same root in the other quality, and others."""
    picks = [ans]
    if opposite:
        picks.append(ans[:-1] if ans.endswith('m') else ans + 'm')
    rest = [c for c in pool if c not in picks]
    picks += _rng.sample(rest, n - len(picks))
    return [sym(c) for c in sorted(picks, key=a_to_g)]
def name_level(id, title, blurb, chords, pool, opposite=False):
    return level(id, title, blurb, 'nameChord', 'off', [{'text': 'Which chord is this?', 'chord': c, 'answer': [sym(c)], 'choices': choices_for(c, pool, 4, opposite)} for c in chords], playChord=True)
L5 = {
  'id': 'lesson-5', 'number': 5, 'title': 'Major and minor chords anywhere', 'key': 'C', 'numerals': True, 'blackKeys': True,
  'practice': 'Pick any piano key as a root. Count up 4 half steps, then 3 more: major. Count 3, then 4: minor. Listen to the difference.',
  'learn': [
    step('l5-maj3', 'Major and minor 3rds', 'Major 3rd = 4 half steps', "A 3rd is the distance from a chord's root up to its 3rd. Count it in half steps: every piano key, black and white. A major 3rd is 4 half steps. From C: C♯, D, D♯, E. So C up to E is a major 3rd.", demo=['C4', 'C#4', 'D4', 'D#4', 'E4*2', 'C4+E4*2'], tags={'C4': 'Root', 'E4': '3rd'}, show=True, labels='all'),
    step('l5-try-maj3', 'Major and minor 3rds', 'Play major 3rds', 'Pick any piano key. Count up 4 half steps and play both keys together.', tryText='Play a major 3rd (4 half steps) on two different piano keys.', tryInterval=4, need=2, hint='Count 4 half steps up from your bottom note, black keys included.'),
    step('l5-min3', 'Major and minor 3rds', 'Minor 3rd = 3 half steps', 'A minor 3rd is one half step smaller: 3 half steps. From C: C♯, D, E♭. So C up to E♭ is a minor 3rd.', demo=['C4', 'C#4', 'D4', 'Eb4*2', 'C4+Eb4*2'], tags={'C4': 'Root', 'Eb4': '3rd'}, show=True, labels='all'),
    step('l5-try-min3', 'Major and minor 3rds', 'Play minor 3rds', 'Pick any piano key. Count up 3 half steps and play both keys together.', tryText='Play a minor 3rd (3 half steps) on two different piano keys.', tryInterval=3, need=2, hint='Count 3 half steps up from your bottom note, black keys included.'),
    step('l5-names', 'Chord names', 'D and Dm', 'When we name a chord, we shorten it. A major chord is written with just its root letter: D major is "D". A minor chord adds a small "m": D minor is "Dm". So "C" means C major, and "Am" means A minor.', demo=['D4+F#4+A4*2', '_', 'D4+F4+A4*2'], show=True, labels='all'),
    step('l5-hear', 'Hearing it', 'Bright and dark', 'Major chords sound bright. Minor chords sound darker. Listen: D, then Dm. Then A, then Am.', demo=['D4+F#4+A4*2.5', 'D4+F4+A4*2.5', '_*2', 'A3+C#4+E4*2.5', 'A3+C4+E4*2.5'], show=True, labels='all'),
    step('l5-count', 'Building chords', 'Major = 4 + 3', 'Stack the two 3rds to build a chord. Major: a major 3rd on the bottom (4 half steps), then a minor 3rd on top (3 more). C major: C, up 4 to E, up 3 to G.', demo=['C4', 'C#4', 'D4', 'D#4', 'E4*2', 'F4', 'F#4', 'G4*2', 'C4+E4+G4*2'], tags=RTF, show=True, labels='all'),
    step('l5-minor', 'Building chords', 'Minor = 3 + 4', 'Minor flips it: a minor 3rd on the bottom (3 half steps), then a major 3rd on top (4 more). C minor: C, up 3 to E♭, up 4 to G. Only the middle note moves.', demo=['C4', 'C#4', 'D4', 'Eb4*2', 'E4', 'F4', 'F#4', 'G4*2', 'C4+Eb4+G4*2'], tags={'C4': 'Root', 'Eb4': '3rd', 'G4': '5th'}, show=True, labels='all'),
    step('l5-try-d', 'Build anywhere', 'D', 'Count from D: up 4 to F♯, up 3 to A.', tryText='Play D (D, F♯, A).', tryChord=['D'], hint='D, up 4 half steps is F♯ (a black key), up 3 more is A.'),
    step('l5-try-cm', 'Build anywhere', 'Cm', 'Count from C: up 3 to E♭, up 4 to G.', tryText='Play Cm.', tryChord=['Cm'], hint='C, up 3 half steps is E♭, up 4 more is G.'),
    step('l5-try-a', 'More chords', 'A', 'Count from A: up 4, then up 3.', tryText='Play A.', tryChord=['A'], hint='A, up 4 is C♯, up 3 more is E.'),
    step('l5-try-fm', 'More chords', 'Fm', 'Count from F: up 3, then up 4.', tryText='Play Fm.', tryChord=['Fm'], hint='F, up 3 is A♭, up 4 more is C.'),
  ],
  'levels': [
    level('l5-thirds', 'Major and minor 3rds', 'A piano key lights up. Play the piano key a major or minor 3rd above it.', 'halfStep', 'c', [{'text': f'Play a {q} 3rd ({n} half steps) UP from the lit key.', 'show': x, 'step': n} for x, q, n in [('C', 'major', 4), ('D', 'minor', 3), ('F', 'major', 4), ('E', 'minor', 3), ('G', 'major', 4), ('A', 'minor', 3), ('D', 'major', 4), ('B', 'minor', 3), ('A', 'major', 4), ('C', 'minor', 3)]]),
    level('l5-ear', 'Major or minor?', 'Listen to the chord. Is it major or minor?', 'earCheck', 'off', [{'text': 'Major or minor?', 'chord': c, 'answer': ['Major' if 'm' not in c else 'Minor']} for c in ['C', 'Dm', 'E', 'Fm', 'G', 'Am', 'Bb', 'C#m', 'D', 'Em', 'F', 'Gm']], choices=['Major', 'Minor']),
    name_level('l5-name-major', 'Name major chords', 'A major chord plays and lights up. Which one is it?', ['D', 'A', 'E', 'Bb', 'F', 'G', 'Eb', 'C'], MAJ_POOL),
    level('l5-build-major', 'Build major chords', 'Play the major chord. Count 4 + 3 half steps.', 'buildIt', 'all', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['D', 'A', 'E', 'Bb', 'Eb', 'G', 'Ab', 'F#', 'Db', 'B']]),
    name_level('l5-name-minor', 'Name minor chords', 'A minor chord plays and lights up. Which one is it?', ['Am', 'Dm', 'Em', 'Gm', 'Cm', 'Bm', 'Fm', 'F#m'], MIN_POOL),
    level('l5-build-minor', 'Build minor chords', 'Play the minor chord. Count 3 + 4 half steps.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['Cm', 'Fm', 'Gm', 'Bm', 'F#m', 'C#m', 'Ebm', 'Dm', 'Bbm', 'G#m']]),
    name_level('l5-name-heard', 'Name major and minor chords', 'A chord plays and lights up. Which one is it? Listen for major or minor.', ['D', 'Em', 'Bb', 'F#m', 'A', 'Cm', 'Eb', 'Gm', 'E', 'Bm'], MAJ_POOL + MIN_POOL, opposite=True),
    level('l5-build-mixed', 'Play major and minor chords', 'Play each chord. A letter on its own is major; a letter with "m" is minor.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['E', 'Em', 'Bb', 'Gm', 'Ab', 'Fm', 'D', 'Bm', 'Eb', 'C#m', 'A', 'F#m']]),
  ],
}
for lv in (L2['levels'][1], L2['levels'][3]):
    for pr in lv['prompts']:
        pr['text'] = f"Play {LONG[pr['chord']]}."

# ---------------- Lesson 6 ----------------
INV = ['root position', '1st inversion', '2nd inversion']
# The note on the bottom of each inversion (root, 3rd, 5th).
BOTTOM = {'C': 'CEG', 'Dm': 'DFA', 'Em': 'EGB', 'F': 'FAC', 'G': 'GBD', 'Am': 'ACE'}
L6 = {
  'id': 'lesson-6', 'number': 6, 'title': 'Inversions', 'key': 'C', 'numerals': True, 'blackKeys': True,
  'practice': 'Play a chord, then move its bottom note up an octave: same chord, new inversion. Then try moving between chords with as little motion as you can.',
  'learn': [
    step('l6-what', 'Inversions', 'Same chord, new bottom', 'An inversion is the same chord with a different note on the bottom. Root position: the root is lowest (C E G). 1st inversion: the 3rd is lowest (E G C). 2nd inversion: the 5th is lowest (G C E).', demo=['C3+E3+G3*1.5', 'E3+G3+C4*1.5', 'G3+C4+E4*1.5'], tags={'C3': 'Root', 'E3': '3rd', 'G3': '5th', 'C4': 'Root', 'E4': '3rd'}, show=True, labels='all'),
    # His request (after trying it): fewer, bigger steps. Guided falling chords (`guide`): the blocks stop before each
    # chord with a tip and the Now / Next shapes, then go on once it's played. Replaces the one-chord tries and the
    # smooth-moves demo (ids l6-try-c1, l6-try-f2, l6-try-g1, l6-moves dropped; step ids aren't in codes).
    step('l6-flip-c', 'Flip it', 'Flip C', 'To flip a chord, move its bottom note to the top.\nSame three notes, new note on the bottom.\nThe blocks stop before each chord: read the tip, then play it.', tryText='Flip C major all the way around.', guide=[
        {'chord': 'C', 'inv': 0, 'notes': 'C3+E3+G3', 'tip': 'Start in root position: C, E, G. The root (C) is on the bottom.'},
        {'chord': 'C', 'inv': 1, 'notes': 'E3+G3+C4', 'tip': 'Flip it: move the bottom note (C) up to the top. E, G, C. Still C major, but now the 3rd is on the bottom.'},
        {'chord': 'C', 'inv': 2, 'notes': 'G3+C4+E4', 'tip': 'Flip again: move E up to the top. G, C, E. Now the 5th is on the bottom.'},
        {'chord': 'C', 'inv': 0, 'notes': 'C4+E4+G4', 'tip': 'One more flip: move G up to the top. C, E, G: root position again, one octave higher.'},
    ], guideTags=True, labels='c'),
    step('l6-flip-f', 'Flip it', 'Flip F', 'Same moves with F major (F, A, C).\nWatch where the root goes each time.', tryText='Flip F major all the way around.', guide=[
        {'chord': 'F', 'inv': 0, 'notes': 'F3+A3+C4', 'tip': 'Root position: F, A, C. F is on the bottom.'},
        {'chord': 'F', 'inv': 1, 'notes': 'A3+C4+F4', 'tip': 'Move the bottom note (F) up to the top. A, C, F.'},
        {'chord': 'F', 'inv': 2, 'notes': 'C4+F4+A4', 'tip': 'Move A up to the top. C, F, A.'},
    ], guideTags=True),
    step('l6-try-smooth', 'Smooth moves', 'Move as little as possible', 'Good players move between chords with as little motion as they can.\nKeep the notes the two chords share. Move the others to the nearest piano key.\nThat is why inversions matter: they keep your hand in one place.', tryText='Play C – F – C – G with smooth moves.', guide=[
        {'chord': 'C', 'inv': 0, 'notes': 'C4+E4+G4', 'tip': 'Start on C: C, E, G.'},
        {'chord': 'F', 'inv': 2, 'notes': 'C4+F4+A4', 'tip': 'C and F share C, so keep it. Move E up to F and G up to A. That makes F in 2nd inversion.'},
        {'chord': 'C', 'inv': 0, 'notes': 'C4+E4+G4', 'tip': 'Back to C: keep C, move F and A back down to E and G.'},
        {'chord': 'G', 'inv': 1, 'notes': 'B3+D4+G4', 'tip': 'C and G share G, so keep it. Move C down to B and E down to D. That makes G in 1st inversion.'},
    ], guideTags=True),
  ],
  'levels': [
    # His request: a C-only level first (he assigned C major). Prompts say which note goes on the bottom.
    level('l6-build-c', 'Build C in every inversion', 'Play C major with the right note on the bottom.', 'buildIt', 'c', [{'text': f'Play C major, {INV[i]} ({BOTTOM["C"][i]} on the bottom).', 'chord': 'C', 'inv': i} for i in [0, 1, 2, 1, 2, 0, 2, 0, 1]]),
    level('l6-build-inv', 'Build the inversion', 'Play the chord with the right note on the bottom.', 'buildIt', 'c', [{'text': f'Play {LONG[c]}, {INV[i]} ({BOTTOM[c][i]} on the bottom).', 'chord': c, 'inv': i} for c, i in [('C', 1), ('G', 2), ('F', 1), ('Am', 2), ('Dm', 1), ('C', 2), ('G', 1), ('Em', 0), ('F', 2), ('Am', 1)]]),
    level('l6-name-inv', 'Name the inversion', 'A chord lights up. Which inversion is it?', 'nameChord', 'off', [{'text': 'Which inversion is lit?', 'chord': c, 'inv': i, 'answer': [['Root position', '1st inversion', '2nd inversion'][i]]} for c, i in [('C', 1), ('F', 0), ('G', 2), ('Am', 1), ('C', 2), ('Dm', 0), ('Em', 1), ('F', 2), ('G', 0), ('Am', 2)]], choices=['Root position', '1st inversion', '2nd inversion']),
    level('l6-smooth', 'Smooth Mover', 'Move to each new chord with as few half steps as you can. The last chord stays lit. Stuck? Hints come with each try.', 'smooth', 'c', [{'text': f'Smooth move to {LONG[c]}.', 'chord': c} for c in ['F', 'C', 'G', 'C', 'Am', 'F', 'G', 'C', 'Dm', 'G', 'C']], start=['C4', 'E4', 'G4']),
  ],
}

# ---------------- Phase 3: timed levels ----------------
def pattern(id, key, mode, prog, texture, rhythm, voicing, tempo, bars):
    return {'id': id, 'key': key, 'mode': mode, 'progression': prog, 'texture': texture, 'rhythm': rhythm, 'voicing': voicing, 'tempo': tempo, 'bars': bars}
def play_level(id, title, blurb, pat, labels='c', screen='blocks', **kw):
    return level(id, title, blurb, 'play', labels, [], pattern=pat, screen=screen, **kw)

# Lesson 1: Echo (the app plays a short tune; play it back).
ECHO_TUNES = [['C4', 'D4', 'E4'], ['E4', 'D4', 'C4'], ['C4', 'E4', 'G4'], ['G4', 'F4', 'E4'], ['F4', 'G4', 'A4'], ['C4', 'D4', 'E4', 'F4'], ['G4', 'E4', 'C4'], ['A4', 'G4', 'F4', 'E4'], ['D4', 'E4', 'F4', 'G4'], ['C4', 'G4', 'E4', 'C4']]
L1['levels'] = [l for l in L1['levels'] if l['id'] != 'l1-echo'] + [
    level('l1-echo', 'Echo', 'Listen to a short tune, then play it back. Any octave counts.', 'echo', 'c', [{'text': f'Echo {len(t)} notes.', 'notes': t} for t in ECHO_TUNES], echo='watch'),
]
L2['levels'] += [
    # 8 bars each, so missing one chord still passes (7/8 = 88%).
    play_level('l2-play-roots', 'Roots in time', 'Play the root of each chord, one note per bar, in time with the clicks.', pattern('l2-roots', 'C', 'major', ['I', 'IV', 'V', 'I'], 'bass', 'whole', 'root', 70, 8)),
    play_level('l2-play-cfg', 'C, F and G in time', 'Play each triad when its block reaches the line: one per bar.', pattern('l2-cfg', 'C', 'major', ['I', 'IV', 'V', 'I'], 'block', 'whole', 'root', 70, 8)),
    play_level('l2-play-cfg-half', 'C, F and G: half notes', 'Now two per bar: play each triad twice, on beats 1 and 3.', pattern('l2-cfg-half', 'C', 'major', ['I', 'IV', 'V', 'I'], 'block', 'half', 'root', 70, 8)),
]
L3['levels'] += [
    play_level('l3-play-pop', 'I – V – vi – IV in time', 'Play the pop progression in time: two chords per bar.', pattern('l3-pop', 'C', 'major', ['I', 'V', 'vi', 'IV'], 'block', 'half', 'root', 76, 8)),
    play_level('l3-play-doowop', 'I – vi – IV – V in time', 'Root on beat 1, then the chord on beat 3, in time.', pattern('l3-doowop', 'C', 'major', ['I', 'vi', 'IV', 'V'], 'bassChord', 'half', 'root', 72, 8)),
]
SPEED = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb', 'Cm', 'Dm', 'Em', 'Fm', 'Gm', 'Am', 'Bm', 'F#m']
L5['levels'] += [
    level('l5-speed', 'Speed Round', 'Play as many major and minor chords as you can in 60 seconds. Skip one if you get stuck.', 'speed', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in SPEED], seconds=60, target=12),
]
# Smooth moves in time: 16 bars each, getting harder (his plan): I-IV-V in C, then all six chords (I to vi) in C,
# then new keys with black keys. Blocks show the smoothest voicing (kept on C3-C5).
ALL6 = ['I', 'vi', 'ii', 'V', 'I', 'iii', 'IV', 'V']
def smooth_level(id, title, blurb, key, prog):
    return play_level(id, title, blurb, pattern(id.replace('l6-play-', 'l6-'), key, 'major', prog, 'block', 'whole', 'smoothest', 70, 16))
L6['levels'] += [
    smooth_level('l6-play-smooth', 'Smooth: C major', 'Play I – IV – V – I in C with the smoothest moves, in time. The blocks show the voicing.', 'C', ['I', 'IV', 'V', 'I']),
    smooth_level('l6-play-smooth-c6', 'Smooth: all of C', 'Every chord from I to vi in C, with the smoothest moves. Keep the notes you can; move the others a little.', 'C', ALL6),
    smooth_level('l6-play-smooth-g', 'Smooth: G major', 'I – IV – V – I in G (G, C, D). Watch for F♯ in the D chord.', 'G', ['I', 'IV', 'V', 'I']),
    smooth_level('l6-play-smooth-f', 'Smooth: F major', 'I – IV – V – vi in F (F, B♭, C, Dm). Watch for B♭ in the IV chord.', 'F', ['I', 'IV', 'V', 'vi']),
    smooth_level('l6-play-smooth-a', 'Smooth: A major', 'I – IV – V – I in A (A, D, E). Three black keys: C♯, F♯ and G♯.', 'A', ['I', 'IV', 'V', 'I']),
    smooth_level('l6-play-smooth-d6', 'Smooth: all of D', 'Every chord from I to vi in D, with the smoothest moves. The hardest one.', 'D', ALL6),
]
# Smooth Mover (his call: hard for kids): moved to the end of Lesson 6's list, now Easy (C major chords, the same id
# so old codes keep it), with Medium and Hard bringing in more and more black keys (like the Chord Rush tiers).
def long_name(c):
    return sym(c[:-1] if c.endswith('m') else c) + (' minor' if c.endswith('m') else ' major')
SMOOTH_BLURB = 'Move to each new chord with as few half steps as you can. The last chord stays lit. Stuck? Hints come with each try.'
def smooth_mover(id, tier, chords, blurb):
    return level(id, f'Smooth Mover · {tier}', blurb, 'smooth', 'c', [{'text': f'Smooth move to {long_name(c)}.', 'chord': c} for c in chords], start=['C4', 'E4', 'G4'])
_sm = [l for l in L6['levels'] if l['id'] == 'l6-smooth'][0]
L6['levels'] = [l for l in L6['levels'] if l['id'] != 'l6-smooth'] + [
    {**_sm, 'title': 'Smooth Mover · Easy', 'blurb': 'C major chords only. ' + SMOOTH_BLURB},
    # The keys of F, G and D (B♭, F♯ and C♯ come in).
    smooth_mover('l6-smooth-med', 'Medium', ['F', 'Bb', 'Gm', 'C', 'F', 'Dm', 'G', 'D', 'Bm', 'A', 'D'], 'Some black keys: chords from F, G and D major. ' + SMOOTH_BLURB),
    # The flat keys and E / A: lots of black keys.
    smooth_mover('l6-smooth-hard', 'Hard', ['Ab', 'Db', 'Eb', 'Ab', 'Fm', 'Bbm', 'Eb', 'E', 'A', 'C#m', 'B', 'E'], 'Lots of black keys: chords from A♭, E♭ and E major. ' + SMOOTH_BLURB),
]

# ---------------- Lesson 7: scales and the circle of 5ths (Phase 4) ----------------
def fingers(notes, f):
    return {n: str(x) for n, x in zip(notes, f)}
C_UP = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']
G_UP = ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4']
F_UP = ['F3', 'G3', 'A3', 'Bb3', 'C4', 'D4', 'E4', 'F4']
D_UP = ['D3', 'E3', 'F#3', 'G3', 'A3', 'B3', 'C#4', 'D4']
F1 = [1, 2, 3, 1, 2, 3, 4, 5]
def scale_q(k):
    return {'text': f'Play the {k} major scale up, from {k} to {k}.', 'scale': k}
def quiz(text, answer, choices):
    return {'text': text, 'answer': [answer], 'choices': choices}
UD = lambda up: up + up[-2::-1]  # up and back down (his request: Learn practises the way down before the timed levels)
L7 = {
  'id': 'lesson-7', 'number': 10, 'title': 'Major scales', 'key': 'C', 'numerals': True, 'blackKeys': True,
  'practice': 'Play the major scales of C, G, D and F, up and down. Use the fingering: tuck your thumb under, never run out of fingers.',
  'learn': [
    step('l7-steps', 'Major scales', 'Whole and half steps', 'A major scale climbs 8 notes, from one letter to the same letter an octave up. It always uses the same pattern of steps: whole, whole, half, whole, whole, whole, half. A whole step is 2 half steps. C major uses only the white keys: C D E F G A B C.', demo=C_UP, show=True, labels='all'),
    step('l7-finger-c', 'Major scales', 'Fingers', 'Number your right-hand fingers: thumb = 1, pinky = 5.\nUp: C D E with 1 2 3, thumb under to F, then G A B C with 2 3 4 5.\nDown: the same fingers, and finger 3 crosses over the thumb to E.', demo=UD(C_UP), tags=fingers(C_UP, F1), show=True, labels='all'),
    step('l7-try-c', 'Major scales', 'Play C major', 'Up: 1 2 3, thumb under, 1 2 3 4 5.\nDown: 5 4 3 2 1, 3 over the thumb, 2 1.', tryText='Play the C major scale up and back down: C to C, then down to C.', tryScale='C', hint='C D E F G A B C, all white keys.'),
    step('l7-g', 'Sharps: G and D', 'G major: one sharp', 'Start a scale on G and keep the same pattern of whole and half steps. To make the last step a half step, F has to become F♯. So G major has one sharp: F♯. The fingering is the same as C major, up and down.', demo=UD(G_UP), tags=fingers(G_UP, F1), show=True, labels='all'),
    step('l7-try-g', 'Sharps: G and D', 'Play G major', 'Remember the F♯.', tryText='Play the G major scale up and back down.', tryScale='G', hint='G A B C D E F♯ G.'),
    step('l7-d', 'Sharps: G and D', 'D major: two sharps', 'Start on D and keep the same pattern. This time two notes have to move up: F becomes F♯ and C becomes C♯. So D major has two sharps. Fingering: 1 2 3, thumb under, 1 2 3 4 5, and the same coming down.', demo=UD(D_UP), tags=fingers(D_UP, F1), show=True, labels='all'),
    step('l7-try-d', 'Sharps: G and D', 'Play D major', 'Two black keys this time.', tryText='Play the D major scale up and back down.', tryScale='D', hint='D E F♯ G A B C♯ D.'),
    step('l7-f', 'Flats: F', 'F major: one flat', 'Some scales use flats instead: F, B♭, E♭, A♭ and more.\nIn F major the 4th note must be a half step above A, so B becomes B♭ (each letter is used once, so not A♯).\nFingers: 1 2 3 4 on F G A B♭, thumb under to C; coming down, 4 crosses over the thumb.', demo=UD(F_UP), tags=fingers(F_UP, [1, 2, 3, 4, 1, 2, 3, 4]), show=True, labels='all'),
    step('l7-try-f', 'Flats: F', 'Play F major', 'Remember the B♭.', tryText='Play the F major scale up and back down.', tryScale='F', hint='F G A B♭ C D E F.'),
  ],
  'levels': [
    level('l7-scale-c', 'C major scale', 'Play the C major scale up, from C to C. All white keys. A wrong note starts it over.', 'scale', 'c', [{'text': 'Play the C major scale up. All white keys.', 'scale': 'C'} for _ in range(3)]),
    play_level('l7-time-c', 'C major in time', 'Play the C major scale up and down, one note per beat.', pattern('l7-c', 'C', 'major', ['I'], 'scale', 'quarter', 'root', 70, 8)),
    level('l7-scale-g', 'G major scale', 'Play the G major scale up, from G to G. Remember: F♯. A wrong note starts it over.', 'scale', 'c', [{'text': 'Play the G major scale up. Remember: F♯.', 'scale': 'G'} for _ in range(3)]),
    play_level('l7-time-g', 'G major in time', 'Play the G major scale up and down, one note per beat. Watch for F♯.', pattern('l7-g', 'G', 'major', ['I'], 'scale', 'quarter', 'root', 70, 8)),
    level('l7-scale-d', 'D major scale', 'Play the D major scale up, from D to D. Remember: F♯ and C♯. A wrong note starts it over.', 'scale', 'c', [{'text': 'Play the D major scale up. Remember: F♯ and C♯.', 'scale': 'D'} for _ in range(3)]),
    play_level('l7-time-d', 'D major in time', 'Play the D major scale up and down, one note per beat. Watch for F♯ and C♯.', pattern('l7-d', 'D', 'major', ['I'], 'scale', 'quarter', 'root', 70, 8)),
    level('l7-scale-f', 'F major scale', 'Play the F major scale up, from F to F. Remember: B♭. A wrong note starts it over.', 'scale', 'c', [{'text': 'Play the F major scale up. Remember: B♭.', 'scale': 'F'} for _ in range(3)]),
    play_level('l7-time-f', 'F major in time', 'Play the F major scale up and down, one note per beat. Watch for B♭.', pattern('l7-f', 'F', 'major', ['I'], 'scale', 'quarter', 'root', 70, 8)),
    level('l7-more-scales', 'More keys', 'More major scales: A and E (sharps), B♭ and E♭ (flats).', 'scale', 'c', [scale_q(k) for k in ['A', 'B♭', 'E', 'E♭']]),
  ],
}

# ---------------- Lesson 8: 7th chords (Phase 4; his call: a full lesson, not a bonus) ----------------
SEV_NUM = {'Imaj7': 'Cmaj7', 'ii7': 'Dm7', 'iii7': 'Em7', 'IVmaj7': 'Fmaj7', 'V7': 'G7', 'vi7': 'Am7'}
KIND = {'7': 'Dominant 7th', 'maj7': 'Major 7th', 'm7': 'Minor 7th'}
def kind_of(c):
    return KIND['maj7'] if c.endswith('maj7') else KIND['m7'] if c.endswith('m7') else KIND['7']
L8 = {
  'id': 'lesson-8', 'number': 11, 'title': '7th chords', 'key': 'C', 'numerals': True, 'blackKeys': True,
  'practice': 'Add a 4th note to your triads: one more 3rd on top. Try G7 going to C, and Dm7 – G7 – Cmaj7. Watch the chord names change.',
  'learn': [
    step('l8-what', '7th chords', 'One more 3rd', 'A 7th chord is a triad with one more 3rd stacked on top. That top note is the 7th: seven letters up from the root. G7 is G, B, D and F.', demo=['G3', 'B3', 'D4', 'F4*2', 'G3+B3+D4+F4*2'], tags={'G3': 'Root', 'B3': '3rd', 'D4': '5th', 'F4': '7th'}, show=True, labels='all'),
    step('l8-try-g7', '7th chords', 'Play G7', 'Hold all four notes together.', tryText='Play G7 (G, B, D, F).', tryChord=['G7'], hint='Build a G triad (G B D), then add F on top.'),
    step('l8-octave', 'Major and minor 7ths', 'Find the 7th from the octave', 'You know the octave: G up to the next G.\nA major 7th is a half step below the octave: G up to F♯.\nA minor 7th is a whole step below the octave: G up to F.\nFind the octave first, then step down.', demo=['G3+G4*2', '_', 'G3+F#4*2', '_', 'G3+F4*2'], tags={'G3': 'Root', 'G4': 'Octave', 'F#4': 'Maj 7', 'F4': 'Min 7'}, show=True, labels='all'),
    step('l8-try-maj7th', 'Major and minor 7ths', 'Play major 7ths', 'Pick a root. Find the octave above it, then step down a half step (one piano key). Play the root and that note together.', tryText='Play a major 7th on three different roots.', tryInterval=11, need=3, hint='Find the octave, then go down one piano key.'),
    step('l8-try-min7th', 'Major and minor 7ths', 'Play minor 7ths', 'Pick a root. Find the octave above it, then step down a whole step (two piano keys). Play the root and that note together.', tryText='Play a minor 7th on three different roots.', tryInterval=10, need=3, hint='Find the octave, then go down two piano keys.'),
    step('l8-kinds', 'Three kinds', 'Major, dominant and minor 7ths', 'Three kinds of 7th chord, all on G:\nGmaj7 (major 7th chord) = major triad + major 7th (F♯). It sounds dreamy.\nG7 (dominant 7th chord) = major triad + minor 7th (F). It wants to move home.\nGm7 (minor 7th chord) = minor triad + minor 7th (F). It sounds smooth.', demo=['G3+B3+D4+F#4*2', '_', 'G3+B3+D4+F4*2', '_', 'G3+Bb3+D4+F4*2'], tags={'F#4': 'Maj 7', 'F4': 'Min 7'}, show=True, labels='all'),
    step('l8-try-maj7s', 'Three kinds', 'Play major 7th chords', 'Major triad + major 7th (a half step below the octave).\nCmaj7 = C E G B. Fmaj7 = F A C E. Gmaj7 = G B D F♯.', tryText='Play Cmaj7, Fmaj7 and Gmaj7, one after another.', tryProgression=['Cmaj7', 'Fmaj7', 'Gmaj7'], tryNames=True),
    step('l8-try-maj7s-b', 'Three kinds', 'Major 7ths with black keys', 'Dmaj7, Emaj7 and Amaj7 all have the same shape: white, black, white, black.\nDmaj7 = D F♯ A C♯. Emaj7 = E G♯ B D♯. Amaj7 = A C♯ E G♯.\nLearn the shape once and slide it.', tryText='Play Dmaj7, Emaj7 and Amaj7, one after another.', tryProgression=['Dmaj7', 'Emaj7', 'Amaj7'], tryNames=True),
    step('l8-try-m7s', 'Three kinds', 'Play minor 7th chords', 'Minor triad + minor 7th (a whole step below the octave).\nDm7 = D F A C. Em7 = E G B D. Am7 = A C E G.', tryText='Play Dm7, Em7 and Am7, one after another.', tryProgression=['Dm7', 'Em7', 'Am7'], tryNames=True),
    step('l8-try-m7s-b', 'Three kinds', 'Minor 7ths with black keys', 'Same recipe, starting on other notes.\nBm7 = B D F♯ A. F♯m7 = F♯ A C♯ E. Gm7 = G B♭ D F.', tryText='Play Bm7, F♯m7 and Gm7, one after another.', tryProgression=['Bm7', 'F#m7', 'Gm7'], tryNames=True),
    step('l8-try-dom7s', 'Three kinds', 'Play dominant 7th chords', 'Major triad + minor 7th (a whole step below the octave).\nG7 = G B D F. C7 = C E G B♭. D7 = D F♯ A C.', tryText='Play G7, C7 and D7, one after another.', tryProgression=['G7', 'C7', 'D7'], tryNames=True),
    step('l8-try-dom7s-b', 'Three kinds', 'Dominant 7ths with black keys', 'A7 = A C♯ E G (like Amaj7, but the 7th steps down to G).\nF7 = F A C E♭ (like Fmaj7, but E becomes E♭).', tryText='Play A7, then F7.', tryProgression=['A7', 'F7'], tryNames=True),
    step('l8-key', '7ths in a key', 'The 7th chords of C major', 'Stack four notes on every white key and you get the 7th chords of C major: Cmaj7, Dm7, Em7, Fmaj7, G7, Am7 and Bø7. Their numerals add the 7: Imaj7, ii7, iii7, IVmaj7, V7, vi7 and viiø7.', demo=['C3+E3+G3+B3', 'D3+F3+A3+C4', 'E3+G3+B3+D4', 'F3+A3+C4+E4', 'G3+B3+D4+F4', 'A3+C4+E4+G4', 'B3+D4+F4+A4'], show=True, labels='all'),
    step('l8-251', '7ths in a key', 'ii7 – V7 – Imaj7', 'ii7 – V7 – Imaj7 is the most famous progression in jazz. In C it is Dm7, G7, Cmaj7. Move each finger as little as you can.', demo=['D3+F3+A3+C4*2', 'D3+F3+G3+B3*2', 'C3+E3+G3+B3*3'], show=True, labels='all'),
    step('l8-try-251', '7ths in a key', 'Play ii7 – V7 – Imaj7', 'Play each chord, let go, then play the next.', tryText='Play ii7 – V7 – Imaj7 in C, one chord after another.', tryProgression=['Dm7', 'G7', 'Cmaj7'], tryKey='C', hint='In C: ii7 = Dm7, V7 = G7, Imaj7 = Cmaj7.'),
  ],
  'levels': [
    level('l8-sevenths', 'Major and minor 7ths', 'A piano key lights up. Play the 7th above it: find the octave, then step down.', 'halfStep', 'c', [{'text': f'Play a {q} 7th UP from the lit key. Octave, then down {"a half step" if n == 11 else "a whole step"}.', 'show': x, 'step': n} for x, q, n in [('C', 'major', 11), ('D', 'minor', 10), ('F', 'major', 11), ('G', 'minor', 10), ('A', 'minor', 10), ('G', 'major', 11), ('E', 'minor', 10), ('C', 'minor', 10), ('D', 'major', 11), ('F', 'minor', 10)]]),
    level('l8-maj7', 'Major 7th chords', 'Major triad + major 7th (a half step below the octave). All four notes, any order.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['Cmaj7', 'Fmaj7', 'Gmaj7', 'Dmaj7', 'Emaj7', 'Amaj7']], count=8),
    level('l8-m7', 'Minor 7th chords', 'Minor triad + minor 7th (a whole step below the octave). All four notes, any order.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['Dm7', 'Em7', 'Am7', 'Bm7', 'F#m7', 'Gm7']], count=8),
    level('l8-dom7', 'Dominant 7th chords', 'Major triad + minor 7th (a whole step below the octave). All four notes, any order.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['G7', 'C7', 'D7', 'A7', 'F7'] * 2]),
    level('l8-build', 'Play all 7th chords', 'Major, minor and dominant 7ths mixed: all four notes, any order.', 'buildIt', 'c', [{'text': f'Play {sym(c)}.', 'chord': c} for c in ['G7', 'Cmaj7', 'Dm7', 'Fmaj7', 'Am7', 'Em7', 'D7', 'C7', 'Gmaj7', 'Bbmaj7']]),
    level('l8-kind', 'Which kind of 7th?', 'A 7th chord plays and lights up. Is it a dominant, major or minor 7th?', 'nameChord', 'off', [{'text': 'Which kind of 7th chord is this?', 'chord': c, 'answer': [kind_of(c)]} for c in ['G7', 'Cmaj7', 'Dm7', 'Fmaj7', 'Am7', 'D7', 'Em7', 'C7', 'Gmaj7', 'Gm7']], choices=['Dominant 7th', 'Major 7th', 'Minor 7th'], playChord=True),
    play_level('l8-time-251', 'ii7 – V7 – Imaj7 in C', 'Dm7, G7, Cmaj7 with the smoothest moves, in time.', pattern('l8-251-c', 'C', 'major', ['ii7', 'V7', 'Imaj7', 'Imaj7'], 'block', 'whole', 'smoothest', 70, 8)),
    play_level('l8-time-251-f', 'ii7 – V7 – Imaj7 in F', 'Gm7, C7, Fmaj7 with the smoothest moves, in time.', pattern('l8-251-f', 'F', 'major', ['ii7', 'V7', 'Imaj7', 'Imaj7'], 'block', 'whole', 'smoothest', 70, 8)),
    play_level('l8-time-rnb', 'R&B 7ths in C', 'Cmaj7, Em7, Am7, Dm7 (I – iii – vi – ii) with smooth moves, in time.', pattern('l8-rnb-c', 'C', 'major', ['Imaj7', 'iii7', 'vi7', 'ii7'], 'block', 'whole', 'smoothest', 70, 8)),
    play_level('l8-time-minor', 'Dm7 – Am7 – Em7 – Fmaj7', 'ii – vi – iii – IV in C with smooth moves, in time.', pattern('l8-minor-c', 'C', 'major', ['ii7', 'vi7', 'iii7', 'IVmaj7'], 'block', 'whole', 'smoothest', 70, 8)),
  ],
}


# ---------------- Chord rhythms (his request: between Lessons 6 and 7; shown as Lesson 7, id "lesson-rhythm") ----------------
# Simple root-position chords; the rhythm is the point. Learn uses the rhythm grid (RhythmBox); Challenges use the waterfall,
# some with an app-made groove, some at a faster tempo.
def rp(id, prog, texture, rhythm, tempo=80, bars=2, key='C'):
    return rpat(pattern(id, key, 'major', prog, texture, rhythm, 'root', tempo, bars))
def rpat(pt):
    # His call: inversions avoid big leaps (C in 2nd inversion, G C E, reaches IV and V easily); arpeggios stay in root
    # position but start mid-keyboard and move to the nearest octave. Split hands keeps its own layout.
    if pt['texture'] in ('block', 'broken', 'bassChord'):
        pt.update({'voicing': 'close', 'startInv': 2})
    elif pt['texture'] in ('arpeggio', 'arp3'):
        pt['voicing'] = 'close'
    return pt
LR = {
  'id': 'lesson-rhythm', 'number': 7, 'title': 'Chord rhythms', 'key': 'C', 'numerals': True,
  'practice': 'Turn on the metronome and play one chord in different rhythms: whole notes, half notes, quarters, 8ths. Then try the tresillo: 1, the + of 2, and 4.',
  'learn': [
    step('lr-learn-whole', 'Note lengths', 'Whole notes', 'A whole note lasts the whole bar: 4 beats.\nPlay on 1 and hold it through 2, 3 and 4.\nPress ▶ Listen and count along.', rhythm=rp('lr-l-whole', ['I', 'IV'], 'block', 'whole'), show=True),
    step('lr-learn-half', 'Note lengths', 'Half notes', 'A half note lasts 2 beats, so two fit in a bar.\nPlay on 1 and on 3.', rhythm=rp('lr-l-half', ['I', 'IV'], 'block', 'half'), show=True),
    step('lr-learn-quarter', 'Note lengths', 'Quarter notes', 'A quarter note lasts 1 beat: play on every count, 1 2 3 4.\nThis is the beat you tap your foot to.', rhythm=rp('lr-l-quarter', ['I', 'IV'], 'block', 'quarter'), show=True),
    step('lr-try-quarter', 'Note lengths', 'Play quarter notes', 'C for a bar, then F for a bar, on every beat.\nPress ▶ Play along: 4 clicks count you in.', tryText='Play C, then F, in quarter notes.', rhythm=rp('lr-t-quarter', ['I', 'IV'], 'block', 'quarter')),
    step('lr-learn-eighths', '8th notes', '8th notes', '8th notes split every beat in two.\nCount 1 + 2 + 3 + 4 + ("one and two and…").\nPlay on every number AND every +.', rhythm=rp('lr-l-eighths', ['I', 'IV'], 'block', 'eighths', 72), show=True),
    step('lr-try-eighths', '8th notes', 'Play 8th notes', 'Small, quick moves: keep your hand on the chord and bounce.\nCount out loud: 1 + 2 + 3 + 4 +.', tryText='Play C, then F, in 8th notes.', rhythm=rp('lr-t-eighths', ['I', 'IV'], 'block', 'eighths', 72)),
    step('lr-learn-offbeats', 'More rhythms', 'Off the beat', 'Now the chord comes only on the +s (the upbeats), short, never on the numbers.\nKeep the numbers going in your head (or tap your foot on them) and play in the gaps.\nIt is the sound of reggae and ska.', rhythm=rp('lr-l-off', ['I', 'IV'], 'block', 'sync:offbeats', 72), groove='reggae', show=True),
    step('lr-try-offbeats', 'More rhythms', 'Play off the beat', 'Tap your foot on 1 2 3 4. Play only when your foot comes up.', tryText='Play C, then F, on the +s only.', rhythm=rp('lr-t-off', ['I', 'IV'], 'block', 'sync:offbeats', 72), groove='reggae'),
    step('lr-learn-tresillo', 'More rhythms', 'The tresillo', 'The tresillo ("little three") groups 8 eighths as 3 + 3 + 2.\nPlay on 1, on the + of 2, and on 4.\nIt is the 3 side of the son clave from Cuba, and it drives countless pop, Latin, reggaeton and R&B songs.', rhythm=rp('lr-l-tres', ['I', 'V'], 'block', 'sync:tresillo', 100), show=True),
    step('lr-try-tresillo', 'More rhythms', 'Play the tresillo', 'Count 1 + 2 + 3 + 4 + and play on 1, the + of 2, and 4.\nOr think of it as long, long, short.', tryText='Play C, then G, in the tresillo rhythm.', rhythm=rp('lr-t-tres', ['I', 'V'], 'block', 'sync:tresillo', 100)),
    step('lr-learn-oompah', 'Broken chords', 'Oom-pah', 'Break the chord up: the root alone on 1 and 3, the chord on 2 and 4.\nOom-pah, oom-pah: the bass and the chord take turns.\nThe "pah" can be the whole chord, or just its 3rd and 5th.', rhythm=rp('lr-l-oom', ['I', 'V'], 'broken', 'quarter', 90), show=True),
    step('lr-try-oompah', 'Broken chords', 'Play oom-pah', 'Root, chord, root, chord. (For the chord, the 3rd and 5th alone are fine too.)', tryText='Play C, then G: root on 1 and 3, chord on 2 and 4.', rhythm=rp('lr-t-oom', ['I', 'V'], 'broken', 'quarter', 90)),
    step('lr-learn-split', 'Broken chords', 'Split hands', 'Now spread it out: the left hand plays the root low, the right hand plays the chord up high.\nC is C E G. G is played as D G B (its 2nd inversion, from Lesson 6), so your right hand barely moves.\nThat is how a lot of piano accompaniment sounds.', rhythm=rp('lr-l-split', ['I', 'V'], 'brokenSplit', 'quarter', 80), show=True),
    step('lr-try-split', 'Broken chords', 'Play split hands', 'Left hand: the root, low. Right hand: the chord, high.\nFor G, use the inversion D G B up high (2nd inversion).', tryText='Play C, then G: low root on 1 and 3, the chord up high on 2 and 4 (G as D G B).', rhythm=rp('lr-t-split', ['I', 'V'], 'brokenSplit', 'quarter', 80)),
    step('lr-learn-arp3', 'Arpeggios', 'Round the triad', 'An arpeggio plays the chord one note at a time.\nGo round and round the triad in 8th notes: C E G C E G C E, then A C E A C E A C.\nThree notes in a pattern of eight: it rolls over the bar.', rhythm=rp('lr-l-arp3', ['I', 'vi'], 'arp3', 'eighths', 72), show=True),
    step('lr-try-arp3', 'Arpeggios', 'Play the triad round and round', 'Fingers 1 3 5 on C E G, then on A C E. Keep going round.', tryText='Play C E G C E G C E, then A C E A C E A C.', rhythm=rp('lr-t-arp3', ['I', 'vi'], 'arp3', 'eighths', 72)),
    step('lr-learn-arpeggio', 'Arpeggios', 'Up to the octave', 'Now go up the chord to the root an octave higher: root, 3rd, 5th, octave.\nIn 8th notes that is two runs up per bar.\nIt is the flowing sound of piano ballads.', rhythm=rp('lr-l-arp', ['I', 'vi'], 'arpeggio', 'eighths', 72), show=True),
    step('lr-try-arpeggio', 'Arpeggios', 'Play an arpeggio', 'Fingers 1 2 3 5 on C E G C, then on A C E A.\nOne note per 8th, smooth and even.', tryText='Play C, then Am, as arpeggios in 8th notes.', rhythm=rp('lr-t-arp', ['I', 'vi'], 'arpeggio', 'eighths', 72)),
  ],
  'levels': [
    play_level('lr-half', 'Half notes', 'Half notes on 1 and 3, with a pop groove.', rpat(pattern('lr-half', 'C', 'major', ['I', 'IV', 'V', 'I'], 'block', 'half', 'root', 80, 8)), groove='pop', section='Note lengths'),
    play_level('lr-quarter', 'Quarter notes', 'A chord on every beat: I – V – vi – IV.', rpat(pattern('lr-quarter', 'C', 'major', ['I', 'V', 'vi', 'IV'], 'block', 'quarter', 'root', 90, 8)), groove='pop', section='Note lengths'),
    play_level('lr-eighths', '8th notes', 'Two chords per beat: count 1 + 2 + 3 + 4 +.', rpat(pattern('lr-eighths', 'C', 'major', ['I', 'vi', 'IV', 'V'], 'block', 'eighths', 'root', 72, 8)), groove='rock', section='8th notes'),
    play_level('lr-eighths-fast', '8th notes, faster', 'The same 8th notes, at a rock tempo.', rpat(pattern('lr-eighths-fast', 'C', 'major', ['I', 'vi', 'IV', 'V'], 'block', 'eighths', 'root', 104, 8)), groove='rock', section='8th notes'),
    play_level('lr-offbeats', 'Off the beat', 'Only on the +s, like reggae: G – C – D – C.', rpat(pattern('lr-offbeats', 'G', 'major', ['I', 'IV', 'V', 'IV'], 'block', 'sync:offbeats', 'root', 80, 8)), groove='reggae', section='More rhythms'),
    play_level('lr-tresillo', 'Tresillo', '1, the + of 2, and 4: the 3 side of the clave.', rpat(pattern('lr-tresillo', 'C', 'major', ['I', 'V', 'vi', 'IV'], 'block', 'sync:tresillo', 'root', 90, 8)), groove='pop', section='More rhythms'),
    play_level('lr-tresillo-fast', 'Tresillo, faster', 'The tresillo at a funk tempo: Am – F – C – G.', rpat(pattern('lr-tresillo-fast', 'C', 'major', ['vi', 'IV', 'I', 'V'], 'block', 'sync:tresillo', 'root', 112, 8)), groove='funk', section='More rhythms'),
    play_level('lr-oompah', 'Oom-pah', 'Root on 1 and 3, the chord on 2 and 4.', rpat(pattern('lr-oompah', 'C', 'major', ['I', 'IV', 'V', 'I'], 'broken', 'quarter', 'root', 100, 8)), groove='pop', section='Broken chords'),
    play_level('lr-split', 'Split hands', 'Low root in the left hand, the chord high in the right. G is the inversion D G B.', rpat(pattern('lr-split', 'C', 'major', ['I', 'IV', 'V', 'I'], 'brokenSplit', 'quarter', 'root', 96, 8)), groove='pop', section='Broken chords'),
    play_level('lr-arp3', 'Arpeggio triads', 'C E G C E G C E: round and round each chord.', rpat(pattern('lr-arp3', 'C', 'major', ['I', 'vi', 'IV', 'V'], 'arp3', 'eighths', 'root', 72, 8)), groove='ballad', section='Arpeggios'),
    play_level('lr-arpeggio', 'Arpeggios', 'Up each chord in 8th notes: C – Am – F – G.', rpat(pattern('lr-arpeggio', 'C', 'major', ['I', 'vi', 'IV', 'V'], 'arpeggio', 'eighths', 'root', 72, 8)), groove='ballad', section='Arpeggios'),
  ],
}

# ---------------- Bass lines and Riffs (his picks after the whole-app review) ----------------
def ln(*notes):
    """notes: (beat, token[, dur])"""
    return [dict(b=n[0], n=n[1], **({'d': n[2]} if len(n) > 2 else {})) for n in notes]
def lp(id, key, mode, prog, line, tempo=80, bars=2, of='chord', span=1):
    pt = pattern(id, key, mode, prog, 'line', 'quarter', 'root', tempo, bars)
    pt.update({'line': line, 'lineOf': of, 'lineBars': span})
    return pt
Q = lambda t: ln((0, t), (1, t), (2, t), (3, t))
E8 = lambda *ts: ln(*[(k * 0.5, ts[k % len(ts)]) for k in range(8)])
TRAP = ln((0, 'R', 1.5), (1.5, 'R', 1), (2.5, 'O', 1.5))
PASS = ln((0, '0', 3), (3, '4'), (4, '5', 3), (7, '7'), (8, '9', 3), (11, '8'), (12, '7', 3), (15, '-1'))  # G..B | C..D | E..E♭ | D..F♯ (then home to G)
FIFTH = ln((0, 'R', 3), (3, '5n', 1))  # his call: the 5th on beat 4, above or below, whichever is nearer the next root (G's D drops to D3 before C)
TRAP2 = ln((0, 'R', 3), (3, 'R', 2), (5, 'O', 3))  # TRAP stretched over two bars per chord (half-time harmony): 1, 4, then 2 of bar 2
OPEN = ln((0, 'R', 4))  # his redo: the root on 1 is the hit; more notes in each bar (root/octave or 5th) are checked by `fill`
OCT5 = ln(*[(k * 0.5, ['R', 'O'][k % 2] if k < 7 else '5') for k in range(8)])  # octaves, the 5th on the last 8th
OFF = ln((0.5, 'R', 0.5), (1.5, 'R', 0.5), (2.5, 'R', 0.5), (3.5, 'R', 0.5))
DOT = ln((0, 'R', 0.75), (0.75, 'R', 0.75), (1.5, 'R', 0.75), (2.25, 'R', 0.75), (3, 'O', 1))  # his call: four dotted 8ths on the root, then the octave as a quarter
TRES = ln((0, 'R', 1.5), (1.5, '5', 1.5), (3, 'O', 1))  # his call: root, 5th, octave
LB = {
  'id': 'lesson-bass', 'number': 8, 'title': 'Bass lines', 'key': 'C', 'numerals': True, 'sound': 'bass-analog',
  'practice': 'Play just the root of each chord, low, with your left hand. Then try the styles: rock 8ths, root and 5th, octaves, off-beats, a trap 808, passing notes into the next chord.',
  'learn': [
    step('lb-learn-roots', 'Roots', 'The bass plays the root', 'The bass holds the band together: it plays the root of each chord, low.\nPop and ballads keep it simple: the root on the beat.', rhythm=lp('lb-l-roots', 'C', 'major', ['I', 'IV'], Q('R')), groove='pop', grooveBass=False, show=True),
    step('lb-try-roots', 'Roots', 'Play roots on the beat', 'C for a bar, then F. Use your left hand.', tryText='Play the roots, C then F, on every beat.', rhythm=lp('lb-t-roots', 'C', 'major', ['I', 'IV'], Q('R')), groove='pop', grooveBass=False),
    step('lb-learn-rock', 'Rock', 'Rock: pump the root', 'Rock bass drives: the root in steady 8th notes, like an engine.', rhythm=lp('lb-l-rock', 'C', 'major', ['I', 'IV'], E8('R'), 80), groove='rock', grooveBass=False, show=True),
    step('lb-try-rock', 'Rock', 'Play rock 8ths', 'Keep it even and steady: 1 + 2 + 3 + 4 +.', tryText='Pump the root in 8th notes: C, then F.', rhythm=lp('lb-t-rock', 'C', 'major', ['I', 'IV'], E8('R'), 72), groove='rock', grooveBass=False),
    step('lb-learn-fifth', 'Root and 5th', 'Root and 5th', 'Country, folk and early rock and roll: the root on 1, held, then the 5th on beat 4 leading into the next bar.\nThe 5th is the top note of the triad: C to G, F to C.', rhythm=lp('lb-l-fifth', 'C', 'major', ['I', 'IV'], FIFTH), groove='pop', grooveBass=False, show=True),
    step('lb-try-fifth', 'Root and 5th', 'Play root and 5th', 'Root on 1 (hold it), the 5th on 4.', tryText='Play the root on 1 and the 5th on 4: C then G, F then C.', rhythm=lp('lb-t-fifth', 'C', 'major', ['I', 'IV'], FIFTH), groove='pop', grooveBass=False),
    step('lb-learn-octave', 'Dance music', 'Octaves', 'Disco and dance music bounce between the root and the root an octave up, in 8th notes.\n▶ Listen plays it at full speed, then slower, at the speed you will play it.', rhythm=lp('lb-l-oct', 'C', 'major', ['I', 'IV'], E8('R', 'O'), 80), groove='disco', grooveBass=False, fast=112, show=True),
    step('lb-try-octave', 'Dance music', 'Play octaves', 'Thumb on the low root, pinky on the high one, rock between them.', tryText='Bounce between the root and its octave in 8th notes.', rhythm=lp('lb-t-oct', 'C', 'major', ['I', 'IV'], E8('R', 'O'), 80), groove='disco', grooveBass=False),
    step('lb-learn-octave5', 'Dance music', 'Dotted 8ths and the octave', 'Now a bouncier rhythm: four dotted 8th notes on the root, then the octave as a quarter note on 4.\nEach dotted 8th is three 16ths long, so the notes land a little off the beat.\n▶ Listen plays it at full speed, then slower, at the speed you will play it.', rhythm=lp('lb-l-oct5', 'C', 'major', ['I', 'IV'], DOT, 90), groove='house', grooveBass=False, fast=116, show=True),
    step('lb-try-octave5', 'Dance music', 'Play dotted 8ths and the octave', 'The root four times in dotted 8ths, then the octave on 4.', tryText='Play the root in four dotted 8ths, then the octave: C, then F.', rhythm=lp('lb-t-oct5', 'C', 'major', ['I', 'IV'], DOT, 90), groove='house', grooveBass=False),
    step('lb-learn-trap', 'Hip hop', 'Trap: the 808', 'Trap bass is the 808: a long, low, booming note, and the kick drum hits with every one.\nThe beat is fast (140), but each chord lasts two bars: few notes, held long, off the beat. The jump to the octave adds bounce.\nThe hi-hats do the fast stuff, so the bass doesn\'t have to.', rhythm=lp('lb-l-trap', 'C', 'major', ['I', 'I', 'IV', 'IV'], TRAP2, 140, 4, span=2), groove='trap', grooveBass=False, sound='808', show=True),
    step('lb-try-trap', 'Hip hop', 'Play an 808 line', 'Root on 1, root on 4, then the octave on 2 of the next bar. Hold each note for its whole length.', tryText='Play the 808 line: root, root, octave, two bars for each chord.', rhythm=lp('lb-t-trap', 'C', 'major', ['I', 'I', 'IV', 'IV'], TRAP2, 140, 4, span=2), groove='trap', grooveBass=False, sound='808'),
    step('lb-learn-walk', 'Passing notes', 'Passing notes', 'A bass line doesn\'t have to jump from root to root.\nHold the root, then on beat 4 play one passing note that leads into the next chord.\nG to C: B is right below C.\nC to Em: D steps up to E.\nEm to D: E♭ slides down a half step into D.', rhythm=lp('lb-l-walk', 'G', 'major', ['I', 'IV', 'vi', 'V'], PASS, 80, 4, of='key', span=4), groove='pop', grooveBass=False, show=True),
    step('lb-try-walk', 'Passing notes', 'Play passing notes', 'Hold each root, then the passing note on 4: G … B, C … D, E … E♭, then D.', tryText='Play G, C, E and D, with B, D and E♭ on beat 4 to lead into the next one.', rhythm=lp('lb-t-walk', 'G', 'major', ['I', 'IV', 'vi', 'V'], PASS, 80, 4, of='key', span=4), groove='pop', grooveBass=False),
    step('lb-learn-reggaeton', 'Latin', 'Reggaeton: the tresillo', 'Reggaeton and lots of Latin pop put the bass on the tresillo from Lesson 7: 1, the + of 2, and 4.\nEach hit climbs the chord: the root, then the 5th, then the octave.', rhythm=lp('lb-l-reg', 'C', 'major', ['I', 'V'], TRES, 90), groove='reggaeton', grooveBass=False, show=True),
    step('lb-try-reggaeton', 'Latin', 'Play the tresillo', 'Root on 1, the 5th on the + of 2, the octave on 4.', tryText='Play root, 5th, octave on the tresillo: C, then G.', rhythm=lp('lb-t-reg', 'C', 'major', ['I', 'V'], TRES, 90), groove='reggaeton', grooveBass=False),
  ],
  'levels': [
    play_level('lb-roots', 'Roots on the beat', 'Be the bass player: roots on every beat.', lp('lb-roots', 'C', 'major', ['I', 'V', 'vi', 'IV'], Q('R'), 90, 8), groove='pop', grooveBass=False),
    play_level('lb-rock', 'Rock 8ths', 'Pump the root in 8th notes: G – C – D – C.', lp('lb-rock', 'G', 'major', ['I', 'IV', 'V', 'IV'], E8('R'), 104, 8), groove='rock', grooveBass=False),
    play_level('lb-fifth', 'Root and 5th', 'Root on 1, the 5th on 4.', lp('lb-fifth', 'C', 'major', ['I', 'IV', 'V', 'I'], FIFTH, 96, 8), groove='pop', grooveBass=False),
    play_level('lb-octave', 'Disco octaves', 'Root, octave, root, octave in 8th notes, over four on the floor.', lp('lb-octave', 'C', 'major', ['vi', 'IV', 'I', 'V'], E8('R', 'O'), 112, 8), groove='disco', grooveBass=False),
    play_level('lb-edm', 'Dotted 8ths and the octave', 'The root in four dotted 8ths, then the octave on 4.', lp('lb-edm', 'C', 'major', ['vi', 'IV', 'I', 'V'], DOT, 116, 8), groove='house', grooveBass=False),
    play_level('lb-trap', 'Trap 808', 'Two bars per chord: long 808 notes with an octave bounce, the kick with every one.', lp('lb-trap', 'C', 'major', ['vi', 'vi', 'IV', 'IV', 'I', 'I', 'V', 'V'], TRAP2, 140, 16, span=2), groove='trap', grooveBass=False, sound='808'),
    play_level('lb-walk', 'Passing notes', 'Hold the root, then a passing note on 4: G – C – Em – D.', lp('lb-walk', 'G', 'major', ['I', 'IV', 'vi', 'V'], PASS, 90, 8, of='key', span=4), groove='pop', grooveBass=False),
    play_level('lb-reggaeton', 'Reggaeton bass', 'The tresillo: root, 5th, octave on each chord.', lp('lb-reggaeton', 'C', 'major', ['vi', 'IV', 'I', 'V'], TRES, 94, 8), groove='reggaeton', grooveBass=False),
    play_level('lb-both', 'Your own bass line', 'The root on 1, then more notes in every bar: the root (any octave) or the 5th.', lp('lb-both', 'C', 'major', ['I', 'V', 'vi', 'IV'], OPEN, 90, 8), groove='pop', grooveBass=False, grooves=['pop', 'rock', 'funk', 'disco', 'reggaeton', 'ballad'], keys='rhodes', fill=True),
  ],
}

# His call: bass line levels start at their tempo but may go 10 BPM slower (students struggled with Disco octaves);
# after 2 tries that don't pass, the result suggests it. A slowed result says so in the code (speed %).
for _x in LB['levels']:
    if _x['type'] == 'play':
        _x['slower'] = 10

# His round 6: bass lines end on I (or i) on beat 1, and (except the 808, already low) sit an octave lower (C2-C4).
for _x in LB['learn'] + LB['levels']:
    _p = _x.get('rhythm') or _x.get('pattern')
    if _p and _p['texture'] == 'line':
        _p['end'] = True
        if _x.get('sound') != '808':
            _p['octave'] = -1

# Riffs: A minor pentatonic = A C D E G = 0 3 5 7 10 (12); the blue note = 6.
RIFF1 = ln((0, '0', 1.5), (1.5, '0', 1), (2.5, '0', 1.5))
RIFF1S = ln((0, '0', 0.75), (0.75, '0', 0.75), (1.5, '0', 1), (2.5, '0', 0.5), (3, '0', 0.5), (3.5, '0', 0.5))
RIFF2 = ln((0, '0', 1), (1, '0', 0.5), (1.5, '3', 1), (2.5, '0', 1.5))
RIFF3 = ln((0, '0', 1), (1, '3', 0.5), (1.5, '5', 1), (2.5, '3', 0.5), (3, '0', 1))
# His note: the reggaeton riff follows the dembow (3 + 3 + 2 16ths, with the snare): A C D | A C A
RIFF3D = ln((0, '0', 0.75), (0.75, '3', 0.75), (1.5, '5', 0.5), (2, '0', 0.75), (2.75, '3', 0.75), (3.5, '0', 0.5))
PENTA = ln((0, '0'), (1, '3'), (2, '5'), (3, '7'), (4, '10'), (5, '12'), (6, '10'), (7, '7'))
BLUES = ln((0, '0'), (1, '3'), (2, '5', 0.5), (2.5, '6', 0.5), (3, '7', 1))
CALL = ln((0, '0'), (1, '3'), (2, '5'), (3, '7'), (4, '5'), (5, '3'), (6, '0', 2))
LAND = ln((0, '7'), (1, '5'), (2, '3', 2), (4, '7'), (5, '5'), (6, '3', 2))
MAJ = ln((0, '7', 0.5), (0.5, '9', 0.5), (1, '7', 0.5), (1.5, '4', 1), (2.5, '2', 0.5), (3, '0', 1))
AM = ['i', 'VI', 'III', 'VII']
LM = {
  'id': 'lesson-riffs', 'number': 9, 'title': 'Riffs and melodies', 'key': 'Am', 'numerals': True,
  'practice': 'Put on a groove in the Jam Room, turn on Key lock with Pentatonic, and make up a riff: start with one note and a rhythm, then add a second note, then a third.',
  'learn': [
    step('lm-learn-one', 'Riffs', 'One-note riff', 'A riff is a short tune that repeats, like a guitar riff or a synth hook.\nStart with ONE note. The rhythm is what makes it a riff.', rhythm=lp('lm-l-one', 'A', 'minor', ['i', 'VI'], RIFF1, of='key'), pad=True, show=True),
    step('lm-try-one', 'Riffs', 'Play a one-note riff', 'Just A: long, long, short.', tryText='Play the one-note riff on A.', rhythm=lp('lm-t-one', 'A', 'minor', ['i', 'VI'], RIFF1, of='key'), pad=True),
    step('lm-learn-two', 'Riffs', 'Two-note riff', 'Add a second note: C, three half steps up.\nTwo notes and a rhythm already sound like a song.', rhythm=lp('lm-l-two', 'A', 'minor', ['i', 'VI'], RIFF2, of='key'), pad=True, show=True),
    step('lm-try-two', 'Riffs', 'Play a two-note riff', 'A, A, C, A.', tryText='Play the two-note riff: A and C.', rhythm=lp('lm-t-two', 'A', 'minor', ['i', 'VI'], RIFF2, of='key'), pad=True),
    step('lm-learn-three', 'Riffs', 'Three-note riff', 'A third note: D. Go up and come back home.', rhythm=lp('lm-l-three', 'A', 'minor', ['i', 'VI'], RIFF3, of='key'), pad=True, show=True),
    step('lm-try-three', 'Riffs', 'Play a three-note riff', 'A, C, D, C, A.', tryText='Play the three-note riff: A, C and D.', rhythm=lp('lm-t-three', 'A', 'minor', ['i', 'VI'], RIFF3, of='key'), pad=True),
    step('lm-learn-penta', 'Pentatonic', 'The pentatonic scale', 'Those notes come from the minor pentatonic scale: A C D E G.\nFive notes that sound good over every chord in A minor.\nRiffs and solos in rock, blues, pop and hip hop live here.', rhythm=lp('lm-l-penta', 'A', 'minor', ['i', 'VI'], PENTA, of='key', span=2), pad=True, show=True),
    step('lm-try-penta', 'Pentatonic', 'Play the pentatonic', 'Up from A to A, then back down to E.', tryText='Play the A minor pentatonic up and back down.', rhythm=lp('lm-t-penta', 'A', 'minor', ['i', 'VI'], PENTA, of='key', span=2), pad=True),
    step('lm-learn-blues', 'Pentatonic', 'The blue note', 'Add one note between D and E: D♯ (or E♭). It is the blue note.\nSlide through it on the way to E; don\'t sit on it.', rhythm=lp('lm-l-blues', 'A', 'minor', ['i', 'iv'], BLUES, of='key'), pad=True, show=True),
    step('lm-learn-call', 'Phrases', 'Call and response', 'Melodies talk. Bar 1 asks a question: it climbs and stops up high, unfinished.\nBar 2 answers: it comes back home to A.', rhythm=lp('lm-l-call', 'A', 'minor', ['i', 'VI'], CALL, of='key', span=2), pad=True, show=True),
    step('lm-try-call', 'Phrases', 'Play call and response', 'Up A C D E (the question), then D C A (the answer).', tryText='Play the call, then the response.', rhythm=lp('lm-t-call', 'A', 'minor', ['i', 'VI'], CALL, of='key', span=2), pad=True),
    step('lm-learn-land', 'Phrases', 'Land on a chord tone', 'End a phrase on a note of the chord that is playing and it sounds finished.\nOver Am that is A, C or E. Over F it is F, A or C.\nHere both phrases land on C, which is in both chords.', rhythm=lp('lm-l-land', 'A', 'minor', ['i', 'VI'], LAND, of='key', span=2), pad=True, show=True),
    step('lm-learn-yours', 'Phrases', 'Make your own', 'Now make your own riff in the Jam Room.\nPick a groove, then turn on Key lock and choose Pentatonic: every key you can play will fit.\nStart with one note and a rhythm. Then add a second note. Then a third.', show=True),
  ],
  'levels': [
    play_level('lm-one', 'One-note riff', 'One note, a rhythm, over Am – F – C – G.', lp('lm-one', 'A', 'minor', AM, RIFF1, 90, 8, of='key'), groove='pop', pad=True),
    play_level('lm-one-sync', 'One-note riff, funky', 'Still one note, with a syncopated rhythm.', lp('lm-one-sync', 'A', 'minor', AM, RIFF1S, 96, 8, of='key'), groove='funk', pad=True),
    play_level('lm-two', 'Two-note riff', 'A and C.', lp('lm-two', 'A', 'minor', AM, RIFF2, 100, 8, of='key'), groove='rock', pad=True),
    play_level('lm-three', 'Three-note riff', 'A, C and D, locked to the reggaeton beat: play with the snare.', lp('lm-three', 'A', 'minor', AM, RIFF3D, 90, 8, of='key'), groove='reggaeton', pad=True),
    play_level('lm-penta', 'Pentatonic up and down', 'A C D E G A, and back.', lp('lm-penta', 'A', 'minor', AM, PENTA, 90, 8, of='key', span=2), groove='pop', pad=True),
    play_level('lm-blues', 'Blues riff', 'Through the blue note: A C D D♯ E.', lp('lm-blues', 'A', 'minor', ['i', 'iv'], BLUES, 96, 8, of='key'), groove='rock', pad=True),
    play_level('lm-call', 'Call and response', 'The question, then the answer.', lp('lm-call', 'A', 'minor', AM, CALL, 90, 8, of='key', span=2), groove='pop', pad=True),
    play_level('lm-major', 'Riff in C major', 'The major pentatonic (C D E G A) over C – G – Am – F.', lp('lm-major', 'C', 'major', ['I', 'V', 'vi', 'IV'], MAJ, 100, 8, of='key'), groove='pop', pad=True),
    level('lm-echo', 'Copy the riff', 'Listen to a pentatonic riff, then play it back.', 'echo', 'c', [{'text': f'Copy the riff ({len(t)} notes).', 'notes': t} for t in [['A3', 'C4', 'D4', 'C4'], ['A3', 'A3', 'C4', 'A3'], ['E4', 'D4', 'C4', 'A3'], ['A3', 'C4', 'D4', 'E4'], ['G4', 'E4', 'D4', 'C4'], ['C4', 'D4', 'C4', 'A3'], ['A3', 'C4', 'A3', 'G3'], ['D4', 'E4', 'G4', 'E4']]], echo='hint'),
  ],
}


# Lesson 12: Songs (his plan): graded play-alongs with YouTube videos, bar by bar. He picks each video and works out its
# chart (where bar 1 lands, tempo, chords) ahead of time. SAMPLE values below are placeholders until he sends real ones.
def song_level(id, title, blurb, labels='c', pass_=80, stars=1, unlisted=False, **song):
    return level(id, title, blurb, 'song', labels, [], song=song, stars=stars, **({'unlisted': True} if unlisted else {}), **{'pass': pass_})
# A song with the real piano part too (his Imagine request): the chords level `id`, and `id-piano` (same video and
# timing, the MIDI file's part, graded note by note, no pass mark). The start screen switches between the two.
def song_pair(id, title, blurb, piano, piano_blurb='Play the real piano part.', stars=1, piano_stars=2, **song):
    chords = song_level(id, title, blurb, stars=stars, **song)
    p = dict(song, part='piano', piano=piano)
    # The piano part isn't its own row in the song list (his call): the start screen's toggle opens it.
    return [chords, song_level(id + '-piano', title + ' · piano part', piano_blurb, pass_=0, stars=piano_stars, unlisted=True, **p)]
# Songs live in the Practice Room (his call: not a lesson; students pick a song, the teacher can assign "a song of your
# choice" by link). Written to lessons.json as `songs`; `stars` = how hard (1-3), for the chords and the piano part.
SONGS = [
    # His chart (Chart a song, tapped bars: Lean On Me wasn't recorded to a click). His 8 bars, played 4 times to cover
    # the 32 bars he tapped; the G on the last & of bar 7 is the G/B he asked for.
    song_level('ls-lean-on-me', 'Lean On Me - Bill Withers', 'Play the chords with the band.',
               video='gOZgo8gMIoM', beat1=0.63, bpm=72.73, key='C', part='chords',
               bars=[0.63, 3.99, 7.40, 10.86, 14.23, 17.64, 21.03, 24.40, 27.79, 31.16, 34.47, 37.72, 40.99, 44.36, 47.67, 50.99, 54.26, 57.53, 60.78, 64.04, 67.30, 70.62, 73.87, 77.15, 80.35, 83.61, 86.88, 90.15, 93.37, 96.65, 99.81, 103.05, 106.23],
               stars=2,
               chart='([C . . . C Dm Em F] [. . . . F Em Dm C] [. . . . C Dm Em Em] [. . . Dm . . . .] [C . . . C Dm Em F] [. . . . F Em Dm C] [. . . . C Dm Em G/B] [. . . C . . . .])x4'),
    # His chart (Chart a song, tapped beats: recorded to a click). His 4 bars, played 8 times (16 bars: verse and chorus).
    song_level('ls-stay-with-me', 'Stay With Me - Sam Smith', 'Play the chords with the band.',
               video='7hkL4zDCKhs', beat1=0.08, bpm=85, key='C', part='chords',
               chart='([Am . . . F . . C] [.])x8'),
    # His chart (tapped bars; he moved bar 1 back a bar to 0.03 s, so the first bar line is added before his tap list).
    # Intro + verse 1 = his 4 bars x3, then his chorus; verse 2 and two choruses fill his 32 tapped bars (the structure
    # checked against his MIDI: intro 4, verse 8, chorus 4). The MIDI (his work in progress) covers bars 1-16 so far.
    *song_pair('ls-let-it-be', 'Let It Be - The Beatles', 'Play the chords with the band.',
               piano={'midi': '/songs/let-it-be.mid', 'track': 'Grand Piano', 'bar1': 1, 'split': 53},
               piano_blurb='Play the real piano part (intro, verse and chorus so far).', stars=2, piano_stars=3,
               video='QDYfEBY9NM4', beat1=0.03, bpm=73.03, key='C', part='chords',
               bars=[0.03, 3.34, 6.64, 9.89, 13.17, 16.44, 19.57, 22.75, 25.95, 29.12, 32.25, 35.49, 38.73, 42.08, 45.38, 48.63, 51.94, 55.15, 58.42, 61.69, 65.00, 68.30, 71.65, 75.04, 78.42, 81.86, 85.21, 88.54, 91.84, 95.19, 98.54, 101.88, 105.21],
               chart='Intro: [C G] [Am F] [C G] [F C] Verse: ([C G] [Am F] [C G] [F C])x2 '
                     'Chorus: [Am G] [F C] [C G] [F C] Verse_2: ([C G] [Am F] [C G] [F C])x2 '
                     'Chorus: ([Am G] [F C] [C G] [F C])x2'),
    # His chart (tapped bars) for the first bars; the rest worked out from his MIDI (public/songs/imagine.mid, its bar 2
    # = bar 1): intro 4, verse 12 (ending F Am Dm7 F G G), verse 2, chorus (F G C E7 x3, F G C). 36 bars; his taps
    # cover 35 (the last bar follows the tempo before it). The piano part stops where the chart does.
    *song_pair('ls-imagine', 'Imagine - John Lennon', 'Play the chords with the band.',
               piano={'midi': '/songs/imagine.mid', 'bar1': 2, 'split': 48},
               piano_blurb='Play the real piano part.', stars=2, piano_stars=2,
               video='rAn-AWXtHv0', beat1=1.06, bpm=75.54, key='C', part='chords',
               bars=[1.06, 4.36, 7.60, 10.80, 13.94, 17.11, 20.25, 23.40, 26.55, 29.66, 32.91, 36.10, 39.28, 42.48, 45.61, 48.83, 52.13, 55.34, 58.51, 61.70, 64.88, 68.06, 71.21, 74.30, 77.47, 80.67, 83.84, 86.94, 90.23, 93.43, 96.57, 99.69, 102.84, 105.99, 109.16, 112.25],
               chart='Intro: ([C . . Cmaj7] F)x2 Verse: ([C . . Cmaj7] F)x4 [F Am] [Dm7 F] G G Verse_2: ([C . . Cmaj7] F)x4 [F Am] [Dm7 F] G G Chorus: ([F G] [C E7])x3 [F G] C'),
    # His chart (recorded to a click, 85.98 BPM, bar 1 at 0.09 s): C G Am F. His MIDI is that loop played twice (8 bars),
    # so the piano part repeats it (`loop`). 32 bars (about 1:30) until he says where the chords change.
    *song_pair('ls-champagne-problems', 'Champagne Problems - Taylor Swift', 'Play the chords with the band.',
               piano={'midi': '/songs/champagne-problems.mid', 'bar1': 1, 'loop': 8},
               piano_blurb='Play the real piano part (the same 8 bars over and over).', stars=1, piano_stars=2,
               video='g9aNdMLYUrk', beat1=0.09, bpm=85.98, key='C', part='chords',
               chart='(C G Am F)x8'),
    # His chart (recorded to a click, 112 BPM, bar 1 at 0.27 s) for the verse; the rest worked out from his MIDI (its bar 3 =
    # bar 1; the pre-chorus starts at bar 25 = 0:51.7, as he said). 108 bars: verse x6, pre-chorus, chorus (C Dm Am F)x2,
    # verse x3, pre-chorus, chorus, one verse line, bridge, pre-chorus (starting on Dm), chorus x4, last line ending on F.
    *song_pair('ls-stay', 'Stay - Rihanna', 'Play the chords with the band.',
               piano={'midi': '/songs/stay.mid', 'bar1': 3},
               piano_blurb='Play the real piano part.', stars=2, piano_stars=3,
               video='7aVS-6m_lDQ', beat1=0.27, bpm=112, key='C', part='chords',
               chart='Verse: ([C . . . . Dm . .] Am Am Am)x6 Pre-Chorus: F Dm Am Am F Dm G G Chorus: (C Dm Am F)x2 '
                     'Verse_2: ([C . . . . Dm . .] Am Am Am)x3 Pre-Chorus: F Dm Am Am F Dm G G Chorus: (C Dm Am F)x2 '
                     'Verse_3: [C . . . . Dm . .] Am Am Am Bridge: F Am Dm [Dm Em] F Am Dm Dm Pre-Chorus: Dm F Am Am Dm F G G '
                     'Chorus: (C Dm Am F)x4 Outro: C Dm Am F'),
]

# ---------------- Games (Lessons 1 and 2, his request) ----------------
# Note Rush / Chord Rush: a groove plays, a new prompt comes on every 1, and it speeds up until you're out of lives.
# Scored in points (no percent, no pass mark unless an assignment link sets a target score). `game` = play / name.
WHITE = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
def game_level(id, title, blurb, game, labels, prompts, **kw):
    return level(id, title, blurb, 'game', labels, prompts, game=game, section='Games', **{'pass': 0, **kw})
L1['levels'] = [v for v in L1['levels'] if v['type'] != 'game'] + [
    game_level('l1-game-play', 'Note Rush: Play it', 'A note name pops up on beat 1. Play it before the next one comes on beat 1, 2 bars later!', 'play', 'c',
               [{'text': f'Play {n}', 'answer': [n]} for n in WHITE]),
    game_level('l1-game-name', 'Note Rush: Name it', 'A piano key lights up on beat 1. Name it before the next one comes on beat 1, 2 bars later!', 'name', 'off',
               [{'text': 'Which note?', 'show': n, 'answer': [n]} for n in WHITE], choices=WHITE),
    # Falling blocks (his follow-up: a Guitar Hero style version for reps): a health meter instead of lives.
    game_level('l1-game-fall', 'Note Rush: Falling', 'Notes fall onto the line with the beat. Play each one as it lands!', 'fall', 'c',
               [{'text': n, 'answer': [n]} for n in WHITE]),
]
L2['levels'] += [
    game_level('l2-game-play', 'Chord Rush: Play it', 'A triad name pops up on beat 1. Play it before the next one comes on beat 1, 2 bars later!', 'play', 'c',
               build(CMAJ, text='{}')),
    game_level('l2-game-name', 'Chord Rush: Name it', 'A triad lights up on beat 1. Name it before the next one comes on beat 1, 2 bars later!', 'name', 'off',
               [{'text': 'Which triad?', 'chord': c, 'answer': [c]} for c in CMAJ], choices=CMAJ),
    game_level('l2-game-fall', 'Chord Rush: Falling', 'Triads fall onto the line with the beat. Play each one as it lands!', 'fall', 'c',
               build(CMAJ, text='{}')),
]

# ---------------- Games for Lessons 4, 5 and 11 (his round) ----------------
# Lesson 4: Note Rush on the black keys. Play it / Falling ask for either name (C♯ or D♭); Name it picks both names.
BLACK_ASK = [(x, n) for x in BL for n in (fx(x), fx(FL[x]))]
L4['levels'] += [
    game_level('l4-game-play', 'Black Key Rush: Play it', 'A black-key name pops up on beat 1. Play it before the next one comes on beat 1, 2 bars later!', 'play', 'c',
               [{'text': f'Play {n}', 'answer': [x]} for x, n in BLACK_ASK]),
    game_level('l4-game-name', 'Black Key Rush: Name it', 'A black piano key lights up on beat 1. Name it before the next one comes on beat 1, 2 bars later!', 'name', 'off',
               [{'text': 'Which black key?', 'show': x, 'answer': [BC[x]]} for x in BL], choices=BLACK_CHOICES),
    game_level('l4-game-fall', 'Black Key Rush: Falling', 'Black-key notes fall onto the line with the beat. Play each one as it lands!', 'fall', 'c',
               [{'text': n, 'answer': [x]} for x, n in BLACK_ASK]),
]

# Lessons 5 and 11: Chord Rush in Easy / Medium / Hard (his call): the chords that belong to the keys covered.
# Easy = the keys of F, G and D; Medium adds B♭, E and A; Hard adds E♭, A♭, D♭ and B (see TIER_MOVES for his swaps). No Name it here (his call).
MAJOR_KEYS = {  # I ii iii IV V vi (vii° left out: these lessons are major and minor chords and 7ths)
    'F': ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm'], 'G': ['G', 'Am', 'Bm', 'C', 'D', 'Em'], 'D': ['D', 'Em', 'F#m', 'G', 'A', 'Bm'],
    'Bb': ['Bb', 'Cm', 'Dm', 'Eb', 'F', 'Gm'], 'E': ['E', 'F#m', 'G#m', 'A', 'B', 'C#m'], 'A': ['A', 'Bm', 'C#m', 'D', 'E', 'F#m'],
    'Eb': ['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Cm'], 'Ab': ['Ab', 'Bbm', 'Cm', 'Db', 'Eb', 'Fm'], 'Db': ['Db', 'Ebm', 'Fm', 'Gb', 'Ab', 'Bbm'],
    'B': ['B', 'C#m', 'D#m', 'E', 'F#', 'G#m'],
}
SEVENTH = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7']  # the 7th on each of I ii iii IV V vi
TIERS = [('easy', 'Easy', ['F', 'G', 'D']), ('med', 'Medium', ['F', 'G', 'D', 'Bb', 'E', 'A']),
         ('hard', 'Hard', ['F', 'G', 'D', 'Bb', 'E', 'A', 'Eb', 'Ab', 'Db', 'B'])]
def tier_chords(keys, sevenths=False):
    out = []
    for k in keys:
        for c, q in zip(MAJOR_KEYS[k], SEVENTH):
            name = (c[:-1] if c.endswith('m') else c) + q if sevenths else c
            if name not in out:
                out.append(name)
    return out
# His round: G♯m and C♯m are Hard only; Fm, A♭ and D♭ come in at Medium (both Chord Rush and 7th Rush).
# Later round: F♯m is too tricky a shape for Easy (it comes in at Medium with the keys of E and A).
TIER_MOVES = {'easy': (['F#m'], []), 'med': (['G#m', 'C#m'], ['Fm', 'Ab', 'Db'])}
SEVENTH_OF = {'F#m': 'F#m7', 'Fm': 'Fm7', 'Ab': 'Abmaj7', 'Db': 'Dbmaj7', 'G#m': 'G#m7', 'C#m': 'C#m7'}  # ii / IV / IV / iii / iii
def tier_set(tid, keys, sevenths=False):
    ch = tier_chords(keys, sevenths)
    drop, add = TIER_MOVES.get(tid, ([], []))
    f = (lambda c: SEVENTH_OF[c]) if sevenths else (lambda c: c)
    return [c for c in ch if c not in [f(x) for x in drop]] + [f(x) for x in add if f(x) not in ch]
# The blurbs say how many black piano keys to expect, not a list of keys (his call).
TIER_WORDS = {'easy': 'Chords on mostly white piano keys', 'med': 'Chords with more black keys', 'hard': 'Chords with lots of black keys'}
TIER_WORDS7 = {k: v.replace('Chords', '7th chords') for k, v in TIER_WORDS.items()}
def rush_set(pre, what, sevenths):
    out = []
    for tid, tname, keys in TIERS:
        ch = tier_set(tid, keys, sevenths)
        w = (TIER_WORDS7 if sevenths else TIER_WORDS)[tid]
        out += [
            game_level(f'{pre}-game-{tid}-play', f'{what}: Play it · {tname}', f'{w}. A chord name pops up on beat 1. Play it before the next one comes on beat 1, 2 bars later!', 'play', 'c',
                       build(ch, text='{}')),
            game_level(f'{pre}-game-{tid}-fall', f'{what}: Falling · {tname}', f'{w} fall onto the line with the beat. Play each one as it lands!', 'fall', 'c',
                       build(ch, text='{}')),
        ]
    return out
# The Speed Round becomes a scored game (his call): `top` right answers in 60 seconds = 🤯 (15,000 points).
# The old % Speed Round (l5-speed) stays in the data, unlisted, so old codes still show it.
for v in L5['levels']:
    if v['id'] == 'l5-speed':
        v['unlisted'] = True
speed_game = lambda id, title, blurb, chords, top: game_level(id, title, blurb, 'speed', 'c', [{'text': sym(c), 'chord': c} for c in chords], seconds=60, top=top)
L5['levels'] += rush_set('l5', 'Chord Rush', False) + [
    speed_game('l5-speed-game', 'Speed Round', 'Play as many major and minor chords as you can in 60 seconds. Skip one if you get stuck.', SPEED, 40),
]
L8['levels'] += rush_set('l8', '7th Rush', True) + [
    speed_game(f'l8-speed-{tid}', f'Speed Round · {tname}', f'{TIER_WORDS7[tid]}: play as many as you can in 60 seconds. Skip one if you get stuck.', tier_set(tid, keys, True), 30)
    for tid, tname, keys in TIERS
]

d['lessons'] += [L2, L3, L4, L5, L6, LR, LB, LM, L7, L8]
d['songs'] = SONGS
# Level ids must be unique (they live in codes).
ids = [l['id'] for les in d['lessons'] for l in les['levels']] + [l['id'] for l in SONGS]
assert len(ids) == len(set(ids)), ids
json.dump(d, open(p, 'w'), indent=2, ensure_ascii=False)
open(p, 'a').write('\n')
print(len(d['lessons']), 'lessons', len(ids), 'levels')
