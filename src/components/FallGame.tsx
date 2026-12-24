import { useEffect, useRef, useState } from 'react';
import { Level, Prompt } from '../types';
import { KEY_COUNT, pc, pcOf, pretty } from '../utils/music';
import { chordName, chordPcs, diatonic, keyById, parseChord, spellChord, voicing } from '../utils/chords';
import { Groove } from '../audio/groove';
import { BarInfo, TimedHit, Timeline, beatMs } from '../utils/patternEngine';
import { HitResult, HitStatus, TimingJudge } from '../utils/timing';
import { pitchColor } from '../utils/colors';
import { points } from '../utils/grading';
import { ModeCtx } from './modeTypes';
import { Col, StageBox } from './StageRow';
import { useNoteListener } from './chordInput';
import { grooveLevel } from './PlayLevel';
import { CHORD_GUTTER, Waterfall } from './Waterfall';
import { GameOver, gameDrums, preloadGameKits, GameOverStage, HighLine, LEAD_S, LevelCard, NextGame, Rules, STREAK, Stopped, StoppedLine } from './GameLevel';

/**
 * Note Rush: Falling / Chord Rush: Falling (his request: a Guitar Hero style version of the games, for reps). Notes or
 * triads fall onto the line over the drums-only groove, with their names on the blocks. Every 4 bars it gets busier
 * (a note every bar, then every 2 beats, then every beat; triads stop at every 2 beats), then faster, with a bar of
 * clicks and a "Level N" card in between. A health meter: hits fill it, misses (and wrong notes) drain it; empty = game
 * over. Points per hit by timing (Perfect / Good / Early-Late), more at higher levels, times a streak multiplier (x2
 * after 8 in a row, up to x4), and doubled again on a Perfect streak (5 Perfects in a row, his request) until a hit
 * isn't Perfect. Scored like the other games: the best score goes in the code and the class leaderboard.
 */

/** Beats in each stretch at one speed. */
export const SEGMENT_BEATS = 16;
const COUNT_IN = 4;
/** Each speed: tempo, and beats between notes. Notes go 4 -> 2 -> 1 beats, then +8 BPM each speed.
 *  Chords (his round: 7th Rush went from whole notes straight to half notes, twice as fast at once, and was far too
 *  hard): the time between chords shrinks a little every stretch (x CHORD_STEP). Whole notes with the tempo going up,
 *  then half notes from a slower tempo (no jump in the time between chords), going up again. */
export const CHORD_STEP = 0.92;
/** The falling chord games' name column (px) at the left of the falling blocks and the piano: the chord names ride down
 *  it on their dashed lines instead of covering the low C (his idea). */
export { CHORD_GUTTER };
export function fallSpeed(s: number, chords: boolean): { bpm: number; every: number } {
  if (chords) {
    const gap = (240 / 72) * CHORD_STEP ** s; // seconds between chords: 4 beats at 72 BPM, then shorter
    const every = 240 / gap <= 120 ? 4 : 2;
    return { bpm: Math.round((every * 60) / gap), every };
  }
  const busy = [4, 2, 1];
  if (s < busy.length) return { bpm: 72, every: busy[s] };
  return { bpm: 72 + 8 * (s - busy.length + 1), every: busy[busy.length - 1] };
}
export const HEALTH_START = 60;
export const HEALTH_MAX = 100;
const GAIN: Record<HitStatus, number> = { perfect: 5, good: 4, off: 2, miss: -15 };
// Scaled (his call) so a falling game's score lands in the same range as Note Rush / Chord Rush (same emoji tiers).
const BASE: Record<HitStatus, number> = { perfect: 30, good: 24, off: 15, miss: 0 };
/** The streak multiplier: x1, then x2 after 8 in a row, x3 after 16, x4 after 24. */
export const multiplier = (streak: number) => Math.min(4, 1 + Math.floor(streak / 8));
/** Chords fall at most every 2 beats (notes every beat), so their games scored about a third as much: his Lesson 5
 *  Easy run at full effort made ~5,000. Chord hits count 3x, so that's 15,000 (🤯) like the other games. */
export const CHORD_SCALE = 3;
/** `perfects`: Perfects in a row, this hit included; from the 5th on, the points double. `scale`: CHORD_SCALE for chords. */
export const fallPoints = (status: HitStatus, speed: number, streak: number, perfects = 0, scale = 1) =>
  Math.round(BASE[status] * (1 + 0.25 * speed)) * multiplier(streak) * (status === 'perfect' && perfects >= STREAK ? 2 : 1) * scale;
/** Health after a hit (wrong notes count as a miss). */
export const nextHealth = (h: number, r: Pick<HitResult, 'status' | 'notesRight'>) => Math.max(0, Math.min(HEALTH_MAX, h + GAIN[r.notesRight ? r.status : 'miss']));

