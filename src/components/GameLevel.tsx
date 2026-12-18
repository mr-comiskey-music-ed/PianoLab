import React, { useEffect, useRef, useState } from 'react';
import { Level, Prompt } from '../types';
import { KEY_COUNT, letterOf, pc, pcOf, pretty } from '../utils/music';
import { chordLongName, chordName, detectChord, matchesChord, parseChord, voicing } from '../utils/chords';
import { GROOVES, Groove, GrooveStyle } from '../audio/groove';
import { beatMs } from '../utils/patternEngine';
import { points } from '../utils/grading';
import { ModeCtx } from './modeTypes';
import { Col, StageBox } from './StageRow';
import { useChordWatcher, useNoteListener } from './chordInput';
import { grooveLevel } from './PlayLevel';

/**
 * Note Rush / Chord Rush (Lessons 1 and 2, his request): a game in the style of Bop It. A groove plays and a new prompt
 * comes up on every 1: "Play G" (play it on the piano) or a lit piano key / triad (tap its name). Answer before the next
 * 1. It starts slow (two bars per prompt) and speeds up every few prompts until you're out of lives. Scored in points,
 * not percent: the faster the speed and the quicker the answer, the more points. High scores are kept in this browser
 * (`pianolab:v1:games`) and the best score goes in the code for the class leaderboard.
 */

/** Each speed: tempo and bars per prompt. After the list, every speed is 12 BPM faster (until you lose). */
const SPEEDS: { bpm: number; bars: number }[] = [
  { bpm: 70, bars: 2 },
  { bpm: 84, bars: 2 },
  { bpm: 72, bars: 1 },
  { bpm: 84, bars: 1 },
  { bpm: 96, bars: 1 },
  { bpm: 108, bars: 1 },
  { bpm: 120, bars: 1 },
  { bpm: 132, bars: 1 },
];
export const speedAt = (s: number) => SPEEDS[s] ?? { bpm: SPEEDS[SPEEDS.length - 1].bpm + 12 * (s - SPEEDS.length + 1), bars: 1 };
/** Prompts at each speed before it goes faster. */
export const PER_SPEED = 4;
export const LIVES = 3;
/** Points for a right answer: more at higher speeds, up to half again for a quick answer (`left` = part of the time left). */
export const promptPoints = (speed: number, left: number) => Math.round((100 + 50 * speed) * (1 + 0.5 * Math.max(0, Math.min(1, left))));
export const LEAD_S = 0.35;
const COUNT_IN = 4;

/** Drums only (no bass, so nothing clashes with the notes asked for): Pop's beat. */
export const DRUMS: GrooveStyle = { ...(GROOVES.find((g) => g.id === 'pop') ?? GROOVES[0]), id: 'game', bass: [] };

