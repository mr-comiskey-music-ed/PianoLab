/**
 * The Speed Round as a scored game (his call): as many chords as you can in 60 seconds. `top` right answers = 15,000
 * points (🤯), so every right one is worth 15,000 / top. A wrong chord (his call) stops play for 2 seconds and shows the
 * right one on the piano (named), then the next chord comes: no points for that one. Skip moves on. Same game over screen, high score and leaderboards as the other games.
 */
import { useEffect, useRef, useState } from 'react';
import { Level, Prompt } from '../types';
import { pretty } from '../utils/music';
import { chordLongName, chordName, chordPcs, detectChord, matchesChord, parseChord } from '../utils/chords';
import { points } from '../utils/grading';
import { ModeCtx } from './modeTypes';
import { Col, StageBox } from './StageRow';
import { useChordWatcher } from './chordInput';
import { GameOver, GameOverStage, HighLine, NextGame, Rules, Stopped, StoppedLine, answerKeys } from './GameLevel';

/** How long a wrong chord stops play (the right one shows on the piano meanwhile). */
export const WRONG_PAUSE_MS = 2000;

/** Points for one right answer: `top` of them = 15,000. */
export const speedPoints = (top = 40) => Math.round(15000 / top);

type Phase = 'idle' | 'run' | 'over';

function pick(pool: Prompt[], last?: Prompt): Prompt {
  const from = pool.length > 1 && last ? pool.filter((p) => p.chord !== last.chord) : pool;
  return from[Math.floor(Math.random() * from.length)];
}