const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** One stretch of falling notes or triads: a note every `every` beats for SEGMENT_BEATS beats, on the keys in view,
 *  never the same one twice in a row. Each hit is its own "bar" so the chord-change line names every triad. */
export function buildSegment(prompts: Prompt[], every: number, tempo: number, viewStart: number, last?: string): Timeline & { last?: string } {
  const key = keyById('C');
  const degrees = diatonic(key);
  const hits: TimedHit[] = [];
  const bars: BarInfo[] = [];
  let prev = last;
  for (let beat = 0, i = 0; beat < SEGMENT_BEATS; beat += every, i++) {
    const pool = prompts.filter((p) => (p.chord ?? p.answer?.[0]) !== prev);
    const p = rand(pool.length ? pool : prompts);
    const c = p.chord ? parseChord(p.chord) : null;
    if (c) {
      // Root position, the root in the bottom octave on screen.
      const root = viewStart + ((c.root - pc(viewStart) + 12) % 12);
      const notes = voicing(c, 0, root);
      const d = degrees.find((x) => x.chord.root === c.root);
      hits.push({ beat, dur: every, notes, pcs: chordPcs(c), kind: 'chord', bar: i, chordPcs: chordPcs(c), names: spellChord(c) });
      // No numerals (his call): these chords aren't all in C, so C major numerals were wrong or confusing.
      bars.push({ bar: i, beat, symbol: chordName(c), numeral: '', color: d?.color ?? pitchColor(c.root) });
      prev = p.chord;
    } else {
      const want = pcOf(p.answer?.[0] ?? 'C') ?? 0;
      const keys = Array.from({ length: KEY_COUNT }, (_, k) => viewStart + k).filter((m) => pc(m) === want);
      const m = rand(keys);
      // The name asked for (Black Key Rush asks for D♭ as well as C♯).
      hits.push({ beat, dur: every, notes: [m], pcs: [want], kind: 'note', bar: i, chordPcs: [want], ...(p.text ? { name: pretty(p.text) } : {}) });
      bars.push({ bar: i, beat, symbol: p.answer?.[0] ?? '', numeral: '', color: pitchColor(m) });
      prev = p.answer?.[0];
    }
  }
  return { key, hits, bars, beats: SEGMENT_BEATS, tempo, noLabels: !prompts.some((p) => p.chord), last: prev };
}

type Phase = 'idle' | 'count' | 'run' | 'over';