type Phase = 'idle' | 'count' | 'run' | 'over';
interface Turn {
  prompt: Prompt;
  /** The keys lit (name games). */
  keys: number[];
  /** When this prompt's window starts and ends (performance.now() ms, as heard). */
  from: number;
  to: number;
  state: 'open' | 'right' | 'wrong';
  /** Points this prompt earned. */
  got?: number;
}
export interface GameOver {
  score: number;
  speed: number;
  right: number;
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

export function useGameLevel(ctx: ModeCtx, level: Level, opts: { highScore: number; onFinish: (g: GameOver) => void }) {
  // The falling-blocks games (game: 'fall') have their own hook (FallGame.tsx).
  const isGame = level.type === 'game' && level.game !== 'fall';
  const name = level.game === 'name';
  const chords = level.prompts.some((p) => p.chord);
  const [phase, setPhase] = useState<Phase>('idle');
  const [speed, setSpeed] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [score, setScore] = useState(0);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [beat, setBeat] = useState(-1);
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState<(GameOver & { best: boolean }) | null>(null);
  // The game's own clock lives in refs (read by a 40 ms poll); React state changes only when something shows.
  const g = useRef({ phase: 'idle' as Phase, speed: 0, k: 0, beat1: 0, lives: LIVES, score: 0, right: 0, turn: null as Turn | null, beat: -1 });
  const timer = useRef(0);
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
    timer.current = 0;
    if (Groove.isMade()) Groove.get().stop();
    g.current.phase = 'idle';
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Another level picked: back to the start screen.
  useEffect(() => {
    stop();
    setPhase('idle');
    setOver(null);
    setT(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  /** Start a speed: the groove at its tempo, with a bar of clicks to count in. */
  const startSpeed = (s: number) => {
    const sp = speedAt(s);
    const gr = Groove.get();
    gr.setLevel(grooveLevel('pop'));
    const beat1 = gr.startGroove(DRUMS, sp.bpm, [0], LEAD_S, -COUNT_IN);
    Object.assign(g.current, { speed: s, k: 0, beat1, phase: 'count' as Phase });
    setSpeed(s);
    setPhase('count');
    setT(null);
  };

  const windowMs = (s: number) => speedAt(s).bars * 4 * beatMs(speedAt(s).bpm);

  const newTurn = (s: number, k: number) => {
    const from = g.current.beat1 + k * windowMs(s);
    const last = g.current.turn;
    const prompt = pick(level.prompts, last?.prompt);
    setT({ prompt, keys: name ? keysFor(prompt, viewRef.current, last?.keys ?? []) : [], from, to: from + windowMs(s), state: 'open' });
    setMsg('');
  };

  const end = () => {
    const st = g.current;
    stop();
    st.phase = 'over';
    setPhase('over');
    setT(null);
    const result = { score: st.score, speed: st.speed + 1, right: st.right };
    setOver({ ...result, best: st.score > highRef.current });
    finishRef.current(result);
  };

  const tick = () => {
    const st = g.current;
    const now = performance.now();
    if (st.phase !== 'count' && st.phase !== 'run') return;
    const bm = beatMs(speedAt(st.speed).bpm);
    const b = Math.floor((now - st.beat1) / bm);
    const bb = ((b % 4) + 4) % 4;
    if (bb !== st.beat) {
      st.beat = bb;
      setBeat(bb);
    }
    if (st.phase === 'count') {
      if (now < st.beat1) return;
      st.phase = 'run';
      setPhase('run');
      newTurn(st.speed, 0);
      return;
    }
    const t = st.turn;
    if (!t || now < t.to) return;
    // The prompt's time is up.
    if (t.state === 'open') {
      st.lives -= 1;
      setLives(st.lives);
      if (st.lives <= 0) return end();
    }
    st.k += 1;
    if (st.k >= PER_SPEED) startSpeed(st.speed + 1);
    else newTurn(st.speed, st.k);
  };

  const begin = () => {
    stop();
    ctx.stopMetronome();
    void ctx.engine.unlock();
    Groove.preloadKit(DRUMS.kit);
    Object.assign(g.current, { lives: LIVES, score: 0, right: 0, turn: null, beat: -1 });
    setLives(LIVES);
    setScore(0);
    setOver(null);
    setMsg('');
    startSpeed(0);
    timer.current = window.setInterval(tick, 40);
  };

  /** An answer: right scores (the quicker, the more); a wrong name tap costs the prompt (a life). */
  const answer = (ok: boolean, wrongText = '') => {
    const st = g.current;
    const t = st.turn;
    if (st.phase !== 'run' || !t || t.state !== 'open') return;
    const now = performance.now();
    if (ok) {
      const got = promptPoints(st.speed, (t.to - now) / (t.to - t.from));
      st.score += got;
      st.right += 1;
      setScore(st.score);
      setT({ ...t, state: 'right', got });
      setMsg('');
      return;
    }
    if (name) {
      // Tapping every button would find the answer: a wrong tap loses this prompt.
      st.lives -= 1;
      setLives(st.lives);
      setT({ ...t, state: 'wrong' });
      setMsg(wrongText);
      if (st.lives <= 0) end();
      return;
    }
    // Playing: a wrong note or chord costs nothing but time.
    setMsg(wrongText);
  };

  // Play it: single notes (Note Rush).
  useNoteListener(ctx.subscribe, (midi) => {
    if (!isGame || name || chords) return;
    const t = g.current.turn;
    if (!t) return;
    answer((t.prompt.answer ?? []).some((a) => pcOf(a) === pc(midi)), `That’s ${pretty(letterOf(midi))}.`);
  });
  // Play it: triads (Chord Rush). Judged once 3 keys are held steady; let go before the next one.
  useChordWatcher(ctx.getHeld, ctx.subscribeNotes, (held) => {
    if (!isGame || name || !chords) return;
    const t = g.current.turn;
    const c = parseChord(t?.prompt.chord ?? '');
    if (!t || !c) return;
    const got = detectChord(held);
    answer(matchesChord(held, c), got ? `That’s ${got.symbol} (${got.longName}). Let go and try again.` : 'Those keys don’t make a triad. Let go and try again.');
  });

  const tap = (choice: string) => {
    const t = g.current.turn;
    if (!t) return;
    const right = t.prompt.answer ?? [];
    const c = parseChord(t.prompt.chord ?? '');
    answer(right.includes(choice), c ? `That was ${chordName(c)} (${chordLongName(c)}).` : `That was ${pretty(right[0] ?? '')}.`);
  };

  const hearts = (
    <div className="h text-[22px] tracking-widest text-brass" data-testid="game-lives" aria-label={`${lives} lives left`}>
      {Array.from({ length: LIVES }, (_, i) => (i < lives ? '♥' : '♡')).join(' ')}
    </div>
  );
  const dots = (
    <div className="flex gap-2" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`h-3 w-3 rounded-full ${beat === i ? (i === 0 ? 'bg-brass' : 'bg-line2') : 'bg-wal2'}`} />
      ))}
    </div>
  );
  const target = level.target;
  const promptText = (p: Prompt) => (p.chord ? `Play ${pretty(p.chord)}` : p.text);

