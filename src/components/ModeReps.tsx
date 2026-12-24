import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Level, ScreenHelp } from '../types';
import {
  CLEAN_PCT,
  DEFAULT_DRILL,
  Drill,
  GOALS,
  KEY_SETS,
  REPS_GROOVES,
  REPS_PROGS,
  RHYTHMS,
  RepsRhythm,
  RepsLog,
  Step,
  dayTotals,
  drillKey,
  drillName,
  drillPattern,
  fmtSecs,
  goalById,
  keysIn,
  lastSchoolDays,
  schoolDay,
  schoolDayTotals,
  schoolStreak,
  tierOf,
  nudge,
  tierLabels,
  TIER_BOX,
  loadLog,
  logSet,
  loopBars,
  loopScores,
  nextSteps,
  today,
} from '../utils/reps';
import { usePlayLevel } from './PlayLevel';
import { buildTimeline } from '../utils/patternEngine';
import { Labels, ModeCtx, ModeParts } from './modeTypes';
import { GROOVES } from '../audio/groove';
import { Col, StageBox } from './StageRow';
import type { NextStep } from '../utils/nextStep';

const TIER_NAME = ['', 'light green', 'green', 'dark green', 'gold'];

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
 * Reps (his request): the Practice Room's second half. Pick a routine (a chord loop or a scale; key, root position or
 * inversions, rhythm), a goal (3, 5 or 10 clean loops) and loop it in time with the falling blocks. Each loop is
 * graded; finished sets go into this browser's practice log, which the Grade Report code carries to the teacher.
 * A teacher's link can set the routine (the student can still go faster). A strong set suggests a next step up.
 */