export function useFallGame(ctx: ModeCtx, level: Level, opts: { highScore: number; onFinish: (g: GameOver) => void; next?: NextGame }) {
  const isFall = level.type === 'game' && level.game === 'fall';
  const chords = level.prompts.some((p) => p.chord);
  const [phase, setPhase] = useState<Phase>('idle');
  const [speed, setSpeed] = useState(0);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [startAt, setStartAt] = useState<number | null>(null);
  const [results, setResults] = useState<(HitResult | undefined)[]>([]);
  const [hud, setHud] = useState({ score: 0, health: HEALTH_START, streak: 0, perfects: 0 });
  const [pop, setPop] = useState<{ text: string; good: boolean; id: number } | null>(null);
  const [litNow, setLitNow] = useState<Set<number> | undefined>(undefined);
  const [over, setOver] = useState<(GameOver & { best: boolean }) | null>(null);
  const [stopped, setStopped] = useState<Stopped | null>(null);
  // The game's state lives in refs (the animation loop reads them); React state changes only when something shows.
  const g = useRef({ phase: 'idle' as Phase, speed: 0, startAt: 0, score: 0, health: HEALTH_START, streak: 0, perfects: 0, right: 0, last: '' as string | undefined, timeline: null as Timeline | null });
  const judge = useRef<TimingJudge | null>(null);
  /** The last stretch's judge, kept until its last notes are judged (a late press for the last note still counts). */
  const prevJudge = useRef<TimingJudge | null>(null);
  const raf = useRef(0);
  const popId = useRef(0);
  const litKey = useRef('');
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;
  const finishRef = useRef(opts.onFinish);
  finishRef.current = opts.onFinish;
  const highRef = useRef(opts.highScore);
  highRef.current = opts.highScore;

  const stop = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    if (Groove.isMade()) Groove.get().stop();
    judge.current = null;
    prevJudge.current = null;
    g.current.phase = 'idle';
    litKey.current = '';
    setLitNow(undefined);
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    stop();
    setPhase('idle');
    setOver(null);
    setStopped(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  const end = () => {
    const st = g.current;
    if (st.phase === 'over' || st.phase === 'idle') return;
    stop();
    st.phase = 'over';
    setPhase('over');
    const result = { score: st.score, level: st.speed + 1, right: st.right };
    setOver({ ...result, best: st.score > highRef.current });
    finishRef.current(result);
  };

  /** A hit judged: health, streak, points, and the word that pops up. */
  const onHit = (r: HitResult, own: TimingJudge) => {
    const st = g.current;
    if (st.phase !== 'run' && st.phase !== 'count') return;
    const ok = r.notesRight;
    st.health = nextHealth(st.health, r);
    if (ok) {
      st.perfects = r.status === 'perfect' ? st.perfects + 1 : 0;
      st.score += fallPoints(r.status, st.speed, st.streak, st.perfects, chords ? CHORD_SCALE : 1);
      st.streak += 1;
      st.right += 1;
    } else {
      st.streak = 0;
      st.perfects = 0;
    }
    setHud({ score: st.score, health: st.health, streak: st.streak, perfects: st.perfects });
    const when = r.status === 'perfect' ? 'Perfect!' : r.status === 'good' ? 'Good' : (r.dt ?? 0) < 0 ? 'Early' : 'Late';
    setPop({ text: ok ? when : r.dt === undefined ? 'Miss' : 'Wrong notes', good: ok, id: ++popId.current });
    if (own === judge.current) setResults([...own.results]);
    if (st.health <= 0) window.setTimeout(end, 0);
  };

  /** Start a stretch at speed `s`: the groove at its tempo with a bar of clicks, and the notes that will fall. */
  const startSegment = (s: number) => {
    const sp = fallSpeed(s, chords);
    const gr = Groove.get();
    const drums = gameDrums(level.id, s);
    gr.setLevel(grooveLevel(drums.id));
    const beat1 = gr.startGroove(drums, sp.bpm, [0], LEAD_S, -COUNT_IN);
    const tl = buildSegment(level.prompts, sp.every, sp.bpm, viewRef.current, g.current.last);
    g.current.last = tl.last;
    const bm = beatMs(sp.bpm);
    if (judge.current && judge.current.results.some((x) => !x)) prevJudge.current = judge.current;
    const j: TimingJudge = new TimingJudge(
      tl.hits.map((h) => ({ t: beat1 + h.beat * bm, pcs: h.pcs })),
      ctx.latency,
      (_i, r) => onHit(r, j),
      { getHeld: ctx.getHeld },
    );
    judge.current = j;
    // For browser tests: when each note should be played (no student data).
    (window as unknown as { __fall?: unknown }).__fall = tl.hits.map((h) => ({ t: beat1 + h.beat * bm, notes: h.notes }));
    Object.assign(g.current, { speed: s, startAt: beat1, phase: 'count' as Phase, timeline: tl });
    setSpeed(s);
    setTimeline(tl);
    setStartAt(beat1);
    setResults(tl.hits.map(() => undefined));
    setPhase('count');
  };

  const loop = () => {
    const st = g.current;
    if (st.phase !== 'count' && st.phase !== 'run') return;
    raf.current = requestAnimationFrame(loop);
    const now = performance.now();
    judge.current?.tick(now);
    const pj = prevJudge.current;
    if (pj) {
      pj.tick(now);
      if (pj.results.every((x) => x)) prevJudge.current = null;
    }
    if (st.phase !== 'count' && st.phase !== 'run') return; // the last miss ended the game
    const tl = st.timeline;
    if (!tl) return;
    const bm = beatMs(tl.tempo);
    if (st.phase === 'count' && now >= st.startAt) {
      st.phase = 'run';
      setPhase('run');
    }
    // The keys of the note falling onto the line light up (like the timed levels' falling blocks).
    const t = now - st.startAt;
    const h = tl.hits.find((x) => t >= x.beat * bm - 60 && t < (x.beat + x.dur * 0.9) * bm);
    const keyStr = h ? h.notes.join() : '';
    if (keyStr !== litKey.current) {
      litKey.current = keyStr;
      setLitNow(h ? new Set(h.notes) : undefined);
    }
    // The next stretch a moment before the bar line, so the old groove's downbeat doesn't sound (or get cut off).
    if (t >= SEGMENT_BEATS * bm - ctx.engine.outputDelayMs() - 50) startSegment(st.speed + 1);
  };

  /** Stop (the button or Space): back to the start screen, which says how far the game got (not counted). */
  const stopNow = () => {
    if (phase === 'count' || phase === 'run') setStopped({ level: speed + 1, score: g.current.score });
    stop();
    setPhase('idle');
  };
  const begin = () => {
    stop();
    setStopped(null);
    ctx.stopMetronome();
    void ctx.engine.unlock();
    preloadGameKits();
    Object.assign(g.current, { score: 0, health: HEALTH_START, streak: 0, perfects: 0, right: 0, last: undefined });
    setHud({ score: 0, health: HEALTH_START, streak: 0, perfects: 0 });
    setPop(null);
    setOver(null);
    startSegment(0);
    raf.current = requestAnimationFrame(loop);
  };

  useNoteListener(ctx.subscribe, (midi) => {
    if (!isFall) return;
    const st = g.current;
    if (st.phase !== 'count' && st.phase !== 'run') return;
    const now = performance.now();
    judge.current?.press(now, midi);
    prevJudge.current?.press(now, midi);
  });

  const running = phase === 'count' || phase === 'run';
  let stage;
  if (phase === 'over' && over) {
    stage = <GameOverStage phone={ctx.phone} level={level} over={over} highScore={opts.highScore} onAgain={begin} what={chords ? 'triads played' : 'notes played'} next={opts.next} engine={ctx.engine} />;
  } else if (running && timeline) {
    const mult = multiplier(hud.streak);
    stage = (
      <div className="relative h-full w-full" data-testid="fall-run">
        <div className="absolute inset-y-0 left-[2px] right-[2px]">
          {/* Drawn on the grading clock (latency taken off presses), like the timed levels. */}
          <Waterfall timeline={timeline} tempo={timeline.tempo} startAt={startAt === null ? null : startAt + ctx.latency} now={() => performance.now()} viewStart={ctx.viewStart} screen="blocks" results={results} gutter={chords ? CHORD_GUTTER : 0} />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-2 flex items-start justify-between gap-3 px-3">
          <div className="flex flex-col gap-1 rounded-lg bg-fall/85 px-3 py-1.5">
            <div className="flex items-center gap-3">
              <span className="h rounded-md bg-brassfill px-2 text-[15px] text-brasstext" data-testid="game-level">
                Level {speed + 1}
              </span>
              <span className="h text-[22px] leading-none text-panel" data-testid="game-points">
                {points(hud.score)}
              </span>
              {mult > 1 && (
                <span className="h text-[16px] text-[#cfe3b4]" data-testid="fall-mult">
                  ×{mult}
                </span>
              )}
            </div>
            {/* Health: hits fill it, misses drain it. Only changes when a note is judged. */}
            <div className="flex items-center gap-2">
              <span className="h text-[12px] uppercase tracking-wide text-line2">Health</span>
              <div className="h-2.5 w-36 overflow-hidden rounded-full bg-wal2" aria-label={`Health ${hud.health} of ${HEALTH_MAX}`} data-testid="fall-health">
                <div className={`h-full transition-[width] duration-200 ${hud.health <= 25 ? 'bg-[#e0796b]' : 'bg-brass'}`} style={{ width: `${(hud.health / HEALTH_MAX) * 100}%` }} />
              </div>
            </div>
            <span className="text-[12px] text-line2">{hud.streak > 1 ? `${hud.streak} in a row` : '\u00a0'}</span>
            <HighLine score={hud.score} high={opts.highScore} />
            {hud.perfects >= STREAK && (
              // His request: 5 Perfects in a row = a Perfect streak, double points while it lasts.
              <span key={hud.perfects === STREAK ? 'on' : 'still'} className="pop h self-start rounded-md bg-[#cfe3b4] px-2 text-[14px] text-good" data-testid="fall-perfect-streak">
                Perfect streak! {hud.perfects} · ×2
              </span>
            )}
          </div>
          {pop && (
            <span key={pop.id} className={`pop h mt-1 rounded-lg px-3 py-1 text-[20px] ${pop.good ? 'bg-[#cfe3b4] text-good' : 'bg-[#f0c4bf] text-[#7a2420]'}`} data-testid="fall-pop">
              {pop.text}
            </span>
          )}
          <button
            className="btn btn-dark pointer-events-auto px-3 py-1 text-[13px]"
            onClick={stopNow}
            data-testid="game-stop"
          >
            Stop
          </button>
        </div>
        {phase === 'count' && (
          <div className="pointer-events-none absolute inset-x-0 top-[22%] flex justify-center" data-testid="game-get-ready">
            <LevelCard level={speed + 1} sub={speed === 0 ? 'Get ready…' : fallSpeed(speed, chords).every < fallSpeed(speed - 1, chords).every ? 'Busier!' : 'Faster!'} />
          </div>
        )}
      </div>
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
              ['Health', 'Hits fill your health bar. Misses drain it.'],
              ['Levels', 'Every level gets busier, then faster.'],
              ['×2', '8 in a row = double points, up to ×4.'],
              ['×2 again', `${STREAK} Perfects in a row = a Perfect streak.`],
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

  return { stage, lit: running ? litNow : undefined, forceLabel: undefined as Set<number> | undefined, running, begin, stop: stopNow };
}
