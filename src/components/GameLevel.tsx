import React, { Fragment, useEffect, useRef, useState } from 'react';
import { Level, Prompt } from '../types';
import { KEY_COUNT, letterOf, pc, pcOf, pretty } from '../utils/music';
import { chordLongName, chordName, chordPcs, detectChord, matchesChord, parseChord, voicing } from '../utils/chords';
import { GROOVES, Groove, GrooveStyle } from '../audio/groove';
import { beatMs } from '../utils/patternEngine';
import { points } from '../utils/grading';
import { TIERS, playTune, tierIndex, tuneFor } from '../audio/scoreTune';
import { ModeCtx } from './modeTypes';
import { Col, StageBox } from './StageRow';
import { useChordWatcher, useNoteListener } from './chordInput';
import { grooveLevel } from './PlayLevel';

/**
 * Note Rush / Chord Rush (Lessons 1 and 2, his request): a game in the style of Bop It. A groove plays and a new prompt
 * comes up on beat 1, every 2 bars: "Play G" (play it on the piano) or a lit piano key / triad (tap its name). Answer
 * before the bar runs out (the next prompt's beat 1). Every 4 prompts is a new level, faster, with a "Level N" pop-up in
 * the bar of clicks between. 3 lives (a bonus life every 5 levels); a wrong answer or running out of time loses one.
 * Scored in points, not percent: higher levels and quicker answers score more, and 5 right in a row doubles the points
 * until a miss. High scores are kept in this browser (`pianolab:v1:games`); the best score goes in the code for the class
 * leaderboard.
 */

/** Bars to answer each prompt (his call: 2 bars every time; the levels speed up the tempo). */
export const PROMPT_BARS = 2;
/** Each level's tempo: 70, 85, 100, 115, then 12 BPM faster each level (until you lose). */
export const levelBpm = (lv: number) => (lv < 4 ? 70 + 15 * lv : 115 + 12 * (lv - 3));
/** Prompts in each level. */
export const PER_LEVEL = 4;
export const LIVES = 3;
/** A bonus life (up to LIVES) at the start of every this-many levels. */
export const BONUS_EVERY = 5;
/** Right answers in a row for double points (and, in the falling games, Perfects in a row). */
export const STREAK = 5;
/** Points for a right answer: more at higher levels, up to half again for a quick answer (`left` = part of the time
 *  left), doubled on a streak. */
export const promptPoints = (lv: number, left: number, streak = 0) => Math.round((100 + 50 * lv) * (1 + 0.5 * Math.max(0, Math.min(1, left)))) * (streak >= STREAK ? 2 : 1);
export const LEAD_S = 0.35;
const COUNT_IN = 4;
/** How long the ✓ +points shows after a right answer. */
const GOT_MS = 800;

/** Drums only (no bass, so nothing clashes with the notes asked for): Pop's beat. */
/** The games' drum grooves (his pick: straight ones that work at any tempo; no reggaeton, hip hop or swing), drums only.
 *  Each level (or falling-game stretch) moves on to the next one; each game starts on a different one. */
export const GAME_GROOVES = ['rock', 'house', 'disco', 'funk', 'pop'];
const GAME_ORDER = ['l1-game-play', 'l1-game-name', 'l1-game-fall', 'l2-game-play', 'l2-game-name', 'l2-game-fall'];
/** Where a game starts in the list: its place above, or (later games) a number made from its id. */
const grooveStart = (levelId: string) => {
  const i = GAME_ORDER.indexOf(levelId);
  return i >= 0 ? i : [...levelId].reduce((a, ch) => a + ch.charCodeAt(0), 0);
};
export function gameDrums(levelId: string, n: number): GrooveStyle {
  const id = GAME_GROOVES[(grooveStart(levelId) + n) % GAME_GROOVES.length];
  return { ...(GROOVES.find((g) => g.id === id) ?? GROOVES[0]), bass: [] };
}
/** Load every kit the games use (only once a game starts). */
export const preloadGameKits = () => new Set(GAME_GROOVES.map((id) => GROOVES.find((g) => g.id === id)?.kit)).forEach((k) => Groove.preloadKit(k));