export function useSpeedGame(ctx: ModeCtx, level: Level, opts: { highScore: number; onFinish: (g: GameOver) => void; next?: NextGame }) {
  const isSpeed = level.type === 'game' && level.game === 'speed';
  const seconds = level.seconds ?? 60;
  const per = speedPoints(level.top);
  const [phase, setPhase] = useState<Phase>('idle');
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [score, setScore] = useState(0);
  const [right, setRight] = useState(0);
  const [left, setLeft] = useState(seconds);
  const [msg, setMsg] = useState<{ text: string; good: boolean; id: number } | null>(null);
  const [over, setOver] = useState<(GameOver & { best: boolean }) | null>(null);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  /** A wrong chord: the right keys, lit and named, for the 2-second pause. */
  const [reveal, setReveal] = useState<number[] | null>(null);
  const g = useRef({ phase: 'idle' as Phase, prompt: null as Prompt | null, score: 0, right: 0, endsAt: 0, startAt: 0, paused: false });
  const timer = useRef(0);
  const pauseTimer = useRef(0);
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;
  const msgId = useRef(0);
  const finishRef = useRef(opts.onFinish);
  finishRef.current = opts.onFinish;
  const highRef = useRef(opts.highScore);
  highRef.current = opts.highScore;

  const stop = () => {
    window.clearInterval(timer.current);
    window.clearTimeout(pauseTimer.current);
    timer.current = 0;
    g.current.phase = 'idle';
    g.current.paused = false;
    setReveal(null);
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    stop();
    setPhase('idle');
    setOver(null);
    setStopped(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  const say = (text: string, good: boolean) => setMsg({ text, good, id: ++msgId.current });
  const nextPrompt = () => {
    const p = pick(level.prompts, g.current.prompt ?? undefined);
    g.current.prompt = p;
    setPrompt(p);
  };

  const end = () => {
    const st = g.current;
    if (st.phase !== 'run') return;
    stop();
    st.phase = 'over';
    setPhase('over');
    const result = { score: st.score, level: 1, right: st.right };
    setOver({ ...result, best: st.score > highRef.current });
    finishRef.current(result);
  };

  /** Stop (the button or Space): back to the start screen, which says the points so far (not counted). */
  const stopNow = () => {
    if (phase === 'run') setStopped({ score: g.current.score });
    stop();
    setPhase('idle');
  };
  const begin = () => {
    stop();
    setStopped(null);
    ctx.stopMetronome();
    void ctx.engine.unlock();
    const now = performance.now();
    Object.assign(g.current, { phase: 'run' as Phase, prompt: null, score: 0, right: 0, startAt: now, endsAt: now + seconds * 1000, paused: false });
    setScore(0);
    setRight(0);
    setLeft(seconds);
    setMsg(null);
    setOver(null);
    setPhase('run');
    nextPrompt();
    timer.current = window.setInterval(() => {
      const st = g.current;
      const now = performance.now();
      if (now >= st.endsAt) end();
      else setLeft(Math.ceil((st.endsAt - now) / 1000));
    }, 200);
  };

  // A chord: judged once all its keys (3, or 4 for a 7th) are held steady. Wrong = a 2-second stop with the answer shown.
  useChordWatcher(
    ctx.getHeld,
    ctx.subscribeNotes,
    (held) => {
      const st = g.current;
      if (!isSpeed || st.phase !== 'run' || !st.prompt || st.paused) return;
      const c = parseChord(st.prompt.chord ?? '');
      if (!c) return;
      if (matchesChord(held, c)) {
        st.score += per;
        st.right += 1;
        setScore(st.score);
        setRight(st.right);
        say(`✓ +${per}`, true);
        nextPrompt();
        return;
      }
      const got = detectChord(held);
      say(`${got ? `That’s ${got.symbol} (${got.longName}), not` : 'Those keys aren’t'} ${chordName(c)} (${chordLongName(c)}). Here it is:`, false);
      st.paused = true;
      setReveal(answerKeys(st.prompt, viewRef.current));
      pauseTimer.current = window.setTimeout(() => {
        st.paused = false;
        setReveal(null);
        setMsg(null);
        if (st.phase === 'run') nextPrompt();
      }, WRONG_PAUSE_MS);
    },
    () => {
      const c = parseChord(g.current.prompt?.chord ?? '');
      return c ? Math.max(3, chordPcs(c).length) : 3;
    },
  );

  const skip = () => {
    if (g.current.phase !== 'run' || g.current.paused) return;
    setMsg(null);
    nextPrompt();
  };

  let stage;
  if (phase === 'over' && over) {
    stage = <GameOverStage phone={ctx.phone} level={level} over={over} highScore={opts.highScore} onAgain={begin} next={opts.next} engine={ctx.engine} summary={`${over.right} chords right in ${seconds} seconds (${level.top ?? 40} = 🤯).`} />;
  } else if (phase === 'run' && prompt) {
    stage = (
      <StageBox phone={ctx.phone} className="gap-2 px-6" testid="game-run">
        <Col phone={ctx.phone}>
          <div className="flex items-center gap-4">
            <span className="h min-w-[64px] rounded-md bg-brassfill px-2 text-[16px] text-brasstext" data-testid="speed-left">
              {left} s
            </span>
            <span className="h text-[22px] text-panel" data-testid="game-points">
              {points(score)}
            </span>
            <span className="h text-[16px] text-line2">{right} right</span>
          </div>
          <HighLine score={score} high={opts.highScore} />
        </Col>
        <Col phone={ctx.phone} className="min-w-[40%]">
          {/* Fixed sizes: nothing moves when the chord or the message changes. */}
          <div className="flex h-[100px] flex-col items-center justify-center gap-2">
            <div key={`${right}-${prompt.chord}`} className="pop h flex h-[70px] flex-col items-center justify-center gap-1 leading-none text-panel" data-testid="game-prompt">
              <span className="text-[46px] leading-none">{pretty(prompt.text)}</span>
              {/* The kind of chord, spelled out (as in Chord Rush). */}
              {parseChord(prompt.chord ?? '') && <span className="text-[16px] leading-none tracking-wide text-line2">{chordLongName(parseChord(prompt.chord ?? '')!)} chord</span>}
            </div>
            <div className={`h-2.5 overflow-hidden rounded-full bg-wal2 ${ctx.phone ? 'w-40' : 'w-80'}`}>
              <div key={g.current.startAt} className="game-bar h-full origin-left bg-brass" style={{ animationDuration: `${seconds * 1000}ms` }} />
            </div>
          </div>
          <div key={msg?.id} className={`h-[28px] max-w-full truncate rounded-lg px-3 py-0.5 text-[15px] ${msg ? (msg.good ? 'pop bg-[#cfe3b4] text-good' : 'bg-[#f0c4bf] text-[#7a2420]') : 'text-transparent'}`} data-testid="game-msg" role="status" aria-live="polite">
            {msg?.text ?? '.'}
          </div>
        </Col>
        <Col phone={ctx.phone}>
          <div className="flex gap-2">
            <button className="btn btn-brass px-4 py-1 text-[16px] disabled:opacity-50" onClick={skip} disabled={!!reveal} data-testid="speed-skip">
              Skip ›
            </button>
            <button
              className="btn btn-dark px-3 py-1 text-[13px]"
              onClick={stopNow}
              data-testid="game-stop"
            >
              Stop
            </button>
          </div>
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
          <Rules
            rows={[
              [`${seconds} s`, `Play as many chords as you can. ${per} points each.`],
              ['✕', 'A wrong chord stops you for 2 seconds while the right one shows.'],
              ['🤯', `${level.top ?? 40} right = the top score.`],
            ]}
          />
          <StoppedLine stopped={stopped} />
          <div className="h text-[18px] text-brass" data-testid="game-best">
            {opts.highScore > 0 ? `Your high score: ${points(opts.highScore)}` : 'No high score yet'}
            {level.target ? ` · Target: ${points(level.target)}` : ''}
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

  const running = phase === 'run';
  const shown = running && reveal ? new Set(reveal) : undefined;
  return { stage, lit: shown, forceLabel: shown, running, begin, stop: stopNow };
}
