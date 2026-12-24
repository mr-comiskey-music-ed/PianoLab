# PianoLab build history

The full CLAUDE.md as it stood on 2026-12-10, before it was slimmed down. Every round of Mr. Comiskey's feedback, the
merges to main, and the detailed reasons behind each feature. Not loaded automatically: open it when a task needs the
backstory (why something works the way it does). New history goes at the end.

---

# PianoLab

Piano learning app for Mr. Comiskey's high school classes. The full plan is `SPEC.md`; read it before big changes.
Drills are the means; students making music is the goal.

## Hard constraints
- **No student data, ever.** No accounts, no backend that stores student work, no analytics. Work leaves the app only as a
  base64 **code** pasted into Google Classroom. The student types their name when making the code and it lives ONLY inside
  the code (like SynthLab); the app never stores it. Older codes with no name still work; the batch view then uses any text
  pasted next to the code.
- Only things kept in the browser: autosave (`pianolab:v1:autosave`), latency (`pianolab:v1:latency`), personal bests
  (`pianolab:v1:best`), Custom Synth patches (`pianolab:v1:synths`: sound settings + patch names), welcome seen (`pianolab:v1:welcomed` = "1"),
  the Reps practice log (`pianolab:v1:reps`: dates, drill ids, loops, seconds, tempo; his OK), assignment step memos
  (`pianolab:v1:steps`: per link checksum, the day first opened, performances saved, code copied; 20 links; his OK).
  The colour-way (`pianolab:v1:colors` = "lt" for Lane Tech colours; nothing saved for the default).
  Never a student name.
  A Sandbox recording lives in memory only (gone on reload) unless saved as a code/link/.mid. "Restore your last session?" prompt first; autosave stays off until answered.
- **Chromebooks first**: each student has a Chromebook, a **25-key USB MIDI keyboard** and headphones. Keep it light and
  fast. Sounds load only when picked. Mobile is nice-to-have only.
- No traditional notation. MIDI-block notation, chord names, roman numerals only.
- Roman numerals: always shown on the chord strip and in Practice's centre display (his call; the old "hidden in Lessons
  1-2" rule is retired). No Home/Away/Tension function labels anywhere (removed at his request).

## Stack (same as SynthLab/AudioPlot)
- Vite + React 19 + TypeScript, Tailwind 4, Tone.js. Sounds load only when picked.
- `npm run dev` (port 3000), `npm run build`, `npm run lint` (tsc), `npm test` (vitest: codes, grading, batch, autosave).
- Vercel (`vercel.json` = SPA rewrite, same as AudioPlot). Proposed domain `pianolab.mrcomiskey.com`.
- Content is data: `src/data/lessons.json` (Learn steps + levels), `src/data/pattern.ts` + `pattern.example.json`
  (the pattern format, used from Phase 3). Adding a level/song means editing a list.
- Notes are MIDI numbers inside the app (60 = C4). 25-key view = C3-C5 (`src/utils/music.ts`).
- Inputs: Web MIDI, computer keyboard (A row = white, W row = black, Z/X = octave), touch/mouse (`src/input/`).

## Reused from other apps (copied, not shared packages)
- `src/audio/synthEngine.ts` = SynthLab's engine. **Local changes**: glide (see Square Bass below); `setOutput()` so it feeds the Mix panel; notes
  start/stop at `Tone.immediate()` instead of `Tone.now()` (no 100 ms look-ahead on played keys); and `setPitch` sets the
  new pitch at that same moment (`setValueAtTime`, not `.value`, which lands at Tone.now(): every synth note began 100 ms
  at the voice's previous pitch, his "jumping back to a lower note" report on Lesson 1's alphabet demo). Optional `at` for
  scheduled notes. Re-copy and re-apply all of these if SynthLab's engine improves.
- `src/utils/codec.ts` = AudioPlot/SynthLab code compression (deflate-raw + base64url + checksum), new submission format.
- `src/utils/autosave.ts`, `batch.ts`, `components/SaveUI.tsx`, `Modals.tsx` follow SynthLab's autosave and batch grader.

## Code format and versioning
- Submission code: `v1.<compressed>.<checksum>`. The leading `v1` is the format version.
- Never change what an existing key means. Add keys; bump the version only if unavoidable; keep a decode branch for every
  version ever shipped. `codec.test.ts` has a frozen v1 code that must keep decoding.
- **Level ids and lesson ids are saved in codes. Never rename or remove one.**
- Grades are percentages, no stars. A prompt earns full credit on the first try and half credit on the second (`credit()` in
  `grading.ts`). Level pass mark is per level (default 80). **50% floor**: a completed attempt never
  records below 50%; student sees the floored grade; batch view shows floored + raw (teacher only); the floor never
  changes pass/fail (pass uses raw). Code stores the raw score.
- Class average leaves out obvious failed attempts (all raw scores under 25).

## Note labels (important teaching rule)
Note names must NOT sit on the keys all the time; naming notes is the material. Each level in `lessons.json` has `labels`
(`all` / `c` / `off`): the easiest setting allowed and the starting one. Students can go harder, never easier (the
"Challenge Yourself" buttons: Show Note Names / Show Cs / Hide Note Names; no extra explanation text). Name It
levels are always `off`. Learn shows no labels or highlights while a student is working something out; only the note the
app is playing is lit and labelled. Practice lets students choose. Do not light up the answer when asking to identify a key.
Learn steps only get a "Show me" demo when it teaches something (no demos for "play any D").
Learn steps with `show: true` are show and tell (the musical alphabet): the demo plays by itself with names on every key
(`labels: "all"`), no "now you try". Next step also appears in the center once a step is done. Leaving a step stops its demo.

## Design tokens - defined in `src/index.css`
- **Colour-ways (his pick, 2026-12-04): Slate & Rust** is the default: panels `#f4f4f2`, page `#e5e6e4`, lines `#d3d5d2`
  / `#adb0ac`, slate text/bars `#575b5a` muted, `#3f4546`, `#2e3335`, `#202426`, `#16191a` (Stage), `#0d0f10` (black keys);
  accent rust `#c4703f` with `#fff6ef` text, darker `#a35a2f`, `#7d4424`. The token names are still the old walnut ones
  (`wal1-3`, `brass`, `brass2`...) so the code didn't change; "brass" means the accent colour. Extra tokens: `tint`,
  `tint2`, `press`, `litkey`, `keywhite`, `hover`, `dimw`, `dimb`, `wood`. **Never hard-code a theme colour**: use the
  tokens (canvas: `themeColor()` in colors.ts; SVG: `style={{ fill: 'var(--color-…)' }}`). Pitch colours, the green/red
  right/wrong boxes and the Oct button lights are not theme colours.
- **Lane Tech colour-way** (his "fun button"): the LT monogram button right of "?" in the top bar (phones: ⋯ menu, "Lane
  Tech colours" / "Usual colours") sets `data-colors="lt"` on `<html>` (`utils/colorway.ts`, `components/LtMark.tsx`):
  green `#1e4421`/`#163418`, gold `#f2b52b`, near-white panels. Remembered in `pianolab:v1:colors` ("lt"); the favicon
  and top-bar logo switch too (`public/favicon.svg` slate tile + rust notch keys, `public/favicon-lt.svg` green + gold).
- Fonts: **Barlow** (body), **Barlow Semi Condensed** (headings/numbers). Nothing else.
- Wood (`.wood`, `.wood-v`): ambientCG "Wood 067" walnut photo (CC0, `public/textures/`, ~100 KB) tinted by `--color-wood`.
- Pitch colours (`src/utils/colors.ts`): C-to-B round the colour wheel like Shared Piano, slightly toned down. Piano-roll
  notes use them (keys stay plain for now). Roman numerals will use the C major scale's colours (`DEGREE_COLORS`).
- Layout: walnut top bar with tabs Learn / Practice / Challenges / Sandbox / Jam Room / Grade Report; left panel
  (lesson picker, instructions, scores, Challenge Yourself); center (stage/waterfall/piano roll, readout bar, piano); right panel
  (sounds + Mix icon, metronome, credits). The piano is always the main view, except on the Grade Report page.
- **The typing keyboard always belongs to the piano.** Only real text boxes take letter keys; sliders, knobs and buttons
  let go of focus after a mouse drag/click (`useInputs.ts`). Keep it that way for any new control.

## How Mr. Comiskey works (important)
- Very little coding knowledge. Explain in plain words, keep changes small, say what to click when something needs testing.
- He tests on **Vercel preview links** from the branch, on a real Chromebook with a 25-key MIDI keyboard.
- **Work on a branch. Never push or merge to `main` unless he says so.** When he says "merge to main", merge right
  away, whatever the time or day: don't ask about class or students (his override, 2026-12-04; he judges whether it's
  safe). Do not open a PR unless asked.
- Suggest ideas and angles before building. Ask before big changes.

## Status
Phase 1 (Foundation) built: piano with 3 inputs, latency check, sound engine + Mix, Lesson 1 Learn and 4 Challenge levels,
codes, batch grading, autosave, Sandbox.
**Phase 2 (Chords) built** (all at once, his choice): Lessons 2-6 in `lessons.json` (written by a script; edit the JSON),
lesson picker (all lessons open; later the teacher's assignment link can decide), chord detector, chord strip, Smooth Mover.
- Theory: `src/utils/chords.ts` (parse "Dm"/"F#"/"Bdim", voicings, keys, numerals, `detectChord`, `matchesChord`,
  `smoothestVoicing`). `detectChord` names extended chords too (6, 7, maj7, m7, m7♭5, °7, sus2/4, add9, 9, 11, 13, 7♭9...,
  5th-less forms; the bass picks between readings; slash chords like C7/E) with numerals like V7, ii7, viiø7.
  Tests: `chords.test.ts`, and `lessons.test.ts` checks every lesson's content.
- A chord counts in any octave or inversion with no extra notes (his choice); doubling is fine. Lesson 6 levels with
  `inv` require the right bass note. B° is shown in Learn but not tested in Lesson 2 (it appears as vii° in Lesson 3).
- Chord input (`chordInput.ts`): judged once 3+ keys are held steady ~90 ms; one chord = one answer; let go of all keys
  before the next try. Mouse can't hold chords; MIDI, computer keys and touch can. **Listeners must be created once per
  screen (`useChordWatcher`, `useNoteListener`), never re-subscribed on every render**: that once let a real keyboard's
  separate note messages judge one chord twice ("That is C major, not G major" right after a correct C). `e16` tests it.
- Challenge question order (`utils/shuffle.ts` `shuffleNoRepeats`): shuffled, but the same question never comes twice in a
  row, and a new try doesn't open with the question the last try ended on. With only two answers (Lesson 1's F/C
  levels) that means they alternate. Smooth Mover keeps its written order. `shuffle.test.ts` checks every level.
- Learn show steps: the demo button says "▶ Play example". Try steps with a demo have "▶ Show me" on the Stage.
- No Start / Restart / Show me buttons above the piano (removed at his request): Challenges' Start and Restart are on the
  Stage (Restart under the progress bar during a run); Learn's Show me is on the Stage. `ModeParts.start/restart` are unused.
- Demos: an entry ending "*2" is held twice as long (the note the counting stops on). Steps can write words on keys
  (`tags: {"C4": "Root", "E4": "3rd", "G4": "5th"}`; `keyText` on the Piano), moved with the demo's octave shift.
- Interval tries (`tryInterval: 4`): two piano keys held together that many half steps apart, each on a new bottom note
  (the chord listener judges at 2 keys for these steps). Lesson 5 starts with major 3rd (4) and minor 3rd (3) steps, then
  builds chords as "major 3rd + minor 3rd" / "minor 3rd + major 3rd" with Root / 3rd / 5th on the keys.
- Wording: "piano key" wherever "key" could mean a musical key (Lesson 4 especially).
- Learn demo label row on the Stage (`DemoRow`): letters without octave numbers; a two-note entry shows "C + E"; a chord
  shows its short name with the long name under it ("C" / "C major"); a chord/interval after counted notes, and any rest
  (`"_"`, `"_*2"`), gets a wide gap; tagged notes (Root/3rd/5th) are in their pitch colours. Key tags on the piano are
  pills in the note's pitch colour (same colours as the Sandbox roll).
- Challenge feedback: green box when right ("✓ Right!", or the answer for Ear Check), red box with a tip when wrong
  (short + long names: "That is C (C major), not C♯m (C♯ minor)"). Level list = one line per level so 6 fit a Chromebook.
- Listening levels (Ear Check, and nameChord with `playChord`): answer buttons stay closed until the chord has started
  playing; Ear Check shows and plays the right answer for ~1.8 s before the next question (buttons closed meanwhile).
  Questions can carry their own `choices` (Lesson 5 "Name the chord": 5 per question).
- Lesson 5 Learn order: major 3rd, try, minor 3rd, try · Chord names (D vs Dm) · Hearing it (long chords, pause between
  the D pair and the A pair) · Building chords · Build anywhere · More chords. Lesson 5 Challenges (8): Major and minor
  3rds · Major or minor? · Name major chords (`l5-name-major`) · Build major · Name minor chords (`l5-name-minor`) · Build
  minor · Name major and minor chords (`l5-name-heard`) · Play major and minor chords (`l5-build-mixed`). Short names
  ("Play Dm."). Name levels: the chord plays and lights up; 4 choices (kept easy: common chords) in A-G order
  (A, B♭, B, C, C♯...; major before minor on the same root); the mixed one always includes the same root's other quality.
- Lesson 6 Learn step 1: inversions shown low on the keyboard (C3 up), climbing, with coloured Root/3rd/5th tags; the
  Stage names each one ("C major, 1st inversion"). Sentences starting with a number ("1st inversion…") get their own line.
- Chord strip chords (Practice, Sandbox, Learn Stage strips) sound only while held: pointer down/up on a chord, or
  number keys 1-7 down/up (20 s safety cut-off).
- Lesson 4 levels: Half steps · Find the black keys (starts at Cs only) · Name the black key. (`l5-thirds` is a halfStep
  level with step 3/4.)
- `lessons.test.ts` also checks each lesson's Learn sections come in one run (the step list groups by section).
- Level types: findIt, nameIt, buildIt, nameChord (name / numeral / inversion via `choices`), halfStep,
  earCheck (major/minor, "Hear it again"), smooth (Smooth Mover: right chord AND fewest half steps from the lit chord;
  result shows half steps moved vs the smoothest possible). Choice-button answers don't flash the keys.
  Smooth Mover: replaying the lit chord (to place your hand) is ignored, no penalty; the "smoothest" target is chosen
  among voicings that fit on the keys on screen (`smoothestVoicing(from, c, range)`), and the start chord is moved into
  view, so a move never sends you off the keyboard. `e22` tests both.
- What you played: Practice's centre shows the last thing played, big: a chord (symbol, full name, inversion or bass, and
  its Roman numeral in the strip's key, in its degree colour) or a single note. A chord stays "the last thing" while its
  notes are let go unevenly; it changes only when a new chord forms or a new note starts from silence. The readout bar
  above the piano no longer shows "Last note"; only the Sandbox shows the chord there (its centre is the roll). No chord
  names in Challenges.
- Chord strip: Practice (Lesson 2+) and Sandbox only (in Learn it would give answers away); key picker, degree colours,
  numerals always shown (no checkbox). Hold a chord (or hold 1-7): one chord at a time (the last is cut off), voiced from
  a low I upward (I in octave 3, roots climbing) so there's no jump down. Strip chords go straight to the sound engine,
  not the piano: they never count in Learn/Practice/Challenges and the Sandbox doesn't record them.
- The middle area: suggested name **the Stage** (my suggestion, not yet confirmed by him; `data-testid="stage"`).
- Learn layout: the explanation ("say") sits on the Stage right above "Now you try", **one sentence per line**
  (`sentences()` in ModeLearn splits on sentence ends and on "\n"); the left panel only has the step list and Back/Next.
  Demos shift by whole octaves to stay on the keys on screen.
- Learn show steps can put chord strips on the Stage (`strip: ["C"]`, or two: `["C","G"]` with `demoKeys` saying which
  strip each demo chord belongs to); the chord playing lights up; click a chord to hear it. Used in Lesson 2 (Chords in a
  key, A minor) and Lesson 3 (numerals, I–V–vi–IV, the same in G, A minor). Strips are never on try steps (answers).
- Progression tries (`tryProgression` + `tryKey`): play the chords one after another; numeral chips fill in; a wrong or
  out-of-order chord is named with its numeral and the next numeral is given. Lesson 3: I–V–vi–IV, I–vi–IV–V in C, and
  i–VI–III–VII in A minor.