type Phase = 'idle' | 'count' | 'run' | 'over';
interface Turn {
  prompt: Prompt;
  /** The keys lit (name games). */
  keys: number[];
  /** When this prompt's window starts and ends (performance.now() ms, as heard). */
  from: number;
  to: number;
  /** The time bar's start offset (ms, 0 or less), fixed when the prompt appears so it never jumps. */
  delay: number;
  state: 'open' | 'right' | 'wrong';
  /** Points this prompt earned. */
  got?: number;
  /** The level's last prompt: once answered, the next level starts at the next bar line (no waiting out the 2 bars). */
  last?: boolean;
  /** When it was answered (performance.now() ms). */
  at?: number;
}

/** When a turn is over: the end of its 2 bars, or for a level's answered last prompt, the next bar line after the answer. */
export function turnEnd(t: Pick<Turn, 'from' | 'to' | 'last' | 'at'>, barMs: number): number {
  if (!t.last || t.at === undefined) return t.to;
  return Math.min(t.to, t.from + Math.max(1, Math.ceil((t.at - t.from) / barMs)) * barMs);
}
export interface GameOver {
  score: number;
  /** The level reached (1 = the first). */
  level: number;
  right: number;
}
/** The next game in the lesson (the game over screen's button). */
export interface NextGame {
  title: string;
  go: () => void;
}

/** A different prompt from the last one (never the same twice in a row). */
function pick(pool: Prompt[], last?: Prompt): Prompt {
  const from = pool.length > 1 && last ? pool.filter((p) => p !== last) : pool;
  return from[Math.floor(Math.random() * from.length)];
}
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** Where a name prompt lights up: a key with that letter, or the triad in root position, somewhere on the keys in view. */
function keysFor(p: Prompt, start: number, lastKeys: number[]): number[] {
  if (p.chord) {
    const c = parseChord(p.chord);
    if (!c) return [];
    const fits: number[][] = [];
    for (let floor = start; floor < start + KEY_COUNT; floor++) {
      const v = voicing(c, 0, floor);
      if (v[0] === floor && v[v.length - 1] < start + KEY_COUNT) fits.push(v);
    }
    const fresh = fits.filter((v) => v.join() !== lastKeys.join());
    return fits.length ? rand(fresh.length ? fresh : fits) : [];
  }
  const want = pcOf(p.show ?? '');
  const keys = Array.from({ length: KEY_COUNT }, (_, k) => start + k).filter((m) => pc(m) === want && !lastKeys.includes(m));
  return keys.length ? [rand(keys)] : [];
}

/** The right answer shown on the piano after a miss (Play it games): the note in the middle octave, or the triad in
 *  root position near the bottom of the keys in view. */
export function answerKeys(p: Prompt, start: number): number[] {
  const c = p.chord ? parseChord(p.chord) : null;
  if (c) return voicing(c, 0, start + ((c.root - pc(start) + 12) % 12));
  const want = pcOf(p.answer?.[0] ?? p.show ?? '');
  return want === null ? [] : [start + 12 + ((want - pc(start + 12) + 12) % 12)];
}
const answerName = (p: Prompt) => {
  const c = p.chord ? parseChord(p.chord) : null;
  return c ? `${chordName(c)} (${chordLongName(c)})` : pretty(p.answer?.[0] ?? p.show ?? '');
};

/** The "Level N" card in the bar of clicks before each level (both kinds of game). */
export const LevelCard: React.FC<{ level: number; sub: string }> = ({ level, sub }) => (
  <div key={level} className="pop flex flex-col items-center rounded-xl bg-fall/80 px-6 py-2" data-testid="game-level-card">
    <span className="h text-[44px] leading-none text-panel">Level {level}</span>
    <span className="h text-[18px] text-brass">{sub}</span>
  </div>
);

/** The live high-score line under the score: the score to beat, then "New high score!" once it's beaten. */
export const HighLine: React.FC<{ score: number; high: number }> = ({ score, high }) =>
  high > 0 ? (
    <span className={`h text-[13px] ${score > high ? 'text-[#cfe3b4]' : 'text-line2'}`} data-testid="game-high-live">
      {score > high ? '★ New high score!' : `High score ${points(high)}`}
    </span>
  ) : null;