export function useReps(ctx: ModeCtx, active: boolean): ModeParts {
  const set = ctx.assignment?.reps;
  const locked = !!set;
  const [drill, setDrill] = useState<Drill>(() =>
    set
      ? {
          ...DEFAULT_DRILL,
          ...set.drill,
          key: keysIn(set.drill.keySet ?? 'C')[0].id,
        }
      : DEFAULT_DRILL,
  );
  const [rotate, setRotate] = useState(true);
  /** The exercise's settings are open ("Change Exercise"). Closed to start: the card says what the exercise is. */
  const [editing, setEditing] = useState(false);
  const [log, setLog] = useState<RepsLog>(() => loadLog());
  const [last, setLast] = useState<SetDone | null>(null);
  // Note names start hidden (his call); students can still show them.
  const [labels, setLabels] = useState<Labels>('off');
  /** A groove to play over ('' = just the clicks). A teacher's link can start it on one; it never changes the grade. */
  const [groove, setGroove] = useState(set?.groove ?? '');
  /** The last set's result screen is showing (closed by "Next set" or any change). */
  const [showResult, setShowResult] = useState(false);
  /** The "Ready for more?" steps ticked on the result screen (labels). */
  const [picked, setPicked] = useState<string[]>([]);
  const [live, setLive] = useState<{ clean: number; loops: number }>({
    clean: 0,
    loops: 0,
  });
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
      ...(groove ? { groove } : {}),
    }),
    [drill, tempoNow, floor, goal.label, ctx.assignment?.screen, groove],
  );

  const results = useRef<(import('../utils/timing').HitResult | undefined)[]>([]);
  const doneLoops = useRef(0);
  const endedEarly = useRef(false);
  const loopTimeline = useMemo(() => buildTimeline({ ...drillPattern(drill, 80), bars: loopBars(drill) }, 80), [drill]);
  const grooveName = groove ? ` · ${GROOVES.find((g) => g.id === groove)?.name ?? groove} groove` : '';
  const loopSummary =
    (drill.kind === 'scale'
      ? `${loopTimeline.key.label} scale, up and down, looped`
      : `${loopTimeline.bars.map((b) => b.symbol).join(' – ')}, looped · until ${goal.label}`) + grooveName;
  const [screenNow, setScreenNow] = useState<ScreenHelp>('blocks');
  // Goal met: offer every step up (his call). A teacher's routine is the minimum: its step-ups are offered too; they
  // only ever make it harder.
  const steps = last?.goalMet ? nextSteps(drill, tempoNow, screenNow === 'names' ? 'names' : 'blocks') : [];
  const play = usePlayLevel(ctx, level, {
    minTempo: floor,
    summary: loopSummary,
    backingPick: false,
    onResult: (i, r, timeline) => {
      // Once the goal is met the run ends; the rest of it is marked missed, which doesn't count.
      if (endedEarly.current) return;
      results.current[i] = r;
      const scores = loopScores(drill, timeline, results.current);
      const clean = scores.filter((s) => s >= CLEAN_PCT).length;
      doneLoops.current = scores.length;
      setLive({ clean, loops: scores.length });
      const g = goal.goal;
      if (clean >= g.loops && !endedEarly.current) {
        endedEarly.current = true;
        window.setTimeout(() => play.finishNow(), 0);
      }
    },
    onFinish: (_raw, _s, settings, detail) => {
      const scores = loopScores(drill, detail.timeline, detail.results, endedEarly.current ? doneLoops.current : Infinity);
      const clean = scores.filter((s) => s >= CLEAN_PCT).length;
      const secs = Math.round((scores.length * loopBars(drill) * 4 * 60) / settings.tempo);
      const g = goal.goal;
      const goalMet = clean >= g.loops;
      // Strong: the clean loops came with at most one miss along the way.
      const strong = goalMet && scores.length <= g.loops + 1;
      if (scores.length)
        setLog(
          logSet({
            key: drillKey(drill),
            clean,
            loops: scores.length,
            secs,
            tempo: settings.tempo,
            best: Math.max(...scores),
          }),
        );
      setLast({
        name: drillName(drill),
        clean,
        loops: scores.length,
        secs,
        tempo: settings.tempo,
        goalMet,
        goalLabel: goal.label,
        strong,
      });
      setPicked([]);
      setShowResult(true);
      ctx.repsChanged();
      // More than one key: the next set moves on to the next key (his "additional keys").
      if (rotate && goalMet) {
        const ks = keysIn(drill.keySet);
        if (ks.length > 1)
          setDrill((d) => ({
            ...d,
            key: ks[(ks.findIndex((k) => k.id === d.key) + 1) % ks.length].id,
          }));
      }
    },
  });

  // A teacher's link arrives after the screen is made: take its drill.
  useEffect(() => {
    if (set) {
      setDrill({
        ...DEFAULT_DRILL,
        ...set.drill,
        key: keysIn(set.drill.keySet ?? 'C')[0].id,
      });
      if (set.groove) setGroove(set.groove);
    }
  }, [set]);
  // Track the tempo picked on the start screen (the run's length depends on it), and reset the live count per run.
  useEffect(() => setTempoNow(play.tempo), [play.tempo]);
  useEffect(() => setScreenNow(play.screen), [play.screen]);
  useEffect(() => {
    if (play.running) {
      setShowResult(false);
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
    setShowResult(false);
    setDrill((d) => {
      const n = { ...d, ...p };
      if (p.keySet && !keysIn(p.keySet).some((k) => k.id === n.key)) n.key = keysIn(p.keySet)[0].id;
      return n;
    });
  };
  /** "Next set": take every step ticked on the result screen at once, then back to the start screen. */
  const nextSet = () => {
    const take = steps.filter((s) => picked.includes(s.label));
    // "Faster" and "Much faster" both ticked: the faster one wins.
    const tempo = Math.max(0, ...take.map((s) => s.tempo ?? 0)) || undefined;
    if (tempo) play.setTempo(tempo);
    if (take.some((s) => s.screen)) play.setScreen('names');
    const d = Object.assign({}, ...take.map((s) => s.drill ?? {})) as Partial<Drill>;
    if (Object.keys(d).length) change(d);
    setShowResult(false);
    setPicked([]);
  };

  const days15 = lastSchoolDays(15);
  const boxNow = schoolDay(today());
  // A day is "done" (green) at the routine's goal: the teacher's routine, or the goal the student picked.
  const dayGoal = goal.goal.loops;
  const boxClean = schoolDayTotals(log, boxNow).clean;
  // The best other school day so far (for "beat your best day").
  const bestDay = Math.max(0, ...[...new Set(Object.keys(log).map(schoolDay))].filter((d) => d !== boxNow).map((d) => schoolDayTotals(log, d).clean));
  const t = dayTotals(log, [today()]);
  const run = schoolStreak(log);
  const sel = 'min-w-0 flex-1 rounded-md border border-line bg-panel px-2 py-1 text-[14px] text-wal3 disabled:opacity-60';
  const pick =
    <T,>(fn: (v: string) => T) =>
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      fn(e.target.value);
      e.currentTarget.blur(); // the typing keyboard goes back to the piano
    };
  const lab = 'h w-16 shrink-0 text-[11px] uppercase text-muted';
  const seg = (on: boolean) => `btn flex-1 px-1 py-1 text-[13px] ${on ? 'btn-brass' : ''}`;

  const grooveLabel = groove ? `${GROOVES.find((x) => x.id === groove)?.name ?? groove} groove` : 'Clicks';
  const left = (
    <div className="flex flex-col gap-2" data-testid="reps-panel">
      {/* The exercise on one card; its settings open with "Change Exercise" (his round after the design look-through:
          nine settings before Start was a lot). */}
      <div className="rounded-lg border border-line bg-panel px-2.5 py-2" data-testid="reps-card">
        <div className="h text-[12px] uppercase tracking-wide text-muted">{locked ? 'Set by your teacher' : 'Your exercise'}</div>
        <div className="h text-[17px] leading-tight text-wal3" data-testid="reps-card-name">
          {drillName(drill)}
        </div>
        {!editing && (
          // (While the settings are open they show these, so the card stays short and the panel fits.)
          <>
            <div className="text-[13px] leading-snug text-wal2">
              Goal: {goal.label} · {grooveLabel}
            </div>
            <div className="text-[13px] leading-snug text-wal1">A loop is clean at {CLEAN_PCT}% or better.</div>
          </>
        )}
        <button
          className="btn mt-1.5 flex w-full flex-col items-center px-2 py-1 leading-tight"
          aria-expanded={editing}
          data-testid="reps-change"
          onClick={(e) => {
            setEditing((x) => !x);
            e.currentTarget.blur(); // the typing keyboard goes back to the piano
          }}
        >
          {editing ? (
            <span className="text-[14px]">Done changing</span>
          ) : (
            <>
              <span className="text-[14px]">Change Exercise</span>
              <span className="text-[12px] font-normal text-muted">make it easier or harder</span>
            </>
          )}
        </button>
      </div>
      {editing && (
      <>
      <div className="flex gap-1" role="radiogroup" aria-label="What to practise">
        {(['chords', 'scale'] as const).map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={drill.kind === k}
            disabled={locked}
            className={seg(drill.kind === k)}
            onClick={() => change({ kind: k })}
            data-testid={`reps-kind-${k}`}
          >
            {k === 'chords' ? 'Chord loop' : 'Scale'}
          </button>
        ))}
      </div>
      {drill.kind === 'chords' && (
        <>
          <label className="flex items-center gap-2">
            <span className={lab}>Loop</span>
            <select
              className={sel}
              value={drill.prog}
              disabled={locked}
              onChange={pick((v) => change({ prog: v }))}
              data-testid="reps-prog"
              aria-label="Chord loop"
            >
              {REPS_PROGS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-1" role="radiogroup" aria-label="Chord shapes">
            {(['root', 'close'] as const).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={drill.shape === s}
                disabled={locked}
                className={seg(drill.shape === s)}
                onClick={() => change({ shape: s })}
                data-testid={`reps-shape-${s}`}
              >
                {s === 'root' ? 'Root position' : 'Inversions'}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <span className={lab}>Rhythm</span>
            <select
              className={sel}
              value={drill.rhythm}
              disabled={locked}
              onChange={pick((v) => change({ rhythm: v as RepsRhythm }))}
              data-testid="reps-rhythm"
            >
              {RHYTHMS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name[0].toUpperCase() + r.name.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="flex items-center gap-2">
        <span className={lab}>Keys</span>
        <select
          className={sel}
          value={drill.keySet}
          disabled={locked}
          onChange={pick((v) => change({ keySet: v as Drill['keySet'] }))}
          data-testid="reps-keyset"
        >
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
            <span className={lab}>Now</span>
            <select className={sel} value={drill.key} onChange={pick((v) => change({ key: v }))} data-testid="reps-key">
              {keysIn(drill.keySet).map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[13px] text-wal1">
            <input
              type="checkbox"
              checked={rotate}
              onChange={(e) => {
                setRotate(e.target.checked);
                e.currentTarget.blur();
              }}
              data-testid="reps-rotate"
            />
            Next key after each finished set
          </label>
        </>
      )}
      <label className="flex items-center gap-2">
        <span className={lab}>Set goal</span>
        <select className={sel} value={drill.goal} disabled={locked} onChange={pick((v) => change({ goal: v }))} data-testid="reps-goal">
          {GOALS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        <span className={lab}>Backing</span>
        <select
          className={sel}
          value={groove}
          onChange={pick((v) => {
            if (play.running) play.stop();
            setGroove(v);
          })}
          data-testid="reps-groove"
        >
          <option value="">Clicks</option>
          {REPS_GROOVES.map((id) => (
            <option key={id} value={id}>
              {GROOVES.find((g) => g.id === id)?.name ?? id} groove
            </option>
          ))}
        </select>
      </label>
      {/* Tempo and what falls, here too (his round: before, only on the Stage). The Stage's controls stay in step. */}
      <div className="flex items-center gap-2" data-testid="reps-tempo">
        <span className={lab}>Tempo</span>
        <button className="btn px-2 py-0.5" disabled={play.running || play.tempo <= play.floorTempo} onClick={(e) => { play.tempoStep(-1); e.currentTarget.blur(); }} aria-label="Slower">
          −
        </button>
        <span className="h flex-1 text-center text-[15px] text-wal3" data-testid="reps-tempo-value">
          {play.tempo} BPM
        </span>
        <button className="btn px-2 py-0.5" disabled={play.running || play.tempo >= play.maxTempo} onClick={(e) => { play.tempoStep(1); e.currentTarget.blur(); }} aria-label="Faster">
          +
        </button>
      </div>
      {play.shownScreens.length > 1 && (
        <div className="flex gap-1" role="radiogroup" aria-label="What falls">
          {play.shownScreens.map((v) => (
            <button
              key={v}
              role="radio"
              aria-checked={play.screen === v}
              disabled={play.running || !play.allowedScreens.includes(v)}
              className={`${seg(play.screen === v)} leading-tight`}
              onClick={(e) => {
                play.setScreen(v);
                e.currentTarget.blur();
              }}
              data-testid={`reps-screen-${v}`}
            >
              {v === 'blocks' ? 'Falling Note Blocks' : 'Chord Names Only'}
            </button>
          ))}
        </div>
      )}

      </>
      )}

      {/* (Hidden while changing the exercise, so the panel still fits a Chromebook screen.) */}
      {!editing && (
      <div className="mt-1 rounded-lg border border-line bg-panel p-2" data-testid="reps-log">
        <div className="flex items-baseline justify-between">
          <span className="h text-[13px] uppercase tracking-wide text-muted">Today</span>
          {run > 0 && (
            <span className="h text-[13px] text-good" data-testid="reps-streak">
              {run} school day{run === 1 ? '' : 's'} in a row
            </span>
          )}
        </div>
        <div className="text-[14px] text-wal2" data-testid="reps-today">
          {t.sets ? `${t.sets} set${t.sets === 1 ? '' : 's'} · ${t.clean} clean loop${t.clean === 1 ? '' : 's'} · ${fmtSecs(t.secs)}` : 'No sets yet today.'}
        </div>
        {/* Three school weeks, Monday to Friday (weekend practice is added to Friday). Each box: that day's clean loops. */}
        <div className="mt-1 grid grid-cols-5 gap-[3px]" data-testid="reps-days">
          {['M', 'T', 'W', 'T', 'F'].map((d, i) => (
            <span key={i} className="h text-center text-[12px] leading-none text-muted">
              {d}
            </span>
          ))}
          {days15.map((d) => {
            const c = schoolDayTotals(log, d).clean;
            const tier = tierOf(c, dayGoal);
            return (
              <span
                key={d === boxNow ? `${d}-${tier}` : d}
                title={`${d}: ${c} clean loop${c === 1 ? '' : 's'}`}
                data-testid="reps-day"
                className={`h grid h-[20px] place-items-center rounded-[4px] text-[12px] leading-none ${TIER_BOX[tier]} ${d === boxNow ? `ring-2 ring-wal3 ${tier ? 'pop' : ''}` : ''}`}
              >
                {c || ''}
              </span>
            );
          })}
        </div>
        <div className="h mt-1 text-[13px] leading-snug text-wal3" data-testid="reps-nudge">
          {nudge(boxClean, run, bestDay, dayGoal)}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-tight text-muted" title="Clean loops in a day">
          {tierLabels(dayGoal).map((label, i) => (
            <span key={i} className="flex items-center gap-0.5">
              <span className={`inline-block h-2.5 w-2.5 rounded-[2px] ${TIER_BOX[i + 1]}`} />
              {label}
            </span>
          ))}
        </div>
      </div>
      )}
    </div>
  );

  const g = goal.goal;
  // With an assignment: once a set meets the goal, point on to the next unfinished part (or turning in the code).
  const afterRaw = last?.goalMet ? ctx.next({ reps: true }) : null;
  // "Done for today" already goes to the code, so only other unfinished parts get their own button.
  const afterReps = afterRaw && afterRaw.mode !== 'report' && !(afterRaw.mode === 'sandbox' && afterRaw.reps) ? afterRaw : null;
  const stage = (
    <div className="relative h-full w-full" data-testid="reps-stage">
      {play.stage}
      {last && showResult && !play.running && (
        <SetResult
          phone={ctx.phone}
          last={last}
          steps={steps}
          picked={picked}
          toggle={(l) => setPicked((p) => (p.includes(l) ? p.filter((x) => x !== l) : [...p, l]))}
          next={nextSet}
          after={afterReps}
          go={(s) => {
            setShowResult(false);
            ctx.goNext(s);
          }}
          done={() => {
            setShowResult(false);
            ctx.goTo('report');
          }}
        />
      )}
      {play.running && (
        <div className="pointer-events-none absolute left-3 top-2 z-10 rounded-md bg-fall/85 px-3 py-1 text-[15px] text-panel" data-testid="reps-live">
          Clean loops <span className="h text-[20px] text-brass">{live.clean}</span> / {g.loops}
        </div>
      )}
    </div>
  );

  return {
    left,
    stage,
    labels,
    labelControl: {
      value: labels,
      allowed: ['all', 'c', 'off'],
      set: setLabels,
      title: 'View:',
    },
    lit: play.lit,
    gutter: play.gutter || undefined,
    detector: false,
    strip: false,
    navLabel: 'Reps',
  };
}

/** The last set's result, on its own screen: what happened, then "Ready for more?" steps to tick (any number), then Next set. */
const SetResult: React.FC<{
  phone?: boolean;
  last: SetDone;
  steps: Step[];
  picked: string[];
  toggle: (label: string) => void;
  next: () => void;
  /** An assignment's next part, once this set met the goal. */
  after: NextStep | null;
  go: (s: NextStep) => void;
  /** "Done for today": to the Grade Report for the code. */
  done: () => void;
}> = ({ phone, last, steps, picked, toggle, next, after, go, done }) => (
  <div className="absolute inset-0 z-20 bg-fall" data-testid="reps-result-screen">
    <StageBox phone={phone} className={phone ? '' : 'gap-4 px-6'}>
      <Col phone={phone} className="max-w-[34%]">
        <div className="flex flex-col items-center gap-1">
          <div className="h text-[13px] uppercase tracking-wider text-brass">Set done</div>
          <div className="h text-[30px] leading-tight text-panel" data-testid="reps-result">
            {last.goalMet ? '✓ ' : ''}
            {last.clean} of {last.loops} loop{last.loops === 1 ? '' : 's'} clean at {last.tempo} BPM
          </div>
          <div className="text-[16px] text-line2">
            {last.goalMet ? `Goal met: ${last.goalLabel}` : `Goal: ${last.goalLabel}. Keep going!`} · {fmtSecs(last.secs)} of playing
          </div>
        </div>
      </Col>
      {steps.length > 0 && (
        <Col phone={phone}>
          <div className="flex flex-col items-center gap-2.5" data-testid="reps-next">
            <div className="h text-[13px] uppercase tracking-wider text-brass">Make it harder? Pick any</div>
            <div className={`grid gap-2 ${phone ? 'grid-cols-2 !gap-1.5' : steps.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {steps.map((s) => {
                const on = picked.includes(s.label);
                return (
                  <button
                    key={s.label}
                    role="checkbox"
                    aria-checked={on}
                    className={`btn flex items-center gap-2 text-left ${phone ? 'px-2 py-1 text-[13px] leading-tight' : 'px-3 py-1.5 text-[14px]'} ${on ? 'btn-brass' : 'btn-dark'}`}
                    onClick={() => toggle(s.label)}
                    data-testid="reps-step"
                  >
                    <span
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded-sm border text-[11px] leading-none ${on ? 'border-wal3' : 'border-line2'}`}
                    >
                      {on ? '✓' : ''}
                    </span>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Col>
      )}
      <Col phone={phone}>
        <div className={`flex items-center gap-2 ${phone ? 'flex-col' : ''}`}>
          <button className="btn btn-brass px-5 py-2 text-[16px]" onClick={next} data-testid="reps-next-set">
            {picked.length ? `Next level: ${picked.length} change${picked.length === 1 ? '' : 's'} ›` : last.goalMet ? 'Same again' : 'Next set'}
          </button>
          {after && (
            <button className="btn btn-dark px-4 py-2 text-[15px]" onClick={() => go(after)} data-testid="reps-next-step">
              Next: {after.label} ›
            </button>
          )}
          {last.goalMet && (
            <button className="btn btn-dark px-4 py-2 text-[15px]" onClick={done} data-testid="reps-done-today">
              Done for today: get my code ›
            </button>
          )}
        </div>
      </Col>
    </StageBox>
  </div>
);
