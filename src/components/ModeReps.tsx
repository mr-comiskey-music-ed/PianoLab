import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Level, ScreenHelp } from '../types';
import {
  CLEAN_PCT,
  DEFAULT_DRILL,
  Drill,
  GOALS,
  KEY_SETS,
  REPS_PROGS,
  RepsLog,
  Step,
  dayTotals,
  drillKey,
  drillName,
  drillPattern,
  fmtSecs,
  goalById,
  keysIn,
  lastDays,
  loadLog,
  logSet,
  loopBars,
  loopScores,
  nextSteps,
  streak,
  today,
} from '../utils/reps';
import { usePlayLevel } from './PlayLevel';
import { buildTimeline } from '../utils/patternEngine';
import { Labels, ModeCtx, ModeParts } from './modeTypes';

/** The slowest tempo a drill starts at (a teacher's link can raise it). */
const FLOOR_BPM = 60;

/** What the last set came to, shown on the start screen. */
interface SetDone {
  name: string;
  clean: number;
  loops: number;
  secs: number;
  tempo: number;
  goalMet: boolean;
  goalLabel: string;
  strong: boolean;
}

/**
 * Reps (his request): the Practice Room's second half. Pick a drill (a chord loop or a scale; key, root position or
 * inversions, rhythm), a goal (5 clean loops, 45 seconds...) and loop it in time with the falling blocks. Each loop is
 * graded; finished sets go into this browser's practice log, which the Grade Report code carries to the teacher.
 * A teacher's link can set the drill (the student can still go faster). A strong set suggests a next step up.
 */