  let stage;
  if (phase === 'over' && over) {
    stage = <GameOverStage phone={ctx.phone} level={level} over={over} highScore={opts.highScore} onAgain={begin} />;
  } else if (phase === 'count' || phase === 'run') {
    const t = turn;
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6" testid="game-run">
        <Col phone={ctx.phone}>
          <div className="flex items-center gap-4">
            <span className="h text-[14px] tracking-wide text-brass">Speed {speed + 1}</span>
            {hearts}
            <span className="h text-[22px] text-panel" data-testid="game-points">
              {points(score)}
            </span>
          </div>
          {dots}
        </Col>
        <Col phone={ctx.phone} className="min-w-[40%]">
          {phase === 'count' || !t ? (
            <div className="h text-[40px] leading-tight text-panel" data-testid="game-get-ready">
              {speed === 0 ? 'Get ready…' : 'Faster!'}
            </div>
          ) : (
            <>
              <div
                key={t.from}
                className={`pop h leading-tight ${name ? 'text-[30px]' : 'text-[56px]'} ${t.state === 'right' ? 'text-[#cfe3b4]' : t.state === 'wrong' ? 'text-[#f0c4bf]' : 'text-panel'}`}
                data-testid="game-prompt"
              >
                {t.state === 'right' ? `✓ +${t.got}` : name ? (chords ? 'Which triad is lit?' : 'Which note is lit?') : promptText(t.prompt)}
              </div>
              {/* Time left until the next 1 (one CSS animation per prompt; nothing redrawn every frame). */}
              <div className={`h-2 overflow-hidden rounded-full bg-wal2 ${ctx.phone ? 'w-40' : 'w-72'}`}>
                <div key={t.from} className="game-bar h-full origin-left bg-brass" style={{ animationDuration: `${t.to - t.from}ms`, animationDelay: `${Math.min(0, t.from - performance.now())}ms`, animationPlayState: t.state === 'open' ? 'running' : 'paused' }} />
              </div>
            </>
          )}
          <div className={`min-h-[28px] rounded-lg px-3 py-0.5 text-[15px] ${msg ? 'bg-[#f0c4bf] text-[#7a2420]' : 'text-transparent'}`} data-testid="game-msg">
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
            onClick={() => {
              stop();
              setPhase('idle');
              setT(null);
            }}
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
          <div className="text-[15px] text-line2">
            {LIVES} lives · it starts slow and gets faster and faster · quicker answers score more
            {name ? ' · a wrong tap loses a life' : ' · a wrong note just costs time'}
          </div>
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
  const lit = running && turn && name && turn.keys.length ? new Set(turn.keys) : undefined;
  return { stage, lit, running, begin, stop: () => { stop(); setPhase('idle'); setT(null); } };
}

/** The game over screen (both kinds of game): the score, the high score, and the target if an assignment set one. */
export const GameOverStage: React.FC<{ phone?: boolean; level: Level; over: GameOver & { best: boolean }; highScore: number; onAgain: () => void; what?: string }> = ({ phone, level, over, highScore, onAgain, what = 'right' }) => {
  const target = level.target;
  return (
    <StageBox phone={phone} className="pop gap-2" testid="game-over">
      <Col phone={phone}>
        <div className="h text-[14px] tracking-wide text-brass">{level.title} · Game over</div>
        <div className="h text-[72px] leading-none text-panel" data-testid="game-score">
          {points(over.score)}
        </div>
        <div className="h text-[15px] text-line2">points</div>
      </Col>
      <Col phone={phone}>
        <div className={`h text-[20px] ${over.best ? 'text-[#cfe3b4]' : 'text-brass'}`} data-testid="game-high">
          {over.best ? '★ New high score!' : `High score: ${points(Math.max(highScore, over.score))}`}
        </div>
        <div className="text-[15px] text-line2">
          You reached speed {over.speed} with {over.right} {what}.
          {target ? (over.score >= target ? ` Target ${points(target)} reached ✓` : ` Target: ${points(target)}. Keep going!`) : ''}
        </div>
        <div className="text-[13px] text-line2/80">Your best score goes in your code on the Grade Report.</div>
      </Col>
      <Col phone={phone}>
        <button className="btn btn-brass mt-1 text-[18px]" onClick={onAgain} data-testid="game-again">
          Play again
        </button>
      </Col>
    </StageBox>
  );
};
