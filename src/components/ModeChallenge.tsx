import { Fragment, useEffect, useRef, useState } from 'react';
import { choiceTip, findTip } from '../utils/tips';
import { LeaveAsk } from './LeaveAsk';
import { EchoHelp, Level, Prompt } from '../types';
import { KEY_COUNT, isBlack, letterOf, parseNote, pc, pcOf, pretty } from '../utils/music';
import { Chord, chordLongName, chordName, chordPcs, detectChord, keyById, matchesChord, pcName, moveDistance, moveSizes, parseChord, smoothestVoicing, voicing } from '../utils/chords';
import { accuracy, better, credit, floored, passed, points, resultPassed } from '../utils/grading';
import { passTune, playTune, scoreEmoji } from '../audio/scoreTune';
import { shuffleNoRepeats } from '../utils/shuffle';
import { TimingSummary } from '../utils/timing';
import { loadBest, loadHighScores, saveBest, saveHighScore } from '../utils/autosave';
import { useGameLevel } from './GameLevel';
import { CHORD_GUTTER, useFallGame } from './FallGame';
import { useSpeedGame } from './SpeedGame';
import { KeyMark } from './Piano';
import { LABEL_ORDER, Labels, ModeCtx, ModeParts } from './modeTypes';
import { useChordWatcher, useNoteListener } from './chordInput';
import { usePlayLevel } from './PlayLevel';
import { SongDone, useSongLevel } from './SongLevel';
import { Col, StageBox } from './StageRow';
import { MAJOR_SCALE, fingering, scaleStep } from '../utils/scales';
import { HandDiagram, crossing } from './HandDiagram';
import { ALL_LESSONS } from '../utils/batch';
import { ChordChart } from './ChordChart';

/** Percent off the level's score for each question the chord chart is opened on. */
const CHART_COST = 2;

const ALL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
/** Echo difficulty, easiest first: See Notes (keys light up), See First Note (only the first key lights up), By Ear (nothing lights up, only 2 replays). */
const ECHO_ORDER: EchoHelp[] = ['watch', 'hint', 'ear'];
const ECHO_LABEL: Record<EchoHelp, string> = { watch: 'See Notes', hint: 'See First Note', ear: 'By Ear' };
const EAR_REPLAYS = 2;

/** Two questions are "the same" when they ask the same thing about the same note or chord. */
const sameQuestion = (p: Prompt) => [p.text, p.chord ?? '', p.show ?? '', p.inv ?? '', p.step ?? '', (p.answer ?? []).join('/'), (p.notes ?? []).join()].join('|');

interface Run {
  level: Level;
  prompts: Prompt[];
  idx: number;
  /** Credit earned so far (1 for a first-try answer, 0.5 for a second try). */
  points: number;
  misses: number;
  /** Smooth Mover: the chord the student is moving from (stays lit), and half steps moved so far vs the best possible. */
  prev?: number[];
  /** Speed Round: when time is up (performance.now() ms), and right answers so far. */
  endsAt?: number;
  count?: number;
  moved?: number;
  bestMoves?: number;
  /** Smooth Mover, this question: what the tries cost (a wrong chord 1, the right chord moved too far 0.25), whether
   *  ▶ Show me was used (no credit), and the credit to give when it's answered. */
  pen?: number;
  shown?: boolean;
  qCredit?: number;
  /** Chord chart: how many questions it was opened on, and the question it was last opened on. */
  charted?: number;
  chartAt?: number;
}
interface Finished {
  level: Level;
  raw: number;
  best: number;
  /** Progression Play: the timing breakdown, and the tempo played at. */
  timing?: TimingSummary;
  tempo?: number;
  /** Speed Round: right answers in the time. */
  speedCount?: number;
  /** Smooth Mover: half steps moved, and the fewest possible. */
  moved?: number;
  bestMoves?: number;
  /** Songs: bars right out of bars graded. */
  song?: SongDone;
  /** Questions the chord chart was opened on (2% each came off the score). */
  charted?: number;
}

/** The keys in view, low to high. */
/** Lesson 8 reminder on a wrong 7th chord: how it is built, with the 7th found from the octave. */
const SEVENTH_RECIPE: Partial<Record<string, string>> = {
  maj7: 'major triad + major 7th (a half step below the octave)',
  dom7: 'major triad + minor 7th (a whole step below the octave)',
  min7: 'minor triad + minor 7th (a whole step below the octave)',
};

/** Smooth Mover: a wrong note must stay down this long before it counts as an answer (a passing finger doesn't). */
const SMOOTH_HOLD_MS = 500;
/** Smooth Mover: how many half steps more than the best move still counts as "Almost smooth" (3/4 credit). */
const ALMOST_EXTRA = 4;

/** The notes of `prev` that are also in chord `c` (Smooth Mover keeps these). */
const sharedNotes = (prev: number[], c: Chord) => prev.filter((n) => chordPcs(c).includes(pc(n)));

/** Smooth Mover hints, stepping up with each try: 1st a question about the shared note, then where it is ("Keep" on
 *  the piano), then ▶ Show me. Never lights the notes to move. */
function smoothHint(prev: number[], c: Chord, tries: number): string {
  const from = detectChord(prev);
  const shared = [...new Set(sharedNotes(prev, c).map((n) => pcName(n)))];
  const fromName = from ? chordName(from.chord) : 'Your chord';
  const to = chordName(c);
  const more = tries >= 3 ? ' Stuck? Press ▶ Show me.' : '';
  if (!shared.length)
    return (tries >= 2 ? `Nothing to keep this time: move each finger to the nearest note of ${to}, one or two piano keys.` : `${fromName} and ${to} share no notes. Move each finger as little as you can.`) + more;
  if (tries === 1) return `${fromName} and ${to} share ${shared.length === 1 ? 'a note' : `${shared.length} notes`}. Which? Keep ${shared.length === 1 ? 'it' : 'them'}.`;
  return `Keep ${shared.join(' and ')} (marked on the piano). Move the other ${shared.length === 2 ? 'finger' : 'fingers'} to the nearest notes of ${to}.${more}`;
}

const viewKeys = (start: number) => Array.from({ length: KEY_COUNT }, (_, k) => start + k);

/**
 * The key a prompt lights (nameIt, halfStep): a key with that name somewhere in view, a different one from prompt to
 * prompt so it isn't always the same place. For halfStep, the answer key must also be in view.
 */
function litKey(start: number, show: string, idx: number, step = 0): number | null {
  const want = pcOf(show);
  const keys = viewKeys(start).filter((m) => pc(m) === want && m + step >= start && m + step < start + KEY_COUNT);
  return keys.length ? keys[idx % keys.length] : null;
}

/** The keys a nameChord prompt lights: the chord (in its inversion) placed in view, moving around from prompt to prompt. */
function litChord(start: number, c: Chord, inv: number, idx: number): number[] {
  const fits = [];
  for (let floor = start; floor < start + KEY_COUNT; floor++) {
    const v = voicing(c, inv, floor);
    if (v[0] === floor && v[v.length - 1] < start + KEY_COUNT) fits.push(v);
  }
  // Prefer the middle of the keyboard: pick among the fits near the centre.
  const mid = fits.filter((v) => v[0] >= start + 5 && v[v.length - 1] <= start + 19);
  const pool = mid.length ? mid : fits;
  return pool.length ? pool[idx % pool.length] : voicing(c, inv, start + 12);
}

/**
 * Challenges: graded levels that produce a code. A prompt earns full credit when it is right on the first try and half
 * credit on the second; a wrong answer just lets the student try again. Grade = credit earned as a percent.
 * Note labels: each level has an easiest setting (the starting one). Students can go harder, never easier.
 * The chord detector is OFF here (it would give answers away).
 */
/** Echo: a pause this long between notes starts the answer over. */
const ECHO_RESET_MS = 3000;

/** Scale levels: a pause this long in the middle starts the scale over. */
const SCALE_PAUSE_MS = 2000;

