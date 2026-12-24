import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LtMark } from './components/LtMark';
import { applyColorway, loadColorway, logoFor, type Colorway } from './utils/colorway';
import { AudioEngine, DEFAULT_SOUND, INSTANT_SOUND, LoadState, SOUNDS } from './audio/audioEngine';
import { useInputs } from './input/useInputs';
import { Piano } from './components/Piano';
import { Metro, RightPanel } from './components/RightPanel';
import { CustomSynthPanel } from './components/CustomSynthPanel';
import { SYNTH_KEYS_WARM } from './data/defaults';
import { loadCurrentPatch } from './utils/synthPresets';
import { SynthParams } from './types';
import { AssignModal, BatchModal, ImportModal, LatencyModal } from './components/Modals';
import { ChartSongModal } from './components/ChartSong';
import { Assignment, applyAssignment, decodeAssignment, openTab } from './utils/assignment';
import { ALL_LEVELS, ALL_SONGS } from './utils/batch';
import { songTaskDone } from './utils/songs';
import { NextStep, Progress, assignmentSteps, isHere, nextStep } from './utils/nextStep';
import { StepChips } from './components/AssignmentSteps';
import { AssignMemo, openMemo, saveMemo } from './utils/assignProgress';
import { passed, resultPassed } from './utils/grading';
import { dayTotals, goalById, loadLog as loadRepsLog, mergeLog, today as repsToday } from './utils/reps';
import { GradeReport } from './components/GradeReport';
import { LessonPicker } from './components/LessonPicker';
import { LeaveAsk } from './components/LeaveAsk';
import { ChordStrip } from './components/ChordStrip';
import { INVERSION_NAMES, detectChord, keyById } from './utils/chords';
import { respell, stripEntry, stripSlotVoicing, teacherNumeral } from './utils/teacher';
import { TEACHER_DEFAULTS, TRAIL_MAX, TeacherBoard, TeacherPanel, TeacherShow, TrailItem, plainSymbol } from './components/TeacherBoard';
import { useSandbox } from './components/ModeSandbox';
import { useReps } from './components/ModeReps';
import { useSongs } from './components/ModeSongs';
import { RestorePrompt, SaveIndicator, SaveStatus } from './components/SaveUI';
import { Welcome, welcomeSeen } from './components/Welcome';
import { useLearn } from './components/ModeLearn';
import { useChallenge } from './components/ModeChallenge';
import { useScreenKind } from './utils/screen';
import { useJam } from './components/ModeJam';
import { Labels, ModeCtx, NoteEvent } from './components/modeTypes';
import { LevelResult, Submission } from './types';
import { DEFAULT_START, KEY_COUNT, clampStart, keyCount, setKeyCount, inView, letterOf, noteName, startFor } from './utils/music';
import { LearnProgress, WorkSnapshot, clearSaved, hasWork, loadLatency, loadSaved, mergeWork, writeSaved } from './utils/autosave';
import lessonsData from './data/lessons.json';
import { Lesson } from './types';
import { levelInfo } from './utils/batch';

/**
 * Like the octave lights on the class MIDI keyboards: the Oct button in the direction you moved turns green (1 octave),
 * yellow (2), then red (3). At home both look plain.
 */
const octColor = (n: number) =>
  n <= 0 ? '' : n === 1 ? 'oct-1' : n === 2 ? 'oct-2' : 'oct-3';

const LESSONS = (lessonsData.lessons as unknown as Lesson[]);

/** Piano size (right panel; Songs, Practice Room and Jam Room). Outside App on purpose: right panel controls must be. */
const PianoSizePanel: React.FC<{ size: number; onSize: (n: number) => void }> = ({ size, onSize }) => (
  <div className="mb-3 flex flex-col gap-1" data-testid="piano-size">
    <span className="h text-[12px] uppercase tracking-wide text-wal3">Piano size</span>
    <div className="flex gap-1">
      {[25, 37, 49].map((n) => (
        <button
          key={n}
          className={`btn flex-1 px-1 py-1 text-[13px] ${size === n ? 'btn-brass' : ''}`}
          aria-pressed={size === n}
          onClick={(e) => {
            onSize(n);
            e.currentTarget.blur();
          }}
          data-testid={`piano-size-${n}`}
        >
          {n} keys
        </button>
      ))}
    </div>
  </div>
);

type Mode = 'learn' | 'challenge' | 'sandbox' | 'jam' | 'report';
const engine = AudioEngine.get();