- Lesson 2 (now "White-key triads"): triad / third / root, 3rd, 5th language; "Build 4 triads" accepts any white-key
  stacked triad (root, skip, 3rd, skip, 5th; `tryTriad`), each on a different root; hints say "Find a D and build the
  triad up from there". Levels in order: Name C, F and G (`l2-name-cfg`) · Build C, F and G · Name all white-key triads ·
  Build all white-key triads. "Chords in A minor" level removed (same as Build all). Lesson 3 is "Roman numerals": Play
  the numeral · Name the numeral · Numerals in A minor (`l3-function` removed). His addition (other keys, C/G/F/D only, buttons, no piano: `quiz` type; a wrong answer shows the key's chords via the prompt's `tip`): Chords in other keys (`l3-key-chord`, "What is ii in G major?", 4 chord choices) · Numerals in other keys (`l3-key-numeral`, "What is Am in G major?", I–vi buttons), after Name the numeral. Removed ids never reached students.
- Black keys (Lesson 4+, and Sandbox): names on black keys when names are showing ("C♯" over "D♭"); black keys count as
  answers. Flats are read as sharps internally (`pcOf`).
- Per-lesson Learn: autosave keeps `learn: {lessonId: {done, step}}` + `lessonId` (old Phase 1 saves still load). Codes:
  new key `L` = lesson ids with Learn finished; `l` still means Lesson 1. Grade Report and batch view group by lesson
  (batch row = one chip per lesson: average, • = Learn finished; open a row for each level).