export function useGameLevel(ctx: ModeCtx, level: Level, opts: { highScore: number; onFinish: (g: GameOver) => void; next?: NextGame }) {
  // The falling-blocks games (game: 'fall') have their own hook (FallGame.tsx).
  const isGame = level.type === 'game' && level.game !== 'fall' && level.game !== 'speed';
  const name = level.game === 'name';
  const chords = level.prompts.some((p) => p.chord);
  const [phase, setPhase] = useState<Phase>('idle');
  const [lv, setLv] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  const [streak, setStreak] = useState(0);
  const [bonus, setBonus] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [beat, setBeat] = useState(-1);
  const [msg, setMsg] = useState('');
  const [showGot, setShowGot] = useState(false);
  /** A missed Play it prompt: its answer lit (and named) on the piano for a moment. */
  const [reveal, setReveal] = useState<number[] | null>(null);
  const [over, setOver] = useState<(GameOver & { best: boolean }) | null>(null);
  // The game's own clock lives in refs (read by a 40 ms poll); React state changes only when something shows.
  const g = useRef({ phase: 'idle' as Phase, lv: 0, k: 0, beat1: 0, lives: LIVES, score: 0, right: 0, streak: 0, turn: null as Turn | null, beat: -1, revealUntil: 0, msgUntil: 0 });
  const timer = useRef(0);
  const gotTimer = useRef(0);
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;
  const finishRef = useRef(opts.onFinish);
  finishRef.current = opts.onFinish;
  const highRef = useRef(opts.highScore);
  highRef.current = opts.highScore;

  const setT = (t: Turn | null) => {
    g.current.turn = t;
    setTurn(t);
  };

  const stop = () => {
    window.clearInterval(timer.current);
    window.clearTimeout(gotTimer.current);
    timer.current = 0;
    if (Groove.isMade()) Groove.get().stop();
    g.current.phase = 'idle';
    setReveal(null);
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Another level picked: back to the start screen.
  useEffect(() => {
    stop();
    setStopped(null);
    setPhase('idle');
    setOver(null);
    setT(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  /** Start a level: the groove at its tempo, with a bar of clicks to count in (the "Level N" card shows then). */
  const startLevel = (n: number) => {
    const st = g.current;
    const gr = Groove.get();
    const drums = gameDrums(level.id, n);
    gr.setLevel(grooveLevel(drums.id));
    const beat1 = gr.startGroove(drums, levelBpm(n), [0], LEAD_S, -COUNT_IN);
    // A bonus life every 5 levels (never more than 3).
    const extra = n > 0 && n % BONUS_EVERY === 0 && st.lives < LIVES;
    if (extra) {
      st.lives += 1;
      setLives(st.lives);
    }
    setBonus(extra);
    Object.assign(st, { lv: n, k: 0, beat1, phase: 'count' as Phase });
    setLv(n);
    setPhase('count');
    setT(null);
  };

  const windowMs = (n: number) => PROMPT_BARS * 4 * beatMs(levelBpm(n));

  const newTurn = (n: number, k: number) => {
    const from = g.current.beat1 + k * windowMs(n);
    const last = g.current.turn;
    const prompt = pick(level.prompts, last?.prompt);
    setT({ prompt, keys: name ? keysFor(prompt, viewRef.current, last?.keys ?? []) : [], from, to: from + windowMs(n), delay: Math.min(0, from - performance.now()), state: 'open', last: k === PER_LEVEL - 1 });
    setShowGot(false);
  };

  const end = () => {
    const st = g.current;
    if (st.phase === 'over') return;
    stop();
    st.phase = 'over';
    setPhase('over');
    setT(null);
    const result = { score: st.score, level: st.lv + 1, right: st.right };
    setOver({ ...result, best: st.score > highRef.current });
    finishRef.current(result);
  };

  /** A prompt missed (wrong answer, or time ran out): a life, the streak, and the right answer shown for a moment. */
  const miss = (t: Turn, text: string) => {
    const st = g.current;
    st.lives -= 1;
    st.streak = 0;
    setLives(st.lives);
    setStreak(0);
    setMsg(text);
    const now = performance.now();
    const bm = beatMs(levelBpm(st.lv));
    const hold = Math.min(900, bm * 1.5);
    const until = Math.max(turnEnd({ ...t, at: now }, 4 * bm), now);
    st.msgUntil = until + hold;
    if (!name) {
      // Play it: the answer lights up (with its name) as the next prompt comes up.
      setReveal(answerKeys(t.prompt, viewRef.current));
      st.revealUntil = until + hold;
    }
    if (st.lives <= 0) end();
  };

  const tick = () => {
    const st = g.current;
    const now = performance.now();
    if (st.phase !== 'count' && st.phase !== 'run') return;
    if (st.revealUntil && now >= st.revealUntil) {
      st.revealUntil = 0;
      setReveal(null);
    }
    if (st.msgUntil && now >= st.msgUntil) {
      st.msgUntil = 0;
      setMsg('');
    }
    const bm = beatMs(levelBpm(st.lv));
    // The beat dots: 8 per prompt (2 bars); the count-in fills the last 4.
    const from = st.phase === 'count' ? st.beat1 - 4 * bm : (st.turn?.from ?? st.beat1);
    const b = Math.floor((now - from) / bm) + (st.phase === 'count' ? 4 : 0);
    if (b !== st.beat) {
      st.beat = b;
      setBeat(b);
    }
    if (st.phase === 'count') {
      if (now < st.beat1) return;
      st.phase = 'run';
      setPhase('run');
      newTurn(st.lv, 0);
      return;
    }
    const t = st.turn;
    if (!t) return;
    // Losing the last life, or the level ending: stop a moment before the next beat 1, so its kick doesn't sound (or get
    // cut off half-way) as the game ends or the next level's count-in starts.
    const levelEnds = st.k + 1 >= PER_LEVEL;
    const early = (t.state === 'open' && st.lives === 1) || levelEnds ? ctx.engine.outputDelayMs() + 50 : 0;
    if (now < turnEnd(t, 4 * bm) - early) return;
    if (t.state === 'open') {
      setT({ ...t, state: 'wrong' });
      miss(t, `Time! That was ${answerName(t.prompt)}.`);
      if (st.lives <= 0) return;
    }
    st.k += 1;
    if (st.k >= PER_LEVEL) startLevel(st.lv + 1);
    else newTurn(st.lv, st.k);
  };

  /** Stop (the button or Space): back to the start screen, which says how far the game got (not counted). */
  const stopNow = () => {
    if (phase === 'count' || phase === 'run') setStopped({ level: lv + 1, score: g.current.score });
    stop();
    setPhase('idle');
    setT(null);
  };
  const begin = () => {
    stop();
    setStopped(null);
    ctx.stopMetronome();
    void ctx.engine.unlock();
    preloadGameKits();
    Object.assign(g.current, { lives: LIVES, score: 0, right: 0, streak: 0, turn: null, beat: -1, revealUntil: 0, msgUntil: 0 });
    setLives(LIVES);
    setScore(0);
    setStreak(0);
    setOver(null);
    setMsg('');
    startLevel(0);
    timer.current = window.setInterval(tick, 40);
  };

  /** An answer: right scores (the quicker, the more); wrong loses the prompt (a life). One answer per prompt. */
  const answer = (ok: boolean, wrongText = '') => {
    const st = g.current;
    const t = st.turn;
    const now = performance.now();
    // Nothing counts once the time bar has run out.
    if (st.phase !== 'run' || !t || t.state !== 'open' || now >= t.to) return;
    if (ok) {
      const got = promptPoints(st.lv, (t.to - now) / (t.to - t.from), st.streak);
      st.score += got;
      st.right += 1;
      st.streak += 1;
      setScore(st.score);
      setStreak(st.streak);
      setT({ ...t, state: 'right', got, at: now });
      setShowGot(true);
      window.clearTimeout(gotTimer.current);
      gotTimer.current = window.setTimeout(() => setShowGot(false), GOT_MS);
      return;
    }
    setT({ ...t, state: 'wrong', at: now });
    miss(t, wrongText);
  };

  // Play it: single notes (Note Rush). A wrong note is a miss (his call: no second try).
  useNoteListener(ctx.subscribe, (midi) => {
    if (!isGame || name || chords) return;
    const t = g.current.turn;
    if (!t) return;
    answer((t.prompt.answer ?? []).some((a) => pcOf(a) === pc(midi)), `That’s ${pretty(letterOf(midi))}, not ${answerName(t.prompt)}.`);
  });
  // Play it: triads (Chord Rush). Judged once 3 keys are held steady; a wrong triad is a miss.
  useChordWatcher(ctx.getHeld, ctx.subscribeNotes, (held) => {
    if (!isGame || name || !chords) return;
    const t = g.current.turn;
    const c = parseChord(t?.prompt.chord ?? '');
    if (!t || !c) return;
    const got = detectChord(held);
    answer(matchesChord(held, c), got ? `That’s ${got.symbol} (${got.longName}), not ${answerName(t.prompt)}.` : `Those keys aren’t ${answerName(t.prompt)}.`);
  }, () => {
    // Triads are judged on 3 keys, 7th chords (Lesson 11) on 4.
    const c = parseChord(g.current.turn?.prompt.chord ?? '');
    return c ? Math.max(3, chordPcs(c).length) : 3;
  });

  const tap = (choice: string) => {
    const t = g.current.turn;
    if (!t) return;
    answer((t.prompt.answer ?? []).includes(choice), `That was ${answerName(t.prompt)}.`);
  };

  const hearts = (
    <div className="h text-[22px] tracking-widest text-brass" data-testid="game-lives" aria-label={`${lives} lives left`}>
      {Array.from({ length: LIVES }, (_, i) => (i < lives ? '♥' : '♡')).join(' ')}
    </div>
  );
  const dots = (
    <div className="flex items-center gap-2" aria-hidden>
      {Array.from({ length: PROMPT_BARS * 4 }, (_, i) => (
        <span key={i} className={`h-3 w-3 rounded-full ${i === 4 ? 'ml-3' : ''} ${beat === i ? (i % 4 === 0 ? 'bg-brass' : 'bg-line2') : 'bg-wal2'}`} />
      ))}
    </div>
  );
  const target = level.target;
  const promptText = (p: Prompt) => (p.chord ? `Play ${pretty(p.chord)}` : p.text);
  const hot = streak >= STREAK;

  let stage;
  if (phase === 'over' && over) {
    stage = <GameOverStage phone={ctx.phone} level={level} over={over} highScore={opts.highScore} onAgain={begin} next={opts.next} engine={ctx.engine} />;
  } else if (phase === 'count' || phase === 'run') {
    const t = turn;
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6" testid="game-run">
        <Col phone={ctx.phone}>
          <div className="flex items-center gap-4">
            <span className="h rounded-md bg-brassfill px-2 text-[16px] text-brasstext" data-testid="game-level">
              Level {lv + 1}
            </span>
            {hearts}
            <span className="h text-[22px] text-panel" data-testid="game-points">
              {points(score)}
            </span>
            {/* Always in place (hidden until the streak), so nothing on the Stage shifts when it shows. */}
            <span className={`h min-w-[118px] rounded-md px-2 text-[14px] ${hot ? 'pop bg-[#cfe3b4] text-good' : 'invisible'}`} data-testid={hot ? 'game-streak' : undefined}>
              {streak} in a row · ×2
            </span>
          </div>
          <HighLine score={score} high={opts.highScore} />
          {dots}
        </Col>
        <Col phone={ctx.phone} className="min-w-[40%]">
          {/* A fixed-size box: the prompt, the ✓/✗, the time bar and the Level card all fit it, so nothing moves. */}
          <div className="flex h-[100px] flex-col items-center justify-center gap-2">
          {phase === 'count' || !t ? (
            <LevelCard level={lv + 1} sub={bonus ? '+♥ Bonus life!' : lv === 0 ? 'Get ready…' : 'Faster!'} />
          ) : t.last && t.state !== 'open' ? (
            // The level's last prompt answered: straight on to the next level's card.
            <LevelCard level={lv + 2} sub={t.state === 'right' ? `✓ +${t.got} · Faster!` : 'Faster!'} />
          ) : (
            <>
              <div
                key={`${t.from}-${t.state === 'right' && showGot}`}
                className={`pop h flex h-[70px] items-center leading-none ${t.state === 'right' && showGot ? 'text-[56px] text-[#cfe3b4]' : t.state === 'right' ? 'text-[22px] text-[#cfe3b4]' : t.state === 'wrong' ? 'text-[30px] text-[#f0c4bf]' : name ? 'text-[30px] text-panel' : 'text-[56px] text-panel'}`}
                data-testid="game-prompt"
              >
                {t.state === 'right'
                  ? showGot
                    ? `✓ +${t.got}`
                    : '✓ Next one on beat 1…'
                  : t.state === 'wrong'
                    ? '✗ Missed'
                    : name
                      ? chords
                        ? 'Which triad is lit?'
                        : 'Which note is lit?'
                      : t.prompt.chord && parseChord(t.prompt.chord)
                        ? (
                            // Chord games: "Play F" could read as one note, so the kind of chord is spelled out under it.
                            <span className="flex flex-col items-center gap-1">
                              <span className="text-[46px] leading-none">{promptText(t.prompt)}</span>
                              <span className="text-[16px] leading-none tracking-wide text-line2" data-testid="game-prompt-kind">
                                {chordLongName(parseChord(t.prompt.chord)!)} chord
                              </span>
                            </span>
                          )
                        : promptText(t.prompt)}
              </div>
              {/* Time left to answer: 2 bars, emptying smoothly (one CSS animation per prompt, nothing redrawn every frame).
                  It runs out exactly when answers stop counting. */}
              <div className={`h-2.5 overflow-hidden rounded-full bg-wal2 ${ctx.phone ? 'w-40' : 'w-80'}`}>
                <div key={t.from} className="game-bar h-full origin-left bg-brass" style={{ animationDuration: `${t.to - t.from}ms`, animationDelay: `${t.delay}ms`, animationPlayState: t.state === 'open' ? 'running' : 'paused' }} />
              </div>
            </>
          )}
          </div>
          <div className={`h-[28px] max-w-full truncate rounded-lg px-3 py-0.5 text-[15px] ${msg ? 'bg-[#f0c4bf] text-[#7a2420]' : 'text-transparent'}`} data-testid="game-msg" role="status" aria-live="polite">
            {msg || '.'}
          </div>
        </Col>
        {name && (
          <Col phone={ctx.phone}>
            <div className="flex flex-wrap justify-center gap-2">
              {(level.choices ?? []).map((c) => (
                <button key={c} data-testid={`game-choice-${c}`} disabled={!t || t.state !== 'open' || phase !== 'run'} className="btn btn-brass min-w-[56px] text-[20px] disabled:opacity-50" onClick={() => tap(c)}>
                  {pretty(c)}
                </button>
              ))}
            </div>
          </Col>
        )}
        <Col phone={ctx.phone}>
          <button
            className="btn btn-dark px-3 py-1 text-[13px]"
            onClick={stopNow}
            data-testid="game-stop"
          >
            Stop
          </button>
        </Col>
      </StageBox>
    );
  } else {
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6" testid="game-start">
        <Col phone={ctx.phone} className="max-w-[45%]">
          <div className="h text-[14px] tracking-wide text-brass">Game: {level.title}</div>
          <div className="h text-[30px] leading-tight text-panel">{level.blurb}</div>
        </Col>
        <Col phone={ctx.phone} className="max-w-[35%]">
          {/* The rules as short rows (design look-through: one dense paragraph was hard to take in). */}
          <Rules
            rows={[
              ['♥ ♥ ♥', `${LIVES} lives. A wrong answer or running out of time loses one.`],
              ['2 bars', 'for each one. Every level is a bit faster.'],
              ['×2', `${STREAK} right in a row = double points.`],
              ['+♥', `A bonus life every ${BONUS_EVERY} levels.`],
            ]}
          />
          <StoppedLine stopped={stopped} />
          <div className="h text-[18px] text-brass" data-testid="game-best">
            {opts.highScore > 0 ? `Your high score: ${points(opts.highScore)}` : 'No high score yet'}
            {target ? ` · Target: ${points(target)}` : ''}
          </div>
        </Col>
        <Col phone={ctx.phone}>
          <button className="btn btn-brass mt-2 text-[18px]" data-testid="start" onClick={begin}>
            Start
          </button>
        </Col>
      </StageBox>
    );
  }

  const running = phase === 'count' || phase === 'run';
  const lit = running ? (reveal ? new Set(reveal) : turn && name && turn.keys.length && turn.state === 'open' ? new Set(turn.keys) : undefined) : undefined;
  return { stage, lit, forceLabel: running && reveal ? new Set(reveal) : undefined, running, begin, stop: stopNow };
}

/** How far a stopped game got (shown on its start screen; it doesn't count). */
export interface Stopped {
  level?: number;
  score: number;
}
export const StoppedLine: React.FC<{ stopped: Stopped | null }> = ({ stopped }) =>
  stopped ? (
    <div className="text-[15px] text-line2" data-testid="game-stopped">
      Stopped{stopped.level ? ` at level ${stopped.level}` : ''} with {points(stopped.score)} points (not counted).
    </div>
  ) : null;

/** A game's rules, one short row each: a bold lead, then the words. */
export const Rules: React.FC<{ rows: [string, string][] }> = ({ rows }) => (
  <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-2.5 gap-y-1 text-left text-[15px] leading-snug text-line2" data-testid="game-rules">
    {rows.map(([lead, words]) => (
      <Fragment key={lead}>
        <span className="h whitespace-nowrap text-right text-brass">{lead}</span>
        <span>{words}</span>
      </Fragment>
    ))}
  </div>
);

/** The game over screen (both kinds of game): the score, the high score, and the target if an assignment set one. */
export const GameOverStage: React.FC<{ phone?: boolean; level: Level; over: GameOver & { best: boolean }; highScore: number; onAgain: () => void; what?: string; next?: NextGame; engine: ModeCtx['engine']; summary?: string }> = ({ phone, level, over, highScore, onAgain, what = 'right', next, engine, summary }) => {
  const target = level.target;
  const tier = tierIndex(over.score);
  // The score's tune plays once the groove has gone quiet; leaving the screen (or Play again) stops it.
  const stopTune = useRef<() => void>(() => {});
  const play = () => {
    stopTune.current();
    stopTune.current = playTune(engine, tuneFor(tier));
  };
  useEffect(() => {
    const id = window.setTimeout(play, 700);
    return () => {
      window.clearTimeout(id);
      stopTune.current();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <StageBox phone={phone} className="pop gap-2" testid="game-over">
      <Col phone={phone}>
        <div className="h text-[14px] tracking-wide text-brass">{level.title} · Game over</div>
        <div className="h flex items-center gap-3 text-[72px] leading-none text-panel" data-testid="game-score">
          <span className="pop" data-testid="game-emoji">{TIERS[tier].emoji}</span>
          {points(over.score)}
        </div>
        <div className="h text-[15px] text-line2">points</div>
        <button className="mt-1 text-[13px] text-line2 underline decoration-dotted hover:text-panel" onClick={play} data-testid="game-tune">
          ♪ {TIERS[tier].tune} · hear it again
        </button>
      </Col>
      <Col phone={phone}>
        <div className={`h text-[20px] ${over.best ? 'text-[#cfe3b4]' : 'text-brass'}`} data-testid="game-high">
          {over.best && over.score > 0 ? '★ New high score!' : Math.max(highScore, over.score) > 0 ? `High score: ${points(Math.max(highScore, over.score))}` : 'First game! One right answer sets your high score.'}
        </div>
        <div className="text-[15px] text-line2">
          {summary ?? `You reached level ${over.level} with ${over.right} ${what}.`}
          {target ? (over.score >= target ? ` Target ${points(target)} reached ✓` : ` Target: ${points(target)}. Keep going!`) : ''}
        </div>
        <div className="text-[13px] text-line2/80">Your best score goes in your code on the Turn In tab.</div>
      </Col>
      <Col phone={phone}>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <button className="btn btn-brass text-[18px]" onClick={onAgain} data-testid="game-again">
            Play again
          </button>
          {next && (
            <button className="btn btn-dark text-[16px]" onClick={next.go} data-testid="game-next">
              Next game: {next.title} ›
            </button>
          )}
        </div>
      </Col>
    </StageBox>
  );
};