export function useReps(ctx: ModeCtx, active: boolean): ModeParts {
  const set = ctx.assignment?.reps;
  const locked = !!set;
  const [drill, setDrill] = useState<Drill>(() => (set ? { ...DEFAULT_DRILL, ...set.drill, key: keysIn(set.drill.keySet ?? 'C')[0].id } : DEFAULT_DRILL));
  const [rotate, setRotate] = useState(true);
  const [log, setLog] = useState<RepsLog>(() => loadLog());
  const [last, setLast] = useState<SetDone | null>(null);
  const [labels, setLabels] = useState<Labels>('all');
  const [live, setLive] = useState<{ clean: number; loops: number }>({ clean: 0, loops: 0 });
  const floor = Math.max(FLOOR_BPM, set?.tempo ?? 0, ctx.minTempo ?? 0);
  const [tempoNow, setTempoNow] = useState(floor);
  const goal = goalById(drill.goal);

  // The drill as a timed level. Its tempo is the floor; the run's length follows the tempo picked on the start screen.
  const level: Level = useMemo(
    () => ({
      // One id for every drill: changing the drill keeps the tempo the student picked.
      id: 'reps',
      title: `Reps · ${goal.label}`,
      blurb: drillName(drill),
      type: 'play',
      octave: 'any',
      prompts: [],
      pass: CLEAN_PCT,
      labels: 'all',
      ...(ctx.assignment?.screen === 'names' && drill.kind === 'chords' ? { screen: 'names' as ScreenHelp } : {}),
      pattern: { ...drillPattern(drill, tempoNow), tempo: floor },
    }),
    [drill, tempoNow, floor, goal.label, ctx.assignment?.screen],
  );

  const results = useRef<(import('../utils/timing').HitResult | undefined)[]>([]);
  const doneLoops = useRef(0);
  const endedEarly = useRef(false);
  const loopTimeline = useMemo(() => buildTimeline({ ...drillPattern(drill, 80), bars: loopBars(drill) }, 80), [drill]);
  const loopSummary =
    drill.kind === 'scale'
      ? `${loopTimeline.key.label} scale, up and down, looped`
      : `${loopTimeline.bars.map((b) => b.symbol).join(' – ')}, looped · ${'loops' in goal.goal ? `until ${goal.label}` : `for about ${goal.label}`}`;
  // A strong set: suggest a step up (a link's drill can only go faster or drop the blocks).
  const [screenNow, setScreenNow] = useState<ScreenHelp>('blocks');
  const steps = last?.strong ? nextSteps(drill, tempoNow, screenNow === 'names' ? 'names' : 'blocks').filter((s) => !locked || !s.drill) : [];
  const takeRef = useRef<(s: Step) => void>(() => {});
  const take = (s: Step) => takeRef.current(s);
  const play = usePlayLevel(ctx, level, {
    minTempo: floor,
    blurb: last ? <SetSummary last={last} steps={steps} take={take} /> : undefined,
    summary: loopSummary,
    onResult: (i, r, timeline) => {
      // Once the goal is met the run ends; the rest of it is marked missed, which doesn't count.
      if (endedEarly.current) return;
      results.current[i] = r;
      const scores = loopScores(drill, timeline, results.current);
      const clean = scores.filter((s) => s >= CLEAN_PCT).length;
      doneLoops.current = scores.length;
      setLive({ clean, loops: scores.length });
      const g = goal.goal;
      if ('loops' in g && clean >= g.loops && !endedEarly.current) {
        endedEarly.current = true;
        window.setTimeout(() => play.finishNow(), 0);
      }
    },
    onFinish: (_raw, _s, settings, detail) => {
      const scores = loopScores(drill, detail.timeline, detail.results, endedEarly.current ? doneLoops.current : Infinity);
      const clean = scores.filter((s) => s >= CLEAN_PCT).length;
      const secs = Math.round((scores.length * loopBars(drill) * 4 * 60) / settings.tempo);
      const g = goal.goal;
      const goalMet = 'loops' in g ? clean >= g.loops : scores.length > 0 && secs >= g.secs * 0.9;
      // Strong: every loop clean (a time goal), or the clean loops came with at most one miss along the way.
      const strong = goalMet && ('loops' in g ? scores.length <= g.loops + 1 : clean === scores.length);
      if (scores.length) setLog(logSet({ key: drillKey(drill), clean, loops: scores.length, secs, tempo: settings.tempo, best: Math.max(...scores) }));
      setLast({ name: drillName(drill), clean, loops: scores.length, secs, tempo: settings.tempo, goalMet, goalLabel: goal.label, strong });
      // More than one key: the next set moves on to the next key (his "additional keys").
      if (rotate && goalMet) {
        const ks = keysIn(drill.keySet);
        if (ks.length > 1) setDrill((d) => ({ ...d, key: ks[(ks.findIndex((k) => k.id === d.key) + 1) % ks.length].id }));
      }
    },
  });

  // A teacher's link arrives after the screen is made: take its drill.
  useEffect(() => {
    if (set) setDrill({ ...DEFAULT_DRILL, ...set.drill, key: keysIn(set.drill.keySet ?? 'C')[0].id });
  }, [set]);
  // Track the tempo picked on the start screen (the run's length depends on it), and reset the live count per run.
  useEffect(() => setTempoNow(play.tempo), [play.tempo]);
  useEffect(() => setScreenNow(play.screen), [play.screen]);
  useEffect(() => {
    if (play.running) {
      results.current = [];
      doneLoops.current = 0;
      endedEarly.current = false;
      setLive({ clean: 0, loops: 0 });
    }
  }, [play.running]);
  useEffect(() => {
    if (!active) play.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // Another day may have started (or another tab logged a set): read the log again when the screen opens.
  useEffect(() => {
    if (active) setLog(loadLog());
  }, [active]);

  const change = (p: Partial<Drill>) => {
    if (play.running) play.stop();
    setLast(null);
    setDrill((d) => {
      const n = { ...d, ...p };
      if (p.keySet && !keysIn(p.keySet).some((k) => k.id === n.key)) n.key = keysIn(p.keySet)[0].id;
      return n;
    });
  };
  takeRef.current = (s: Step) => {
    if (s.tempo) play.setTempo(s.tempo);
    if (s.screen) play.setScreen(s.screen);
    if (s.drill) change(s.drill);
    setLast(null);
  };

  const days14 = lastDays(14);
  const t = dayTotals(log, [today()]);
  const run = streak(log);
  const sel = 'min-w-0 flex-1 rounded-md border border-line bg-panel px-2 py-1 text-[14px] text-wal3 disabled:opacity-60';
  const pick =
    <T,>(fn: (v: string) => T) =>
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      fn(e.target.value);
      e.currentTarget.blur(); // the typing keyboard goes back to the piano
    };
  const seg = (on: boolean) => `btn flex-1 px-1 py-1 text-[13px] ${on ? 'btn-brass' : ''}`;

  const left = (
    <div className="flex flex-col gap-2" data-testid="reps-panel">
      <p className="text-[14px] leading-snug text-wal1">Loop one thing in time until it's easy. A loop counts as clean at {CLEAN_PCT}% or better.</p>
      {locked && (
        <div className="rounded-md border border-brass2 bg-[#fbeecb] px-2 py-1 text-[13px] text-wal3" data-testid="reps-locked">
          Set by your teacher: {drillName(drill)} · {goal.label}
        </div>
      )}
      <div className="flex gap-1" role="radiogroup" aria-label="What to drill">
        {(['chords', 'scale'] as const).map((k) => (
          <button key={k} role="radio" aria-checked={drill.kind === k} disabled={locked} className={seg(drill.kind === k)} onClick={() => change({ kind: k })} data-testid={`reps-kind-${k}`}>
            {k === 'chords' ? 'Chord loop' : 'Scale'}
          </button>
        ))}
      </div>
      {drill.kind === 'chords' && (
        <>
          <select className={sel} value={drill.prog} disabled={locked} onChange={pick((v) => change({ prog: v }))} data-testid="reps-prog" aria-label="Chord loop">
            {REPS_PROGS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <div className="flex gap-1" role="radiogroup" aria-label="Chord shapes">
            {(['root', 'close'] as const).map((s) => (
              <button key={s} role="radio" aria-checked={drill.shape === s} disabled={locked} className={seg(drill.shape === s)} onClick={() => change({ shape: s })} data-testid={`reps-shape-${s}`}>
                {s === 'root' ? 'Root position' : 'Inversions'}
              </button>
            ))}
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label="Rhythm">
            {(['whole', 'half', 'quarter'] as const).map((r) => (
              <button key={r} role="radio" aria-checked={drill.rhythm === r} disabled={locked} className={seg(drill.rhythm === r)} onClick={() => change({ rhythm: r })} data-testid={`reps-rhythm-${r}`}>
                {r === 'whole' ? 'Whole' : r === 'half' ? 'Half' : 'Quarter'}
              </button>
            ))}
          </div>
        </>
      )}
      <label className="flex items-center gap-2">
        <span className="h w-12 text-[11px] uppercase text-muted">Keys</span>
        <select className={sel} value={drill.keySet} disabled={locked} onChange={pick((v) => change({ keySet: v as Drill['keySet'] }))} data-testid="reps-keyset">
          {KEY_SETS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {drill.keySet !== 'C' && (
        <>
          <label className="flex items-center gap-2">
            <span className="h w-12 text-[11px] uppercase text-muted">Now</span>
            <select className={sel} value={drill.key} onChange={pick((v) => change({ key: v }))} data-testid="reps-key">
              {keysIn(drill.keySet).map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[13px] text-wal1">
            <input type="checkbox" checked={rotate} onChange={(e) => { setRotate(e.target.checked); e.currentTarget.blur(); }} data-testid="reps-rotate" />
            Next key after each finished set
          </label>
        </>
      )}
      <label className="flex items-center gap-2">
        <span className="h w-12 text-[11px] uppercase text-muted">Goal</span>
        <select className={sel} value={drill.goal} disabled={locked} onChange={pick((v) => change({ goal: v }))} data-testid="reps-goal">
          {GOALS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-1 rounded-lg border border-line bg-panel p-2" data-testid="reps-log">
        <div className="flex items-baseline justify-between">
          <span className="h text-[13px] uppercase tracking-wide text-muted">Today</span>
          {run > 0 && <span className="h text-[13px] text-good" data-testid="reps-streak">{run} day{run === 1 ? '' : 's'} in a row</span>}
        </div>
        <div className="text-[14px] text-wal2" data-testid="reps-today">
          {t.sets ? `${t.sets} set${t.sets === 1 ? '' : 's'} · ${t.clean} clean loop${t.clean === 1 ? '' : 's'} · ${fmtSecs(t.secs)}` : 'No sets yet today.'}
        </div>
        <div className="mt-1.5 flex gap-[3px]" title="The last 14 days (today on the right)" data-testid="reps-days">
          {days14.map((d) => {
            const n = dayTotals(log, [d]).sets;
            return <span key={d} title={`${d}: ${n} set${n === 1 ? '' : 's'}`} className={`h-3 flex-1 rounded-sm ${n >= 3 ? 'bg-good' : n > 0 ? 'bg-[#a9c98a]' : 'bg-line'} ${d === today() ? 'ring-1 ring-wal2' : ''}`} />;
          })}
        </div>
        <div className="mt-0.5 text-[11px] text-muted">Last 14 days. Your code on the Grade Report carries this log to your teacher.</div>
      </div>
    </div>
  );

  const g = goal.goal;
  const stage = (
    <div className="relative h-full w-full" data-testid="reps-stage">
      {play.stage}
      {play.running && (
        <div className="pointer-events-none absolute left-3 top-2 z-10 rounded-md bg-[#1e1710]/85 px-3 py-1 text-[15px] text-panel" data-testid="reps-live">
          {'loops' in g ? (
            <>
              Clean loops <span className="h text-[20px] text-brass">{live.clean}</span> / {g.loops}
            </>
          ) : (
            <>
              Loop <span className="h text-[20px] text-brass">{Math.min(live.loops + 1, Math.max(1, Math.ceil(level.pattern!.bars / loopBars(drill))))}</span> of {Math.ceil(level.pattern!.bars / loopBars(drill))} · {live.clean} clean
            </>
          )}
        </div>
      )}
    </div>
  );

  return {
    left,
    stage,
    labels,
    labelControl: { value: labels, allowed: ['all', 'c', 'off'], set: setLabels, title: 'View:' },
    lit: play.lit,
    detector: false,
    strip: false,
    navLabel: 'Reps',
  };
}

const SetSummary: React.FC<{ last: SetDone; steps: Step[]; take: (s: Step) => void }> = ({ last, steps, take }) => (
  <span className="block" data-testid="reps-result">
    {last.goalMet ? '✓ ' : ''}
    {last.clean} of {last.loops} loop{last.loops === 1 ? '' : 's'} clean at {last.tempo} BPM
    <span className="mt-1 block text-[16px] text-line2">
      {last.goalMet ? `Goal met: ${last.goalLabel}.` : `Goal: ${last.goalLabel}. Keep going!`} {fmtSecs(last.secs)} of playing.
    </span>
    {steps.length > 0 && (
      <span className="mt-2 flex flex-wrap items-center justify-center gap-1.5" data-testid="reps-next">
        <span className="h text-[13px] uppercase tracking-wide text-brass">Ready for more?</span>
        {steps.slice(0, 4).map((s) => (
          <button key={s.label} className="btn btn-dark px-2 py-0.5 text-[13px]" onClick={() => take(s)} data-testid="reps-step">
            {s.label}
          </button>
        ))}
      </span>
    )}
  </span>
);