Sounds (all decided by Mr. Comiskey; no more comparing, the Compare box is gone): **Grand Piano** = Accurate-Salamander
(CC BY 3.0, ~8.5 MB in `public/samples/accurate-salamander/`, 5 velocity layers). **Electric Piano** (id `rhodes`) =
jRhodes3d (CC BY-NC 4.0, ~1.8 MB; bell attack tamed with a -4 dB dip at 2.5 kHz + roll-off above 6 kHz; he likes it now).
Removed: Salamander (Tone.js), Splendid Grand (and smplr), Wurlitzer. **Soft Piano** (id stays `felt`): Accurate soft
layer, low-pass 1.4 kHz, -5 dB at 550 Hz, own reverb, and generated tape hiss (does most of the work) with only a few faint
crackles, fading in while playing and out ~1 s after (`makeHissBuffer`; hiss cut ~9 dB on 2026-12-04, his "too much" report).
**Synth Keys**: Warm, Bright, Pad (now **muffled strings**, his 2026-12-04 request: two detuned saws, dark 4-pole filter
that barely moves (the old square pad's filter swell was harsh), bowed attack, `PAD_EXTRAS` in audioEngine = ensemble
chorus + delayed vibrato, Pad only), Custom Synth. **Square Bass** (id `bass-square`, Bass list, his SynthLab settings
2026-12-04, `SYNTH_SQUARE_BASS`): mono, 20 ms glide. **Glide fix** (synthEngine, PianoLab changes): mono glide only when keys
overlap or the gap is under 40 ms (`LEGATO_GAP_MS`; SynthLab glided during the old note's release tail too), and slides
start at Tone.immediate() (they started 100 ms late, so overlapped notes hung on the old pitch). All samples hosted with the app.
Switching sounds: the old sound keeps playing until the new one has loaded; each note's release goes to the instrument
that started it (`noteVoice`), so no stuck/mixed notes. Drum samples likewise load only when a groove is first needed. Sounds still load only when picked (25 Chromebooks pulling ~12 MB
each at the start of class would choke school Wi-Fi).
MIDI controllers: their octave buttons send nothing; the view follows the first out-of-view note by the fewest whole
octaves (`startFor`), matching one press of the controller's octave button.
Mix sliders: double-click resets to default.
Right panel controls must be defined OUTSIDE components (the Slider once lived inside RightPanel and broke click-and-drag).
Metronome: wood block only (chosen by Mr. Comiskey; no sound menu); compact (icon on/off button redrawn from his SVG so
the arm can swing, BPM box + slider, volume knob: 100% default, value bubble while dragging, double-click resets).
Mix: behind a small faders icon at the top right of the Sound box (not essential, so low-key).
Grade Report tab (like SynthLab): Get my code (`CodePanel`) and the teacher's batch grader. No Teacher button in the top bar.
Sandbox (`ModeSandbox.tsx`, `PianoRoll.tsx`, `utils/performance.ts`): records only while its tab is open; Save performance =
code (key `p`, name inside), link (`?perf=`, no name) or .mid; Clear. Batch view can play a performance back.
MIDI import (`utils/midiImport.ts`, no library): type 0/1 .mid, tempo changes respected, all tracks merged, drums
(channel 10) left out, sustain pedal lengthens notes, leading silence trimmed, cut at the Sandbox limit (3 min / 2000
notes). It replaces the current performance (asks first) and waits at the start ("Ready. Press Play back").
Sandbox left panel is kept short so it fits a Chromebook screen: one-line description, length only (no note count), the
label buttons are headed "View:" there (`labelControl.title`), "Challenge Yourself" elsewhere.
Piano roll (Shared Piano style): its own "roll clock" runs while you play, keeps going 1.2 s after the last key is let go,
then glides to a stop over 1.6 s (`TAIL`/`GLIDE` in `PianoRoll.tsx`); notes keep real timing for play back/MIDI.
Scroll/drag to look back ("Back to live" returns); scrolling plays the keys the line crosses, like play back (held while
the line sits in a note, let go 0.5 s after scrolling stops). Play back starts from the scrolled-to spot; the button is
Play back / Pause / Resume, and the space bar toggles it (Sandbox only, not while typing). A new note jumps back to live
and ends a paused play back.
Name boxes in code makers say "Your Name".
No browser pop-ups (`window.confirm`/`alert`): they freeze the page while open, which Vercel's speed check (the "INP
Issue" box on preview links) reports as a ~1 s slow button. "Are you sure?" questions are asked in the panel instead
(Sandbox Clear / import-over-a-recording: Clear-or-Replace / Keep it; Custom Synth delete: click × twice).
Oct -/+ buttons light up like the class MIDI keyboards: plain at home (C3-C5), green 1 octave, yellow 2, red 3, on the
button in the direction you moved (`octColor` in App.tsx).
Mix panel floats over the sound list (doesn't push it down).
Off-screen notes: when play back/scrubbing sounds notes outside the 25 keys on screen, the Oct button in that direction
flashes brass and a label says "Notes playing higher up: press Oct +" (or lower/Oct −). The roll draws such notes as thin
bars on the right edge (higher) or left edge (lower).
Learn "find another X in a different place" needs a different key; the same key again gets a hint.
Metronome: arm swings in time with the clicks (`engine.metroPosition()`), BPM box drags up/down or double-click to type
(40-200), volume 0-150% (squared gain so 150% sounds about half again as loud). On = brown button with brass icon.
Lit keys: soft breathing glow + warm gradient (`.lit` in `index.css`), never a hard growing outline.
Custom Synth: SynthLab's Modern Synth panel (`src/synthlab/`, copied, see its README; its `compact` prop hides the title
bar and Master Vol and shortens the displays; filter display 1.5x the scope) in a pop-up between the top bar and the piano
(never covers either) so students keep playing. One header row: Start from (Warm, Bright, Pad, Plain saw; all poly,
because the app is about chords - no mono leads), My sounds, name + Save. Shrunk to fit so it never scrolls (down to 50%). "Custom Synth" in the sound list opens it. Patches save to the browser.
Rhodes now has all 5 velocity layers (~1.8 MB); top notes missing a layer borrow the nearest layer of the same note.
Metronome sounds are in `audioEngine.ts` `tick()`.

**Phase 3 (Time) built** (all at once, his choice; timed activities live inside the lessons):
- Pattern engine `utils/patternEngine.ts` (pattern -> timeline of hits; one chord per bar; textures, rhythms, voicings
  root/smoothest kept on C3-C5). Timing judge `utils/timing.ts`: the first key of a chord counts, other keys within 80 ms
  belong to it; Perfect ±50 ms, Good ±100 ms, Early/Late up to ±220 ms; latency is taken off first. Grade = half timing
  + half notes (his calls): timing Perfect 1, Good 0.8, Early/Late 0.5, slid in 0.33, Miss 0. **Wrong notes = Miss** (in the
  tally AND no timing credit), same as not playing. **Slid in**: first keys near the beat but not the chord, then the
  right chord held within 0.4 s (`SLIDE_MS`; uses `getHeld`) = Early/Late in the tally, right notes, 0.33 timing.
  Notes credit can be finer (`checkNotes`): **Smooth levels** (pattern voicing `smoothest`) judge the move from the chord
  the student actually played (so Chord Names Only really tests it): smoothest = 1, second-smoothest = 0.75 ("Almost
  smooth"), bigger = 0 ("Not smooth", a Miss); the first chord (or one after an unplayed chord) can be any voicing
  (`moveSizes` in chords.ts). **Not smooth** (right notes, big move) is now worth 25% of the chord (timing and notes,
  `partial`, under Early/Late; his call). Wrong chords can be fixed for half the chord's length (at least 0.4 s,
  `slideMs`). Root-then-chord patterns (bassChord/broken): the root beats also accept the whole chord in any inversion
  (`alt`), since Chord Names Only can't show it's just the root (his "inversions not accepted" report on l3-play-doowop).
  Falling Note Blocks show each note's name near the bottom of its block, spelled for the key (B♭ in F).
  Pops say e.g. "Perfect! · Almost smooth", "Not smooth", "Wrong notes". Result screen:
  Perfect · Good · Early/Late · Miss. Tests: `timing.test.ts`, `e31`.
- **Timing clock (fixed after his Chromebook test: he was "early" while with the click).** Two bugs: (1) every played key
  used `Tone.now()`, which is 100 ms in the future (Tone's look-ahead), so students heard their own notes late and pushed
  early; live notes now use `Tone.immediate()`. (2) The latency check compared taps on `Tone.now()` with clicks on the
  audio clock, adding ~100 ms to every latency. Now everything uses when a sound is HEARD on the `performance.now()` clock
  (`engine.audioToPerf`: audio clock + the device's output delay): the latency check's clicks, the timed level's clicks
  (`scheduleBeatClicks` returns `firstHeardAt`; the waterfall and judge start from it), and "Listen first" (notes start
  early by `outputDelayMs()`). Latency is saved as `"2:<ms>"` in `pianolab:v1:latency`; old plain numbers (inflated) are
  ignored, so everyone re-checks. `e29` tests the chain (40 ms keyboard delay -> latency 40 -> all Perfect). Test hook
  `window.__clicks` (latency check click times).
- Progression Play (`type: "play"`, `components/PlayLevel.tsx` + `Waterfall.tsx`): blocks in the bar's degree colour fall
  onto a brass line above the keys; bar labels show chord + numeral. Start screen: tempo (never slower than the level or
  the assignment), Show = Falling Note Blocks / Chord Names Only (the level's `screen` is the most help allowed; "Nothing (memory)" removed at his request),
  Listen first, Start. 4-click count-in shown as 1-2-3-4 (his call: how you'd count a band in; wood block, on the audio clock), Perfect/Good/Early/Late pops, Stop. The
  global metronome is turned off for it. Result shows Perfect/Good/Miss, timing % and right-notes %.
- Echo (`type: "echo"`, prompt `notes`): the app plays a short tune, then the student plays it back (any octave, same
  order). "Difficulty" (his wording): See Notes (keys light) / See First Note (only the first key lights) / By Ear (no
  lights, 2 replays); level `echo` is the easiest allowed. Restart during an Echo goes back to the start screen (to
  change the difficulty); other levels start over right away.
- Speed Round (`type: "speed"`, `seconds`, `target`): Build It rules, as many as possible; wrong = try again, Skip
  button; grade = right answers / target (max 100%).
- New levels (appended, ids saved in codes): `l1-echo`, `l2-play-roots`, `l2-play-cfg`, `l3-play-pop`, `l3-play-doowop`,
  `l5-speed`, `l6-play-smooth`. Lesson 5 has 9 levels; the level list was tightened so it still fits a Chromebook.
- His feedback round 2: "Falling Note Blocks" / "Chord Names Only" (Chord Names Only = full-width bands across the
  Stage, named in the middle, so they don't look like a piano key; the Perfect/Miss pop moves to the top there). Beat lines
  across the waterfall in every mode: beat 1 (bar line) thickest, beat 3 medium, beats 2 and 4 thin (count-in included).
  Lesson 2's timed levels are 8 bars, so missing one chord
  still passes (88%): Roots in time (whole) · C, F and G in time (whole notes now) · C, F and G: half notes
  (`l2-play-cfg-half`, new). Latency reminder: if at least 70% of presses are on the same side and the middle offset is
  70 ms or more (`steadyOffset` in timing.ts; compares to the nearest hit up to half a beat away, so a latency setting
  that is far off still shows), the result screen says "You were usually about N ms late/early..." with a Check latency
  button (`ctx.openLatency`).
- Smooth moves in time (Lesson 6, his plan, 16 bars each, whole notes, smoothest voicing, rising difficulty):
  `l6-play-smooth` I-IV-V-I in C · `l6-play-smooth-c6` all six (I-vi-ii-V-I-iii-IV-V) in C · `l6-play-smooth-g` I-IV-V-I in G
  · `l6-play-smooth-f` I-IV-V-vi in F · `l6-play-smooth-a` I-IV-V-I in A · `l6-play-smooth-d6` all six in D. Lesson 6 has 9
  levels (fits). Equal-distance moves pick the voicing nearest where the hand started (`smoothestVoicing(..., anchor)`),
  so a long progression doesn't creep up the keyboard (C: CEG > CFA > DGB > EGC, then the same loop).
- Timed level start screen: the chords are written short when they loop ("A – D – E – A × 4 · 16 bars", `chordSummary`
  in patternEngine.ts), and the grading rule is its own line: "80% to pass, half on timing, half on correct notes".
  Latency reminder and the latency check's intro: one sentence per line, short. Lesson 6 timed titles shortened to fit
  one line: Smooth: C major · Smooth: all of C · Smooth: G/F/A major · Smooth: all of D (ids unchanged).
- Latency check result says "Steady ✓", or (taps wandering more than 30 ms around their own middle, `tapSpread` in
  timing.ts) "Your taps were uneven..." with Try once more. Being steadily early/late is fine (that IS the latency).
  First timed challenge: if latency was never checked on this device, the start screen asks for it first (Check latency /
  Skip for now; skip lasts this visit only, nothing saved).
  **Wired headphones** (his request): the latency check, the first-timed-challenge box, the welcome card and the
  "usually late" hint (late only) say to use wired headphones, not Bluetooth (Bluetooth lags). His call instead of putting it in assignment links. (He asked
  about Soundtrap-style mic loopback: decided against: it measures speaker+mic delay, not the MIDI keyboard or the
  student's feel; mic permission prompts and 25 Chromebooks clicking in one room.)
- Level titles on the Stage are no longer in capitals (capitals turned "vi" into "VI").
- Assignment link (core, `utils/assignment.ts`): Grade Report > Teacher > "Make an assignment link": name, levels (by
  lesson), note names (level's own / at most Cs / none), slowest tempo, sound. Link = `?a=<compressed>.<checksum>`
  (keys t, v, n, b, s; never change their meaning). Opening it: banner, only the assigned lessons/levels, note names never
  easier than the limit, tempo floor, sound set and locked, opens on Challenges. The code's existing `a` key carries the
  assignment name (no format change); the batch view shows it under the student's name; the code then holds only the
  assigned levels. A broken link opens the normal app.
- Test hooks (no student data): `window.__play` (hit times) and `window.__echo` (the tune) for browser tests.

**Phase 4 (Music) built** (all at once, his choice; 7th chords became Lesson 8, not a bonus; no class-record backend;
YouTube ungraded):
- 7th chords in the theory (`chords.ts`): qualities dom7/maj7/min7/hdim7/dim7 (G7, Cmaj7, Dm7, Bø7, B°7), parse/name/
  match need all 4 notes (any inversion), `diatonicSevenths` (Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7), and `parseNumeral`
  reads any numeral in a key (V7, ii7, Imaj7, blues I7/IV7, borrowed ♭VII/♭VI). The chord listeners wait for 4 keys when
  a 7th chord is asked for (Learn and Challenges `minNotes`).
- Lesson 7 "Major scales" (renamed from "Scales and the circle of 5ths"; `utils/scales.ts`: W W H W W W H, right-hand
  fingerings, sharps/flats, fifthUp/Down). Learn (his reorder: the circle-of-5ths step removed as clunky): Major scales
  (steps, fingers, play C) · Sharps: G and D (show + try each) · Flats: F (why some scales use flats: to keep the
  whole/half pattern, each letter once; show + try). Finger numbers as key tags on show steps only (`lessons.test`
  enforces it); `tryScale` = note by note, a wrong note starts over, 8 dots. Challenges (his redo; the old Play the scale
/ Sharps and flats / Circle of 5ths levels removed before any student used the site): C major scale (`l7-scale-c`) · C
major in time · G scale · G in time · D scale · D in time · F scale · F in time · More keys. Each "scale" level asks the
same scale 3 times with a reminder ("Remember: F♯."); a level whose questions are all the same keeps its order (no
shuffle). Timed scale levels have no chord/key label on the waterfall (`Timeline.scale`; it covered the notes). Level types used: `scale` (fingering shown as a hint) and pattern texture `scale`
  (up and down, one note per beat; Falling Note Blocks only); the `quiz` type (buttons, nothing lit) is used by Lesson 3's other-keys levels.
- Lesson 8 "7th chords" (his redo; 7ths taught from the octave, his option A): Learn: one more 3rd, try G7 · Find the
  7th from the octave (`l8-octave`: major 7th = half step below the octave, minor 7th = whole step below; tags Root /
  Octave / Maj 7 / Min 7) · try major 7ths, minor 7ths (`tryInterval` 11 / 10, 3 roots each; the octave gets "good start!")
  · Three kinds, all on G (Gmaj7 = major triad + major 7th, G7 = major triad + minor 7th, Gm7 = minor triad + minor 7th) ·
  try three maj7s (Cmaj7 Fmaj7 Gmaj7), three m7s (Dm7 Em7 Am7), three dom7s (G7 C7 D7) (`tryProgression` + `tryNames`:
  chips show chord names, no key); each repeats its recipe · the 7ths of C · ii7–V7–Imaj7 try. Levels (9, fits): Major and
  minor 7ths (`l8-sevenths`, halfStep 11/10; a wrong answer says "find the octave, then step down") · Major 7th chords
  (`l8-maj7`) · Minor 7th chords · Dominant 7th chords (3 chords x 3 each) · Play all 7th chords (`l8-build`) · Which kind
  of 7th? · ii7–V7–Imaj7 in C and in F · R&B 7ths in C (`l8-time-rnb`: IVmaj7–iii7–ii7–Imaj7, smooth, in time). A wrong
  7th chord in a Build level adds its recipe ("Cmaj7 = major triad + major 7th (a half step below the octave)",
  `SEVENTH_RECIPE` in ModeChallenge). `l8-numeral` removed (no students yet).
  Phone Learn try screens: explanation column 34%, try column 46% (the success message wrapped and spilled off the Stage).
- Jam Room tab (`ModeJam.tsx`, `audio/groove.ts`): backing = Groove (app-made drums + bass from the progression: Pop,
  Rock, Ballad, Funk, Lo-fi, Just the beat; a bar of clicks to count in) / Tracks (his audio files: `public/tracks/` +
  `src/data/tracks.json`, loaded only when played; README in the folder) / YouTube (his list `src/data/youtube.json` or a
  pasted link; youtube-nocookie IFrame player, ungraded, no chord chart; a message if YouTube is blocked). Key, chords
  (presets incl. 12-bar blues, or "My own…" numerals), tempo. Chord chart follows the music; "You're playing X ✓ On the
  chord". Melody mode (brass dot on the key's notes, `tint`), Key lock (other notes greyed and silent: `dim`/`silence`,
  handled in App's noteOn). Mix: Backing and Piano faders (double-click resets) with meters. Note names: student's
  choice. Dropdowns give the typing keyboard back after a pick (blur on change).
- Jam Room Stage shows a live piano roll of what the student plays (Sandbox's `PianoRoll`, the whole performance): behind the chord chart for Groove/Tracks; on top of the YouTube video, which is 50%
  see-through (his call), with the roll not taking clicks so the video's controls still work.
- Jam Room progressions have major and minor versions (his bug: A minor showed A–E–Fm–D): Pop i–VI–III–VII, '50s
  i–VI–iv–V, Sad pop i–VII–VI–VII, Rock i–VI–VII–i, Jazz iiø7–V7–i7, minor blues i7/iv7/v7; the dropdown names show the
  numerals for the key picked. ("Minor" preset removed: every preset has a minor version.)
- Jam Room saves performances (his request; the plan's Play Along "take"): everything played is kept in memory (Sandbox
  limits, long pauses shortened); Save performance (Sandbox's `SavePerformance`: code with name inside / link / .mid) and
  Clear (asks Clear it / Keep it) in the Stage's top-right corner. Piano notes only, not the backing.
- **Jam Room play back with its backing** (his request): a saved Jam Room performance also stores what played behind
  it and when (`BackingSeg` list in `utils/performance.ts`: groove id + key + numerals + BPM, his track id, or YouTube
  video id + video time; `at`/`until` on the performance's clock). Code key `j` (still v1; `cleanBacking` checks it);
  links carry `{p, j}` (old links = just the notes list, still open). The performance clock starts at the first note or
  the first backing; long pauses aren't shortened while a backing plays. Play back (Sandbox, `audio/backing.ts`
  `playBacking`) restarts each segment at the right moment, joining part-way after a pause (`startGroove(..., fromBeat)`,
  `startTrack(..., fileOffset)`, YouTube seek); speed stays 100% with a backing; a YouTube performance shows the video
  (50% see-through) under the roll. The batch view has "▶ With backing" (opens the Sandbox link). `e40`: notes land on
  the same groove beat within ~0.05 beat, also after pause/resume. `YouTubeBox.tsx` is shared (seek/play/pause control,
  play/pause reports). Test hook `window.__groove`.
- Sandbox MIDI import: Speed 50/75/100% (roll and sound slow together), Track picker for multi-track files (shown until
  you record on top), Mute (notes still come up and light, silently, to play the part yourself).

**Phone layout (mock-up stage, his call: sideways to play, everything slimmed, mock-up first)** (`utils/screen.ts`):
'phone' = sideways and at most 500 px tall; 'upright' = taller than wide and under 700 px wide; Chromebooks/laptops/tablets
= 'full' (unchanged). Phone, round 2 (his feedback): ONE bar on top: ☰ (opens the left drawer) · tabs ("Grade") ·
Oct − / Oct + · ♪ (Sound drawer) · ⋯ (MIDI/latency/saved chips); the bar above the keys and the "C3–C5" text are gone on
phones (no off-screen-notes label there; the Oct buttons still flash). The ☰ button became a labelled menu button (his
"not obvious" note): "Lesson 3 / Step 2 ▾" (Learn), "Lesson 3 / Level 2 ▾" (Challenges, `navLabel` from the modes),
"Lesson 3 / Practice ▾", "Sandbox / Options ▾", "Jam Room / Setup ▾": always two lines, fixed 92 px wide (the
Grade tab's logo takes the same width), so the tabs never shift (his report); a brass hint bubble "Lessons and levels are here" shows
once per visit under it (6 s or the first tap; nothing saved). Phone tab "Jam Room" -> "Jam". Drawers slide over (backdrop closes). Chord strip
hidden, except a compact one-row strip in the Sandbox (his call; `ChordStrip compact`). Stage contents at 80% (`.phone-stage` zoom) and laid out LEFT TO RIGHT (`StageRow.tsx`: `StageBox` + `Col`, used
by Challenges (start / question / result: score | passed + best | buttons), Learn (explanation | try | buttons),
Practice, the timed-level start screen); `ctx.phone` tells modes. Piano 36% of the height; stage side borders 10 px so
the waterfall lines up with the keys. Upright: "Turn your phone sideways to play" (Grade Report still opens). Touch
always works on phones (his requirement); Android Chrome takes USB/Bluetooth MIDI controllers; iPhone Safari has no
Web MIDI (touch only); the silent switch mutes web audio. Still to check on phones: Sandbox, Jam Room, Grade Report.

**His round 3 (phone + general):** Grade Report: the code box and Copy button sit right under "Your Name" (then the level
list), all screens. Jam Room: the "You're playing" line has a fixed height (`h-12`) so the chord chart doesn't jump. YouTube
iframes fill their frame (`[data-testid='youtube'] iframe` in index.css; YouTube's default 640x390 made a box in a box).
**Glissando** (`Piano.tsx` `move`): sliding a held finger, or the mouse with its button down, across the keys plays each
key it reaches and lets go of the one it left; keys another finger holds aren't cut off. `e41` tests these.

**Last build phase (his picks; class record skipped):**
- Phones: the Sandbox Stage has Save performance with Play back / Pause under it (top right, once something is recorded);
  the Jam Room's ▶ Play / ■ Stop sits under its Save bar (not for YouTube). YouTube on phones fills the whole short Stage
  (`YouTubeBox cover`: top and bottom cropped, the Stage's 0.8 zoom undone, `.yt-cover` in index.css) instead of a small
  box. (YouTube is blocked in the test browser; `e49` uses a stand-in player.)
- **Everything assignable** (`utils/assignment.ts`, new keys, old ones unchanged): `l` Learn lessons, `e` Echo at least
  See First Note / By Ear, `w` timed levels at most Chord Names Only (not scale levels), `o` opens on Learn / Challenges /
  Sandbox / Jam Room (automatic otherwise: levels, then Learn, then Jam), `m` a note from the teacher (banner), `j` a Jam
  Room setup (groove style + key + preset or the teacher's own numerals + slowest tempo, or one of his tracks, or a
  YouTube video + key; Key lock and Melody mode each off / on / student chooses). A link can assign only Learn, only the
  Jam Room or only the Sandbox. Learn-only lessons show "No Challenges in this assignment" in Challenges; a Jam/Sandbox-only
  link keeps every lesson open with no levels. A set-up Jam Room shows "Set up by your teacher" (tempo can only go faster).
  Saved performances (Sandbox, Jam) carry the assignment name in the code. Builder: Grade Report > Make an assignment
  link (Learn tick box on each lesson; timed/Echo options appear only when such levels are ticked). `e51` tests it.
- **Welcome walkthrough** (`Welcome.tsx`): 5 cards (playing: MIDI / computer keys / touch · Learn, Practice, Challenges ·
  latency check · Sandbox and Jam Room · turning in a code; phone wording differs). Shows on a first visit only (not for a
  returning student who gets the restore prompt); reopen with "?" in the top bar (phones: ⋯ > How it works). The phone
  nav hint waits until it closes. **Browser tests must set `pianolab:v1:welcomed` = "1"** or the welcome covers the page.
- **YouTube chord sheet** (his request): with a YouTube backing, "Chords (optional)" takes a progression found online
  (`readChordSheet` in ModeJam: chord names as sheets write them, "Am - F - C/E - G7", sus/add/odd chords count as their
  plain triad, or numerals). Boxes in order at the top left of the Stage, in degree colours with numerals for the key;
  not in time: the box you're playing lights up and the next one gets a dashed outline (it follows what you play,
  `sameFamily`: same root, both major-ish or minor-ish). Prefilled from `youtube.json`'s `chords`; an assignment's
  YouTube Jam can carry them (`custom`). `jamSheet.test.ts`, `e53`.
- **Chord rhythms lesson** (his request; shown as Lesson 7 between Inversions and Major scales; id `lesson-rhythm`, so the
  old `lesson-7`/`lesson-8` ids keep working and are now shown as Lessons 8 and 9 (`number` is display only)). Simple
  root-position chords, the rhythm is the point. Learn (`RhythmBox.tsx`): a counting grid "1 + 2 + 3 + 4 +" with each hit
  drawn where it falls and as long as it lasts; ▶ Listen (clicks + chords, a line moves along); try steps add ▶ Play
  along (4-click count-in, the due keys light, passes at 75% right notes Early/Late or better, `RHYTHM_PASS`). Steps:
  whole, half, quarter (+ try), 8ths (+ try), off the beat (+ try), the tresillo (3+3+2, the 3 side of the son clave; +
  try), oom-pah (broken: root on 1 and 3, chord on 2 and 4; + try), arpeggios (R 3 5 8 in 8ths; + try). Challenges (9):
  Half notes · Quarter notes · 8th notes (72) · 8th notes, faster (104) · Off the beat (G, no groove) · Tresillo (90) ·
  Tresillo, faster (112, funk) · Oom-pah (100) · Arpeggios (72, ballad). New rhythms in the pattern engine:
  `sync:tresillo` (= `sync:pop`), `sync:offbeats`, `sync:push`. Timed levels can have a `groove` (Jam Room style id): an
  app-made drums + bass backing on each bar's root with its own count-in bar, "Backing: groove / Clicks" on the start
  screen (`PlayLevel`). Arpeggio levels are Falling Note Blocks only, like scales. `e54` tests it.
- **Full debug pass (before the 2nd merge to main):** `e55` sweeps every lesson's Learn steps, every level's start
  screen, Practice and the other tabs on a Chromebook and a phone (page errors, console errors, Stage overflow): no errors
  anywhere. Fixed: (1) leaving Challenges mid-run stops a timed level (its clicks/groove played on and it was still
  graded; `useChallenge(ctx, active)`); (2) phone Stage columns (`Col`) centre with auto margins and scroll from the top
  when too tall (long Learn text lost its first lines above the edge); phone Learn text 16px; the rhythm box is compact on
  phones; (3) **no regex lookbehind `(?<=` anywhere**: iPhone Safari before 16.4 can't parse it and the whole app would fail
  to load (removed from `sentences`, `pretty`, `readChordSheet`). Older browser tests re-run with `nowelcome.cjs` preloaded
  (marks the welcome as seen): all pass except test-side drift (lesson numbers moved; e31's old "Not smooth = Miss" rule).
**His round after the whole-app review** (his answers: no in-app multitrack or song builder, Soundtrap/Logic do that; no
About page; no composition rubric):
- **Grooves**: Reggaeton (dembow, tresillo bass), Trap (half-time snare, fast hats, long 808 notes: bass steps can carry a
  length), Boom-bap (swung), Bossa nova, House / EDM (four on the floor, off-beat bass). **Custom pattern** (Jam Room Style
  list, last): a 4 x 16 grid (Hi-hat, Snare, Kick, Bass = the chord's root), starts as the Pop beat; on the Stage on a
  Chromebook, in the Setup drawer on phones; edits are heard right away (one shared style object); a saved performance
  stores the pattern (`cp` on the groove segment, `cleanSteps`), play back and the batch view rebuild it (`customStyle`).
- **Line patterns** (`texture: 'line'`, `LineNote` in pattern.ts, `lineTimeline` in patternEngine.ts): notes written one by
  one, relative to each bar's chord (bass: R 3 5 b7 O L5, A = a half step into the next root) or to the key (riffs: half
  steps up from the home note), repeating every `lineBars` bars. `lessons.test` checks every pattern's notes fit C3-C5 and
  every line note resolves. Levels can drop the groove's bass (`grooveBass: false`) so the student IS the bass player.
- **Bass lines** (Lesson 8, id `lesson-bass`): roots on the beat (pop/ballad) · rock 8ths · root and 5th (country/folk) ·
  octaves (disco) · off-beats (house/EDM: the kick takes the beat) · trap 808 (long, few, off the beat, octave bounce) ·
  walking into the next chord (Motown/R&B/jazz) · reggaeton tresillo. 9 levels, each with its style's groove minus bass,
  then Bass and chords (bassChord). **Riffs and melodies** (Lesson 9, id `lesson-riffs`; his one/two/three-note riff
  approach): one-note riff (rhythm makes it), two notes, three notes, the minor pentatonic, the blue note, call and response,
  land on a chord tone, make your own (Jam Room Key lock: Pentatonic). 9 levels incl. a funky one-note riff, blues riff,
  C major pentatonic riff and an Echo "Copy the riff". Major scales and 7th chords are now shown as Lessons 10 and 11.
- Jam Room Melody mode / Key lock can use the key's scale, its Pentatonic, or Blues (`scalePcs(key, which)`).
- **Chord shape helper** (SPEC "chord chart toggle"; Chromebook only, chord patterns only): Chord shapes Show/Hide on the
  timed start screen; during the run two mini keyboards (`MiniKeys.tsx`) top left: Now and Next, in the chord's colour.
  Assignment key `h` (1 always on, 0 hidden, left out = student chooses). Results played with it carry a third number 1 in
  the code (`shapes`); the batch view's level list says "chord shapes on". The hit pop moves right while it shows.
- **Batch view Listen** (his request): one performance at a time with its groove/track (YouTube ones: "With the video"
  opens the Sandbox), a now-playing bar (student, jump slider, time, Stop, Next student). Closing the window stops it.
  `e61`.
- **His Chord rhythms round 2:** lesson picker is two rows (6 per row) once there are more than 8 lessons; the Challenge
  Yourself buttons are one row of three (two short lines each) so long level lists still fit. Rhythm grid (`RhythmBox`):
  counts, beat lines and hit blocks are all placed by the same percentages (a half note on 3 starts exactly under the 3;
  `e62` checks it); bar lines strong, beats medium, +s faint. Off-beats last one 8th (`rhythmLengths`). Learn sections
  "Syncopation" + "The tresillo" -> "More rhythms" (off-beats aren't called syncopation). Oom-pah "pah" also accepts the 3rd
  + 5th without the root (`hitAlt`, also used by Challenges). Broken chords, arpeggios, bass lines and riffs show the
  full-Stage waterfall while Listen / Play along runs (portal into the Stage, `FALLS`). New textures: `brokenSplit` (root
  low in the left hand, the chord up in C4-C5) and `arp3` (C E G C E G C E | A C E A C E A C, his first arpeggio; root-3-5-
  octave is now last, "Up to the octave"). Learn sections: Broken chords (oom-pah, split hands) and Arpeggios (round the triad, up to the octave), split at his request. New levels `lr-split`, `lr-arp3` (Lesson 7 has 11). **Learn remembers**: the
  furthest step reached (`max` in autosave's learn progress) and a finished Learn count as done, so play-alongs aren't
  redone when going back.
- **His round 3 (rhythm + bass):** Chord rhythms patterns use `voicing: 'close'` (smoothest moves, NOT graded for
  smoothness; only `smoothest` is) with `startInv: 2` (C as G3 C4 E4, so IV and V are a short move): his "inversions
  avoid huge leaps". Arpeggios with `close`: root position at the octave nearest the last chord, starting mid-keyboard
  (C4 E4 G4, then A3 C4 E4: a 3rd down; `nearestRootPosition`). Tresillo Learn steps 100 BPM. Pop groove 25% louder in
  timed levels and Learn (`grooveLevel`). Chord shapes only with Chord Names Only, never in Chord rhythms (they steer away
  from inversions). New **Reggae** one-drop groove (off-beat steps and level). Learn rhythm steps can carry `groove` +
  `grooveBass` (RhythmBox plays the groove instead of clicks). **Sounds per lesson/step/level** (`sound`; ModeParts.sound;
  App switches to it and back to the student's own sound after; an assignment's sound wins): Bass lines = **Analog Bass**
  (`SYNTH_BASS`, both oscillators an octave down), the Hip hop steps and Trap level = **808** (his sample,
  `public/samples/808/808-c1.wav`, mono, a C1; played two octaves below the key). Both are in the sound list under "Bass".
  The Trap groove's bass uses the 808 too once it has loaded. Bass Learn: every step has its style's groove (minus bass);
  Root and 5th = root on 1 held, 5th on beat 4; the EDM off-beat steps are gone (he'd never heard it): Octaves (show +
  try) then Octaves with a 5th (the 5th on the last 8th; show + try, House groove); level `lb-edm` is now "Octaves with a
  5th" (id kept). `e64`.
- **His round 4:** Chord rhythms Challenges have the same section headings as Learn (Note lengths · 8th notes · More
  rhythms · Broken chords · Arpeggios; level `section`, rows slimmer so 11 levels + headings fit). Trap groove: kick and 808
  always hit together (kick = bass steps 0, 6, 10 = the lesson's 808 line). Bass "Walking" -> **Passing notes** (G – C – Em –
  D: hold the root, a passing note on 4: B, D, E♭; ids `lb-learn-walk`/`lb-try-walk`/`lb-walk` kept). Line notes outside the
  key are spelled by where they go (E♭ down into D, D♯ up into E; `TimedHit.name`). Reggaeton bass = root, 5th, octave.
  Major scales Learn: a right-hand diagram (`HandDiagram.tsx`, finger numbers) lights the finger with the demo; on try steps
  the finger just played lights and the next has a dashed ring; "Thumb under!" when the thumb tucks. Riffs and melodies:
  soft chords low (root F2–E3) under every riff step and level (`pad`; a PolySynth in `groove.ts`, the click style carries
  it when there's no groove). `lm-three` follows the dembow (3+3+2 16ths with the snare: A C D | A C A).
- **His round 5 (bass + echo):** "Listen first" / RhythmBox Listen schedule notes on the audio clock 150 ms ahead
  (`engine.noteOn(m, v, at)`, `perfToAudio`, `SCHED_MS`; every Voice and the SynthLab engine take an optional `at`): a
  plain timer ran late on a busy Chromebook ("late on every note"). Echo: a 3 s pause starts the answer over (dots empty).
  Bass: Root and 5th uses `5n` (the 5th above or below, nearer the next root: G's D is D3 before C). New **Disco** groove
  (four on the floor, open hat on the off-beats, `open`), used by the octave steps and `lb-octave`. `lb-edm` = "Root,
  octave, 5th" (1, + of 2, 4). Trap = half-time harmony (each chord two bars, hits 1, 4, 2 of bar 2; `TRAP2`), Learn at 140
  too; the Trap groove's kick follows the line (`kickFollows`). `lb-both` = "Your own bass line": the Electric Piano plays
  the chords (`keys: 'rhodes'`, `noteOnWith`), root or 5th on 1 and 3 (line note `or`), extra notes free, groove picked on
  the start screen (`grooves`). Test hook `window.__trace` (note/kick audio times).
- **His round 6:** Bass lines (not the 808 parts) sit an octave lower (pattern `octave: -1`, notes C2-C4; lessons.test
  allows it) and every bass line ends on the home chord's root on beat 1 (`end`, an extra bar). A low part shows a brass
  bubble by Oct − once per visit (`low` in ModeParts, nothing saved); until Oct − is pressed the waterfall draws low notes
  on the same letter in view. Passing notes: D … F♯ on 4 of the last bar, then home to G. Learn 9-10 = Root, octave, 5th.
  Leaving the bass lessons with a Bass sound switches to the Electric Piano (not back to the old sound). "Your own bass
  line" (`fill`): the root on 1 is the hit; each bar also needs the root (any octave) or the 5th after beat 1; half the
  score ("More notes in 7 of 8 bars"). Major scales: Learn tries and the finger demos go up AND back down (15 dots;
  "3 over the thumb!"; `scaleSteps`/`scaleFingers`), a 2 s pause starts a scale over (Learn and Challenges, no penalty), a
  wrong note that is the starting note begins a new try; scale Challenges show the hand.
- **His round 7:** Learn try steps have "↻ Try again" once done (also for steps finished before; `redo` in ModeLearn
  counts only the new try; Next stays open). Scale up-and-down: the top note again at the turn is ignored. Bass endings:
  the last note is as long as the line's first note and isn't drawn on the Learn grid (`gridBeats`). Lesson 11: Learn adds
  black-key tries (Dmaj7 Emaj7 Amaj7 = white-black-white-black; Bm7 F♯m7 Gm7; A7 F7); levels maj7/m7/dom7 include them;
  `l8-time-rnb` = Imaj7–iii7–vi7–ii7; new `l8-time-minor` Dm7–Am7–Em7–Fmaj7 (10 levels, fits).
- **His round 8:** Lesson 11 maj7 / m7 levels ask 8 questions: all 6 chords once + 2 random repeats (level `count`). Custom
  pattern grid: Open hi-hat row (`o`, optional in `CustomPattern` so old codes still read), then Hi-hat, Snare, Kick, a gap
  with a line, and "Bass Notes" (so it doesn't read as a bass drum).
- **His round 9:** Practice tab removed; the Sandbox tab is now **Practice Room** (mode id still `sandbox`; phones "Practice";
  tabs Learn · Challenges · Practice Room · Jam Room · Grade Report); its left panel ends with a "Tips" dropdown showing each
  lesson's `practice` text (`leftBottom` in ModeParts). The three note-name buttons became one **Note Names** dropdown
  (Hide / Show / Show Cs; only the allowed ones; hidden when there's no choice, e.g. Name It levels and Learn).
  Jam Room key = **Key** (12 letters) + **Scale** (`JAM_MODES`: Major, Minor, Major/Minor pentatonic, Blues, Dorian,
  Mixolydian, Lydian, Phrygian, Harmonic minor): `family` (major/minor) sets the chords, `steps` set Melody mode / Key lock
  (the old Key scale / Pentatonic / Blues toggle is gone). Modal vamps in PROGRESSIONS (`only`: picked when the mode is
  chosen). The assignment builder offers all 24 keys (`JAM_KEYS`). YouTube list entries can carry `start` (seconds; links'
  `t=` is read too): his picks added (Sweet Groove Am from 0:33, Deep Soul Groove Am, D major pop rock, E minor rock ballad).
  YouTube view counts can't be read from the cloud container (YouTube shows a robot check), even with the PianoLab
  environment allowing www.youtube.com.
- **His round 10:** Practice tips are a brass card under Note Names (big dark text, one sentence per line; Clear and
  Import MIDI share a row so it fits). Note Names options: Hide / Show All / Show Cs. YouTube: the player's own keyboard
  shortcuts are off (`disablekb`; "F" went full screen), and a click on the video hands the keyboard back to the piano
  ~150 ms later (window blur -> blur the iframe). In the Jam Room the Space bar plays / pauses the video and the left /
  right arrows jump 5 s (`YouTubeBox keys`). `e73`, `e74` (stand-in player).
- **Logo / favicon** (`public/favicon.svg`, his pick): "PL" made of two piano white keys, each with its black key in
  the notch: both cream white keys: one turned 180° = P, one = L (the C key is L-shaped from above).
- **Songs lesson** (Lesson 12, id `lesson-songs`; graded YouTube play-along, his answers): levels of type `song`
  (`SongLevel.tsx`, `utils/song.ts`). The app can't hear the video, so each level carries his chart (`song`: video,
  `beat1` = seconds where bar 1 lands, `bpm`, `beats`, `start`, `key`, `part` = chords / bass / melody, `chart` =
  "(D A Bm G)x8", "C*2", "G,D" two in a bar, "%", "N.C.", optional `scale` for melodies). Graded BAR BY BAR (his pick):
  chords = the bar's chord held at some moment in it (any inversion; a 7th chord also takes its triad), bass = its root
  played, melody = played in the bar with 3 of 4 notes in the scale; a quarter beat early counts (`EARLY_BEATS`); score =
  share of graded beats. The video's clock (smoothed `getCurrentTime`) drives it; latency is taken off; seeking stops the
  run; "Clicks along" option (to check a chart lines up). He sets each song's numbers ahead of time; `ls-sample-d` has
  PLACEHOLDER timing (beat1 0, 100 BPM) until he sends real ones. Lessons now come from `tools/lessons.py` with `LS`.
  `song.test.ts`, `e75` (stand-in player with a 3x clock).
- **Chart a song** (teacher tool, `ChartSong.tsx`; his "tap along" pick, YouTube scrubbing isn't precise enough): paste
  a link, play the video, tap the space bar (or Tap) on every beat from bar 1's beat 1; `fitTaps` (utils/song.ts) fits a
  straight line through the taps (missed beats placed on their nearest beat, double taps dropped) -> tempo, bar 1's
  time, steadiness. Check with clicks along (accent on beat 1) / "Play from just before bar 1"; then name, key, part,
  chords -> a plain-text chart to copy and send in (nothing saved). `e76`.
- **Teacher tools** are folded behind one "Teacher tools" button on the Grade Report (his call): Batch grade codes, Make an
  assignment link, Chart a song. Not a lock (no logins in this app); open for this visit only.
- Practice Room Speed % (50 / 75 / 100) and Mute show only after a MIDI import (his question; `fromFile`), gone after Clear. `e77`.
- Practice tips card: the lesson title wraps (a see-through dropdown sits over a wrapping title; a plain one cut titles off); one bullet per sentence. Fits without scrolling unless a MIDI file is imported (then the panel scrolls a little on long tips). `e78`.
- **Imported MIDI = falling notes** (his request: the rising roll only showed what WAS played): with a file loaded
  (`fromFile`), the Practice Room roll switches to falling notes (`PianoRoll falling`, `FALL_SPEED` 140 px/s, real time, no
  scroll-back): notes come down and land on their keys as they sound; it waits 2 s of the file before the first note
  (`FALL_LEAD`, so `pausedAt` can be negative) and returns there after the end. Nothing the student plays is recorded
  while a file is loaded, and playing while paused keeps the paused spot; Clear goes back to recording. `e79`.
- **Grooves from his Project Launcher library** (repo `mr-comiskey-music-ed/Launcher`, `public/patterns.json`, 73 one-bar
  patterns; read only): Rock = Rock Groove 03, Funk = Funky Drummer (soft snare ghost notes: `ghost` in GrooveStyle),
  Boom-bap = Impeach the President, Lo-fi = Hip-Hop Groove 10, House = Deep House, Reggae = One Drop hats, Bossa = 16th
  hats. Pop, Ballad, Disco, Trap (kick = 808 rule) and Reggaeton (already identical) kept. **His rule: the bass lines up
  with the kick**; exceptions House (off-beat bass), Disco (octave 8ths), Reggae (bass over a kick on 3), Reggaeton
  (his tresillo bass). `e80` plays every groove.
- **MIDI backing tracks** (his request; his answers: one part is the student's, graded note by note, Songs levels + Jam
  Room list, slow down to a floor): tracks.json entries with `midi: true`, `part` (track name or number), `minSpeed`
  (default 0.5), `bpm` optional. `utils/midiSong.ts` (`splitMidi`: the part vs the band, back on the file clock: bar 1 =
  file time 0, `lead` from the reader; `midiTimeline`: the part as a timed level's Timeline, notes within 40 ms = a chord
  hit; melody-only = no bar labels, gold blocks) and `audio/midiBand.ts` (`playMidiBand`: band notes on Electric Piano,
  below C3 on Analog Bass, drums via `Groove.drumHit` (GM 35/36 kick, 37-40 snare, 42/44 hat, 46 open); 0.2 s look-ahead
  so Stop is quick). `readMidiFile` now also returns `drums`, `lead`, `bpm`. Songs level = `type: 'play'` with
  `midiTrack` (no pattern; PlayLevel loads it, a bar of clicks to count in, then the band; Falling Note Blocks only;
  − / + move 5% of the song's speed, floor = minSpeed, max = full speed). Results played slower carry `speed` (percent)
  as a 4th number in the code (old codes unchanged); batch view says "at 75% speed". Jam Room: MIDI tracks say "(falling
  notes)", a Speed picker (down to minSpeed), the part falls on the Stage (`PianoRoll falling`), the band plays, stops at
  the end; no backing segment is saved for it. Sample: `public/tracks/sample-pop-c.mid` (made by `tools/sample_midi.py`,
  8 bars C–G–Am–F, 96 BPM, Drums/Bass/Chords/Melody) + level `ls-midi-sample`. `midiSong.test.ts`, `e81`.
- **Drum kits** (his samples): `public/samples/drums/<kit>/kick|snare|hat|open.wav`, listed in `DRUM_KITS` (groove.ts);
  default `909` (his BD/SD/CH/OH 909, ~130 KB); `trap` (his LiquidTrap kick that sits with the 808, Trapaholic snare, Hihat 20 = closed, Hihat 13 = open) on the Trap groove; `live` (his FunkHouse kick, LiveFunk snare, Acoustic Natural Reserve closed/open hats) on Pop, Rock, Lo-fi, Boom-bap and Funk; `soft` (his Jupiter Punch kick, his Modern Soul RnB side stick as the snare (replaced the StudioSession one), SofterGood closed hat, FragmentsOfTechno hat as the open one) on Ballad and Bossa nova. Side sticks are thin: the file is mono at -1.5 dB peak like the other snares, and the soft kit's snare plays 5 dB louder in the app (`KIT_DB` in groove.ts; he found the first one too quiet by ~5 dB). The rest (Reggaeton, Reggae, Disco, House, Custom) use the 909. A style's `kit` picks one; the Jam Room preloads the picked style's kit (`e83`). Samplers per drum
  (velocity works: ghost notes, hat accents); a closed hat chokes the open one; levels in `DRUM_DB`. Loaded when the
  Jam Room opens or a level / Learn step with a groove is picked (`Groove.preloadKit`), never at app start; until loaded
  the old synth drums play. MIDI bands use the same kit. `e82`.
- **Trap groove = two bars per chord** (his request, like the Trap Challenges' TRAP2): `chordBars: 2` on the style; the
  kick / 808 line is stretched over two bars (1, 4, 2 of bar 2; kick and 808 still together), snare and hats still every
  bar; the Jam Room chord chart lights each chord for two bars. Levels with a `kickLine` are unchanged. `e86`.
- **Project Launcher** (repo `mr-comiskey-music-ed/launcher`, his say-so straight to main): its Drum Pattern Database plays
  these same four kits (copied to its `public/samples/drums/`), with a Kit picker (Auto by the pattern's style: rock/funk/
  soul/hip-hop/breakbeat = Live, house/electro/dance/EDM = 909, reggae/dub/latin/afro-cuban = Soft, Miami bass = Trap).
  Kit changes there must be copied by hand (both `index.html` and `public/index.html`).
- His groove round: Lo-fi and Boom-bap bass only on beat 1 (held 3 beats); Bossa nova 100 BPM. Space bar = Play / Stop in
  the Jam Room (Groove and Tracks; YouTube already had it; not while typing or while Save is open); the Practice Room's
  Space bar play back was already there. **Start Fresh asks once more** ("Yes, erase it" / "Restore instead") after he hit
  it by accident and lost his progress (the save is erased right away; nothing can bring it back). `e87`.
- **Lesson 12 (Songs) is "coming soon"** (his call, until real song charts/tracks arrive): `soon: true` on the lesson
  (`tools/lessons.py` writes it); the picker shows the tile greyed and dashed with a "Soon" pill and it can't be opened;
  a restored save never lands on it; the assignment builder leaves it out. Remove `soon` to open it. `e88`.
- Fourth merge to `main` on 2026-11-29 (his say-so, a Sunday): Launcher-style grooves, drum kits, MIDI tracks, Songs
  (closed as Soon), Teacher tools, falling MIDI notes, Trap two-bar chords, Space bar in the Jam Room, Start Fresh check.
- Phone Learn Stage strips (his "cramped" report): one strip = key name above, big buttons (`StripChips big`, 20px names)
  filling a fixed half-width column; two strips (Lesson 3 "Same numerals, new key") stay side by side with a short key
  name ("C", "G") so both fit the short Stage. Chromebooks unchanged. `e89b`.
- **Default sound = Electric Piano** (`DEFAULT_SOUND = 'rhodes'`, his call). It's a ~1.8 MB download, so the app opens
  on the Warm synth (`INSTANT_SOUND`, no download) and switches when the Rhodes has loaded (last pick wins; a restored or
  assigned sound still wins); Warm is also the fallback if a sound fails to load. `e92`.
- Fifth merge to `main` on 2026-11-30 (his say-so): synth pitch fix, Electric Piano default, phone Learn strips.
- Sixth merge to `main` on 2026-12-01 (his say-so): Load a code, Reps (round 2 included; time goals dropped).
- Seventh merge to `main` on 2026-12-01 (his say-so): Reps links open Learn/Challenges first when those are assigned too.
- Eighth merge to `main` on 2026-12-01 (his say-so): chords keep their shape off-screen, assignment next-step buttons.
- Ninth merge to `main` on 2026-12-01 (his say-so): Reps goal-met screen (every step-up, Done for today).
- Tenth merge to `main` on 2026-12-01 (his say-so): assignment checklist bar, lesson-by-lesson order, Grade Report
  "Not finished yet!", ticks that survive a reload.
- Eleventh merge to `main` on 2026-12-01 (his say-so): Reps school-week boxes, colours by the routine's goal, nudge line.
- Twelfth merge to `main` on 2026-12-02 (his say-so): his Lesson 3 round (slower demos, Show the chords, chord chart).
- Thirteenth merge to `main` on 2026-12-02 (his say-so): chord parts move as one piece in the waterfall, every Reps
  step-up for assigned routines + Much faster.
- Sixteenth merge to `main` on 2026-12-04 (his say-so, ~1:15 pm; he confirmed no one was using it): Pad as muffled
  strings, quieter Soft Piano hiss, Square Bass + glide fix, Space stops timed levels, grooves end on the 1, octave lines
  shown as octaves, bouncing low-bass hint.
- **Load a code** (Teacher tools) was removed at his request (only the batch grader is needed there).
- Fourteenth merge to `main` on 2026-12-03 (his say-so): Load a code removed.
- Fifteenth merge to `main` on 2026-12-04 (his say-so, mid-morning; he confirmed no one was using it): Slate & Rust
  colours, new logo, Lane Tech colour-way button, wired-headphones notes.
- **Reps** (his request and answers: a Practice Room switch, goals of clean loops (time goals dropped later, his call), a daily log in the code, the
  student picks and a link can lock): Practice Room has **Free play / Reps** at the top of its left panel (`repsOn` in App;
  Free play is the old Practice Room). `utils/reps.ts` + `components/ModeReps.tsx`. A drill = chord loop (`REPS_PROGS`:
  I–IV–V–I, I–V–vi–IV, I–vi–IV–V, all six, ii7–V7–Imaj7, Imaj7–vi7–ii7–V7; ids saved, never rename) in root position or
  inversions (`close`), whole/half/quarter, or a major scale; keys C / C·G·F / all 12 (with "next key after each finished
  set"); goal 3/5/10 clean loops (`GOALS`; old time-goal ids in links fall back to 5). It runs as a timed level (`usePlayLevel`, one level id
  `reps` so tempo is kept): each loop graded, clean at 80% (`CLEAN_PCT`); a clean-loop goal stops as soon as it's met
  (`finishNow`, room for 3x the loops). PlayLevel gained `onResult`, `blurb`,
  `summary`, `finishNow`, and onFinish's 4th arg (per-hit results + timeline). Finished sets go into the log (`logSet`,
  120 days kept); left panel: Today (sets, clean loops, time), "N days in a row", 14 day squares. A strong set (all clean)
  shows "Ready for more?" step-ups under the result (`nextSteps`: +10 BPM, Chord Names Only, inversions, half notes, more
  keys, next loop). Stopping mid-set logs nothing. Code key `r` (still v1, `logToCode`: last 60 days) is added to every
  Grade Report code; the batch grader shows a Reps line per student (14 squares up to the code's date, days / sets / clean
  loops / time / streak; opened = each day's drills). Assignment key `r` locks a drill (kind, loop, shape, rhythm, key set,
  goal, slowest tempo; opens the Practice Room on Reps; only "Faster" / "Chord names" suggestions). Builder: "Set a Reps
  drill". Tests: `reps.test.ts`, assignment round trip, `e94` (a set end to end), `e95` (link -> drill -> code -> batch).
- **Reps round 2** (his answers): words = Reps (the mode) · routine (what you pick or a link sets) · set (one run) ·
  loop (once through) · "Set goal". Keys add **C, G, F, D and A** (`CGFDA`). Rhythms (`RHYTHMS` in reps.ts, a dropdown):
  whole, half, quarter, 8th, tresillo (`sync:tresillo`), upbeats (`sync:offbeats`); the first letter is saved (w h q e t u).
  **Backing** dropdown: Clicks or a groove (`REPS_GROOVES`: no swung styles, no Trap), never changes the grade; a link can
  start it on one (`v` in the link's `r`); PlayLevel follows `level.groove` changes and hides its own Backing toggle
  (`backingPick: false`). Note Names start on Hide. A finished set opens its own result screen (`SetResult`, solid, on the
  Stage): the result, "Ready for more? Pick any" (tick any number of steps, 3 columns; 2 on phones), then "Next set with N
  changes" goes back to the start screen. `e97` (Chromebook) / `e97p` (phone).
  A link with Reps AND levels or Learn opens on those first (his call; no forced Practice Room, `openTab`'s usual order);
  a Reps-only link still opens the Practice Room. The Practice Room is still on Reps (locked) when they go there. `e98`.
- **Chords off the keys on screen keep their shape** (his "root position showed G in 2nd inversion" report: the view was
  an octave off, and the waterfall moved each off-screen note to the same letter in view, so G B D became D G B). Now the
  whole chord moves by octaves (`viewShift` in Waterfall.tsx), and PlayLevel lights the keys in that same octave (chords
  only; single notes as before). Grading is note names in any octave, so it counts. `waterfall.test.ts`, `e99`.
  **Round 2 (his Lesson 3 doo-wop report: "confusing", "inversions" with the keyboard in another octave):** a part with
  chords now moves as ONE piece (`timelineShift`: one octave shift for the whole timeline, roots and chords alike), so the
  written root-position progression keeps its shape and its octaves; before, each chord moved on its own, so chords jumped
  between octaves and the doo-wop root could sit above its chord. Parts of single notes only (bass, scales, riffs) still
  move note by note. PlayLevel lights the keys with the same shift. `e110`.
- **Assignment steps** (his requests: "make sure students are directed through the site to the next thing assigned and
  then to the code generation. A lot of students thought they were done before they actually were"; `utils/nextStep.ts`):
  order = lesson by lesson, its Learn then its Challenges; then Reps; then the Jam Room (or a Practice Room recording);
  then Get your code. Done = Learn finished · every assigned level of that lesson passed · today's clean loops reach the
  Reps goal · a performance saved (code/link copied or .mid; `ctx.markSaved` from `SavePerformance onSaved`) · the
  Grade Report code copied once everything else was done (`CodePanel onCopied`). **Ticks survive a reload** (his OK):
  `utils/assignProgress.ts` keeps, per link (its checksum), the day it was first opened here, saved performances and
  code copied (`pianolab:v1:steps`); Reps counts if ANY day since that first opening reached the goal (not only today).
  `e105`.
  The next step looks FORWARD from where the student is (`Spot`: tab + lesson + Reps), then wraps to anything skipped.
  Shown as: the **assignment bar checklist** under the tabs (`AssignmentSteps.tsx` `StepChips`: one checkbox chip per
  step, green and ticked when done, brass for the next one, click to go; phones: "Step 2 of 5"; the old explanatory
  sentences are gone) + a brass "Next: … ›" button; the end of a lesson's Learn; the Challenges result (once that lesson's
  levels are passed); the Reps result; and on the Grade Report a **"Not finished yet!"** box listing what's left with
  Go › buttons (or "✓ Every step of this assignment is done" + how to turn it in; `ReportSteps`). A link without an
  "Opens on" choice opens on the first step. `nextStep.test.ts`, `e100`-`e104`.
- **Reps result once the goal is met** (his call): every step-up shows ("Make it harder? Pick any", not only after a
  strong set), then "Next level: N changes ›" (or "Same again"), the assignment's next part if one is left, and
  "Done for today: get my code ›" (opens the Grade Report). A set that missed the goal shows only "Next set". `e103`.
  **His round 2:** a teacher's routine is the MINIMUM (his pick): an assigned (locked) routine now offers every step-up too
  (inversions, next rhythm, more keys, next loop), not only Faster / Chord names; they only make it harder. New step
  **"Much faster: +20 BPM"** (`nextSteps`, under 150 BPM); ticking both tempo steps takes the faster. Up to 7 options in 3
  columns (2 on phones); the result screen's gaps tightened to fit a Chromebook. `e95`.
- **Reps day boxes** (his calls): 15 boxes = three school weeks, Monday to Friday (`lastSchoolDays`); weekend practice is
  added to that week's Friday box (`schoolDay`); the streak counts school days, so weekends never break it
  (`schoolStreak`). Each box shows that day's clean loops. Colours (`TIER_BOX`, shared with the batch grader): 1-4 = red
  (started, not done), 5+ = green (done, `DONE_LOOPS`), 10+ = dark green, 20+ = gold; key on one line under the boxes;
  today's box has a dark ring and pops when it changes colour. The line under it (`nudge`) changes with the day: keep the
  streak / N more and today is done ✓ / N more beats your best day (the best other school day) / strong day / gold day.
  The batch grader's strip is the same 15 school days up to the code's date. `reps.test.ts`, `e106`, `e107`.
  **"Done" = the routine's goal** (his call; `tiersFor(goal)`): started 1+, done = goal, strong = 10 or 2x goal, gold = 20 or
  4x goal (goal 5 -> 5/10/20; 3 -> 3/10/20; 10 -> 10/20/40); the key and the nudge follow it. The batch grader can't know
  the goal, so it uses 5. The practice log belongs to the browser, not to a link: every Grade Report code carries the last
  60 days, whatever link it was made from (`e108`).
- **His Lesson 3 round** (2026-12-02): Learn 4-5 demos at half speed (step `demoSlow: 2`; rests keep their length) and a
  2 s pause between the C and G progressions (`_*4.5`). Learn 8 (A minor numerals) climbs from A2 (`demoFixed`: no
  octave move, keys below the view sound but don't light, so no "press Oct −" note). Learn 6, 7, 9 have "Stuck? Show the
  chords" (`reveal`: chord names appear under the numerals). Challenges: all Show Cs; Numerals in A minor now comes before
  the other-keys quizzes (ids unchanged); `l3-key-chord` / `l3-key-numeral` ask 10 of their 12 (`count` below the list =
  a random handful) and have a **Chord chart** button (`chart`; `ChordChart.tsx`: C, G, D, A, F, B♭ down the left, I to vii°
  across; each question it is opened on takes 2% off, `CHART_COST`; the button says "−2% for this level" (his wording); said
  on the button, the start screen and the result).
  **The lesson script is now in the repo: `tools/lessons.py`** (run `python3 tools/lessons.py` from the repo root; it
  rewrites `src/data/lessons.json`), with `tools/sample_midi.py`. `e109`.
- Shuffle test allows 30 s (it timed out at 5 s on a slow run).
- **His round, 2026-12-04 (after the Pad / Square Bass / glide changes):** Space bar stops any running falling-notes
  level (Challenges and Reps; `PlayLevel`, capture listener, not while typing). Grooves in timed levels end on the 1
  after the last bar (or the bass line's last note when the pattern has `end`): one kick, the home root on the bass,
  the home chord on the riff pad, then silence (`startGroove(..., end)`; they used to loop until the result came up).
  The waterfall moves EVERY part as one piece (`timelineShift` always; single-note parts used to move note by note, so
  the Disco octaves C2/C3 fell on the same key with the view up), and PlayLevel lights keys with that shift. The low-bass
  "press Oct −" bubble bounces (`.hint-bounce`) and shows every time a bass part opens with the view not lowered; its ×
  is in the top-right corner and hides it until the part is left or Oct − is pressed. `e111` (scratch test).

## Open items (last updated end of Phase 1 testing)
- Waiting on Mr. Comiskey's Chromebook test of: Soft Piano (gentler crackle), Pad (softer swell).
- MIDI import choices to confirm (see SPEC section 10): merge all tracks, drop drums, 3-minute cap, replace not append.
- Grading confirmed: second try = half credit, 80% pass. Lesson 1 has four levels; the octave level (`l1-octave`) was removed
  before anything reached students (he doesn't care about the octave). Old saves drop results for removed levels.
- Teacher button should eventually assign anything (SPEC section 8, "Everything is assignable"). Today it only batch grades.
- Not built yet: About screen with full credits (credits are in a small right-panel list); class-record backend (skipped,
  his call); graded YouTube play-along: built as the Songs lesson.
- Phase 4 to try on the Chromebook: Lessons 7-8, the Jam Room (does YouTube load on the school network?), Sandbox import
  speed/track/mute. He will supply backing tracks (and YouTube links) for the lists.
- Phase 3 to try on the Chromebook: timing feel with the real MIDI keyboard (run the latency check first), Echo,
  Speed Round, an assignment link end to end.
- Phase 2 to try on the Chromebook: every lesson's Learn, the chord levels with the MIDI keyboard, Smooth Mover, the strip.
- Assignment link: core built (Phase 3). Later: assign Learn-only lessons, due dates, more settings (SPEC section 8).
- Third merge to `main` on 2026-11-28 (his say-so, a Saturday): rounds 4-10 and the PL logo.
- Second merge to `main` on 2026-11-25 (his say-so, after the debug pass; a fast-forward): Chord rhythms lesson, everything
  assignable, welcome walkthrough, YouTube chord sheet, phone fixes.
- Phases 1-4 merged to `main` on 2026-11-24 (his say-so; a fast-forward, main had only his uploaded files). Keep working
  on the branch; merge again only when he says (then right away, no questions). Check that Vercel's production build (main) works.
- Latency: the old 88-141 ms readings included a 100 ms bug (fixed). Expect much smaller numbers now; re-check on the Chromebook.

---

## After the slim-down (new rounds go here)

- **His welcome-walkthrough round (2026-12-10):** button + sentence pairs ("Learn", "Challenges", "Practice Room",
  "Jam Room") are now rows split by a thin line with the button centred beside its text (`ChipRow` in `Welcome.tsx`).
  Dropped "a second try on a question still earns half" (not worth saying). Lesson-picking line adds "or move through
  the lessons as your teacher assigned them". The MIDI line says to click Allow if the browser asks.
- **Teacher Mode (his request, 2026-12-10):** Grade Report > Teacher tools > Teacher Mode (computers only, not on
  phones). Opens Practice Room Free play with the piano raised for a whiteboard: big chord strip on top, the piano roll
  squeezed to a thin strip (12vh; other tabs' Stage 24vh; Learn's words go under the piano), taller piano, and a big
  readout underneath (`TeacherBoard.tsx`): chord or interval name with notes held, Roman numeral, inversion, and an
  optional "Chords played" trail (last 6, chord + numeral only). Right-panel switches (`TeacherPanel`): name, numeral,
  inversion on; trail off; "Chords from outside the key" off = a second strip row under the matching scale step
  (`utils/teacher.ts`: in major i, II, III, iv, v, ♭VI, ♭VII; in minor I, ♭II, IV, V, vii°; his list plus i and v,
  which he can change), spelled as chords (B♭ not A♯). The readout stays up (faded) after letting go; letting go one key
  at a time doesn't change it. "Teacher Mode ✕" badge in the top bar on every tab; the left panel slides out
  ("☰ … panel" button). Nothing saved: a reload turns it off. Quizzing = switch the name off (no Reveal button, his call).
- **His Teacher Mode follow-up (2026-12-10):** the strip-row switch is now "Non-Diatonic Chords (from outside the key)".
  The trail shows 4 chords to start, with a "Show [4] chords" box (1-12, not saved) next to Clear (keeps up to 12).
  Jam Room: Sad pop listed only for minor keys (`minorOnly`; id kept so old links still play); new minor-key presets
  Andalusian (i VII VI V), Minor circle (i iv VII III), Minor ballad (i VI iv V), Minor vamp (i iv i iv). Same rule in
  the assignment-link maker. Then the seventeenth merge to `main` (his say-so).
- **Tab click opens the panel (2026-12-10):** clicking the tab you're already on opens its slide-out left panel, where
  the panel slides out (Teacher Mode, phones). Not on the Grade Report; on a normal computer view the panel is always there.
- **Waterfall chord labels (his report, 2026-12-11):** kids took the filled chord-name boxes at the left edge for notes
  to play. Falling Note Blocks now mark each chord CHANGE with a dashed line in the chord's colour across the whole
  Stage, the name as plain light text on it (no box), and a fixed "NOW G V | NEXT Am vi" box at the top centre (light
  text, chord colour as an underline; top corners hold Stop/tempo and the shapes helper). Chord Names Only unchanged.
- **Waterfall follow-up (2026-12-11):** Now / Next box removed (his call: the scroll already shows what's coming). Just
  the dashed chord-change lines with their names.
- **Songs not on a click + chord timeline (his Lean On Me request, 2026-12-11):**
  - Chart format (`utils/song.ts` `parseChartFull` / `writeChart`): a bar in slots, `[C . . . . Dm . Em]` = 8th notes
    (as many slots as written share the bar); a dot holds; a bar starting with dots / `[.]` holds the chord before; a
    chord pushed on the last "&" runs on when the next bar starts with it; `_` = the chart ends there; `Verse:` labels a
    section (`_` for a space). Old charts read the same.
  - Songs can carry `bars` (video seconds of every bar's beat 1): `songClock` follows them instead of one tempo
    (beats spread evenly in each bar). `SongLevel` uses the clock for judging, clicks and the start point.
  - Chart a song: "Recorded to a click: tap every beat" (as before) or "Live band: tap every bar" (`tidyBarTaps`:
    double taps dropped, missed bars filled; going back in the video and tapping again replaces the taps from there).
    Check it: clicks along and/or the chords played along. Chords: `ChordTimeline.tsx` (the Launcher's Chords & Notes
    progression-creator idea, rebuilt: key bank + non-diatonic row, 7ths, No chord, new-chord length, drag a chord's
    edge in 8th-note steps, ½ beat shorter/longer, Delete, section labels, play line while the video runs) edits the
    same chart text as the text box. Copy-out adds "Recorded:" and "Bars at:" lines; he sends it, Claude adds it to
    `tools/lessons.py` (`song_level(..., bars=[...])`).
- **Chart a song fixes (his report, 2026-12-11):** clicking the video took the space bar into YouTube, so a song that
  starts at 0:00 lost its first taps. Chart a song now has its own ⏮ Play from the start / ▶ Play–❚❚ Pause / ↺ Back 5 s
  buttons (use them, not the video). Bar 1 can be moved after tapping: −/+1 bar, −/+1 beat, −/+50 ms, −/+10 ms, "Back to
  the taps" (every bar line moves along the tapped beats). No waveform: YouTube doesn't let a page hear its audio.
  Songs lesson: when there's no room for two bars before bar 1 (song starts at the top), Start clicks a two-bar count-in
  and then starts the video at 0:00 on time (`leadUntil` in `SongLevel.tsx`).

## Chord timeline: drag and drop, gaps, playback, own chords; first real songs
- Chart a song's timeline: drag a chord from the bank onto a chord to replace it, or onto an empty stretch to put it there
  (a dashed box shows where it lands). A trash can shows when the pointer is over a chord. Deleting leaves an empty
  stretch ("no chord"); the chords after it stay where they were ("Close up the gap" moves them back on purpose).
- Playback: "▶ Play the chords" (on its own, at the tapped timing or a set BPM) and "▶ With the video", from the
  selected chord's bar.
- "Your own" chords: type G/B, Gsus4, F#m7… (graded as their plain chord; a slash chord plays its bass note under it).
- Songs lesson: Lean On Me (his tapped bars; his 8 bars ×4, G/B on the last & of bar 7) and Stay With Me (85 BPM, his 2
  bars ×8). Lesson still "coming soon".
- Imagine MIDI: ideas only so far (MIDI part lined up with a song; chords read from the MIDI).

## Songs open; safer tapping; the real piano part (MIDI)
- Songs lesson opened (no longer "coming soon"). The old sample levels (D major pop rock, pop melody MIDI) still show.
- Chart a song: a stray space bar after going back in the video wiped the taps after that point (he lost 30-45 s of
  tapping). Now each new tap only replaces the old tap near it (within 40% of the usual gap), the taps further on stay;
  "↶ Undo last tap"; Start over (and switching beat/bar tapping) asks "Are you sure?" once there are 5+ taps.
- Piano part (his Imagine idea; his picks: right hand, left hand, or both when they fit; graded note by note; no pass
  mark, just a percentage). `utils/pianoPart.ts`: one track of the MIDI file, hands split at the widest gap (Imagine:
  C3), MIDI bar that is the song's bar 1 (default: the first note's bar), follows the song clock (tapped bars too).
  Levels come in pairs from `song_pair()` in tools/lessons.py: `id` (chords) and `id-piano` (pass 0); the start screen
  has "The chords | The piano part" and Right/Left/Both hands (Both greyed when wider than 25 keys). Falling blocks over
  the dimmed video, TimingJudge on the video's clock. Chart a song step 6: load a .mid, pick the track, move bar 1 and
  the hand split, play it along with the video; the copied text gets a "Piano part:" line.
- His Imagine file is in public/songs/imagine.mid, waiting for his chart (video, timing, chords).
- Not testable here (YouTube blocked): the piano part run itself.

## Let It Be; fix "Bars at" after moving bar 1
- Bug: after moving bar 1 (−1 bar etc.), the copied "Bars at" list was still the raw taps (his Let It Be: "Bar 1 at
  0.03 s" but bars from 3.34). The copy and the song's clock now use the moved bar lines, from the new bar 1 to the last tap.
- Let It Be added: his 4 bars ×3 (intro + verse 1, 12 bars), bar 1 at 0.03 s. The chorus is different (Am G F C), so
  the rest waits for his chart of it.

## Let It Be: whole chart and piano part
- His chorus [Am G] [F C] [C G] [F C]. His MIDI (work in progress, piano + organ + drums) showed the layout: intro 4,
  verse 8, chorus 4. Chart over his 32 tapped bars: Intro, Verse (×2 of his 4 bars), Chorus, Verse 2, Chorus ×2.
- Piano part: `ls-let-it-be-piano` from public/songs/let-it-be.mid, track "Grand Piano", hands split below F3 (his left
  hand reaches E3), MIDI bar 1 = bar 1. Covers bars 1-16 so far (the level ends there). Both hands don't fit 25 keys.
- He asked about a 49-key view for parts like this: ideas sent, nothing built yet.
- Song start screen, his call ("listing out the full chord progression is silly… too cluttered"): the chords used, once
  each, as big coloured chips with numerals (bass: the roots); one short line ("Any rhythm, any inversion · 80% to
  pass"); shorter blurbs. Piano part: one line ("Half timing, half right notes · no pass mark").

## Piano size; song strip; falling chords; looser grading for live songs
- Piano size (his OK, "only in this songs area, the Practice Room, and the Jam Room"): 25 / 37 / 49 keys in the right
  panel there (computers only, not saved). `keyCount()`/`setKeyCount()` in utils/music.ts (App sets it every render;
  Learn and the other Challenges stay 25). Bigger sizes start at C2 (49 = C2-C6); typing keys still start at C3.
  "Both hands" on a piano part opens when the part fits the size picked (Let It Be and Imagine fit 49).
- Song run screen: the whole progression laid out left to right sliding under a fixed playhead (`ProgressionStrip`),
  bar numbers, section labels, green/red edges on chords already played. Start screen "Show: Chord names | Falling
  notes (easier, but you learn less)": falling notes = each chord moving smoothly to the next (`chartTimeline`), keys lit.
- Loose grading on songs not on a click (tapped bars): a chord up to half a beat early or late counts, and quick
  passing chords (under a beat, e.g. Lean On Me's C Dm Em walk-ups) aren't graded (shown dimmer).
- Let It Be: the verses' last bar is now just [F C] (his call).
- Browser tests can fake YouTube now: scratch `yt-stub.js` defines `window.YT` in an init script.

## Readable 8th-note chords; falling chords as written; Imagine
- Song strip: songs with 8th-note chords zoom in (2 beats behind, 8 ahead) so the names fit; chord text uses the
  readable colour for each chord colour (`textOn`); passing chords (not graded on loose songs) are shorter boxes, not faded.
- Falling notes (his report: Lean On Me's version skipped the 8th notes and added inversions): every chord as written,
  8th notes too, root position, a slash chord with its bass on the bottom (G/B); no smooth voice leading.
- Imagine added (`ls-imagine` + `ls-imagine-piano`): his tapped bars and first bars; the rest worked out from his MIDI:
  Intro 4, Verse 12 (C Cmaj7 / F ×4, F Am / Dm7 F / G / G), Verse 2, Chorus (F G / C E7 ×3, F G / C) = 36 bars. The piano
  part stops where the chart ends.
- Stopping a song early (his call): after 12 bars, Stop becomes "■ Stop and get my score" and scores the chords (or
  piano notes) played so far; the result says "stopped after N bars". Before 12 bars, Stop just stops. The counts now
  say "chords" (a bar can hold several) instead of "bars", except for melodies.

## Song names; piano part folded into its song; piano chords named from the chart
- Songs listed "Song Name - Artist Name". A song's piano part is no longer its own row (`unlisted` level): the start
  screen's "The chords | The piano part" toggle opens it (ids unchanged, so codes still work).
- Piano part chord names (his report: read from the MIDI alone they were "all over the place"): now the chart's chords,
  made exact by what the piano plays (`chartChordName` in utils/pianoPart.ts): a 7th held for half the chord makes it a
  7th chord, a chord tone in the bass at the start makes a slash chord. Imagine: C Cmaj7 F … F Am/E Dm7 F/C G G … F G C
  E7; Let It Be: C G Am Fmaj7 C G F C.
- He isn't sure the piano part belongs in Challenges at all; asked where it should live (Practice Room or Jam Room).

## Songs move to the Practice Room; "a song of your choice" assignments
- His call: songs are not a lesson or Challenges any more. Practice Room has Free play · Reps · **Songs**: a list with
  "Song - Artist", the key, and difficulty stars for the chords and the piano part, plus the best score on each.
  Clicking a song opens its start screen (key shown at the top), with The chords | The piano part.
- Chords: 80% to pass. Piano part: no pass mark; the hand(s) played go into the code (5th number on a result).
- Stars (my first guesses, his to change): Lean On Me chords ★★, Stay With Me ★, Let It Be chords ★★ / piano ★★★,
  Imagine chords ★★ / piano ★★.
- Assignment link key `g`: one song, or the student's choice (any, ★★ or harder, ★★★ only); play the chords, the piano
  part, or either. Done when the chords pass or the piano part has a score. Steps bar shows "Song"; the code and the
  Grade Report list carry the song results; batch view has a Songs chip (and the hand in the details).
- Removed (he said never used): the Songs lesson, its Learn step, and the two sample levels (ls-sample-d, ls-midi-sample).

## Champagne Problems; looping piano parts; slow the video down
- Added Champagne Problems - Taylor Swift (his chart: C G Am F, 85.98 BPM, bar 1 at 0.09 s; charted as (C G Am F)x8 = 32
  bars until he says where it changes). Chords ★, piano ★★. His MIDI is the 8-bar loop: new `loop` on the piano spec
  repeats it to the end of the chart (`loopNotes`). The MIDI's left hand plays E under the Am, so the piano part names it Am/E.
- Song speed (his request, then "75%-100% at 5% steps"): Speed 75/80/85/90/95/Full on the song start screen, using
  YouTube's own playback speed. The song clock, count-in and clicks follow it (and the speed YouTube really plays at, in
  case it rounds). A slowed run is saved with its speed (result `speed`, same as slowed MIDI songs): the result screen,
  Grade Report and batch view show it.

## Stay; chord Undo in Chart a song; merge to main
- His answer: a slowed-down run still counts toward a song assignment (no change).
- Chart a song: ↶ Undo / ↷ Redo next to "The chords" (his request after losing work to a stray click). Every timeline
  change (drop, replace, delete, resize, sections, close the gap) is one step; typing in the text box is one step per pause.
- Added Stay - Rihanna (112 BPM, bar 1 at 0.27 s, his verse chart). The rest from his MIDI (its bar 3 = bar 1; the
  pre-chorus lands on bar 25 = 0:51.7, matching his note): verse x6, pre-chorus F Dm Am Am F Dm G G, chorus (C Dm Am F)x2,
  verse x3, pre-chorus, chorus, one verse line, bridge F Am Dm [Dm Em] F Am Dm Dm, pre-chorus from Dm, chorus x4, outro.
  108 bars. Chords ★★, piano part (his MIDI, both hands) ★★★.
- Merged to main at his request.

## Bass lines: play along with the tresillo
- His request: Lesson 8 Learn step 15 (Reggaeton: the tresillo) only showed it. New step 16 `lb-try-reggaeton`
  "Play the tresillo": students play root, 5th, octave on 1, the + of 2 and 4 over C then G, with the reggaeton beat
  (90 BPM, same as the demo).
- His next request: Learn steps 9-10 (were "Root, octave, 5th") now play four dotted 8ths on the root (1, the "e" of 1... beats
  0, 0.75, 1.5, 2.25), then the octave as a quarter on 4 (`DOT`). Retitled "Dotted 8ths and the octave". Step ids unchanged.
  The Challenge level lb-edm still uses root, octave, 5th.
- Challenge level lb-edm now uses the same rhythm (retitled "Dotted 8ths and the octave"; id unchanged, old codes fine).
- His request: Learn steps 7 (Octaves) and 9 (Dotted 8ths) play the example fast first, then at the speed students
  play it. New step key `fast` (BPM): ▶ Listen plays at that tempo ("Full speed"), then counts in again at the step's own
  tempo ("Now slower, your speed"). Octaves 112 then 80; dotted 8ths 116 then 90 (the Challenge tempos).
- Merged to main at his request.

## Old Chromebooks: glitchy sound with falling notes
- His report: on some students' Chromebooks the falling notes (with or without a groove) crackle, then all sound stops;
  closing tabs only sometimes helps. Suggested to him: charger in, restart the Chromebook, wired headphones, zoom 100%
  (full screen is fine), nothing else playing, ask IT about screen-monitoring extensions. His OK to build all of:
- Lit keys: the breathing glow now fades a layer's opacity instead of animating a blurred box-shadow (every frame repaint).
- Learn rhythm grid: the play line moves without React; the grid only re-renders each half beat (was 60 times a second).
- Falling notes: drawn at `drawScale()` pixels: 1 on slower computers (4 or fewer cores, 4 GB or less, or Smooth sound),
  up to 2 on strong ones (crisp on a Mac). The accent colour is read once a second, not every frame.
- Grooves line drums up 0.8 s ahead (was 0.3: a longer hiccup dropped hits); a gate silences them at once on Stop.
  MIDI band 0.4 s (was 0.2).
- The master reverb is only connected while its Mix is above 0 (it ran silently before).
- **Smooth sound** (Latency check window): bigger sound chunks (`latencyHint: 'balanced'`), no master reverb, lighter
  drawing. Reloads the page (asks first). Saved as `pianolab:v1:smooth` = "1" (his OK). Re-check latency after.
- Sound watchdog (always): if the browser stops the sound, it is started again on the next click/key (or within a second).
- Merged to main at his request.

## Songs in 3/4 and 6/8; chart drafts for five more songs
- His request: songs in 3 (for Can't Help Falling in Love and Hallelujah, both in 6/8). Songs already had `beats` (beats
  per bar). 3/4 = 3; 6/8 = 6, counted in 8th notes (`bpm` is the 8th-note tempo, clicks on every 8th, accent on 1).
- Chart a song: Time: 4/4 · 3/4 · 6/8. In 6/8 he taps the two big beats of each bar (1 and 4) and the tempo is worked
  out in 8th notes. Bar moves, clicks, bar taps and the chord timeline follow the time; the timeline ruler counts
  1-6 in 6/8, and new chords are 1 bar / ½ bar / 1 eighth (3/4: 1 bar / 1 beat / ½ beat). The copied chart says the Time.
- Falling notes and the song strip: bar lines every 3 or 6 beats (6/8: half-bar line on 4); 6/8 shows half as many
  beats again so the notes don't rush (`Timeline.meter`).
- He picked Somewhere Over the Rainbow (IZ), Zombie, Wake Me Up, Shake It Off and Good Riddance (+ the two 6/8 songs). I sent
  first-draft charts (from memory: to check with "Play the chords along" before sending back with his timing).
- Song queue doc for him (Claude Doc "PianoLab song queue", https://claude.ai/artifact/9Xg4eTPGu1okqEp7HJ3BvZ): status table,
  draft charts, "Your copied chart" lines he fills in, and four songs (Sign of the Times, Heather, My Body Isn't Ready,
  Babydoll) waiting on chord sheets he pastes. Linked from CLAUDE.md's Open items.
- Merged to main at his request (songs in 3/4 and 6/8, song queue link).

## Bring in a code (student on another computer)
- His request: a Teacher tools button so a student who moves to another computer can pick up from their work.
- Grade Report > Teacher tools > **Bring in a code** (`ImportModal` in `Modals.tsx`): paste the student's last code, Check
  code shows what's in it (name only shown, never saved), "Add this work to this computer" asks "Are you sure?" in the panel.
- Adds, never replaces (`mergeWork` in `autosave.ts`): each level keeps the better score, lessons finished in the code count
  as finished, the Reps log merges day by day keeping the bigger numbers (`mergeLog`, so the same code twice doesn't
  double the practice). Then autosave keeps it as usual. Recordings in the code are not brought in.
- Merged to main at his request.

## Lesson 6 Learn step 6: play the smooth moves
- His request: step 6 (`l6-try-smooth`, id kept) now has students play step 5's whole smooth-moves progression,
  C – F – C – G, voiced C E G · C F A · C E G · B D G. New step key `tryInversions` (inversion per chord in a
  `tryProgression`); the right chord with the wrong bottom note gets "Right chord, but check which note is on the bottom."
- Merged to main at his request.

## Lesson 6 Learn: guided falling chords (flip it, smooth moves)
- His feedback: the smooth-moves step was harder than expected, and one-chord steps made Learn feel long. His idea: use
  the falling chord blocks to show the move, pausing before each chord to explain it before students play it.
- New step type `guide` (`GuidedFall.tsx`): ▶ Start; the blocks fall slowly (80 BPM, not timed, not graded) and stop
  just above the line before each chord. A card says what's next ("C, 1st inversion (E on the bottom)"), a tip (what
  moves and why), the Now / Next shapes (`MiniKeys`) and ▶ Hear it. Playing it carries on; the right chord with the
  wrong bottom note says which note goes on the bottom. `guideTags`: Root / 3rd / 5th on the piano keys asked for.
  Chords reach it through Learn's one chord watcher.
- Lesson 6 Learn is 4 steps (was 6 on main): what an inversion is · Flip C (C E G > E G C > G C E > C E G, with tags) ·
  Flip F (no tags) · Smooth moves C – F – C – G (keep the shared note; tips one move at a time). Dropped step ids
  l6-try-c1, l6-try-f2, l6-try-g1, l6-moves (step ids aren't in codes). `l6-try-smooth` kept for the smooth moves.
- Challenges: new first level `l6-build-c` "Build C in every inversion" (he assigned only C major); build prompts now
  say which note goes on the bottom ("(E on the bottom)").
- His feedback on the preview: Now / Next mini keyboards removed (clutter); tips one sentence per line; Root / 3rd / 5th
  now on the falling blocks (above the note name) instead of the piano keys, and on Flip F too (all three guided steps).
  The chord-change names across the waterfall are hidden on guided steps (`Timeline.noLabels`; the card says it).

## Lesson 8 bass lines: slow down 10 BPM
- His report: many students struggle with Disco octaves. All Lesson 8 Challenge levels (bass lines) start at their tempo
  but may go 10 BPM slower (level key `slower`; the − button, 5 BPM a click). "(slowed down from 112)" shows by the tempo.
- After 2 tries that don't pass (this visit), the result says "Tough one! Slow it down 10 BPM…" with a "Slow down to
  102 BPM" button. A slowed result goes in the code as `speed` % (batch shows "at 91% speed"); pass still uses raw.

## Latency: asked for when timing shows it, not up front
- His report: a student had set latency to 130 ms and was way off every time after. Latency is less of a problem than he
  expected, so: the "First, a quick latency check" box before the first timed challenge is gone.
- Instead (`offRun` in App, `ctx.latencyNudge` / `noteTiming`): when two Challenge results in a row are steadily early or
  late (`steadyOffset`, 70 ms+), the next timed level's start screen says "Your last two tries were both about N ms
  late/early. That is usually the latency setting, not you (it's set to N ms)", with Check latency / Skip for now. A new
  latency setting or Skip starts the count over. This visit only, nothing saved.
- The result-screen reminder (one steady result) stays; its Check latency button is now the bright one, and when the
  student is early with latency set to 100 ms or more it adds "N ms is high for wired headphones: check it again."
- Merged to main at his request (Lesson 6 guided falling chords, C-only inversion Challenge, Lesson 8 slow down 10 BPM,
  latency asked for from results).

## Falling blocks and grades agree (latency)
- His report: a student saw a big gap between the blocks hitting the orange line and the grades. Cause: the blocks
  landed when the click is HEARD, but grading takes the latency setting off every press, so playing on the line came out
  early by the whole latency setting (a 130 ms setting = 130 ms early, every note).
- Now, while the student plays, the blocks are drawn on the grading clock: moved later by the latency setting, so a press
  as a block reaches the line counts as on time (PlayLevel, Learn's RhythmBox play-along, Songs). "Listen first" and
  Learn's ▶ Listen still follow the sound. With a sensible setting (a few tens of ms) the move is barely visible.
- Merged to main at his request.

## Smooth moves stay on the 25 keys
- His request: no smooth mover should run students off the 25-key keyboard. Checked: Smooth Mover (Challenge) targets
  and every smoothest timeline (Lesson 6 Smooth levels, Lesson 11 7ths in time) already stay on C3-C5. But the timed
  levels' grading (`moveSizes`) compared against the smallest move ANYWHERE, so e.g. C E G at C3 to G (best on the keys:
  9 half steps; B2 D3 G3 = 3 is off the keys) came out "Not smooth". `moveSizes` now takes the keys on screen as a range.
- Ideas offered for Smooth Mover being too hard (waiting on his pick): hints that step up per miss (name the shared note
  > it glows "keep this" > Show me for no credit), "Almost smooth" = right for 3/4 credit, golf-style scoring, a warm-up.
- Merged to main at his request (smooth moves stay on the 25 keys).

## Smooth Mover: room to fumble and figure it out
- His feedback: too hard when he wants students to mess up and work it out. His picks: step-up hints + "Almost smooth";
  plus his rules: passing notes don't count, and the right chord in another inversion costs less.
- Only 3 keys held on purpose count (`chordWatcher` judges can now answer `false` = keep watching, or `{ after }` = ask
  again if the same keys are still down). 4 keys: not an answer. 3 keys that aren't the chord count only after 0.5 s
  (`SMOOTH_HOLD_MS`), so a finger passing through doesn't.
- Credit per question: smoothest = 1; "Almost smooth" (the next smallest move, if within 4 half steps of the best,
  `ALMOST_EXTRA`; C to G's next option is 9 vs 3, too far) = 3/4 and it moves on. Costs before it's answered: a wrong
  chord 1, the right chord moved too far 0.25 ("Right chord: that is F major! But you moved 15..."); credit x (1 - half
  the costs). ▶ Show me used = 0 for that question.
- Hints in the red box: 1st try "C and F share a note. Which? Keep it."; 2nd on, "Keep C (marked on the piano)" and
  "Keep" on that piano key (never the notes to move); 3rd on, ▶ Show me (plays and lights the smooth move, no credit).
- Merged to main at his request.

## Games: Note Rush and Chord Rush (Lessons 1 and 2)
- His request: Bop It style games for more reps and some fun, in Lessons 1 and 2. His picks: separate Play it / Name it
  games (4 in all), high scores kept in the browser (new key `pianolab:v1:games`, his OK, numbers only), full names on
  the leaderboard, and an optional target score in assignment links.
- `GameLevel.tsx` (level type `game`, `game: play | name`, under a "Games" heading): a drums-only groove (Pop's beat, no
  bass so nothing clashes); a new prompt on every 1. Speeds 1-2 give two bars per prompt (70, 84 BPM), then one bar at 72,
  84, 96... +12 BPM each speed; 4 prompts per speed, a bar of clicks ("Faster!") between speeds. 3 lives: a prompt not
  answered by the next 1 loses one. Play it: a wrong note/chord only costs time. Name it: a wrong tap loses that prompt
  (or tapping every button would win). Name it lights a random piano key / root-position triad in view, no labels.
- Points: (100 + 50 x speed) per right answer, up to half again for a quick one. Raw is always 100 (played); the score
  is the 6th number of the result in the code. Games stay out of % averages and lesson ticks (unless a target is set).
- Grade Report shows ★ best score per game. Batch grading: a "Games ★" chip per student, and 🏆 Game leaderboards (one
  per game, best per student by name, ties share a rank, "Big" size for the projector).
- Assignment link key `q` = target score per game; reaching it = done (✓); without one, playing once is enough.

## Games: falling-block versions (Note Rush: Falling, Chord Rush: Falling)
- His follow-up: falling-note versions too ("more like Guitar Hero", a different skill, more reps). His picks: new games
  with their own scores (`l1-game-fall`, `l2-game-fall`, `game: 'fall'`), busier then faster, a health meter, names on
  the blocks.
- `FallGame.tsx`: the timed levels' Waterfall and TimingJudge over the games' drums-only groove. 16-beat stretches, a
  bar of clicks ("Faster!") between them. Notes: one every 4 beats, then 2, then every beat, then +8 BPM each stretch
  from 72. Triads stop at every 2 beats (every beat was too much), then speed up. Random note / root-position triad on
  the keys in view, never the same twice in a row; letters on every block, chord name + numeral on each chord line.
- Health starts at 60/100: Perfect +5, Good +4, Early/Late +2, miss or wrong notes -15; empty = game over. Points:
  Perfect 100 / Good 80 / Early-Late 50, x(1 + 0.25 x speed), times a streak multiplier (x2 after 8 in a row, up to x4).
  Same high scores, codes, leaderboards and target scores as the other games.

## Games round 2 (his Chromebook test)
- Wording: "beat 1", not "on 1" (blurbs: "pops up on beat 1 ... before the next one comes on beat 1, 2 bars later").
- Note Rush / Chord Rush: every prompt gets 2 bars (his call), and the time bar empties smoothly over them and runs out
  exactly when answers stop counting (answers after it used to count until the next 40 ms poll). Levels change the
  tempo only: 70, 85, 100, 115, then +12 BPM. "Level N" badge always showing, and a "Level N" card in the bar of
  clicks between levels ("Get ready…", "Faster!", "+♥ Bonus life!"). 8 beat dots (2 bars) instead of 4.
- The big "✓ +points" shows for 0.8 s, then "✓ Next one on beat 1…".
- Play it: one answer per prompt (his call: a miss is a miss). A wrong note or triad loses the prompt (a life); after a
  miss (wrong or out of time) the right answer lights up on the piano with its name as the next prompt comes up.
- Extra game feel (his ask for ideas): 5 right in a row = double points until a miss; a bonus life every 5 levels (up to
  3); a live "High score N" line that turns into "★ New high score!" once beaten; game over offers "Next game: …" (the
  lesson's next game).
- Falling games: "Level N" badge and card ("Busier!" / "Faster!"); Perfect streak (his request): 5 Perfects in a row
  shows "Perfect streak!" and doubles a Perfect's points (on top of the x2-x4 hit streak) until a hit isn't Perfect.
- Groove holdover (his report): `Groove.stop()` shut the gate but opened it again by itself after the look-ahead, so
  the ringing tail of drums already lined up came through. Now the gate stays shut until the next groove, track or drum
  hit opens it. The prompt games also end a moment before the next beat 1 when the last life goes (no extra kick).

## Games round 3: score emoji and game-over tunes (his ideas)
- Each game score gets an emoji, worst to best 😬😅🙂😁🥳😎🫨🤯. From his own play (about 15,000 when really trying):
  😅 1,000 · 🙂 2,500 · 😁 4,500 · 🥳 7,000 · 😎 9,500 · 🫨 12,000 · 🤯 15,000. The falling games score about 4x higher
  (streak multipliers), so their thresholds are 4x. Worked out from the score, never stored (no code change).
  Shown at game over, in the level list, the Grade Report code panel, batch rows and the leaderboards.
- Game over plays a short piano tune that matches (on the student's own sound, after the groove has stopped; "hear it
  again" link; Play again or leaving stops it): 😬 Twinkle's first notes, a wrong note, then hands smashed down;
  😅 Twinkle, wobbly; 🙂 Twinkle played well; 😁 Bach Prelude in C bars 1-2; 🥳 Für Elise right hand, first phrase;
  😎 Mozart K. 545 bars 1-2; 🫨 Maple Leaf Rag (close version of the opening); 🤯 Chopin Ballade No. 1 (near version of
  the coda's descending storm). He swapped Scarbo out for Maple Leaf Rag and moved Chopin to the top.
  Written from memory: the first six are the real notes; Maple Leaf Rag and Chopin are close, not note-perfect.
- Skipped (his call): Beat the Teacher, daily challenge, ear mode.
- Falling games rescaled (his call): he thought 50,000 felt like the top under the old points, so every falling-game
  hit is now worth 0.3 of before (Perfect 30, Good 24, Early/Late 15 base) and all games share the same emoji tiers
  (🤯 = 15,000). Falling-game high scores from before this change (his own testing only) look about 3x too big.

## Games round 4 (his Chromebook test)
- Nothing on the Note Rush / Chord Rush Stage moves any more: the prompt, ✓/✗, time bar and Level card share one
  fixed-size box; the streak badge always takes its space (hidden until the streak); the message line is one fixed line.
  Checked in the browser: every element stayed at the same height all game.
- Answering a level's last prompt no longer waits out its 2 bars: the next level's card shows at once ("Level 2 ·
  ✓ +149 · Faster!") and the new count-in starts at the next bar line (`turnEnd`). Other prompts keep their 2 bars
  so beat 1 stays predictable.
- Drums (his call): straight grooves that hold up at any tempo, no reggaeton/hip hop/swing. Rock, House, Disco, Funk,
  Pop in turn, a new one each level (falling games: each stretch); each of the 6 games starts on a different one.

## Games round 5: more lessons, scored Speed Rounds, tunes to listen to
- He asked for the games in more lessons. Lesson 4: Black Key Rush (Play it asks for either name, e.g. "Play D♭";
  Name it picks "C♯/D♭"; Falling). Lesson 5: Chord Rush, Lesson 11: 7th Rush, each Play it + Falling at Easy, Medium
  and Hard (his picks: no Name it here, separate rows). The chords are the ones that belong to the keys covered (his
  pick): Easy = keys of F, G, D; Medium adds B♭, E, A; Hard adds E♭, A♭, D♭, B (I ii iii IV V vi; 7ths: maj7, m7, m7,
  maj7, 7, m7). 7th chords are judged on 4 keys in the games.
- The Speed Round is now a scored game (`SpeedGame.tsx`): same chords as before in Lesson 5, 40 right in 60 s = 🤯
  (375 points each); Lesson 11 gets Easy/Medium/Hard Speed Rounds, 30 right = 🤯 (500 each). Wrong chords cost only
  time; Skip moves on. The old % Speed Round (`l5-speed`) is unlisted, not removed: old codes still show it, and an
  older assignment link that asked for it opens the new one. Lesson 11's list (19 rows) still fits at 1366x768.
- Games that aren't in the first six get their starting groove from their id.
- The 😬 hand-smash was too loud and peaked (his test): now 3 notes a hand, about half as hard. The Chopin tune was
  softened too (it peaked when rendered). He asked to hear all 8 tunes without playing: sent as MP3s rendered from
  MIDI (FluidSynth, General MIDI piano) in chat.

## Games round 6: tunes trimmed, Maple Leaf Rag from his MIDI, Speed Round wrong-chord pause
- Tunes (his notes after hearing the MP3s): 🙂 Twinkle without the left hand; 😁 Bach only bar 1; 🥳 Für Elise half as
  long (to the C at the start of bar 4); 🫨 Maple Leaf Rag's opening strain, real notes from the MIDI file he sent
  (S. Joplin - Maple Leaf Rag 1899); 🤯 "another fast/exciting excerpt from that piece": the run in the same strain
  where the A♭ arpeggios climb in octaves, then the chords, a little faster, with an added A♭ chord to finish. This
  replaces the Chopin (it was from memory). Notes stored as [16th, length, note] in `scoreTune.ts`.
- Speed Round (his call): a wrong chord no longer only costs time. Play stops for 2 seconds with the right chord lit
  and named on the piano (Skip greyed out), then the next chord comes; no points for that one.
- 🤯 back to the Chopin (his call, after hearing the Maple Leaf Rag run): the same near version as before (the coda's
  descending storm, softened so it doesn't peak). A MIDI file of the Ballade would let it use the real notes.
- 🤯 is now Chopin's Étude Op. 25 No. 12 ("Ocean"), bars 1-4, real notes from the MIDI file he sent (both hands'
  C minor waves, 16ths at 152 BPM). Notes ring on a little (like the pedal), louder at the top of each wave, and it lands
  on the low C that starts bar 5. Replaces the from-memory Ballade.

## Games round 7: stray drums, quick taps, Chopin notes
- Chopin "Ocean": each note now a 16th long, as in his file (ringing on sounded key-bashy, his note).
- Stray drum hits at level changes (his report): the groove lines up hits 0.8 s ahead (LOOKAHEAD, for slow
  Chromebooks), but a new groove opened the gate after 0.35 s, so the old run's lined-up hits came through. The gate now
  opens only after the last thing the old run lined up (`lastSched`); the count-in clicks don't use the gate. A level
  (and a falling-game stretch) also ends just before the bar line, so the old downbeat neither sounds nor gets cut off.
  Browser check logging every hit: before, a hi-hat came through 0.47 s into the next count-in; now none.
- Quick taps (his report: fast chords didn't count): a chord was only judged once its keys stayed down 90 ms. Now a
  chord whose keys go down together and come up sooner is judged on the keys it had (`chordWatcher` peak), everywhere
  chords are played. Smooth Mover's "hold it" judging still needs the hold. 50 ms taps in Chord Rush all counted.

## Games round 8: falling chord scores, flat spelling, Waterfall Étude
- Falling chord games rescaled (his call): his full-effort Lesson 5 Easy run made ~5,000; chords fall at most every
  2 beats, so chord hits now count 3x (`CHORD_SCALE`) and that run = 15,000 (🤯). Note games unchanged.
- Chords from flat keys show flats on the falling blocks (his note): each chord's notes are spelled as a stack of
  3rds from its root (`spellChord`: Gm = G B♭ D, E♭m = E♭ G♭ B♭, F♯m = F♯ A C♯) and drawn on the blocks
  (`TimedHit.names`). Black Key Rush's falling blocks show the name asked for (D♭, not C♯). The chord names were
  already spelled as written.
- 🤯 is now Chopin's Étude Op. 10 No. 1 ("Waterfall"), the last 3 bars, from the MIDI file he sent (the C major sweep
  up, back down, and the low C octave; lengths as in the file).
- He asked for the full chord lists of Easy/Medium/Hard (sent in chat) to find the ones that felt too hard.

## Games round 9
- 😬 tune: the pause between the wrong note and the piano smash is half a second longer.
- Falling chord games: a narrow name column (`CHORD_GUTTER`, 56 px) at the left of the Stage and the piano, not a piano
  key. Chord names ride down it on their dashed lines instead of covering the low C (`Waterfall` `gutter`, `ModeParts.gutter`
  adds the same gap left of the piano so blocks still line up). No C major roman numerals on the game chords (most aren't in C).
- Chord falling speed-ups are gradual (`fallSpeed`, `CHORD_STEP` 0.92): the time between chords shrinks ~8% each stretch.
  Whole notes 72→119 BPM, then half notes from 65 BPM, climbing again. Before, it went straight from whole to half
  notes (twice as fast at once) and 7th Rush Falling was far too hard (he scored 272).
- Chord Rush and 7th Rush tiers (and 7th Speed Rounds): G♯m and C♯m are Hard only; Fm, A♭ and D♭ join Medium
  (`TIER_MOVES`). Blurbs no longer list keys: "Chords on mostly white piano keys" / "with more black keys" / "with lots of
  black keys" (checked: about 19% / 31% / 45% of the notes are black keys).

## Games round 10
- Space bar stops any game mid-game (Play it / Name it, Falling, Speed Round), like the falling-notes levels
  (`ModeChallenge.tsx`; not while typing in a text box).
- Groove silent at some game speeds (his report, 7th Rush Falling): a browser test found the drums playing but the
  groove's gate still shut. Chrome sometimes never carries out the gate's timed opening (`openGate` in `groove.ts`). Now a
  backup timer opens it a moment after it should have opened, if it hasn't. In a test run of 10 speeds, 3 needed the
  backup; before, those speeds were silent. The stray-drum protection is unchanged (the backup only acts after the
  planned opening time).

## Lesson 6: Smooth Mover tiers
- Smooth Mover was hard for kids (his call). It moved to the end of Lesson 6's challenges and is now "Smooth Mover · Easy"
  (same id `l6-smooth`, C major chords only). New `l6-smooth-med` (chords from F, G and D major: some black keys) and
  `l6-smooth-hard` (A♭, E♭ and E major: lots of black keys), like the Chord Rush tiers.
- "From the lit chord (…)" names the last chord as the prompt wrote it (A♭, not G♯).

## Turn In and Teacher tools, same across the labs (Dec 21 2026)
- His project-wide round: the last tab is now **Turn In** in every lab (was Grade Report). Heading "Turn in your work", name
  box placeholder "First name and last initial"; the assignment bar's last chip says "Turn In".
- Bring in a code stays in Teacher tools only (his call: a student restore box invites copying; autosave covers students).
- Copy and tamper flags ⚑ in batch grading (he wanted them in every app). Before, a repeated code was quietly dropped and an
  edited code was listed as unreadable. Now: the same code pasted more than once (with the names it sat next to), edited or
  damaged codes (shown, flagged), work brought in from another name's code (new optional key `o`), more than one code with one
  name, and the same recorded performance under two names. Old codes decode as before (frozen v1 test passes).

## Design look-through round 1: student mistakes, level rows, Reps (Dec 23 2026)
- He asked for a design look-through (an /impeccable critique: 25/40, 28 findings). His pick for the first round: the
  "student mistakes" group, all of it, plus the level-row clean-up and Reps.
- **Leave this level?** (`LeaveAsk.tsx`): mid-Challenge (answers given, or a timed level / game playing), clicking another
  level, lesson or the assignment bar asks first on the Stage: "Leave this level? Your answers so far won't count."
  [Keep going] [Leave level] ("game" for games; Esc = Keep going). A tab change only asks for timed levels and games (an
  untimed level's answers are still there on coming back). ModeParts `busy` / `busyGame` / `asking`; App `guard()`.
  Phones: the level drawer closes so the question can be seen. Before, the run just ended without a word.
- **Wrong-answer tips** (`utils/tips.ts`, tested): Find It says what was played and where the asked-for note sits ("That
  is E. C is the white piano key just left of the 2 black keys."; same letter, wrong octave on exact levels says so).
  Choice buttons: a tip about the pick, never the lit answer (Name It: where the picked note sits; chords: the pick's
  notes; numerals: the pick's chord in C; inversions: which lowest note means what; 7th kinds: the recipe; major/minor:
  bright vs darker). A question's own `tip` still wins. Before, these said only "Not quite. Try again."
- A wrong choice stays marked ✕ in the red answer-box colours until the next question (`.wrong-pick`), so students see
  which one they picked. Keys still never flash for choice answers.
- **Chord games say the chord**: "Play C" in Chord Rush / 7th Rush Play it and the Speed Rounds has "C major chord"
  under it (Note Rush's "Play F" means one note; Chord Rush's means the chord).
- **Passing feels like a win**: on a pass, the main button is "Next level ›" (or the assignment's "Next: … ›") and Try
  again is the plain one; not passed keeps Try again first. A pass plays a short tune (`passTune` in `scoreTune.ts`: C E G
  up to high C; 100% adds a chord), stopped if the student clicks on within 2.5 s.
- **Level rows** (his call): the pass mark is said once at the top ("Lesson 1 · Challenges · 80% to pass") when every
  graded level shares it; a row only shows its own if it differs. The games sit under their own names instead of
  "Games" (his idea): "Note Rush", "Chord Rush", "Black Key Rush", "7th Rush", with rows "Play it", "Name it", "Falling",
  "Play it · Easy"… (the full title in the row's tooltip). Titles with no colon (Speed Round) stay whole under the heading
  before them. Display only: level titles, ids and codes are unchanged. Lesson 11's 19 rows still fit 1366x768.
- **Reps opens on one exercise card** (his call, named by him): "Your exercise" (or "Set by your teacher"), its name,
  goal and backing, and a **Change Exercise** button ("make it easier or harder") that opens the settings; "Done
  changing" closes them. While they're open the card shortens and the Today box hides, so the panel fits a Chromebook
  even with all 12 keys picked.
- Checked in the browser at 1366x768 and 844x390: tips, ✕ marks, Leave asks (row, lesson, tab during a game, Esc), result
  buttons, the chord line, the level lists of Lessons 1, 2, 5, 6, 7 and 11 (no scrolling), Reps open and closed.
  Not checked: a real MIDI keyboard, how the pass tune sounds on his Chromebook.

## Design look-through round 2: easier to read, games, Learn, teacher tools (Dec 23 2026)
He picked groups 1-4 of what was left from the look-through. He saw the small text marked on screenshots first and
chose: bigger chord strip numbers and Reps calendar; the small capital labels, "Edit ›" and black-key names stay small.
- **Easier to read**: buttons and the active tab with light text on the accent now use a darker fill (`brassfill`,
  #a35a2f in Slate & Rust, about 4.9:1; Lane Tech keeps its gold, already 8.4:1). Thin accent things (dots, bars, rings)
  keep `brass`. Chord strip text picks dark or light by real contrast (`textOn` in colors.ts: the pink B° chord now has
  dark text), numbers 1-7 are 11 px and clearer. Reps calendar letters and colour key are 12 px. Screen readers hear the
  Challenge, Learn and game messages and prompts (`aria-live`).
- **Wording**: "Sandbox" left the teacher tools (Practice Room); "Songs lesson" is "Practice Room Songs"; Lesson 1's
  "A key lights up" / "the lit key" say "piano key" (fixed in tools/lessons.py, since Lesson 1 lives in the JSON).
- **Games**: the rules on each game's start screen are short rows with a lead (♥ ♥ ♥ / 2 bars / ×2 / +♥; Health / Levels /
  ×2 / ×2 again; 60 s / ✕ / 🤯) instead of one paragraph. Falling games label the bar "Health". Stopping a game (button or
  Space) goes back to the start screen with "Stopped at level 3 with 1,200 points (not counted)." Game over never says
  "High score: 0" (first game with 0 points says "One right answer sets your high score").
- **Learn**: wrong tries use the red box like Challenges (green = right); gentle notes ("that's the same C again") keep
  the quiet tint. The Stage's "Next step ›" is the one main button (the left panel's is plain now). Steps not reached yet
  have a dashed edge and stay readable (they were faded to 45%). Lesson numbers show the lesson's name (and "Learn
  finished" / "Challenges passed ✓") on hover or keyboard focus.
- **Teacher tools**: in Make an assignment link, lesson cards start folded ("▸ 8 levels", "· 2 picked"; a card with some
  levels picked stays open), a bar at the bottom always shows "Picked: …", the link and Copy link, and "Opens on" says
  what Automatic does. Batch grade has a one-line example under the box.
- Checked in the browser at 1366x768 and 844x390: colours, the Learn red box, locked steps, lesson name tips, game rules
  and the stopped line (Note Rush and Falling, also via Space), Health label, Reps panel fits (723/723), assignment footer
  in view, batch example. Not checked: real MIDI keyboard, a screen reader.

## Design look-through round 3: layout (Dec 23 2026)
His pick: all of group 5 plus the phone leftover.
- **Sound panel folds in Learn and Challenges** (`RightPanel` `fold`): one line "Electric Piano · Change ▾" plus the
  metronome; Change opens the full list, picking a sound folds it again. Practice Room and Jam Room show the full list.
- **Effects**: the right panel's faders button is "Effects" (was a second "Mix", next to the Jam Room's own Mix); its
  reverb "Mix" slider is "Amount".
- **Turn In**: a summary line ("2 Learn finished · 5 levels passed · 1 game played · 1 song") and lessons with nothing
  done on one line each ("not started"). With an assignment every lesson shows in full. The code is unchanged.
- **Song stars**: "Difficulty: ★☆☆ easy · ★★★ hard" above the song list, so the stars don't read as earned.
- **Phones**: Learn's Back / Next step stay pinned at the bottom of the left drawer.
- "Recorded something in Sandbox?" on Turn In now says Practice Room.
- Checked in the browser at 1366x768 and 844x390. Not checked: real Chromebook and MIDI keyboard.
- Merged to main (his call, Dec 23 2026): look-through rounds 1-3.

## Round: F♯m out of Easy, bass octave hint, Reps settings, name column everywhere (Dec 24 2026)
His notes after the look-through merge.
- **F♯m is not Easy**: Chord Rush / 7th Rush Easy (Lessons 5 and 11, Play it and Falling, and 7th Rush's Easy Speed
  Round) leave out F♯m / F♯m7 (`TIER_MOVES['easy']`); they come in at Medium with the keys of E and A. Level ids unchanged.
- **Bass octave hint** (his report: students pressed the on-screen Oct −, which only moves the picture; a MIDI keyboard
  keeps sending the same notes): "Bass sits low: press octave − on your MIDI keyboard." with a small line "This Oct −
  button only moves the screen."
- **Reps**: Change Exercise now has Tempo (− / + BPM) and Falling Note Blocks / Chord Names Only too (before only on the
  Stage; both stay in step). Panel still fits 1366x768 with every setting open.
- **Chord-name column everywhere chord lines fall** (`nameColumn()` + `CHORD_GUTTER` in Waterfall.tsx): timed chord
  levels in Challenges, Reps, Songs (chords falling view and piano part), and Learn's rhythm and guided falling steps
  (Learn: only while the falling view shows). Scales and unlabelled parts have no column.
- **Start-screen preview** (his idea): the faded waterfall behind a timed level's start text now shows the view picked
  (Chord Names Only shows its bands), not always blocks.
- Merged to main (his call, Dec 24 2026): F♯m / bass hint / Reps / name column round.