export default function App() {
  // A shared performance link (?perf=...) opens straight into the Sandbox.
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(window.location.search).has('perf') ? 'sandbox' : 'learn'));
  const [viewStart, setViewStart] = useState(DEFAULT_START);
  const [pressed, setPressed] = useState<Set<number>>(new Set());
  /** Practice Room: Free play, Reps (drills) or Songs (play along with a song). */
  const [practice, setPractice] = useState<'free' | 'reps' | 'songs'>('free');
  const repsOn = practice === 'reps';
  const songsOn = practice === 'songs';
  const setRepsOn = (on: boolean) => setPractice(on ? 'reps' : 'free');
  const practiceFor = (s: { reps?: boolean; songs?: boolean }) => setPractice(s.reps ? 'reps' : s.songs ? 'songs' : 'free');
  const [results, setResults] = useState<LevelResult[]>([]);
  // Lessons: the picker in the left panel. Learn progress is kept per lesson.
  const [lessonId, setLessonId] = useState(LESSONS[0].id);
  // A teacher's assignment link (?a=...): only the assigned lessons and levels, with its limits.
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const assignRef = useRef(assignment);
  assignRef.current = assignment;
  const lessons = useMemo(() => {
    const shown = applyAssignment(LESSONS, assignment);
    // A Jam Room or Sandbox assignment has no lessons: keep them all open for Learn and Practice, with no Challenges.
    return shown.length ? shown : LESSONS.map((l) => ({ ...l, levels: [] }));
  }, [assignment]);
  const lesson = lessons.find((l) => l.id === lessonId) ?? lessons[0];
  const [learnMap, setLearnMap] = useState<Record<string, LearnProgress>>({});
  const learnDone = learnMap[lesson.id]?.done ?? false;
  const learnStep = learnMap[lesson.id]?.step ?? 0;
  const setLearnDone = useCallback((v: boolean) => setLearnMap((p) => ({ ...p, [lessonId]: { step: p[lessonId]?.step ?? 0, done: v } })), [lessonId]);
  // `max`: the furthest step reached, so steps already done stay done (no redoing play-alongs when going back).
  const setLearnStep = useCallback((n: number) => setLearnMap((p) => ({ ...p, [lessonId]: { done: p[lessonId]?.done ?? false, step: n, max: Math.max(n, p[lessonId]?.max ?? 0, p[lessonId]?.step ?? 0) } })), [lessonId]);
  const learnMax = learnMap[lesson.id]?.max ?? learnStep;
  const learned = Object.entries(learnMap).filter(([, v]) => v.done).map(([k]) => k);
  // Chord strip: its key follows the lesson (and can be changed in the strip). Numerals always show on it.
  const [stripKeyId, setStripKeyId] = useState(lesson.key ?? 'C');
  useEffect(() => {
    setStripKeyId(lesson.key ?? 'C');
  }, [lesson.id, lesson.key]);
  const stripKey = keyById(stripKeyId);

  /**
   * Play a chord from the strip (click, or keys 1-7). One chord at a time: the last one is cut off first, so they don't
   * pile up and get too loud. Voiced from a low I upward (I in octave 3, each chord's root climbing the scale), so going
   * I to vii never jumps down an octave. These go straight to the sound engine, NOT through the piano, so they never count
   * as playing in Learn, Practice or Challenges, and the Sandbox doesn't record them.
   */
  const stripNotes = useRef<number[]>([]);
  const stripDegree = useRef<number | null>(null);
  const stripTimer = useRef<number | undefined>(undefined);
  const [stripLit, setStripLit] = useState<Set<number> | null>(null);
  const [stripActive, setStripActive] = useState<number | null>(null);
  const playStripChord = useCallback(
    (degree: number) => {
      // `degree` is the strip slot: 0-6 the key's chords, 7-13 Teacher Mode's row of chords from outside the key.
      const d = stripEntry(stripKey, degree);
      if (!d) return;
      stripNotes.current.forEach((n) => engine.noteOff(n));
      window.clearTimeout(stripTimer.current);
      const notes = stripSlotVoicing(stripKey, degree);
      stripNotes.current = notes;
      stripDegree.current = degree;
      setStripLit(new Set(notes));
      setStripActive(degree);
      void engine.unlock().then(() => {
        // Only if it is still the chord being held (a very quick tap may already have let go).
        if (stripNotes.current === notes) notes.forEach((n) => engine.noteOn(n, 0.7));
      });
      // A safety net: let go after 20 s even if the release never arrives (window lost focus mid-press, etc.).
      stripTimer.current = window.setTimeout(() => stopStripChord(degree), 20000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stripKey],
  );
  /** Let go of a strip chord: it sounds only while held (mouse button, finger, or number key down). */
  const stopStripChord = useCallback((degree?: number) => {
    if (degree !== undefined && stripDegree.current !== degree) return; // a different chord is held now
    window.clearTimeout(stripTimer.current);
    stripNotes.current.forEach((n) => engine.noteOff(n));
    stripNotes.current = [];
    stripDegree.current = null;
    setStripLit(null);
    setStripActive(null);
  }, []);
  const [soundId, setSoundId] = useState(DEFAULT_SOUND);
  const [states, setStates] = useState<Record<string, LoadState>>({});
  const [metro, setMetro] = useState<Metro>({ on: false, bpm: 80, sound: 'wood', vol: 1 });
  const [latency, setLatency] = useState<number | null>(() => loadLatency());
  // His call: no latency check before the first timed challenge any more. Instead, results that come out steadily early or
  // late (`steadyOffset`) twice in a row ask for a check before the next timed level. This visit only, not saved.
  const [offRun, setOffRun] = useState<{ n: number; off: number }>({ n: 0, off: 0 });
  const newLatency = (ms: number) => {
    setLatency(ms);
    setOffRun({ n: 0, off: 0 });
  };
  // Phones (a nice-to-have): sideways = compact layout with pull-out drawers; upright = "turn your phone sideways".
  const screen = useScreenKind();
  /** Piano size (his call: Songs, Practice Room and Jam Room only; computers only; not saved). */
  const [pianoSize, setPianoSize] = useState(25);
  const [challengeWide, setChallengeWide] = useState(false);
  const wideOk = screen === 'full' && (mode === 'sandbox' || mode === 'jam' || (mode === 'challenge' && challengeWide));
  const keysOn = wideOk ? pianoSize : KEY_COUNT;
  setKeyCount(keysOn);
  // A bigger piano starts at C2 (37 keys = C2-C5, 49 = C2-C6); back to 25 keys, back to C3-C5.
  const keysWas = useRef(keysOn);
  useEffect(() => {
    if (keysWas.current === keysOn) return;
    keysWas.current = keysOn;
    setViewStart(keysOn > KEY_COUNT ? 36 : DEFAULT_START);
  }, [keysOn]);
  const phone = screen === 'phone';
  const compact = screen !== 'full';
  const [drawer, setDrawer] = useState<null | 'left' | 'right'>(null);
  /**
   * Teacher Mode (Grade Report > Teacher tools): the piano moves up for a whiteboard, with a big readout under it.
   * Chromebooks/computers only. Not saved: a reload turns it off, and its switches go back to their defaults.
   */
  const [teacherOn, setTeacherOn] = useState(false);
  const teacher = teacherOn && screen === 'full';
  const [teacherShow, setTeacherShow] = useState<TeacherShow>(TEACHER_DEFAULTS);
  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  // The welcome walkthrough: on a first visit (not for a returning student, who gets "Restore your last session?").
  const [welcome, setWelcome] = useState(() => !welcomeSeen() && !loadSaved());
  // Colour-way: Slate & Rust, or Lane Tech's green and gold (the LT button). A look only; remembered in this browser.
  const [colors, setColors] = useState<Colorway>(loadColorway);
  const toggleColors = () => {
    const next: Colorway = colors === 'lt' ? 'slate' : 'lt';
    applyColorway(next);
    setColors(next);
  };
  // Phones: a hint under the lesson-menu button, shown once per visit, gone after a few seconds or the first tap.
  const [navHint, setNavHint] = useState(true);
  useEffect(() => {
    if (!phone || !navHint || welcome) return; // after the welcome closes
    const t = window.setTimeout(() => setNavHint(false), 6000);
    const off = () => setNavHint(false);
    window.addEventListener('pointerdown', off, { once: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', off);
    };
  }, [phone, navHint, welcome]);
  const [modal, setModal] = useState<null | 'latency' | 'batch' | 'assign' | 'chart' | 'import'>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customParams, setCustomParams] = useState<SynthParams>(() => {
    const p = loadCurrentPatch() ?? SYNTH_KEYS_WARM;
    engine.setCustomParams(p);
    return p;
  });

  // ---- Autosave: off until the student answers the restore prompt ----
  const [saved] = useState(() => loadSaved());
  const [autosaveOn, setAutosaveOn] = useState(!saved);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const restore = (snap: WorkSnapshot) => {
    // Drop results for levels that no longer exist (e.g. the removed octave level), so they don't go into new codes.
    setResults(snap.results.filter((r) => levelInfo(r.levelId)));
    setLearnMap(snap.learn);
    if (applyAssignment(LESSONS, assignRef.current).some((l) => l.id === snap.lessonId && !l.soon)) setLessonId(snap.lessonId);
    // An assignment's sound wins over the saved one.
    if (snap.soundId && !assignRef.current?.sound) void pickSound(snap.soundId);
  };

  // The name on a brought-in code, in memory only (never saved): a new code under another name records it (`o`).
  const [broughtIn, setBroughtIn] = useState<string | undefined>();
  /** Teacher tools > Bring in a code: a student's last code, added to the work on this computer (nothing replaced). */
  const importCode = (sub: Submission) => {
    if (sub.name) setBroughtIn(sub.name);
    const m = mergeWork(results, learnMap, { results: sub.results.filter((r) => levelInfo(r.levelId)), learned: sub.learned ?? [] });
    setResults(m.results);
    setLearnMap(m.learn);
    if (sub.reps && Object.keys(sub.reps).length) mergeLog(sub.reps);
  };

  useEffect(() => {
    if (!autosaveOn) return;
    const snap: WorkSnapshot = { results, learn: learnMap, lessonId, soundId };
    if (!hasWork(snap)) return;
    const ok = writeSaved(snap);
    setSaveStatus(ok ? 'saved' : 'failed');
    if (ok) setSavedAt(Date.now());
  }, [autosaveOn, results, learnMap, lessonId, soundId]);

  // ---- Sounds ----
  useEffect(() => {
    engine.onState = (id, s) => setStates((p) => ({ ...p, [id]: s }));
    // The Warm synth plays right away; the Electric Piano takes over once downloaded (the last pick wins).
    void engine.select(INSTANT_SOUND);
    void engine.select(DEFAULT_SOUND);
  }, []);

  // Open an assignment link: decode it, go to its first lesson's Challenges, set its sound.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('a');
    if (!q) return;
    void decodeAssignment(q, ALL_LEVELS.map((l) => l.id), LESSONS.map((l) => l.id)).then((a) => {
      if (!a) return;
      // The link's id = its checksum (the part after the last dot).
      const id = q.split('.').pop() ?? q;
      const m = openMemo(id, repsToday());
      memoRef.current = { id, m };
      setSavedPerf(new Set(m.s));
      setCodeCopiedState(!!m.c);
      setAssignment(a);
      if (a.reps) setRepsOn(true);
      else if (a.song) setPractice('songs');
      const shown = applyAssignment(LESSONS, a);
      if (a.open) {
        // The teacher picked the tab it opens on.
        const tab = openTab(a);
        const first = (tab === 'challenge' ? shown.find((l) => l.levels.length) : tab === 'learn' ? shown.find((l) => a.learn?.includes(l.id)) : undefined) ?? shown[0];
        if (first) setLessonId(first.id);
        setMode(tab);
      } else {
        // Otherwise it opens on the first step (lesson by lesson: Learn, then Challenges; then Reps; then the Jam Room).
        const none: Progress = { learnDone: () => false, levelPassed: () => false, saved: () => false, repsDone: false, codeCopied: false };
        const s = nextStep(a, shown, none);
        if (s.lessonId) setLessonId(s.lessonId);
        else if (shown[0]) setLessonId(shown[0].id);
        if (s.mode === 'sandbox') practiceFor(s);
        setMode(s.mode === 'report' ? openTab(a) : s.mode);
      }
      if (a.sound) void pickSound(a.sound);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickSound = useCallback(async (id: string) => {
    setSoundId(id);
    await engine.select(id);
    // If it could not load, the engine fell back to the default; show that.
    if (engine.current !== id) setSoundId(engine.current);
  }, []);

  const metroRef = useRef(metro);
  metroRef.current = metro;
  const onMetroRef = useRef<(m: Metro) => void>(() => {});
  const onMetro = (m: Metro) => {
    const soundChanged = m.sound !== metro.sound;
    setMetro(m);
    engine.setMetroVolume(m.vol);
    void engine.unlock().then(() => {
      // Only restart the beat when it is switched on/off or the sound changes. Tempo and volume change smoothly.
      if (m.on !== metro.on || m.sound !== metro.sound) engine.setMetronome(m.on, m.bpm, m.sound);
      else if (m.bpm !== metro.bpm) engine.setTempo(m.bpm);
      if (soundChanged && !m.on) engine.previewMetro(m.sound);
    });
  };

  onMetroRef.current = onMetro;

  // ---- Notes ----
  const listeners = useRef(new Set<(midi: number) => void>());
  const subscribe = useCallback((fn: (midi: number) => void) => {
    listeners.current.add(fn);
    return () => void listeners.current.delete(fn);
  }, []);
  const noteListeners = useRef(new Set<(e: NoteEvent) => void>());
  const subscribeNotes = useCallback((fn: (e: NoteEvent) => void) => {
    noteListeners.current.add(fn);
    return () => void noteListeners.current.delete(fn);
  }, []);
  const startRef = useRef(viewStart);
  startRef.current = viewStart;

  /** Keys held down right now, kept in step synchronously (state updates arrive a render later). */
  const heldRef = useRef(new Set<number>());
  const getHeld = useCallback(() => [...heldRef.current], []);

  // Jam Room Key lock: notes outside the key make no sound and don't count anywhere.
  const silenceRef = useRef<((midi: number) => boolean) | undefined>(undefined);
  const silenced = useRef(new Set<number>());
  const noteOn = useCallback((midi: number, vel: number, source: 'midi' | 'typing' | 'touch') => {
    void engine.unlock();
    if (silenceRef.current?.(midi)) {
      silenced.current.add(midi);
      return;
    }
    heldRef.current.add(midi);
    engine.noteOn(midi, vel);
    setPressed((p) => new Set(p).add(midi));
    // A MIDI note outside the view slides the view so the key is visible (matches the controller's own octave buttons).
    if (source === 'midi' && !inView(midi, startRef.current)) setViewStart(startFor(midi, startRef.current));
    listeners.current.forEach((fn) => fn(midi));
    noteListeners.current.forEach((fn) => fn({ on: true, midi, vel }));
  }, []);
  const noteOff = useCallback((midi: number) => {
    if (silenced.current.delete(midi)) return;
    engine.noteOff(midi);
    heldRef.current.delete(midi);
    noteListeners.current.forEach((fn) => fn({ on: false, midi, vel: 0 }));
    setPressed((p) => {
      const n = new Set(p);
      n.delete(midi);
      return n;
    });
  }, []);
  const octave = useCallback((d: number) => setViewStart((s) => clampStart(s + d * 12)), []);

  /** Octaves away from the home view (C3-C5): + is up, - is down. */
  const octShift = Math.round((viewStart - DEFAULT_START) / 12);

  const midiStatus = useInputs({ noteOn: (m, v, s) => noteOn(m, v, s), noteOff: (m) => noteOff(m), octave }, viewStart + (keysOn > KEY_COUNT ? 12 : 0));

  // ---- Modes ----
  // ---- Assignment steps (his request: lesson by lesson Learn then Challenges, then Reps, then the Jam Room, then the code;
  // students are always pointed at the next unfinished step, and the banner shows the checklist) ----
  // This browser's memo of the link (first opened, saved performances, code copied), so the ticks survive a reload.
  const memoRef = useRef<{ id: string; m: AssignMemo } | null>(null);
  const [savedPerf, setSavedPerf] = useState<Set<string>>(new Set());
  const markSaved = useCallback((m: 'jam' | 'sandbox') => {
    setSavedPerf((v) => (v.has(m) ? v : new Set(v).add(m)));
    const memo = memoRef.current;
    if (memo && !memo.m.s.includes(m)) {
      memo.m = { ...memo.m, s: [...memo.m.s, m] };
      saveMemo(memo.id, memo.m);
    }
  }, []);
  const [codeCopied, setCodeCopiedState] = useState(false);
  const setCodeCopied = (v: boolean) => {
    setCodeCopiedState(v);
    const memo = memoRef.current;
    if (memo && v && !memo.m.c) {
      memo.m = { ...memo.m, c: 1 };
      saveMemo(memo.id, memo.m);
    }
  };
  const [repsTick, setRepsTick] = useState(0);
  // Reps counts as done once one day's clean loops reach the routine's goal, on any day since the link was first opened
  // here (his call: not only today; read from this browser's practice log).
  const repsDone = useMemo(
    () => {
      if (!assignment?.reps) return false;
      const log = loadRepsLog();
      const from = memoRef.current?.m.o ?? repsToday();
      const goal = goalById(assignment.reps.drill.goal).goal.loops;
      return Object.keys(log).some((d) => d >= from && dayTotals(log, [d]).clean >= goal);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assignment, repsTick, mode],
  );
  const progress = (assume: { reps?: boolean } = {}): Progress => ({
    learnDone: (id) => !!learnMap[id]?.done,
    levelPassed: (id) => {
      const found = ALL_LEVELS.find((l) => l.id === id);
      // A game's target score comes from the assignment link.
      const lv = found?.type === 'game' && assignment?.targets?.[id] ? { ...found, target: assignment.targets[id] } : found;
      return !!lv && results.some((r) => r.levelId === id && resultPassed(r, lv));
    },
    saved: (m) => savedPerf.has(m),
    repsDone: repsDone || !!assume.reps,
    songDone: !!assignment?.song && songTaskDone(ALL_SONGS, assignment.song, results),
    codeCopied,
  });
  const assignmentNext = (assume: { reps?: boolean } = {}): NextStep | null =>
    assignment ? nextStep(assignment, lessons, progress(assume), { mode, lessonId: lesson.id, reps: repsOn, songs: songsOn }) : null;
  const stepList = assignment ? assignmentSteps(assignment, lessons, progress()) : [];
  const goNext = (s: NextStep) => {
    if (s.lessonId) setLessonId(s.lessonId);
    if (s.mode === 'sandbox') practiceFor(s);
    setMode(s.mode);
  };
  const nextNow = assignmentNext();

  const ctx: ModeCtx = {
    engine,
    subscribe,
    subscribeNotes,
    viewStart,
    getHeld,
    lesson,
    keyDef: stripKey,
    latency: latency ?? 0,
    stopMetronome: () => metroRef.current.on && onMetroRef.current({ ...metroRef.current, on: false }),
    minTempo: assignment?.tempo,
    assignment,
    openLatency: () => setModal('latency'),
    phone,
    latencyNudge: offRun.n >= 2 ? offRun.off : null,
    noteTiming: (off?: number) => setOffRun((r) => (off === undefined ? { n: 0, off: 0 } : { n: r.n + 1, off })),
    skipLatency: () => setOffRun({ n: 0, off: 0 }),
    results,
    setResults,
    learnDone,
    setLearnDone,
    learnStep,
    learnMax,
    setLearnStep,
    goTo: setMode,
    next: assignmentNext,
    goNext,
    repsChanged: () => setRepsTick((t) => t + 1),
    markSaved,
  };
  const learn = useLearn(ctx);
  const challenge = useChallenge(ctx, mode === 'challenge');
  useEffect(() => setChallengeWide(!!challenge.wide), [challenge.wide]);
  // The Practice Room has two halves: Free play (record, import MIDI) and Reps (drills with a practice log).
  const sandbox = useSandbox(ctx, mode === 'sandbox' && practice === 'free');
  const reps = useReps(ctx, mode === 'sandbox' && repsOn);
  const songs = useSongs(ctx, mode === 'sandbox' && songsOn);
  const jam = useJam(ctx, mode === 'jam');
  const parts = mode === 'learn' ? learn : mode === 'sandbox' ? (repsOn ? reps : songsOn ? songs : sandbox) : mode === 'jam' ? jam : challenge;
  silenceRef.current = parts.silence;
  // Mid-Challenge: ask "Leave this level?" before a lesson or tab change ends it (his round after the design
  // look-through). A tab change keeps an untimed level's answers (it's still there on coming back), so it only asks for
  // timed levels and games.
  const [leaveAsk, setLeaveAsk] = useState<(() => void) | null>(null);
  const guard = (go: () => void, lessonChange: boolean) => {
    const b = mode === 'challenge' ? challenge.busy : undefined;
    if (b === 'timed' || (b === 'run' && lessonChange)) {
      setDrawer(null);
      setLeaveAsk(() => go);
    } else go();
  };
  useEffect(() => {
    if (parts.asking) setDrawer(null);
  }, [parts.asking]);
  const goNextAsk = (s: NextStep) => guard(() => goNext(s), !!s.lessonId && s.lessonId !== lesson.id);

  // A lesson, step or level can want its own sound (Bass lines: Analog Bass, the 808). Switch to it when it comes up, and
  // back to the student's own sound when it's gone (if a bass sound is still on). An assignment's fixed sound always wins.
  const wantSound = mode === 'learn' || mode === 'challenge' ? parts.sound : undefined;
  const ownSound = useRef<string | null>(null);
  useEffect(() => {
    if (assignRef.current?.sound) return;
    if (wantSound) {
      if (ownSound.current === null) ownSound.current = soundId;
      if (soundId !== wantSound) void pickSound(wantSound);
    } else {
      // Leaving the bass lessons: a bass sound makes no sense for chords, so switch to the Electric Piano (his call).
      ownSound.current = null;
      if (SOUNDS.some((x) => x.id === soundId && x.category === 'Bass')) void pickSound('rhodes');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantSound]);

  // Chord detector: on everywhere except Challenges (it would give answers away). Chord strip: Practice and Sandbox,
  // Lessons 2 on (in Learn it would give the answers away too).
  const detectorOn = mode !== 'challenge' && mode !== 'report';
  const detected = detectorOn ? detectChord([...pressed], stripKey) : null;
  const showStrip = mode === 'sandbox' && practice === 'free';

  // Teacher Mode's readout: what is held (piano keys, or a strip chord). It stays up after letting go, and letting go
  // one key at a time doesn't change it (C-E-G stays C, not the interval C-E on the way out).
  const heldNow = pressed.size ? [...pressed] : stripLit ? [...stripLit] : [];
  const heldKey = [...heldNow].sort((a, b) => a - b).join(',');
  const [shown, setShown] = useState<number[]>([]);
  const heldCount = useRef(0);
  useEffect(() => {
    if (!teacher) return;
    const n = heldNow.length;
    if (n > 0 && n >= heldCount.current) setShown(heldNow);
    heldCount.current = n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey, teacher]);
  const teacherBoard = teacher && (mode === 'sandbox' || mode === 'jam');
  const rawShown = teacherBoard && shown.length >= 3 ? detectChord(shown, stripKey) : null;
  const spelled = rawShown ? respell(rawShown, stripKey) : null;
  const shownChord = spelled?.det ?? null;
  const trailSymbol = shownChord ? plainSymbol(shownChord) : '';
  // The trail adds a chord once it has been held steady for a moment (not each key on the way to it).
  useEffect(() => {
    if (!trailSymbol || !shownChord) return;
    const num = teacherNumeral(shownChord, stripKey);
    const t = window.setTimeout(() => setTrail((tr) => (tr[tr.length - 1]?.symbol === trailSymbol ? tr : [...tr, { symbol: trailSymbol, numeral: num?.numeral, color: num?.color }].slice(-TRAIL_MAX))), 150);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trailSymbol, stripKey.id]);
  const startTeacher = () => {
    setTeacherOn(true);
    setTeacherShow(TEACHER_DEFAULTS);
    setTrail([]);
    setShown([]);
    setMode('sandbox');
    setRepsOn(false);
    setDrawer(null);
  };
  const stopTeacher = () => {
    setTeacherOn(false);
    setDrawer(null);
  };

  // Number keys 1-7 play the strip's chords (only while the strip is showing; never while typing in a box).
  useEffect(() => {
    if (!showStrip) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((t as HTMLInputElement).type)))) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 7) playStripChord(n - 1);
    };
    const onUp = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= 7) stopStripChord(n - 1);
    };
    const onBlur = () => stopStripChord();
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [showStrip, playStripChord, stopStripChord]);

  /** Notes sounding (play back / scrubbing) that are off the 25 keys on screen: flash the Oct button that would show them. */
  const litList = parts.lit ? [...parts.lit] : [];
  const offAbove = litList.some((m) => m >= viewStart + keyCount());
  const offBelow = litList.some((m) => m < viewStart);


  const tabs: { id: Mode | 'jam'; label: string }[] = [
    { id: 'learn', label: 'Learn' },
    { id: 'challenge', label: 'Challenges' },
    // His call: Practice and the Sandbox merged into one "Practice Room" (the mode id stays 'sandbox').
    { id: 'sandbox', label: 'Practice Room' },
    { id: 'jam', label: 'Jam Room' },
    { id: 'report', label: 'Turn In' },
  ];

  const midiChip = useMemo(() => {
    if (midiStatus === 'checking') return { text: 'MIDI: checking…', ok: false };
    if (midiStatus === 'unavailable') return { text: 'MIDI: not available in this browser', ok: false };
    if (midiStatus === 'none') return { text: 'MIDI: no keyboard found (keyboard & touch work)', ok: false };
    return { text: `MIDI: ${midiStatus}`, ok: true };
  }, [midiStatus]);

  // Octave buttons: in the bar above the keys, or (phones) in the top bar.
  // Low bass parts: each time a bass Learn step or level opens with the view not lowered, a bouncing bubble by Oct −
  // says to press it (his request: make sure it's seen). × hides it until the part is left or Oct − is pressed.
  const lowNow = !!parts.low && (mode === 'learn' || mode === 'challenge') && viewStart >= DEFAULT_START;
  const [lowDismissed, setLowDismissed] = useState(false);
  useEffect(() => {
    if (!lowNow) setLowDismissed(false);
  }, [lowNow]);
  const lowHint = lowNow && !lowDismissed && !welcome ? 'showing' : 'done';
  const octDown = (
    <span className="relative">
    <button className={`btn btn-dark ${phone ? 'px-1.5 py-0.5 text-[13px]' : 'px-2'} ${octColor(octShift < 0 ? -octShift : 0)} ${offBelow ? 'oct-alert' : ''}`} onClick={() => octave(-1)} disabled={viewStart <= 24} data-testid="oct-down" title="Octave down (Z)">
      Oct −
    </button>
    {lowHint === 'showing' && (
      <span className={`hint-bounce absolute ${phone ? 'right-0 top-full mt-2' : 'bottom-full left-0 mb-2'} z-50 w-max max-w-[260px] rounded-lg bg-brassfill py-1.5 pl-2.5 pr-6 text-left text-[13px] font-semibold leading-snug text-brasstext shadow-lg`} data-testid="low-hint">
        <span className={`absolute ${phone ? '-top-1.5 right-4' : '-bottom-1.5 left-4'} h-3 w-3 rotate-45 bg-brass`} />
        <button className="absolute right-1 top-0.5 px-1 text-[17px] leading-none opacity-80 hover:opacity-100" onClick={(e) => { setLowDismissed(true); (e.currentTarget as HTMLElement).blur(); }} aria-label="Hide this tip" data-testid="low-hint-close">
          ×
        </button>
        Bass sits low: press <b>octave −</b> on your MIDI keyboard.
        <span className="mt-0.5 block text-[12px] font-normal opacity-90">This Oct − button only moves the screen.</span>
      </span>
    )}
    </span>
  );
  const octUp = (
    <button className={`btn btn-dark ${phone ? 'px-1.5 py-0.5 text-[13px]' : 'px-2'} ${octColor(octShift > 0 ? octShift : 0)} ${offAbove ? 'oct-alert' : ''}`} onClick={() => octave(1)} disabled={viewStart >= 84} data-testid="oct-up" title="Octave up (X)">
      Oct +
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-page">
      {screen === 'upright' && mode !== 'report' && (
        // 25 piano keys don't fit a phone held upright.
        <div className="wood fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 p-6 text-center text-panel" data-testid="rotate">
          <div className="text-[64px] leading-none" aria-hidden="true">
            ⟳
          </div>
          <div className="h text-[26px]">Turn your phone sideways to play</div>
          <div className="text-[15px] text-line2">The piano needs the whole width of the screen.</div>
          <button className="btn btn-brass" onClick={() => setMode('report')}>
            Turn In
          </button>
        </div>
      )}
      {/* Top bar (walnut) */}
      <header className={`wood relative flex items-center text-panel shadow-md ${compact ? 'gap-2 px-2 py-1' : 'flex-wrap gap-x-4 gap-y-1 px-3 py-1.5'}`} data-testid="topbar">
        {phone && mode !== 'report' ? (
          // Phones: one bar. The lesson / sandbox / jam panel opens from here (no logo, to save room).
          // Says where you are (and that this is where to change it): "Lesson 3 / Level 2 ▾".
          <span className="relative shrink-0">
            <button
              className="btn btn-dark flex h-9 w-[92px] flex-col items-start justify-center px-2 py-0 leading-tight"
              onClick={() => {
                setDrawer('left');
                setNavHint(false);
              }}
              data-testid="open-left"
            >
              {/* Always two lines and the same width, so the tabs beside it never move. */}
              <span className="h text-[10px] text-brass">{mode === 'jam' ? 'Jam Room' : mode === 'sandbox' ? 'Practice Room' : `Lesson ${lesson.number}`}</span>
              <span className="h text-[13px]">{mode === 'jam' ? 'Setup' : mode === 'sandbox' ? 'Options' : (parts.navLabel ?? 'Practice')} ▾</span>
            </button>
            {navHint && !welcome && (mode === 'learn' || mode === 'challenge') && (
              // A first-visit hint (not saved anywhere: it shows once per visit).
              <span className="pop absolute left-0 top-full z-50 mt-2 w-max max-w-[220px] rounded-lg bg-brassfill px-2.5 py-1.5 text-[13px] font-semibold text-brasstext shadow-lg" data-testid="nav-hint" onClick={() => setNavHint(false)}>
                <span className="absolute -top-1.5 left-4 h-3 w-3 rotate-45 bg-brass" />
                Lessons and levels are here
              </span>
            )}
          </span>
        ) : (
          // (On a phone's Grade tab the logo takes the menu button's place and width, so the tabs stay put.)
          <div className={`h flex shrink-0 items-center gap-2 tracking-wide ${compact ? 'h-9 w-[92px] text-[16px]' : 'text-[22px]'}`}>
            <img src={logoFor(colors)} alt="" className={compact ? 'h-6 w-6' : 'h-7 w-7'} />
            {!compact && 'PianoLab'}
          </div>
        )}
        <nav className={`flex gap-1 ${compact ? 'min-w-0 flex-1 overflow-x-auto' : ''}`} aria-label="Modes">
          {tabs.map((t) => (
            <button
              key={t.id}
              data-testid={`tab-${t.id}`}
              onClick={() => {
                // Clicking the tab you're already on opens its slide-out panel (Teacher Mode and phones; his request).
                if (t.id === mode && t.id !== 'report' && (phone || teacher)) {
                  setDrawer('left');
                  setNavHint(false);
                  return;
                }
                if (t.id === mode) return;
                guard(() => {
                  setMode(t.id as Mode);
                  setDrawer(null);
                }, false);
              }}
              className={`h shrink-0 rounded-md ${compact ? 'px-1.5 py-0.5 text-[13px]' : 'px-3 py-1 text-[15px]'} ${mode === t.id ? 'bg-brassfill text-brasstext' : 'text-panel hover:bg-white/10'}`}
            >
              {compact && t.id === 'report' ? 'Turn In' : compact && t.id === 'jam' ? 'Jam' : compact && t.id === 'sandbox' ? 'Practice' : t.label}
            </button>
          ))}
        </nav>
        {teacher && (
          <button className="h flex shrink-0 items-center gap-1.5 rounded-md bg-brassfill px-2.5 py-1 text-[14px] text-brasstext shadow" onClick={stopTeacher} title="Turn off Teacher Mode" data-testid="teacher-badge">
            Teacher Mode <span aria-hidden="true">✕</span>
          </button>
        )}
        {phone && mode !== 'report' && (
          <span className="flex shrink-0 items-center gap-1">
            {octDown}
            {octUp}
            <button className="btn btn-dark px-2 py-0.5 text-[15px]" onClick={() => setDrawer('right')} data-testid="open-right" aria-label="Sound">
              ♪
            </button>
          </span>
        )}
        {compact && (
          // Phones: the MIDI / latency / saved chips go in a small menu.
          <button className="btn btn-dark shrink-0 px-2 py-0.5 text-[15px]" aria-label="More" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)} data-testid="more-menu">
            ⋯
          </button>
        )}
        <div className={compact ? (menuOpen ? 'absolute right-2 top-full z-50 mt-1 flex flex-col items-stretch gap-1.5 rounded-lg bg-wal3 p-2 text-[12px] shadow-xl' : 'hidden') : 'ml-auto flex flex-wrap items-center gap-2 text-[12px]'} onClick={() => compact && setMenuOpen(false)}>
          <SaveIndicator status={saveStatus} savedAt={savedAt} />
          <span className={`h rounded-md border px-2 py-1 ${midiChip.ok ? 'border-[#7aa65a] text-[#cfe3b4]' : 'border-wal1 text-line2'}`} data-testid="midi-status">
            {midiChip.text}
          </span>
          <button className="h rounded-md border border-wal1 px-2 py-1 text-line hover:bg-white/10" onClick={() => setWelcome(true)} data-testid="help-chip" title="How PianoLab works">
            {compact ? 'How it works' : '?'}
          </button>
          <button
            className={`h flex items-center gap-1.5 rounded-md border px-1.5 py-[3px] text-line hover:bg-white/10 ${colors === 'lt' ? 'border-brass bg-white/10' : 'border-wal1'}`}
            onClick={toggleColors}
            aria-pressed={colors === 'lt'}
            data-testid="lt-colors"
            title={colors === 'lt' ? 'Back to the usual colours' : 'Lane Tech colours'}
          >
            <LtMark className="h-[19px] w-[18px]" />
            {compact && (colors === 'lt' ? 'Usual colours' : 'Lane Tech colours')}
          </button>
          <button className="h rounded-md border border-wal1 px-2 py-1 text-line hover:bg-white/10" onClick={() => setModal('latency')} data-testid="latency-chip">
            {latency === null ? 'Latency: not set. Tap to check' : `Latency: ${latency} ms`}
          </button>
        </div>
      </header>

      {assignment && (
        <div className={`flex items-center gap-x-3 gap-y-0.5 border-b border-brass2 bg-tint px-3 py-1 text-[13px] text-wal3 ${compact ? 'overflow-hidden whitespace-nowrap' : 'flex-wrap'}`} data-testid="assignment-banner">
          <span className="h text-[14px]">Assignment: {assignment.title}</span>
          <StepChips steps={stepList} next={nextNow} go={goNextAsk} compact={compact} />
          {nextNow && !isHere(nextNow, mode, lesson.id, repsOn, songsOn) && (
            <button className="btn btn-brass shrink-0 px-2 py-0.5 text-[13px]" onClick={() => goNextAsk(nextNow)} data-testid="assignment-next">
              {nextNow.mode === 'report' ? 'All done: get your code ›' : `Next: ${nextNow.label} ›`}
            </button>
          )}
          {assignment.note && <span className="text-wal2" data-testid="assignment-note">{assignment.note}</span>}
          {assignment.labels === 'c' && <span>Note names: Cs only</span>}
          {assignment.labels === 'off' && <span>Note names: hidden</span>}
          {assignment.tempo && <span>Timed levels: {assignment.tempo} BPM or faster</span>}
          {assignment.sound && <span>Sound set by your teacher</span>}
        </div>
      )}
      {mode === 'report' ? (
        <main className="min-h-0 flex-1 overflow-auto">
          <GradeReport broughtIn={broughtIn} results={results} learned={learned} assignment={assignment} steps={stepList} onGo={goNext} onCopied={() => setCodeCopied(stepList.slice(0, -1).every((x) => x.done))} onTeacher={() => setModal('batch')} onAssign={() => setModal('assign')} onChart={() => setModal('chart')} onImport={() => setModal('import')} onTeacherMode={screen === 'full' ? startTeacher : undefined} />
        </main>
      ) : (
      <div className={`grid min-h-0 flex-1 grid-cols-1 ${phone ? '' : teacher ? 'lg:grid-cols-[minmax(0,1fr)_250px]' : 'lg:grid-cols-[260px_minmax(0,1fr)_250px]'}`}>
        {(phone || teacher) && drawer && <div className="fixed inset-0 z-40 bg-black/40" onClick={() => setDrawer(null)} data-testid="drawer-backdrop" />}
        {/* Left panel (a pull-out drawer on phones) */}
        {/* (In Teacher Mode it slides out too, so the piano gets the whole width.) */}
        <aside
          className={
            phone || teacher
              ? `fixed inset-y-0 left-0 z-50 w-[290px] max-w-[85vw] overflow-auto bg-page p-3 shadow-2xl transition-transform duration-200 ${drawer === 'left' ? 'translate-x-0' : '-translate-x-full'}`
              : 'min-h-0 overflow-auto border-r border-line bg-page p-3 order-2 lg:order-none'
          }
          data-testid="left-panel"
        >
          {(phone || teacher) && (
            <button className="btn mb-2 w-full py-1 text-[13px]" onClick={() => setDrawer(null)}>
              ✕ Close
            </button>
          )}
          {mode === 'sandbox' && (
            <div className="mb-2 flex gap-1" role="radiogroup" aria-label="Practice Room">
              {(
                [
                  ['free', 'Free play'],
                  ['reps', 'Reps'],
                  ['songs', 'Songs'],
                ] as const
              ).map(([p, label]) => (
                <button key={p} role="radio" aria-checked={practice === p} className={`btn flex-1 whitespace-nowrap px-1 py-1 text-[13px] ${practice === p ? 'btn-brass' : ''}`} onClick={(e) => { setPractice(p); e.currentTarget.blur(); }} data-testid={`practice-${p}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {(mode === 'learn' || mode === 'challenge') && (
            <LessonPicker lessons={lessons} current={lesson.id} learned={learned} results={results} onPick={(id) => guard(() => setLessonId(id), id !== lesson.id)} />
          )}
          {parts.left}
          <div className="mt-3 border-t border-line pt-2" data-testid="left-bottom">
            {parts.labelControl && parts.labelControl.allowed.length > 1 && (
              // Note names (his call: a dropdown instead of three buttons; left out when there's no choice).
              <label className="flex items-center gap-2">
                <span className="h text-[11px] uppercase text-muted">Note Names</span>
                <select
                  className="min-w-0 flex-1 rounded-md border border-line bg-panel px-2 py-1 text-[14px] text-wal3"
                  value={parts.labelControl.value}
                  disabled={parts.labelControl.locked}
                  data-testid="labels-select"
                  onChange={(e) => {
                    parts.labelControl!.set(e.target.value as Labels);
                    e.currentTarget.blur(); // the typing keyboard goes back to the piano
                  }}
                >
                  {(['off', 'all', 'c'] as const)
                    .filter((v) => parts.labelControl!.allowed.includes(v))
                    .map((v) => (
                      <option key={v} value={v}>
                        {v === 'off' ? 'Hide' : v === 'all' ? 'Show All' : 'Show Cs'}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {parts.leftBottom}
          </div>
        </aside>

        {/* Center: stage, readout bar, piano */}
        <main className={`flex min-h-0 min-w-0 flex-col ${phone ? 'p-1' : 'p-2'}`}>
          {showStrip && (!phone || mode === 'sandbox') && (
            <ChordStrip
              compact={phone}
              keyDef={stripKey}
              onKey={setStripKeyId}
              active={detected}
              playing={stripActive}
              onPlay={playStripChord}
              onRelease={stopStripChord}
              big={teacher}
              outside={teacher && teacherShow.outside}
            />
          )}
          {/* Teacher Mode: the Stage is a thin strip above the piano (the piano roll, falling notes), except in Learn,
              where the steps' words go under the piano instead. */}
          {!(teacher && mode === 'learn') && (
          <div className={`stage overflow-hidden border-transparent shadow-inner wood-v ${teacher ? (mode === 'sandbox' && practice === 'free' ? 'h-[12vh] min-h-[56px] flex-none' : 'h-[24vh] min-h-[110px] flex-none') : 'flex-1'} ${phone ? 'min-h-[60px] border-x-[10px] border-t-[6px]' : teacher ? 'border-x-[10px] border-t-[6px]' : 'min-h-[150px] border-x-[10px] border-t-[10px]'} ${showStrip && (!phone || mode === 'sandbox') ? '' : 'rounded-t-lg'}`} style={{ borderImage: 'none' }}>
            <div className={`h-full w-full ${phone ? 'phone-stage' : ''}`}>
            <div className="stage relative h-full w-full rounded-sm" data-testid="stage">
              {parts.stage}
              {leaveAsk && (
                <LeaveAsk
                  game={!!challenge.busyGame}
                  phone={phone}
                  onStay={() => setLeaveAsk(null)}
                  onLeave={() => {
                    const go = leaveAsk;
                    setLeaveAsk(null);
                    go();
                  }}
                />
              )}
            </div>
            </div>
          </div>
          )}
          {!phone && (
          <div className={`wood flex flex-wrap items-center gap-2 px-3 py-1.5 text-panel ${teacher && mode === 'learn' ? 'rounded-t-lg' : ''}`}>
            {teacher && (
              <button className="btn btn-dark px-2" onClick={() => setDrawer('left')} data-testid="teacher-left">
                ☰ {mode === 'learn' || mode === 'challenge' ? 'Lessons' : mode === 'sandbox' ? 'Practice Room' : 'Jam Room'} panel
              </button>
            )}
            {octDown}
            <span className="h w-20 text-center text-[14px]" data-testid="range">
              {noteName(viewStart)}–{noteName(viewStart + keyCount() - 1)}
            </span>
            {octUp}
            {(offAbove || offBelow) && (
              <span className="h oct-alert-label rounded-md px-2 py-0.5 text-[13px]" data-testid="oct-alert" role="status">
                {offBelow && offAbove ? '♪ Notes playing above and below: use Oct − / Oct +' : offAbove ? '♪ Notes playing higher up: press Oct +' : '♪ Notes playing lower down: press Oct −'}
              </span>
            )}
            {mode === 'sandbox' && practice === 'free' && !teacher && detected && (
              // The Sandbox's centre is the piano roll, so the chord name goes here. (Practice shows it big in the centre.)
              <span className="h ml-3 text-[13px] text-line2" data-testid="detector">
                Chord: <b className="text-brass">{detected.symbol}</b> ({detected.longName}
                {detected.triad && detected.inversion > 0 ? `, ${INVERSION_NAMES[detected.inversion].toLowerCase()}` : ''})
                {detected.numeral && (
                  <>
                    {' '}
                    <b className="rounded px-1" style={{ background: detected.color, color: '#2a1e08' }}>
                      {detected.numeral}
                    </b>
                  </>
                )}
              </span>
            )}
          </div>
          )}
          <div className={`flex shrink-0 ${phone ? 'h-[36vh]' : teacher ? (teacherBoard ? 'min-h-[140px] max-h-[320px] flex-1' : 'h-[clamp(180px,34vh,320px)]') : 'h-[clamp(150px,24vh,210px)]'}`}>
            <div className="wood-v w-3 rounded-bl-lg" />
            {!!parts.gutter && <div className="shrink-0 bg-wal3" style={{ width: parts.gutter }} />}
            <div className="min-w-0 flex-1 bg-wal3 pt-1">
              <Piano
                start={viewStart}
                pressed={pressed}
                lit={stripLit && !parts.lit ? stripLit : parts.lit}
                forceLabel={parts.forceLabel}
                marks={parts.marks}
                keyText={parts.keyText}
                labels={parts.labels}
                blackNames={!!lesson.blackKeys || mode === 'sandbox' || mode === 'jam'}
                tint={parts.tint}
                dim={parts.dim}
                onDown={(m) => noteOn(m, 0.8, 'touch')}
                onUp={noteOff}
              />
            </div>
            <div className="wood-v w-3 rounded-br-lg" />
          </div>
          {teacherBoard && (
            <TeacherBoard show={teacherShow} readout={shown.length ? { notes: shown, chord: shownChord, names: spelled?.names } : null} held={heldNow.length > 0} keyDef={stripKey} trail={trail} onClearTrail={() => setTrail([])} onTrailCount={(n) => setTeacherShow((t) => ({ ...t, trailCount: n }))} />
          )}
          {teacher && mode === 'learn' && (
            <div className="stage relative mt-1 min-h-0 flex-1 overflow-hidden rounded-lg" data-testid="stage">
              {parts.stage}
            </div>
          )}
        </main>

        {/* Right panel */}
        <aside
          className={
            phone
              ? `fixed inset-y-0 right-0 z-50 w-[270px] max-w-[85vw] overflow-auto bg-page p-3 shadow-2xl transition-transform duration-200 ${drawer === 'right' ? 'translate-x-0' : 'translate-x-full'}`
              : 'order-3 min-h-0 overflow-auto border-l border-line bg-page p-3 lg:order-none'
          }
          data-testid="right-panel-wrap"
        >
          {phone && (
            <button className="btn mb-2 w-full py-1 text-[13px]" onClick={() => setDrawer(null)}>
              Close ✕
            </button>
          )}
          <RightPanel
            engine={engine}
            soundId={soundId}
            states={states}
            onSelect={pickSound}
            soundLocked={!!assignment?.sound}
            fold={mode === 'learn' || mode === 'challenge'}
            metro={metro}
            onMetro={onMetro}
            onOpenCustom={() => {
              void pickSound('custom');
              setCustomOpen(true);
            }}
            top={
              teacher || wideOk ? (
                <>
                  {teacher && <TeacherPanel show={teacherShow} onChange={setTeacherShow} onExit={stopTeacher} />}
                  {wideOk && <PianoSizePanel size={pianoSize} onSize={setPianoSize} />}
                </>
              ) : undefined
            }
          />
        </aside>
      </div>
      )}

      {saved && !autosaveOn && (
        <RestorePrompt
          savedAt={saved.savedAt}
          onRestore={() => {
            restore(saved.snapshot);
            setAutosaveOn(true);
          }}
          onStartFresh={() => {
            clearSaved();
            setAutosaveOn(true);
          }}
        />
      )}
      {customOpen && (
        <CustomSynthPanel
          engine={engine}
          params={customParams}
          onParams={(p) => {
            setCustomParams(p);
            engine.setCustomParams(p);
          }}
          onClose={() => setCustomOpen(false)}
        />
      )}
      {parts.overlay}
      {welcome && <Welcome phone={phone} onClose={() => setWelcome(false)} />}
      {modal === 'latency' && <LatencyModal engine={engine} subscribe={subscribe} onDone={newLatency} onClose={() => setModal(null)} pauseMetro={() => onMetro({ ...metro, on: false })} />}
      {modal === 'batch' && <BatchModal engine={engine} onClose={() => setModal(null)} />}
      {modal === 'assign' && <AssignModal lessons={LESSONS.filter((l) => !l.soon)} onClose={() => setModal(null)} />}
      {modal === 'chart' && <ChartSongModal engine={engine} onClose={() => setModal(null)} />}
      {modal === 'import' && <ImportModal onImport={importCode} onClose={() => setModal(null)} />}
    </div>
  );
}
