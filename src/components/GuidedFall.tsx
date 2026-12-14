import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GuideChord } from '../types';
import { INVERSION_NAMES, chordName, chordPcs, detectChord, diatonic, keyById, matchesChord, parseChord, pcName } from '../utils/chords';
import { parseNote } from '../utils/music';
import { Timeline, beatMs } from '../utils/patternEngine';
import { HitResult } from '../utils/timing';
import { ModeCtx } from './modeTypes';
import { Waterfall } from './Waterfall';
import { MiniKeys } from './MiniKeys';

/** Slow and steady: nothing is timed, the blocks just need time to be read. */
const TEMPO = 80;
const BEATS_EACH = 4;

/**
 * Guided falling chords (his idea, Lesson 6 Inversions): the falling blocks stop just above the line before each chord.
 * A tip says what changes and why ("move the bottom note to the top"), the Now / Next shapes show it, and the fall goes
 * on once the student plays it. Not timed and not graded: it teaches. Wrong notes keep it waiting with a hint.
 * Chords come in from Learn's one chord watcher through `handler` (listeners are made once per screen).
 */
export const GuidedFall: React.FC<{
  ctx: ModeCtx;
  guide: GuideChord[];
  keyId?: string;
  handler: React.MutableRefObject<((held: number[]) => void) | null>;
  onLit: (s: Set<number> | null) => void;
  /** The piano keys of the chord the student is asked for (Root / 3rd / 5th words go on them), or null. */
  onShape: (notes: number[] | null) => void;
  onPass: () => void;
}> = ({ ctx, guide, keyId, handler, onLit, onShape, onPass }) => {
  const key = keyById(keyId ?? 'C');
  const chords = useMemo(
    () =>
      guide.map((g) => {
        const ch = parseChord(g.chord)!;
        const notes = g.notes.split('+').map(parseNote).filter((n): n is number => n !== null);
        const bottom = pcName(Math.min(...notes), key.flats);
        const d = diatonic(key).find((x) => x.chord.root === ch.root && x.chord.quality === ch.quality);
        return { ...g, ch, notes, bottom, name: chordName(ch), color: d?.color ?? '#d9a441', numeral: d?.numeral ?? '' };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guide, keyId],
  );
  const timeline: Timeline = useMemo(
    () => ({
      key,
      tempo: TEMPO,
      beats: chords.length * BEATS_EACH,
      hits: chords.map((c, k) => ({ beat: k * BEATS_EACH, dur: BEATS_EACH, notes: c.notes, pcs: chordPcs(c.ch), kind: 'chord' as const, bar: k, chordPcs: chordPcs(c.ch) })),
      bars: chords.map((c, k) => ({ bar: k, beat: k * BEATS_EACH, symbol: `${c.name}, ${c.bottom} on the bottom`, numeral: c.numeral, color: c.color })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chords],
  );
  const bm = beatMs(TEMPO);

  const [phase, setPhase] = useState<'idle' | 'fall' | 'wait' | 'done'>('idle');
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<(HitResult | undefined)[]>([]);
  const [msg, setMsg] = useState<{ kind: 'good' | 'hint'; text: string } | null>(null);

  // The fall's own clock (ms from the first chord): it runs to the next chord, then stands still until it is played.
  const clock = useRef({ t: 0, perf: 0, stopAt: 0, running: false });
  const timer = useRef<number | undefined>(undefined);
  const now = () => {
    const c = clock.current;
    return c.running ? Math.min(c.stopAt, c.t + performance.now() - c.perf) : c.t;
  };
  const runTo = (target: number, then: () => void) => {
    const from = now();
    clock.current = { t: from, perf: performance.now(), stopAt: target, running: true };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      clock.current = { t: target, perf: performance.now(), stopAt: target, running: false };
      then();
    }, Math.max(0, target - from));
  };
  const wait = (k: number) => {
    setIdx(k);
    setPhase('wait');
    setMsg(null);
  };
  const start = () => {
    clock.current = { t: -3 * bm, perf: performance.now(), stopAt: -3 * bm, running: false };
    setResults([]);
    setIdx(0);
    setMsg(null);
    setPhase('fall');
    runTo(0, () => wait(0));
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    clock.current.running = false;
    setPhase('idle');
    setMsg(null);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const want = chords[idx];
  useEffect(() => {
    onShape(phase === 'wait' && want ? want.notes : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, idx]);
  useEffect(() => () => onShape(null), [onShape]);

  const live = useRef({ phase, idx });
  live.current = { phase, idx };
  handler.current = (held) => {
    const { phase: ph, idx: k } = live.current;
    const c = chords[k];
    if (ph !== 'wait' || !c) return;
    if (matchesChord(held, c.ch, c.inv)) {
      setResults((r) => {
        const n = [...r];
        n[k] = { status: 'perfect', notesRight: true };
        return n;
      });
      setPhase('fall');
      if (k === chords.length - 1) {
        setMsg({ kind: 'good', text: 'Yes! All of them. Nice work.' });
        onPass();
        runTo((k + 0.6) * BEATS_EACH * bm, () => setPhase('done'));
      } else {
        setMsg({ kind: 'good', text: `Yes! ${c.name}, ${c.bottom} on the bottom.` });
        runTo((k + 1) * BEATS_EACH * bm, () => wait(k + 1));
      }
      return;
    }
    const keys = c.notes.map((n) => pcName(n, key.flats)).join(', ');
    if (matchesChord(held, c.ch)) setMsg({ kind: 'hint', text: `Right chord, but ${c.bottom} goes on the bottom. Play ${keys}, low to high.` });
    else {
      const got = detectChord(held);
      setMsg({ kind: 'hint', text: `${got ? `That is ${got.longName}. ` : ''}Look at the blocks: play ${keys}. Let go and try again.` });
    }
  };

  const hear = async (notes: number[]) => {
    await ctx.engine.unlock();
    notes.forEach((n) => ctx.engine.noteOn(n, 0.75));
    onLit(new Set(notes));
    window.setTimeout(() => {
      notes.forEach((n) => ctx.engine.noteOff(n));
      onLit(null);
    }, 900);
  };

  const stageEl = typeof document !== 'undefined' ? document.querySelector('[data-testid=stage]') : null;
  const showFall = phase === 'fall' || phase === 'wait';
  const prev = chords[idx - 1];
  const small = !!ctx.phone;

  return (
    <div className="flex flex-col items-start gap-2">
      <button className="btn btn-brass text-[16px]" onClick={start} disabled={showFall} data-testid="guide-start">
        {phase === 'done' ? '↻ Go again' : '▶ Start'}
      </button>
      {phase === 'done' && msg && <div className="rounded-lg bg-[#cfe3b4] px-3 py-1 text-[16px] text-good">{msg.text}</div>}
      {showFall &&
        stageEl &&
        createPortal(
          <div className="absolute inset-0 z-30 bg-fall" data-testid="guide-fall">
            <div className="absolute inset-y-0 left-[2px] right-[2px]">
              <Waterfall timeline={timeline} tempo={TEMPO} startAt={0} now={now} viewStart={ctx.viewStart} screen="blocks" results={results} />
            </div>
            {/* The tip: what to play next and why, with the shape you have and the shape that's coming. */}
            <div className={`absolute left-3 top-2 z-10 flex flex-col gap-1.5 rounded-lg bg-fall/90 px-3 py-2 ${small ? 'max-w-[58%]' : 'max-w-[46%]'}`} data-testid="guide-card">
              <div className="h text-[12px] uppercase tracking-wider text-brass">
                {idx + 1} of {chords.length}
                {phase === 'wait' ? ' · play it when you are ready' : ''}
              </div>
              {want && (
                <div className={`h leading-tight text-panel ${small ? 'text-[18px]' : 'text-[24px]'}`} data-testid="guide-next">
                  {want.name}, {INVERSION_NAMES[want.inv].toLowerCase()} ({want.bottom} on the bottom)
                </div>
              )}
              {want && <p className={`leading-snug text-line ${small ? 'text-[14px]' : 'text-[17px]'}`} data-testid="guide-tip">{want.tip}</p>}
              {!small && want && (
                <div className="flex gap-3">
                  {prev && <MiniKeys start={ctx.viewStart} keys={prev.notes} color={prev.color} faint label={`Now: ${prev.name} (${prev.bottom} bottom)`} />}
                  <MiniKeys start={ctx.viewStart} keys={want.notes} color={want.color} label={`Next: ${want.name} (${want.bottom} bottom)`} testid="guide-shape" />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {want && (
                  <button className="btn btn-dark px-2 py-0.5 text-[13px]" onClick={() => void hear(want.notes)} data-testid="guide-hear">
                    ▶ Hear it
                  </button>
                )}
                {msg && <span className={`rounded-md px-2 py-0.5 ${small ? 'text-[13px]' : 'text-[15px]'} ${msg.kind === 'good' ? 'bg-[#cfe3b4] text-good' : 'bg-tint2 text-wal1'}`} data-testid="guide-msg">{msg.text}</span>}
              </div>
            </div>
            <div className="absolute right-3 top-2 z-10">
              <button className="btn btn-dark px-3 py-1 text-[13px]" onClick={stop} data-testid="guide-stop">
                Stop
              </button>
            </div>
          </div>,
          stageEl,
        )}
    </div>
  );
};