export function useChallenge(ctx: ModeCtx, active = true): ModeParts {
  // A teacher's assignment can give a lesson's Learn only (no levels): the hooks below still need levels to point at.
  const none = ctx.lesson.levels.length === 0;
  const levels = none ? (ALL_LESSONS.find((l) => l.id === ctx.lesson.id) ?? ALL_LESSONS[0]).levels : ctx.lesson.levels;
  const [selected, setSelected] = useState<string>(levels[0].id);
  const [run, setRun] = useState<Run | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  /** Tries that didn't pass, per level, this visit: after 2, a level that may go slower suggests it (his call). */
  const [fails, setFails] = useState<Record<string, number>>({});
  /** The chord chart is open (quiz levels with `chart`). */
  const [chartOpen, setChartOpen] = useState(false);
  /** Feedback under the question: green when right, red when wrong (with a tip). */
  const [fb, setFbState] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);
  const fbTimer = useRef<number | undefined>(undefined);
  const setFb = (f: { kind: 'good' | 'bad'; text: string } | null, clearAfter?: number) => {
    window.clearTimeout(fbTimer.current);
    setFbState(f);
    if (clearAfter) fbTimer.current = window.setTimeout(() => setFbState(null), clearAfter);
  };
  const setMsg = (text: string) => setFb(text ? { kind: 'bad', text } : null);
  /** Listening levels: answer buttons wait until the chord has played (no answering the next question by double-tapping). */
  const [ready, setReady] = useState(true);
  /** Ear Check: after a right answer, the chord is shown and played again before the next question. */
  const [reveal, setReveal] = useState<number[] | null>(null);
  /** Choice buttons picked wrong on question `idx` (a new run starts again from -1). */
  const [wrongPicks, setWrongPicks] = useState<{ idx: number; picks: string[] }>({ idx: -1, picks: [] });
  const busy = useRef(false);
  const [marks, setMarks] = useState<Map<number, KeyMark>>(new Map());
  // Echo: the help setting per level (Watch & Play / Hint / Ear only), keys lit while the app plays, what's been played
  // back so far, and replays used (Ear only allows 2).
  const [echoPick, setEchoPick] = useState<Record<string, EchoHelp>>({});
  const [echoLit, setEchoLit] = useState<Set<number> | null>(null);
  const [echoPlaying, setEchoPlaying] = useState(false);
  const [echoGot, setEchoGot] = useState<number[]>([]);
  const echoBuf = useRef<number[]>([]);
  const echoLast = useRef(0);
  const echoClear = useRef(0);
  const [replays, setReplays] = useState(0);
  const echoTimers = useRef<number[]>([]);
  // Scale levels (Lesson 7): the notes played so far in this try.
  const scaleBuf = useRef<number[]>([]);
  const scaleLast = useRef(0);
  const [scaleGot, setScaleGot] = useState(0);
  // Speed Round: a clock that ticks the display.
  const [, setTick] = useState(0);
  const [best, setBest] = useState<Record<string, number>>(() => loadBest());
  const [labelPick, setLabelPick] = useState<Record<string, Labels>>({});
  const runRef = useRef<Run | null>(null);
  runRef.current = run;
  /** Update the run AND the ref right away, so two keys arriving at the same instant (a chord) see each other's result. */
  const setRunNow = (r: Run | null) => {
    runRef.current = r;
    setRun(r);
  };
  const markTimer = useRef<number | undefined>(undefined);
  /** The last question asked in each level, so a new try doesn't open with it. */
  const lastAsked = useRef<Record<string, string>>({});
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;

  // A new lesson picked: start at its first level.
  useEffect(() => {
    setSelected(levels[0].id);
    setRunNow(null);
    setFinished(null);
    setMsg('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.lesson.id]);

  const flash = (midis: number[], mark: KeyMark) => {
    setMarks(new Map(midis.map((m) => [m, mark])));
    window.clearTimeout(markTimer.current);
    markTimer.current = window.setTimeout(() => setMarks(new Map()), 500);
  };

  /** Labels for a level: the student's pick, but never easier than the level allows. */
  const effective = (level: Level): Labels => {
    const pick = labelPick[level.id] ?? level.labels;
    return LABEL_ORDER.indexOf(pick) >= LABEL_ORDER.indexOf(level.labels) ? pick : level.labels;
  };
  const levelById = (id: string) => levels.find((l) => l.id === id) ?? levels[0];
  const bestResult = (id: string) => ctx.results.find((r) => r.levelId === id);

  /** The keys a listening question plays: Ear Check in root position around middle C; "Name the chord" = the lit keys. */
  const chordKeys = (level: Level, p: Prompt | undefined, idx: number): number[] => {
    const c = parseChord(p?.chord ?? '');
    if (!c) return [];
    return level.type === 'nameChord' ? litChord(viewRef.current, c, p?.inv ?? 0, idx) : voicing(c, 0, 55);
  };
  /** Play a question's chord. The answer buttons open once it has started sounding. */
  const playChord = (level: Level, p: Prompt | undefined, idx: number) => {
    const notes = chordKeys(level, p, idx);
    if (!notes.length) return;
    setReady(false);
    void ctx.engine.unlock().then(() => {
      notes.forEach((n) => ctx.engine.noteOn(n, 0.75));
      window.setTimeout(() => setReady(true), 400);
      window.setTimeout(() => notes.forEach((n) => ctx.engine.noteOff(n)), 1300);
    });
  };
  const listens = (level: Level) => level.type === 'earCheck' || (level.type === 'nameChord' && !!level.playChord);

  /** Echo help for a level: the student's pick, but never more help than the level allows. */
  const echoHelp = (level: Level): EchoHelp => {
    const min = level.echo ?? 'watch';
    const pick = echoPick[level.id] ?? min;
    return ECHO_ORDER.indexOf(pick) >= ECHO_ORDER.indexOf(min) ? pick : min;
  };
  const stopEcho = () => {
    // Stopped partway through the tune: silence it (its note-off timers are about to be cancelled).
    if (echoTimers.current.length) ctx.engine.allOff();
    echoTimers.current.forEach((t) => window.clearTimeout(t));
    echoTimers.current = [];
    setEchoLit(null);
    setEchoPlaying(false);
  };
  /** Echo: the app plays the melody (keys light up as the help setting allows), then it's the student's turn. */
  const playEcho = (level: Level, p: Prompt | undefined) => {
    const notes = (p?.notes ?? []).map((n) => parseNote(n)).filter((n): n is number => n !== null);
    if (!notes.length) return;
    stopEcho();
    const help = echoHelp(level);
    // For browser tests: the tune being played (no student data).
    (window as unknown as { __echo?: number[] }).__echo = notes;
    busy.current = true;
    setEchoPlaying(true);
    echoBuf.current = [];
    setEchoGot([]);
    const GAP = 560;
    void ctx.engine.unlock().then(() => {
      notes.forEach((n, i) => {
        echoTimers.current.push(
          window.setTimeout(() => {
            ctx.engine.noteOn(n, 0.75);
            setEchoLit(help === 'watch' || (help === 'hint' && i === 0) ? new Set([n]) : null);
          }, i * GAP),
        );
        echoTimers.current.push(window.setTimeout(() => ctx.engine.noteOff(n), i * GAP + GAP * 0.8));
      });
      echoTimers.current.push(
        window.setTimeout(() => {
          echoTimers.current = [];
          setEchoLit(null);
          setEchoPlaying(false);
          busy.current = false;
        }, notes.length * GAP),
      );
    });
  };

  const start = (id: string) => {
    const level = levelById(id);
    stopEcho();
    setReplays(0);
    scaleBuf.current = [];
    setScaleGot(0);
    setFinished(null);
    setMsg('');
    setWrongPicks({ idx: -1, picks: [] });
    // Never the same question twice in a row (and not a repeat of the one that ended the last try).
    // `count` (his call for the 7th chord levels): every question once, plus random extra reps up to that many.
    let pool = level.prompts;
    if (level.count && level.count > pool.length) {
      const extra = shuffleNoRepeats(level.prompts, sameQuestion).slice(0, level.count - pool.length);
      pool = [...pool, ...extra];
    }
    const prompts = shuffleNoRepeats(pool, sameQuestion, lastAsked.current[level.id]);
    // Smooth Mover keeps its order: each chord follows the last one.
    // A level that asks the same thing every time (Lesson 7: play the G major scale three times) keeps it as written.
    const allSame = level.prompts.every((p) => sameQuestion(p) === sameQuestion(level.prompts[0]));
    // `count` below the number of questions (his call for Lesson 3's other-keys quizzes): a random 10 of the 12.
    const asked = level.count && level.count < prompts.length ? prompts.slice(0, level.count) : prompts;
    const ordered = level.type === 'smooth' || allSame ? level.prompts : asked;
    let prev = level.type === 'smooth' ? (level.start ?? ['C4', 'E4', 'G4']).map((n) => parseNote(n)!).filter((n) => n !== null) : undefined;
    // The starting chord sits on the keys on screen (moved by whole octaves if the view has moved).
    if (prev) {
      const v = viewRef.current;
      while (Math.max(...prev) > v + KEY_COUNT - 1 && Math.min(...prev) - 12 >= v) prev = prev.map((n) => n - 12);
      while (Math.min(...prev) < v && Math.max(...prev) + 12 <= v + KEY_COUNT - 1) prev = prev.map((n) => n + 12);
    }
    if (level.type === 'speed') {
      // As many as you can: plenty of questions, shuffled, never the same twice in a row.
      let many: Prompt[] = [];
      while (many.length < 150) many = [...many, ...shuffleNoRepeats(level.prompts, sameQuestion, many.length ? sameQuestion(many[many.length - 1]) : undefined)];
      busy.current = false;
      setRunNow({ level, prompts: many, idx: 0, points: 0, misses: 0, endsAt: performance.now() + (level.seconds ?? 60) * 1000, count: 0 });
      return;
    }
    setRunNow({ level, prompts: ordered, idx: 0, points: 0, misses: 0, prev, moved: 0, bestMoves: 0 });
    busy.current = false;
    if (level.type === 'echo') {
      // "Listen…" right away; the tune starts a moment later.
      busy.current = true;
      setEchoPlaying(true);
      window.setTimeout(() => playEcho(level, ordered[0]), 400);
    }
    setReveal(null);
    setReady(!listens(level));
    if (listens(level)) window.setTimeout(() => playChord(level, ordered[0], 0), 300);
  };

  /** Score the current prompt as right or wrong and move on. `extra` updates the run (Smooth Mover). */
  const answer = (correct: boolean, keys: number[] = [], why = 'Not quite. Try again.', extra: Partial<Run> = {}) => {
    const r = runRef.current;
    if (!r || busy.current) return;
    if (r.level.type === 'speed') {
      // Speed Round: right = +1 and the next one; wrong = try again (no penalty but the time).
      if (!correct) {
        if (keys.length) flash(keys, 'bad');
        setMsg(why);
        return;
      }
      if (keys.length) flash(keys, 'ok');
      setFb({ kind: 'good', text: '✓ Right!' }, 700);
      setRunNow({ ...r, idx: r.idx + 1, count: (r.count ?? 0) + 1 });
      return;
    }
    if (!correct) {
      if (keys.length) flash(keys, 'bad');
      setMsg(why);
      setRunNow({ ...r, ...extra, misses: r.misses + 1 });
      return;
    }
    if (keys.length) flash(keys, 'ok');
    if (r.level.type === 'earCheck') {
      // Show and play the answer, then go on.
      const c = parseChord(r.prompts[r.idx].chord ?? '');
      const notes = chordKeys(r.level, r.prompts[r.idx], r.idx);
      busy.current = true;
      setFb({ kind: 'good', text: c ? `✓ Yes! That was ${chordName(c)} (${chordLongName(c)}).` : '✓ Yes!' });
      setReveal(notes);
      void ctx.engine.unlock().then(() => notes.forEach((n) => ctx.engine.noteOn(n, 0.75)));
      window.setTimeout(() => {
        notes.forEach((n) => ctx.engine.noteOff(n));
        setReveal(null);
        busy.current = false;
        setFb(null);
        advance(r, extra);
      }, 1800);
      return;
    }
    setFb({ kind: 'good', text: '✓ Right!' }, 1100);
    advance(r, extra);
  };

  /** Save a finished attempt (best on this device, the result for the code) and show the result screen. */
  const recordResult = (level: Level, raw: number, extra: Partial<Finished> = {}, shapes = false, speed?: number) => {
    setRunNow(null);
    if (level.pass && !passed(raw, level)) setFails((f) => ({ ...f, [level.id]: (f[level.id] ?? 0) + 1 }));
    const prevBest = best[level.id] ?? 0;
    saveBest(level.id, raw);
    setBest(loadBest());
    ctx.setResults((prev) => {
      const old = prev.find((x) => x.levelId === level.id);
      if (old && old.raw >= raw) return prev;
      const rest = prev.filter((x) => x.levelId !== level.id);
      return [...rest, { levelId: level.id, raw, labels: effective(level), at: Date.now(), ...(shapes ? { shapes: true } : {}), ...(speed ? { speed } : {}) }];
    });
    setFinished({ level, raw, best: Math.max(prevBest, raw), ...extra });
  };

  /** Score a right answer and go to the next question (or the result). */
  const advance = (r: Run, extra: Partial<Run>) => {
    const next = { ...r, ...extra };
    const points = r.points + (next.qCredit ?? credit(r.misses));
    const idx = r.idx + 1;
    if (idx >= r.prompts.length) {
      lastAsked.current[r.level.id] = sameQuestion(r.prompts[r.idx]);
      // The chord chart costs 2% for each question it was opened on.
      const charted = next.charted ?? 0;
      recordResult(r.level, Math.max(0, accuracy(points, r.prompts.length) - CHART_COST * charted), { moved: next.moved, bestMoves: next.bestMoves, ...(charted ? { charted } : {}) });
    } else {
      setRunNow({ ...next, idx, points, misses: 0, pen: 0, shown: false, qCredit: undefined });
      if (listens(r.level)) window.setTimeout(() => playChord(r.level, r.prompts[idx], idx), 400);
      if (r.level.type === 'echo') {
        setReplays(0);
        busy.current = true;
        setEchoPlaying(true);
        window.setTimeout(() => playEcho(r.level, r.prompts[idx]), 900);
      }
    }
  };

  // Playing single keys: Find It and Half Step.
  useNoteListener(ctx.subscribe, (midi) => {
      const r = runRef.current;
      if (!r) return;
      const p = r.prompts[r.idx];
      if (r.level.type === 'echo') {
        // Play it back: the same notes in the same order (any octave). Judged once you've played as many notes.
        if (busy.current) return;
        const want = (p.notes ?? []).map((n) => pc(parseNote(n) ?? 0));
        // A pause of 3 s or more starts the answer over (his report: restarting from the top counted as note 2).
        if (performance.now() - echoLast.current > ECHO_RESET_MS) echoBuf.current = [];
        echoLast.current = performance.now();
        echoBuf.current = [...echoBuf.current, pc(midi)];
        setEchoGot(echoBuf.current);
        // The dots empty too, so it's clear the next note starts over.
        window.clearTimeout(echoClear.current);
        echoClear.current = window.setTimeout(() => {
          echoBuf.current = [];
          setEchoGot([]);
        }, ECHO_RESET_MS);
        if (echoBuf.current.length < want.length) return;
        const got = echoBuf.current;
        echoBuf.current = [];
        window.setTimeout(() => setEchoGot([]), 600);
        const ok = got.every((x, i) => x === want[i]);
        const names = got.map((x) => pretty(letterOf(x + 60))).join(' – ');
        answer(ok, [midi], `Not quite: you played ${names}. ${echoHelp(r.level) === 'ear' ? 'Try again.' : 'Press ▶ Hear it again, watch the keys, and try.'}`);
        return;
      }
      if (r.level.type === 'scale') {
        // Lesson 7: the scale up one octave, one note at a time. A wrong note starts it over (and counts as a miss).
        if (busy.current) return;
        const k = keyById(p.scale ?? 'C');
        // A pause of 2 s in the middle starts the scale over (they're probably lost), with no penalty.
        if (performance.now() - scaleLast.current > SCALE_PAUSE_MS) scaleBuf.current = [];
        scaleLast.current = performance.now();
        const played = [...scaleBuf.current, midi];
        const res = scaleStep(k.tonic, played);
        const tonic = pcName(k.tonic, k.flats);
        if (res === 'next') {
          scaleBuf.current = played;
          setScaleGot(played.length);
          return;
        }
        scaleBuf.current = [];
        setScaleGot(0);
        if (res === 'done') {
          answer(true, [midi]);
          return;
        }
        const want = res === 'wrong-start' ? tonic : pcName(played[0] + MAJOR_SCALE[played.length - 1], k.flats);
        answer(false, [midi], res === 'wrong-start' ? `Start on ${tonic}.` : `That is ${pcName(midi, k.flats)}; the next note is ${want}. Start again from ${tonic}.`);
        return;
      }
      if (r.level.type === 'findIt') {
        const answers = (p.answer ?? []).map(pcOf);
        if (isBlack(midi) && !ctx.lesson.blackKeys && !answers.some((a) => a !== null && [1, 3, 6, 8, 10].includes(a))) {
          setMsg('That is a black key. This lesson uses white keys.');
          return;
        }
        const ok = r.level.octave === 'exact' ? midi === parseNote(p.exact ?? '') : answers.includes(pc(midi));
        // Wrong: what was played and where the asked-for note sits (like Learn's tips).
        const sameLetter = answers.includes(pc(midi));
        answer(ok, [midi], sameLetter ? 'Right note, wrong octave: play the one asked for.' : findTip(midi, p.answer?.[0] ?? ''));
      } else if (r.level.type === 'halfStep') {
        const from = litKey(viewRef.current, p.show ?? 'C', r.idx, p.step ?? 1);
        if (from === null) return;
        const target = from + (p.step ?? 1);
        const n = Math.abs(p.step ?? 1);
        const why =
          midi === from
            ? 'That is the lit key itself. Count up from it.'
            : n === 1
              ? 'Not quite. A half step is the very next piano key, black or white.'
              : n >= 10
                ? `${midi === from + 12 ? 'That is the octave.' : 'Not quite.'} Find the octave, then step down ${n === 11 ? 'a half step (one piano key)' : 'a whole step (two piano keys)'}.`
              : `Not quite: that is ${Math.abs(midi - from)} half step${Math.abs(midi - from) === 1 ? '' : 's'} away. Count ${n}, black keys included.`;
        answer(midi === target, [midi], why);
      }
  });

  // Playing chords: Build It and Smooth Mover. One chord (3+ keys held together) = one answer.
  useChordWatcher(ctx.getHeld, ctx.subscribeNotes, (held, long) => {
      const r = runRef.current;
      if (!r || (r.level.type !== 'buildIt' && r.level.type !== 'smooth' && r.level.type !== 'speed')) return;
      const p = r.prompts[r.idx];
      const c = parseChord(p.chord ?? '');
      if (!c) return;
      const got = detectChord(held);
      // Short and long names together, e.g. "C♯m (C♯ minor)".
      const gotName = got ? `${got.symbol} (${got.longName})` : null;
      const want = (ch: Chord) => `${chordName(ch)} (${chordLongName(ch)})`;
      if (r.level.type === 'buildIt' || r.level.type === 'speed') {
        const ok = matchesChord(held, c, p.inv);
        const right = matchesChord(held, c);
        const why = right && p.inv !== undefined
          ? `That is ${chordLongName(c)}, but the wrong note is on the bottom. Let go and try again.`
          : gotName
            ? `That is ${gotName}, not ${want(c)}. Let go and try again.`
            : 'Those keys don’t make that chord. Let go and try again.';
        answer(ok, held, `${why}${SEVENTH_RECIPE[c.quality] ? ` ${chordName(c)} = ${SEVENTH_RECIPE[c.quality]}.` : ''}`);
        return;
      }
      // Smooth Mover (his round: let students fumble and figure it out). Only 3 keys held on purpose count: a 4th key
      // or a passing wrong note is not an answer. The smoothest move = full credit; the next smallest = "Almost smooth"
      // (3/4, and it moves on). The right chord with a bigger move costs a little (a quarter try); a wrong chord a whole
      // try. Hints step up with each try: the shared note named, then marked "Keep" on the piano, then ▶ Show me.
      if (held.length !== 3) return false;
      const prev = r.prev ?? held;
      // Playing the lit chord itself (to get your hand in place) is fine: no answer, no penalty.
      const prevChord = detectChord(prev);
      if (prevChord && matchesChord(held, prevChord.chord) && !matchesChord(held, c)) {
        setFb({ kind: 'good', text: `That's the chord you're on. Now move to ${want(c)}.` });
        return;
      }
      const hint = smoothHint(prev, c, r.misses + 1);
      if (!matchesChord(held, c)) {
        // Not the chord: it only counts once it's held a moment (half a second), so a finger passing through doesn't.
        if (!long) return { after: SMOOTH_HOLD_MS };
        answer(false, held, `${gotName ? `That is ${gotName}, not ${want(c)}.` : `Those keys don’t make ${want(c)}.`} ${hint} Let go and try again.`, { pen: (r.pen ?? 0) + 1 });
        return;
      }
      const moved = moveDistance(prev, held);
      // Only moves that fit on the keys on screen count (a smooth move never sends you off the keyboard).
      const sizes = moveSizes(prev, c, [viewRef.current, viewRef.current + KEY_COUNT - 1]);
      const bestMove = sizes[0];
      // "Almost smooth": the next smallest move, but only if it's close (within 4 half steps of the best). For most triads
      // the next option is a big jump (C to G: 3, then 9), and that shouldn't earn 3/4.
      const almost = Math.min(sizes[1] ?? bestMove, bestMove + ALMOST_EXTRA);
      if (moved > almost) {
        // The right chord, just not the smooth way: a small cost, then try again.
        answer(false, held, `Right chord: that is ${chordLongName(c)}! But you moved ${moved} half steps. You can do it in ${bestMove}. ${hint} Let go and try again.`, { pen: (r.pen ?? 0) + 0.25 });
        return;
      }
      const base = r.shown ? 0 : moved <= bestMove ? 1 : 0.75;
      answer(true, held, '', { prev: held, moved: (r.moved ?? 0) + moved, bestMoves: (r.bestMoves ?? 0) + bestMove, qCredit: base * Math.max(0, 1 - 0.5 * (r.pen ?? 0)) });
      if (r.shown) setFb({ kind: 'good', text: '✓ Right! (No credit for this one: you used Show me.)' }, 2200);
      else if (moved > bestMove) setFb({ kind: 'good', text: `✓ Almost smooth! You moved ${moved} half steps; you can do it in ${bestMove}.` }, 2200);
  }, () => {
    // Triads are judged on 3 keys, 7th chords (Lesson 8) on 4.
    const r = runRef.current;
    const c = parseChord(r?.prompts[r.idx]?.chord ?? '');
    return c ? Math.max(3, chordPcs(c).length) : 3;
  });

  // Speed Round: the clock. When time is up, the grade is right answers out of the level's target.
  useEffect(() => {
    if (!run || run.level.type !== 'speed') return;
    const id = window.setInterval(() => {
      const r = runRef.current;
      if (!r || r.level.type !== 'speed' || r.endsAt === undefined) return;
      if (performance.now() >= r.endsAt) {
        const count = r.count ?? 0;
        recordResult(r.level, Math.min(100, Math.round((count / (r.level.target ?? 12)) * 100)), { speedCount: count });
      } else setTick((t) => t + 1);
    }, 200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.level.id, run?.endsAt]);
  // Leaving the screen stops an Echo that's playing.
  useEffect(() => () => stopEcho(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const selLevel = levelById(selected);
  // Progression Play levels run in time (PlayLevel.tsx); the other levels are question by question.
  const play = usePlayLevel(ctx, selLevel, {
    minTempo: ctx.minTempo,
    onFinish: (raw, s, set) => {
      ctx.noteTiming(s.offset);
      recordResult(selLevel, raw, { timing: s, tempo: set.tempo }, set.shapes, set.speed);
    },
  });
  const isPlay = selLevel.type === 'play';
  // Songs: a graded play-along with a YouTube video (SongLevel.tsx).
  const songRun = useSongLevel(ctx, selLevel, { onFinish: (raw, done) => recordResult(selLevel, raw, { song: done }), levels, onSwitch: (id) => setSelected(id) });
  const isSong = selLevel.type === 'song';
  // Note Rush / Chord Rush (GameLevel.tsx): scored in points; the high score stays in this browser, the best goes in the code.
  const [highs, setHighs] = useState<Record<string, number>>(() => loadHighScores());
  // "Next game" on the game over screen: the lesson's next game (round to the first after the last).
  const games = levels.filter((l) => l.type === 'game' && !l.unlisted);
  const nextGame = games.length > 1 ? games[(games.findIndex((l) => l.id === selLevel.id) + 1) % games.length] : undefined;
  const gameOpts = {
    next: nextGame ? { title: nextGame.title, go: () => setSelected(nextGame.id) } : undefined,
    highScore: highs[selLevel.id] ?? 0,
    onFinish: ({ score }: { score: number }) => {
      saveHighScore(selLevel.id, score);
      setHighs(loadHighScores());
      const res = { levelId: selLevel.id, raw: 100, labels: effective(selLevel), at: Date.now(), score };
      ctx.setResults((prev) => {
        const old = prev.find((x) => x.levelId === selLevel.id);
        if (old && !better(res, old)) return prev;
        return [...prev.filter((x) => x.levelId !== selLevel.id), res];
      });
    },
  };
  // Two kinds: prompts on every 1 (GameLevel.tsx), or falling blocks (FallGame.tsx). Both hooks always run (hooks
  // can't be skipped); each one only listens when its kind of game is picked.
  const promptGame = useGameLevel(ctx, selLevel, gameOpts);
  const fallGame = useFallGame(ctx, selLevel, gameOpts);
  const speedGame = useSpeedGame(ctx, selLevel, gameOpts);
  const game = selLevel.game === 'fall' ? fallGame : selLevel.game === 'speed' ? speedGame : promptGame;
  const isGame = selLevel.type === 'game';
  // Space bar stops a game mid-game (his request), like the falling-notes levels. Not while typing in a text box.
  const gameRef = useRef(game);
  gameRef.current = game;
  const gameOn = isGame && game.running;
  useEffect(() => {
    if (!gameOn) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((t as HTMLInputElement).type)))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) gameRef.current.stop();
    };
    window.addEventListener('keydown', onDown, true);
    return () => window.removeEventListener('keydown', onDown, true);
  }, [gameOn]);
  // A pass gets a short tune (his round: passing should feel like a win). Clicking on stops it.
  useEffect(() => {
    if (!finished || !finished.level.pass || !passed(finished.raw, finished.level)) return;
    const t0 = performance.now();
    const stop = playTune(ctx.engine, passTune(finished.raw >= 100));
    // (Only while it plays: stopping lets go of every key, and the tune is about 2 seconds.)
    return () => {
      if (performance.now() - t0 < 2500) stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);
  // Leaving Challenges stops a timed level (its clicks or groove would play on, and the run would still be graded).
  useEffect(() => {
    if (!active && songRun.running) songRun.stop();
    if (!active && play.running) play.stop();
    if (!active && game.running) game.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  /** Smooth Mover, after 3 tries: play and light the smoothest move (on the keys on screen). The question earns 0. */
  const showSmooth = () => {
    const r = runRef.current;
    const c = parseChord(r?.prompts[r.idx]?.chord ?? '');
    if (!r || !r.prev || !c) return;
    const notes = smoothestVoicing(r.prev, c, [viewRef.current, viewRef.current + KEY_COUNT - 1]).notes;
    setRunNow({ ...r, shown: true });
    setReveal(notes);
    void ctx.engine.unlock().then(() => notes.forEach((n) => ctx.engine.noteOn(n, 0.75)));
    window.setTimeout(() => {
      notes.forEach((n) => ctx.engine.noteOff(n));
      setReveal(null);
    }, 1600);
  };

  // What to light for the current prompt.
  const prompt = run?.prompts[run.idx];
  let lit: Set<number> | undefined;
  if (run && prompt) {
    const t = run.level.type;
    if ((t === 'nameIt' || t === 'halfStep') && prompt.show) {
      const k = litKey(ctx.viewStart, prompt.show, run.idx, t === 'halfStep' ? (prompt.step ?? 1) : 0);
      if (k !== null) lit = new Set([k]);
    } else if (t === 'nameChord') {
      const c = parseChord(prompt.chord ?? '');
      if (c) lit = new Set(litChord(ctx.viewStart, c, prompt.inv ?? 0, run.idx));
    } else if (t === 'smooth' && run.prev) lit = new Set(run.prev);
  }
  if (reveal) lit = new Set(reveal);
  if (run?.level.type === 'echo') lit = echoLit ?? undefined;
  if (isPlay && !finished) lit = play.lit;
  if (isSong && !finished && songRun.lit) lit = songRun.lit;
  if (isGame) lit = game.lit;
  // Mid-level (answers given, or a timed level / game playing), switching level, lesson or tab asks first (LeaveAsk).
  const timedOn = play.running || songRun.running || game.running;
  const runOn = timedOn || (!!run && (run.idx > 0 || run.misses > 0 || run.level.type === 'speed'));
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  /** End whatever is going on (nothing is graded) and open level `id`. */
  const openLevel = (id: string) => {
    if (play.running) play.stop();
    if (songRun.running) songRun.stop();
    if (game.running) game.stop();
    setSelected(id);
    stopEcho();
    setRunNow(null);
    setFinished(null);
    setMsg('');
  };
  const pickLevel = (id: string) => {
    if (!runOn) return openLevel(id);
    // The level that's going on: nothing to ask, keep going.
    if (id === selected || `${id}-piano` === selected) return;
    setLeaveTo(id);
  };

  // The level list (his round after the design look-through): the pass mark said once at the top when every level shares
  // it, and the games grouped under their own names ("Note Rush", "Chord Rush"…) with short row names ("Play it").
  const listed = levels.filter((l) => !l.unlisted);
  const graded = listed.filter((l) => l.type !== 'game');
  const common = graded.length && graded.every((l) => l.pass && l.pass === graded[0].pass) ? graded[0].pass : 0;
  let family = '';
  const rows = listed.map((l, k) => {
    let head: string | null = null;
    let label = l.title;
    if (l.type === 'game') {
      // "Chord Rush: Play it · Easy" -> heading "Chord Rush", row "Play it · Easy". A title with no colon ("Speed Round")
      // stays whole, under the heading before it.
      const cut = l.title.indexOf(': ');
      if (cut > 0) {
        label = l.title.slice(cut + 2);
        if (l.title.slice(0, cut) !== family) head = family = l.title.slice(0, cut);
      } else if (!family) head = family = 'Games';
    } else {
      family = '';
      if (l.section && l.section !== listed[k - 1]?.section) head = l.section;
    }
    return { l, head, label, n: k + 1 };
  });
  const sections = rows.some((x) => x.head);
  const left = (
    <div className="flex flex-col gap-2">
      <div>
        <div className="h text-[11px] uppercase text-muted" data-testid="challenges-head">
          Lesson {ctx.lesson.number} · Challenges{common ? ` · ${common}% to pass` : ''}
        </div>
        <h2 className="h text-[19px] leading-tight text-wal3">{ctx.lesson.title}</h2>
      </div>
      <div className={`flex flex-col ${sections ? 'gap-px' : 'gap-0.5'}`}>
        {rows.map(({ l, head, label, n }, k) => {
          const r = bestResult(l.id);
          const sel = l.id === selected || `${l.id}-piano` === selected;
          // A row's own pass mark only when it differs from the one at the top.
          const mark = l.type === 'game' ? (l.target ? `${points(l.target)} to pass` : '') : !l.pass ? 'no pass mark' : l.pass !== common ? `${l.pass}% to pass` : '';
          return (
            <Fragment key={l.id}>
            {head && <div className={`h text-[11px] uppercase leading-none tracking-wide text-muted ${k ? 'mt-[3px]' : ''}`} data-testid="level-section">{head}</div>}
            <button
              data-testid={`level-${l.id}`}
              title={label !== l.title ? l.title : undefined}
              onClick={() => pickLevel(l.id)}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 ${sections ? 'py-px' : 'py-[3px]'} text-left ${sel ? 'border-brass2 bg-tint' : 'border-line bg-panel hover:bg-hover'}`}
            >
              {/* One line per level ("1 · Name C, F and G"), so a lesson with 6 levels still fits a Chromebook screen. */}
              <span className="min-w-0 text-[14px] font-semibold leading-tight text-wal3">
                <span className="h mr-1 text-[12px] text-muted">{n} ·</span>
                {label}
              </span>
              {l.type === 'game' ? (
                // Games: the high score (this browser's, or the best in this work), and the target if an assignment set one.
                <span className={`h shrink-0 ${r || highs[l.id] ? 'text-[13px]' : 'text-[12px]'} ${r && l.target && resultPassed(r, l) ? 'text-good' : 'text-muted'}`} data-testid="game-row-score">
                  {r || highs[l.id] ? `${r && l.target && resultPassed(r, l) ? '✓ ' : ''}${scoreEmoji(Math.max(r?.score ?? 0, highs[l.id] ?? 0))} ${points(Math.max(r?.score ?? 0, highs[l.id] ?? 0))}` : mark}
                </span>
              ) : (
              <span className={`h shrink-0 ${r ? 'text-[13px]' : 'text-[12px]'} ${r && passed(r.raw, l) ? 'text-good' : 'text-muted'}`}>
                {r ? `${passed(r.raw, l) ? '✓ ' : ''}${floored(r.raw)}%` : mark}
              </span>
              )}
            </button>
            </Fragment>
          );
        })}
      </div>
    </div>
  );

  // The wrong choices picked on the question showing now.
  const picked = (l: string) => !!run && wrongPicks.idx === run.idx && wrongPicks.picks.includes(l);
  const choices = run ? (run.prompts[run.idx]?.choices ?? run.level.choices ?? (run.level.type === 'nameIt' ? ALL_LETTERS : [])) : [];
  let stage;
  if (finished) {
    const ok = passed(finished.raw, finished.level);
    const li = levels.findIndex((l) => l.id === finished.level.id);
    // An assignment's next part once this lesson's assigned levels are passed (another lesson's levels, Reps, the code...).
    const after = ctx.next();
    const toNext = after && !(after.mode === 'challenge' && after.lessonId === ctx.lesson.id) ? after : null;
    // The next listed level (unlisted ones, like the Songs' piano twins, are skipped).
    const nextLevel = levels.slice(li + 1).find((l) => !l.unlisted);
    const goNextLevel = () => {
      if (!nextLevel) return;
      setSelected(nextLevel.id);
      setFinished(null);
    };
    stage = (
      <StageBox phone={ctx.phone} className="pop gap-2" testid="result">
        <Col phone={ctx.phone}>
        <div className="h text-[14px] tracking-wide text-brass">{finished.level.title}</div>
        <div className="h text-[72px] leading-none text-panel" data-testid="result-grade">
          {floored(finished.raw)}%
        </div>
        </Col>
        <Col phone={ctx.phone}>
        <div className={`h text-[18px] ${ok ? 'text-[#cfe3b4]' : 'text-brass'}`}>
          {!finished.level.pass ? 'Done! (No pass mark on this one: it’s your percentage.)' : ok ? `Passed! (${finished.level.pass}% needed)` : `Not passed yet. You need ${finished.level.pass}%. Try again!`}
        </div>
        {!ok && finished.level.slower && (fails[finished.level.id] ?? 0) >= 2 && play.tempo > play.floorTempo && (
          // Two tries that didn't pass: offer the slower tempo (his call for Lesson 8's bass lines).
          <div className="flex max-w-[640px] flex-wrap items-center gap-3 rounded-lg bg-tint2 px-3 py-1.5 text-[15px] text-wal2" data-testid="slow-down-hint">
            <span>Tough one! Slow it down {play.tempo - play.floorTempo} BPM, get it clean, then speed back up.</span>
            <button
              className="btn btn-brass shrink-0 px-2 py-1 text-[14px]"
              data-testid="slow-down"
              onClick={() => {
                play.setTempo(play.floorTempo);
                setFinished(null);
              }}
            >
              Slow down to {play.floorTempo} BPM
            </button>
          </div>
        )}
        {finished.level.type === 'smooth' && (
          <div className="text-[15px] text-line2" data-testid="smooth-total">
            Half steps moved: {finished.moved} (the smoothest possible: {finished.bestMoves})
          </div>
        )}
        {finished.timing && (
          <div className="flex flex-col items-center gap-0.5 text-[15px] text-line2" data-testid="timing-total">
            <div>
              <span className="text-[#cfe3b4]">Perfect {finished.timing.perfect}</span> · <span className="text-tint2">Good {finished.timing.good}</span> · <span className="text-[#efd6a8]">Early/Late {finished.timing.off}</span> · <span className="text-[#f0c4bf]">Miss {finished.timing.miss}</span>
            </div>
            <div>
              Timing {finished.timing.timing}% · Right notes {finished.timing.notes}%{finished.timing.fill ? ` · More notes in ${finished.timing.fill[0]} of ${finished.timing.fill[1]} bars` : ''} · {finished.tempo} BPM
            </div>
          </div>
        )}
        {finished.timing?.offset !== undefined && (
          // Steadily early or late by about the same amount: often the latency setting, not the student.
          <div className="flex max-w-[640px] items-center gap-3 rounded-lg bg-tint2 px-3 py-1.5 text-left text-[14px] text-wal2" data-testid="latency-hint">
            <span className="flex flex-col">
              <span>
                You were usually about {Math.abs(finished.timing.offset)} ms {finished.timing.offset > 0 ? 'late' : 'early'}.
              </span>
              <span>
                If it felt on time, your latency setting may be off ({ctx.latency ? `it's set to ${ctx.latency} ms` : 'not checked yet'}).
              </span>
              {finished.timing.offset < 0 && ctx.latency >= 100 && <span>{ctx.latency} ms is high for wired headphones: check it again.</span>}
              {finished.timing.offset > 0 && <span>Bluetooth headphones? They lag. Wired ones keep you in time.</span>}
            </span>
            <button className="btn btn-brass shrink-0 px-2 py-1 text-[13px]" onClick={ctx.openLatency} data-testid="check-latency">
              Check latency
            </button>
          </div>
        )}
        {finished.song && (
          <div className="text-[15px] text-line2" data-testid="song-total">
            {finished.song.part === 'piano'
              ? `Right notes on ${finished.song.right} of ${finished.song.total} notes (half timing, half right notes)`
              : `${finished.song.part === 'chords' ? 'Right chord in' : finished.song.part === 'bass' ? 'Right root in' : 'In the key in'} ${finished.song.right} of ${finished.song.total} ${finished.song.part === 'melody' ? 'bars' : 'chords'}`}
            {finished.song.early ? ` · stopped after ${finished.song.early} bars` : ''}
          </div>
        )}
        {finished.speedCount !== undefined && (
          <div className="text-[15px] text-line2" data-testid="speed-total">
            {finished.speedCount} right in {finished.level.seconds ?? 60} seconds (the goal: {finished.level.target ?? 12})
          </div>
        )}
        {finished.charted ? (
          <div className="text-[14px] text-line2" data-testid="result-charted">
            Chord chart opened on {finished.charted} question{finished.charted === 1 ? '' : 's'}: −{CHART_COST * finished.charted}%
          </div>
        ) : null}
        <div className="text-[14px] text-line2">Your best on this device: {floored(finished.best)}%</div>
        </Col>
        <Col phone={ctx.phone}>
        {/* One main button: passed = on to what's next (the assignment's next part, or the next level); not yet = Try again. */}
        <div className={`mt-1 flex gap-2 ${ctx.phone ? 'flex-col' : ''}`}>
          {toNext && ok && (
            <button className="btn btn-brass" onClick={() => ctx.goNext(toNext)} data-testid="result-next-step">
              {toNext.mode === 'report' ? 'All done: get your code ›' : `Next: ${toNext.label} ›`}
            </button>
          )}
          {nextLevel && ok && !toNext && (
            <button className="btn btn-brass" onClick={goNextLevel} data-testid="result-next-level">
              Next level ›
            </button>
          )}
          <button className={`btn ${ok ? 'btn-dark' : 'btn-brass'}`} onClick={() => (finished.level.type === 'play' || finished.level.type === 'song' ? setFinished(null) : start(finished.level.id))} data-testid="try-again">
            Try again
          </button>
          {nextLevel && !(ok && !toNext) && (
            <button className="btn btn-dark" onClick={goNextLevel} data-testid="result-next-level">
              Next level
            </button>
          )}
          {toNext && !ok && (
            <button className="btn btn-dark" onClick={() => ctx.goNext(toNext)} data-testid="result-next-step">
              {toNext.mode === 'report' ? 'All done: get your code ›' : `Next: ${toNext.label} ›`}
            </button>
          )}
        </div>
        {!ctx.phone && <div className="text-[13px] text-line2">Turn your work in on the Turn In tab.</div>}
        </Col>
      </StageBox>
    );
  } else if (run && prompt) {
    stage = (
      <StageBox phone={ctx.phone} className="gap-3 px-6">
        <Col phone={ctx.phone} className="max-w-[45%]">
        <div className="h text-[14px] tracking-wide text-brass">
          {run.level.type === 'speed' ? `${run.level.title} · ${run.count ?? 0} right` : `${run.level.title} · ${run.idx + 1} of ${run.prompts.length}`}
        </div>
        <div className="h text-[36px] leading-tight text-panel" data-testid="prompt" aria-live="polite">
          {prompt.text}
        </div>
        {run.level.type === 'smooth' && run.prev && (
          <div className="text-[15px] text-line2">
            From the lit chord ({(() => { const was = run.idx > 0 ? parseChord(run.prompts[run.idx - 1].chord ?? '') : null; const c = was ?? detectChord(run.prev)?.chord; return c ? chordName(c) : ''; })()}). {/* Named as the last prompt wrote it (A♭, not G♯) */} Half steps moved so far: {run.moved ?? 0}
          </div>
        )}
        {run.level.type === 'smooth' && run.prev && run.misses >= 3 && (
          // Third try and still stuck: the app plays the smooth move (this question then earns no credit).
          <button className="btn btn-dark px-3 py-1 text-[14px]" onClick={showSmooth} data-testid="smooth-show">
            {run.shown ? '▶ Show me again' : '▶ Show me (no credit for this one)'}
          </button>
        )}
        </Col>
        <Col phone={ctx.phone}>
        {run.level.type === 'echo' && (
          <div className="flex flex-col items-center gap-2">
            <div className="h text-[15px] text-line2" data-testid="echo-status">
              {echoPlaying ? 'Listen…' : 'Your turn: play it back.'}
            </div>
            {/* One dot per note: filled as you play them. */}
            <div className="flex gap-1.5">
              {(prompt.notes ?? []).map((_, i) => (
                <span key={i} className={`h-3 w-3 rounded-full ${i < echoGot.length ? 'bg-brass' : 'bg-wal2'}`} />
              ))}
            </div>
            {(() => {
              const ear = echoHelp(run.level) === 'ear';
              const left = EAR_REPLAYS - replays;
              return (
                <button
                  className="btn btn-dark"
                  disabled={echoPlaying || (ear && left <= 0)}
                  data-testid="hear-again"
                  onClick={() => {
                    setReplays((x) => x + 1);
                    playEcho(run.level, prompt);
                  }}
                >
                  ▶ Hear it again{ear ? ` (${Math.max(0, left)} left)` : ''}
                </button>
              );
            })()}
          </div>
        )}
        {run.level.type === 'scale' && (
          <div className="flex flex-col items-center gap-1.5">
            {(() => {
              // The hand (as in Learn): the finger just played lights up, the next one has a dashed ring.
              const f = fingering(prompt.scale ?? 'C');
              const now = scaleGot > 0 ? f[scaleGot - 1] : null;
              return <HandDiagram finger={now} next={f[scaleGot] ?? null} tuck={crossing(f[scaleGot - 2], now)} size={ctx.phone ? 64 : 96} />;
            })()}
            <div className="flex gap-1.5" data-testid="scale-dots">
              {MAJOR_SCALE.map((_, k) => (
                <span key={k} className={`h-3.5 w-3.5 rounded-full border border-brass2 ${k < scaleGot ? 'bg-brass' : 'bg-transparent'}`} />
              ))}
            </div>
            {/* Fingering is a hint, never graded (SPEC section 7). */}
            <div className="text-[15px] text-line2" data-testid="fingering">
              Right-hand fingers: {fingering(prompt.scale ?? 'C').join(' ')}
            </div>
          </div>
        )}
        {run.level.type === 'speed' && (
          <button className="btn btn-dark px-3 py-1 text-[13px]" data-testid="skip" onClick={() => setRunNow({ ...run, idx: run.idx + 1 })}>
            Skip
          </button>
        )}
        {listens(run.level) && (
          <button className="btn btn-dark" onClick={() => playChord(run.level, prompt, run.idx)} disabled={!!reveal} data-testid="hear-again">
            ▶ Hear it again
          </button>
        )}
        {choices.length > 0 && (
          <div className="flex flex-wrap justify-center gap-2">
            {choices.map((l) => (
              <button
                key={l}
                data-testid={`choice-${l}`}
                disabled={!ready || !!reveal || picked(l)}
                className={`btn min-w-[52px] text-[20px] ${picked(l) ? 'wrong-pick' : 'btn-brass disabled:opacity-50'}`}
                onClick={() => {
                  const right = (prompt.answer ?? [prompt.show ?? '']).includes(l);
                  // A wrong pick stays marked (✕) until the next question, so it's clear which one was picked.
                  if (!right && !busy.current) setWrongPicks((w) => ({ idx: run.idx, picks: [...(w.idx === run.idx ? w.picks : []), l] }));
                  answer(right, [], choiceTip({ type: run.level.type, text: prompt.text, chord: prompt.chord, tip: prompt.tip }, l));
                }}
                aria-label={picked(l) ? `${pretty(l)} (wrong)` : undefined}
              >
                {picked(l) && <span aria-hidden="true" className="mr-1 text-[16px]">✕</span>}
                {pretty(l)}
              </button>
            ))}
          </div>
        )}
        {run.level.chart && (
          <button
            className="btn btn-dark px-3 py-1 text-[13px]"
            data-testid="show-chart"
            onClick={() => {
              // 2% off this level's score for each question it is opened on (opening it again on the same question is free).
              setRunNow({ ...run, chartAt: run.idx, charted: (run.charted ?? 0) + (run.chartAt === run.idx ? 0 : 1) });
              setChartOpen(true);
            }}
          >
            {run.chartAt === run.idx ? 'Show the chord chart again' : `Show chord chart (−${CHART_COST}% for this level)`}
          </button>
        )}
        </Col>
        <Col phone={ctx.phone} className="max-w-[35%]">
        {/* Green when right; red (with a tip) when wrong. */}
        <div
          className={`min-h-[30px] max-w-[680px] rounded-lg px-3 py-1 text-[16px] ${fb ? (fb.kind === 'good' ? 'pop bg-[#cfe3b4] text-good' : 'bg-[#f0c4bf] text-[#7a2420]') : 'text-transparent'}`}
          data-testid="challenge-msg"
          role="status"
          aria-live="polite"
          data-kind={fb?.kind}
        >
          {fb?.text ?? '.'}
        </div>
        <div className={`h-2 overflow-hidden rounded-full bg-wal2 ${ctx.phone ? 'w-40' : 'w-64'}`}>
          {run.level.type === 'speed' && run.endsAt !== undefined ? (
            <div className="h-full bg-brass" data-testid="time-bar" style={{ width: `${Math.max(0, (run.endsAt - performance.now()) / ((run.level.seconds ?? 60) * 10))}%` }} />
          ) : (
            <div className="h-full bg-brass transition-all" style={{ width: `${(run.idx / run.prompts.length) * 100}%` }} />
          )}
        </div>
        {run.level.type === 'speed' && run.endsAt !== undefined && (
          <div className="h text-[14px] text-line2" data-testid="time-left">
            {Math.max(0, Math.ceil((run.endsAt - performance.now()) / 1000))} s left
          </div>
        )}
        <button className="btn btn-dark px-3 py-1 text-[13px]" onClick={() => {
            // Echo: back to the start screen, where the difficulty can be changed. Other levels start over right away.
            if (run.level.type === 'echo') {
              stopEcho();
              busy.current = false;
              setRunNow(null);
              setMsg('');
            } else start(run.level.id);
          }}
          data-testid="restart"
        >
          Restart
        </button>
        </Col>
      </StageBox>
    );
  } else if (isGame) {
    stage = game.stage;
  } else if (isSong) {
    stage = songRun.stage;
  } else if (isPlay) {
    stage = play.stage;
  } else {
    const minHelp = selLevel.echo ?? 'watch';
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6">
        <Col phone={ctx.phone} className="max-w-[45%]">
        <div className="h text-[14px] tracking-wide text-brass">Level: {selLevel.title}</div>
        <div className="h text-[30px] leading-tight text-panel">{selLevel.blurb}</div>
        </Col>
        <Col phone={ctx.phone} className="max-w-[35%]">
        <div className="text-[15px] text-line2">
          {selLevel.type === 'speed'
            ? `${selLevel.seconds ?? 60} seconds · as many as you can · ${selLevel.target ?? 12} right = 100% · ${selLevel.pass}% to pass`
            : `${selLevel.prompts.length} questions · ${selLevel.pass}% to pass · first try counts full, second try counts half`}
        </div>
        {selLevel.type === 'echo' && (
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Echo difficulty">
            <span className="h text-[12px] uppercase tracking-wider text-brass">Difficulty</span>
            {ECHO_ORDER.map((h) => (
              <button
                key={h}
                role="radio"
                aria-checked={echoHelp(selLevel) === h}
                disabled={ECHO_ORDER.indexOf(h) < ECHO_ORDER.indexOf(minHelp)}
                data-testid={`echo-${h}`}
                className={`btn px-2 py-0.5 text-[13px] ${echoHelp(selLevel) === h ? 'btn-brass' : 'btn-dark'} disabled:opacity-40`}
                onClick={() => setEchoPick((x) => ({ ...x, [selLevel.id]: h }))}
              >
                {ECHO_LABEL[h]}
              </button>
            ))}
          </div>
        )}
        </Col>
        <Col phone={ctx.phone}>
        <button className="btn btn-brass mt-2 text-[18px]" data-testid="start" onClick={() => start(selected)}>
          Start
        </button>
        </Col>
      </StageBox>
    );
  }

  if (none)
    return {
      left: (
        <div className="text-[14px] text-wal1" data-testid="no-challenges">
          Your teacher assigned this lesson’s Learn, not its Challenges.
        </div>
      ),
      stage: (
        <div className="flex h-full items-center justify-center px-6 text-center">
          <div className="h text-[22px] text-line2/80">No Challenges in this assignment for Lesson {ctx.lesson.number}. Try Learn or Practice.</div>
        </div>
      ),
      navLabel: 'Challenges',
      labels: 'off',
    };

  // The chord chart sits over the Stage until closed or the next question comes up.
  if (run && chartOpen && run.chartAt === run.idx)
    stage = (
      <div className="relative h-full w-full">
        {stage}
        <ChordChart phone={ctx.phone} onClose={() => setChartOpen(false)} />
      </div>
    );

  if (leaveTo)
    stage = (
      <div className="relative h-full w-full">
        {stage}
        <LeaveAsk
          game={isGame}
          phone={ctx.phone}
          onStay={() => setLeaveTo(null)}
          onLeave={() => {
            const id = leaveTo;
            setLeaveTo(null);
            openLevel(id);
          }}
        />
      </div>
    );

  return {
    left,
    stage,
    // Tells App to ask before a lesson or tab change ends this (a tab change only ends timed levels and games).
    busy: runOn ? (timedOn ? 'timed' : 'run') : undefined,
    busyGame: isGame,
    asking: !!leaveTo,
    sound: selLevel.sound ?? ctx.lesson.sound,
    low: (selLevel.pattern?.octave ?? 0) < 0,
    wide: isSong,
    navLabel: `Level ${Math.max(0, levels.filter((l) => !l.unlisted).findIndex((l) => l.id === selLevel.id || `${l.id}-piano` === selLevel.id)) + 1}`,
    lit,
    // A missed Play it prompt: its answer lit with its name on the piano for a moment.
    forceLabel: isGame ? game.forceLabel : undefined,
    // The chord-name column left of the keys: chord falling games, and every timed level whose chords fall with names.
    gutter: isGame && selLevel.game === 'fall' && (selLevel.prompts ?? []).some((p) => p.chord) ? CHORD_GUTTER : isPlay ? play.gutter || undefined : undefined,
    marks,
    // Smooth Mover, 2nd try on: "Keep" on the lit chord's notes that the next chord shares.
    keyText:
      run?.level.type === 'smooth' && run.prev && run.misses >= 2 && !reveal && parseChord(prompt?.chord ?? '')
        ? new Map(sharedNotes(run.prev, parseChord(prompt!.chord!)!).map((n) => [n, 'Keep'] as [number, string]))
        : undefined,
    labels: effective(selLevel),
    labelControl: {
      value: effective(selLevel),
      allowed: LABEL_ORDER.filter((l) => LABEL_ORDER.indexOf(l) >= LABEL_ORDER.indexOf(selLevel.labels)),
      set: (l) => setLabelPick((p) => ({ ...p, [selLevel.id]: l })),
      locked: !!run || play.running || songRun.running || game.running,
    },
    start: isGame ? { label: 'Start', onClick: game.begin, disabled: game.running } : { label: 'Start', onClick: () => start(selected), disabled: !!run },
    restart: isGame ? { label: 'Restart', onClick: game.begin, disabled: !game.running } : { label: 'Restart', onClick: () => start(selected), disabled: !run },
  };
}
