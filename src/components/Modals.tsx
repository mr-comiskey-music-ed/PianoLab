import React, { useEffect, useRef, useState } from 'react';
import { AudioEngine } from '../audio/audioEngine';
import { EchoHelp, Lesson, LevelResult, ScreenHelp } from '../types';
import { Assignment, Choice, JamSetup, OpenTab, SongWhat, applyAssignment, assignmentLink, encodeAssignment } from '../utils/assignment';
import { GROOVES, TRACKS } from '../audio/groove';
import { keyById } from '../utils/chords';
import { JAM_KEYS, PROGRESSIONS, VIDEOS, presetNumerals } from './ModeJam';
import { youTubeId } from './YouTubeBox';
import { SOUNDS } from '../audio/audioEngine';
import { Labels } from './modeTypes';
import { encodeSubmission, decodeSubmission, DEFAULT_ASSIGNMENT } from '../utils/codec';
import { Submission } from '../types';
import { GOALS, KEY_SETS, REPS_GROOVES, REPS_PROGS, RHYTHMS, RepsRhythm, KeySet, RepsLog, TIER_BOX, dayTotals, drillFromKey, drillName, fmtSecs, lastSchoolDays, loadLog, schoolDayTotals, schoolStreak, tierOf, today } from '../utils/reps';
import { parseBatch, BatchResult, BatchEntry, ALL_LESSONS, ALL_SONGS, levelInfo, leaderboards } from '../utils/batch';
import { songList, taskLevels } from '../utils/songs';
import { floored, passed, bestByLevel, points, resultPassed } from '../utils/grading';
import { scoreEmoji } from '../audio/scoreTune';
import { saveLatency } from '../utils/autosave';
import { setSmooth, smoothOn } from '../audio/smooth';
import { STEADY_MS, tapSpread } from '../utils/timing';
import { cleanBacking, downloadMidi, formatLength, perfLength, perfLink, unpackPerf } from '../utils/performance';
import { backingEnd, playBacking } from '../audio/backing';

export const Shell: React.FC<{ title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }> = ({ title, onClose, wide, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label={title}>
    <div className={`card flex max-h-[92vh] w-full flex-col shadow-xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="h text-[20px] text-wal3">{title}</h2>
        <button className="btn" onClick={onClose} aria-label="Close">
          Close
        </button>
      </div>
      <div className="overflow-auto p-4">{children}</div>
    </div>
  </div>
);

// ---------------- Get my code (shown on the Grade Report tab) ----------------
export const CodePanel: React.FC<{ results: LevelResult[]; learned: string[]; assignment?: Assignment | null; /** The code was copied. */ onCopied?: () => void; /** Name on a code the teacher brought in on this computer (memory only, never saved). */ broughtIn?: string }> = ({ results: allResults, learned, assignment, onCopied, broughtIn }) => {
  // With an assignment, the code (and the list) has only the assigned levels, and carries the assignment's title.
  // Songs (Practice Room) the assignment's song task accepts come along too.
  const songOk = (id: string) => !!assignment?.song && taskLevels(ALL_SONGS, assignment.song).some((l) => l.id === id);
  const results = assignment ? allResults.filter((r) => assignment.levels.includes(r.levelId) || songOk(r.levelId)) : allResults;
  const songResults = ALL_SONGS.filter((l) => results.some((r) => r.levelId === l.id));
  const shownLessons = applyAssignment(ALL_LESSONS, assignment ?? null);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  // The name is typed fresh each time and is never saved by the app. It lives only inside the code.
  const [name, setName] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!name.trim()) return setCode('');
    setCopied(false);
    // The Reps practice log rides along (days and drills, no name), so the batch grader can show the practice calendar.
    void encodeSubmission({ name, assignment: assignment?.title ?? DEFAULT_ASSIGNMENT, timestamp: Date.now(), learnDone: learned.includes('lesson-1'), learned, results, reps: loadLog(),
      // Work brought in from another name's code: the teacher sees it flagged in batch grading.
      broughtInFrom: broughtIn && broughtIn.trim().toLowerCase() !== name.trim().toLowerCase() ? broughtIn.trim() : undefined }).then(setCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allResults, learned, name, assignment, broughtIn]);
  const best = bestByLevel(results);
  // A summary at the top, and lessons with nothing done yet on one line each (the list was ~100 rows of dashes).
  const allLevels = shownLessons.flatMap((les) => les.levels);
  const nPassed = allLevels.filter((l) => l.type !== 'game' && best[l.id] && passed(best[l.id].raw, l)).length;
  const nGames = allLevels.filter((l) => l.type === 'game' && best[l.id]).length;
  const nLearn = shownLessons.filter((les) => learned.includes(les.id)).length;
  const touched = (les: (typeof shownLessons)[number]) => !!assignment || learned.includes(les.id) || les.levels.some((l) => best[l.id]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      ref.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    onCopied?.();
  };
  return (
    <div data-testid="code-panel">
      <p className="text-[15px] text-wal1">Type your name, then copy your code and paste it into Google Classroom to turn in your work. Your name goes inside the code only. This app never saves it.</p>
      <label className="mt-3 block text-[14px]">
        <span className="h text-wal3">Your Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" data-testid="name" placeholder="First name and last initial" className="mt-0.5 w-full rounded-lg border border-line2 bg-white px-2 py-1.5 text-[15px]" />
      </label>
      {/* The code right under the name (his call: no scrolling down to find it), then the levels it holds. */}
      <textarea ref={ref} readOnly value={code} rows={3} placeholder="Your code shows up here once you type your name." data-testid="code" className="mt-2 w-full rounded-lg border border-line2 bg-white p-2 font-mono text-[12px] break-all" onFocus={(e) => e.currentTarget.select()} />
      <button className="btn btn-brass mt-1 w-full" onClick={copy} disabled={!code} data-testid="copy-code">
        {copied ? 'Copied ✓' : 'Copy code'}
      </button>
      <div className="mt-3 flex flex-col gap-2 rounded-lg border border-line bg-page p-2 text-[14px]" data-testid="report-levels">
        <div className="h text-[15px] text-wal3" data-testid="report-summary">
          {nLearn} Learn finished · {nPassed} level{nPassed === 1 ? '' : 's'} passed · {nGames} game{nGames === 1 ? '' : 's'} played
          {songResults.length ? ` · ${songResults.length} song${songResults.length === 1 ? '' : 's'}` : ''}
        </div>
        {shownLessons.map((les) =>
          !touched(les) ? (
            <div key={les.id} className="flex justify-between text-muted" data-testid="report-untouched">
              <span>
                Lesson {les.number}: {les.title}
              </span>
              <span className="text-[13px]">not started</span>
            </div>
          ) : (
          <div key={les.id}>
            <div className="flex justify-between">
              <span className="h text-wal3">
                Lesson {les.number}: {les.title}
              </span>
              <span className={`text-[13px] ${learned.includes(les.id) ? 'text-good' : 'text-muted'}`}>Learn {learned.includes(les.id) ? '✓' : '–'}</span>
            </div>
            {les.levels.map((l) => {
              const r = best[l.id];
              // Retired levels (unlisted, e.g. the old % Speed Round) show only in codes that have them.
              if (l.unlisted && !r) return null;
              if (l.type === 'game')
                // Games: the best score (for the class leaderboard), and ✓ once an assignment's target is reached.
                return (
                  <div key={l.id} className="flex justify-between pl-3">
                    <span>{l.title}</span>
                    <span className={r && l.target && resultPassed(r, l) ? 'text-good' : 'text-muted'}>{r ? `${scoreEmoji(r.score ?? 0)} ${points(r.score ?? 0)}${l.target ? (resultPassed(r, l) ? ' ✓' : ` (target ${points(l.target)})`) : ''}` : '–'}</span>
                  </div>
                );
              return (
                <div key={l.id} className="flex justify-between pl-3">
                  <span>{l.title}</span>
                  <span className={r && passed(r.raw, l) ? 'text-good' : 'text-muted'}>{r ? `${floored(r.raw)}%${passed(r.raw, l) ? ' ✓' : ''}` : '–'}</span>
                </div>
              );
            })}
          </div>
          ),
        )}
        {songResults.length > 0 && (
          <div data-testid="report-songs">
            <div className="h text-wal3">Songs (Practice Room)</div>
            {songResults.map((l) => {
              const r = best[l.id];
              return (
                <div key={l.id} className="flex justify-between pl-3">
                  <span>
                    {l.title}
                    {r?.hand ? ` (${r.hand === 'both' ? 'both hands' : `${r.hand} hand`})` : ''}
                    {r?.speed ? ` at ${r.speed}% speed` : ''}
                  </span>
                  <span className={r && l.pass && passed(r.raw, l) ? 'text-good' : 'text-muted'}>{r ? `${floored(r.raw)}%${l.pass && passed(r.raw, l) ? ' ✓' : ''}` : '–'}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------- Latency calibration ----------------

/** Smooth sound on or off (audio/smooth.ts). The page has to reload, so it asks once first (no browser pop-ups). */
const SmoothSound: React.FC = () => {
  const on = smoothOn();
  const [ask, setAsk] = useState(false);
  return (
    <div className="mt-3 border-t border-line pt-2 text-[14px] text-wal1" data-testid="smooth-sound">
      <div className="flex items-center gap-2">
        <span className="flex-1">
          <span className="h text-wal3">Smooth sound: {on ? 'On' : 'Off'}</span>
          <br />
          {on ? 'For slow computers. Turn it off for the quickest sound.' : 'Sound crackling or cutting out? Turn this on.'}
        </span>
        {!ask && (
          <button className="btn shrink-0" onClick={() => setAsk(true)} data-testid="smooth-toggle">
            Turn {on ? 'off' : 'on'}
          </button>
        )}
      </div>
      {ask && (
        <div className="mt-1.5 rounded-lg bg-tint2 px-2 py-1.5">
          <div>The page reloads. A recording you haven’t saved will be lost. Then check your latency again.</div>
          <div className="mt-1.5 flex gap-2">
            <button className="btn btn-brass flex-1" onClick={() => setSmooth(!on)} data-testid="smooth-confirm">
              Reload now
            </button>
            <button className="btn flex-1" onClick={() => setAsk(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
const BPM = 90;
const BEATS = 12;
export const LatencyModal: React.FC<{
  engine: AudioEngine;
  subscribe: (fn: (midi: number) => void) => () => void;
  onDone: (ms: number) => void;
  onClose: () => void;
  /** Turn the metronome off first, so its ticks don't mix with the calibration clicks. */
  pauseMetro: () => void;
}> = ({ engine, subscribe, onDone, onClose, pauseMetro }) => {
  const [phase, setPhase] = useState<'ready' | 'running' | 'done' | 'failed'>('ready');
  const [result, setResult] = useState<number | null>(null);
  /** How much the taps wandered around their own middle (ms). Steadily early or late is fine; back and forth is not. */
  const [spread, setSpread] = useState(0);
  const clicks = useRef<number[]>([]);
  const taps = useRef<number[]>([]);

  useEffect(() => {
    return subscribe(() => {
      if (phase === 'running') taps.current.push(performance.now());
    });
  }, [phase, subscribe, engine]);

  const tap = () => {
    if (phase === 'running') taps.current.push(performance.now());
  };

  const start = async () => {
    await engine.unlock();
    pauseMetro();
    taps.current = [];
    clicks.current = engine.scheduleClicks(BEATS, BPM);
    // For browser tests: when each click is heard (no student data).
    (window as unknown as { __clicks?: number[] }).__clicks = clicks.current;
    setPhase('running');
    window.setTimeout(() => {
      // For each tap, how late was it compared with the nearest click? The middle value is the latency.
      const offs = taps.current
        .map((t) => {
          const nearest = clicks.current.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a), clicks.current[0]);
          return t - nearest; // both in ms on the performance.now() clock (clicks = when they are heard)
        })
        .filter((ms) => Math.abs(ms) < 250)
        .slice(2); // skip the first couple of taps while the student finds the beat
      if (offs.length < 4) return setPhase('failed');
      offs.sort((a, b) => a - b);
      const median = offs[Math.floor(offs.length / 2)];
      const ms = Math.max(0, Math.round(median));
      saveLatency(ms);
      setResult(ms);
      setSpread(tapSpread(offs));
      setPhase('done');
      onDone(ms);
    }, (BEATS * 60) / BPM * 1000 + 900);
  };

  return (
    <Shell title="Latency check" onClose={onClose}>
      {phase === 'ready' && (
        <>
          <p className="flex flex-col gap-1 text-[15px] text-wal1">
            <span className="h text-wal3">Use wired headphones, not Bluetooth.</span>
            <span>Bluetooth headphones lag, so your timing would be off.</span>
            <span>Play any key with each click.</span>
            <span>It measures your keyboard’s delay, so grades stay fair.</span>
          </p>
          <button className="btn btn-brass mt-3 w-full" onClick={start} data-testid="latency-start">
            Start
          </button>
            <SmoothSound />
        </>
      )}
      {phase === 'running' && (
        <>
          <p className="text-[15px] text-wal1">Tap along with the clicks…</p>
          <button className="btn btn-dark mt-3 h-24 w-full text-[20px]" onPointerDown={tap}>
            Tap here (or play any key)
          </button>
        </>
      )}
      {phase === 'done' && (
        <>
          <p className="h text-[22px] text-good" data-testid="latency-result">
            Your latency: {result} ms
          </p>
          {spread <= STEADY_MS ? (
            <p className="h text-[16px] text-good" data-testid="latency-steady" data-steady="yes">
              Steady ✓
            </p>
          ) : (
            <p className="mt-1 flex flex-col rounded-lg bg-tint2 px-2 py-1 text-[14px] text-wal2" data-testid="latency-steady" data-steady="no">
              <span>Your taps were uneven, so this number may be off.</span>
              <span>Try once more, tapping right with each click.</span>
            </p>
          )}
          <p className="mt-1 text-[14px] text-wal1">Saved in this browser and used for timing grades.</p>
          <div className="mt-3 flex gap-2">
            {spread > STEADY_MS && (
              <button className="btn btn-brass flex-1" onClick={() => setPhase('ready')} data-testid="latency-again">
                Try once more
              </button>
            )}
            <button className={`btn flex-1 ${spread > STEADY_MS ? '' : 'btn-brass'}`} onClick={onClose}>
              Done
            </button>
          </div>
        </>
      )}
      {phase === 'failed' && (
        <>
          <p className="text-[15px] text-bad">We didn’t hear enough taps. Try again and tap along with every click.</p>
          <button className="btn btn-brass mt-3 w-full" onClick={() => setPhase('ready')}>
            Try again
          </button>
        </>
      )}
    </Shell>
  );
};

// ---------------- Teacher: batch grading ----------------
export const BatchModal: React.FC<{ engine: AudioEngine; onClose: () => void }> = ({ engine, onClose }) => {
  const [text, setText] = useState('');
  const listen = useListener(engine);
  const [res, setRes] = useState<BatchResult | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const run = async () => {
    setRes(await parseBatch(text));
    setOpen(null);
  };
  return (
    <Shell title="Teacher: batch grading" onClose={onClose} wide>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} data-testid="batch-input" placeholder="Paste codes here…" className="w-full rounded-lg border border-line2 bg-white p-2 font-mono text-[12px]" />
      <p className="mt-1 text-[13px] text-muted" data-testid="batch-example">
        One code per line, straight from Google Classroom. Names or other text next to a code are fine. Example:{' '}
        <span className="font-mono text-[12px]">Maya R v1.eJx…</span>
      </p>
      <button className="btn btn-brass mt-2" onClick={run} data-testid="batch-run">
        Check codes
      </button>
      {res && (
        <div className="mt-4" data-testid="batch-result">
          <div className="flex flex-wrap gap-3 text-[14px]">
            <span className="card px-3 py-1">Read: <b>{res.entries.length}</b></span>
            <span className="card px-3 py-1">Class top: <b>{res.top ?? '–'}{res.top !== null && '%'}</b></span>
            <span className="card px-3 py-1" title="Obvious failed attempts are left out">Class average: <b>{res.average ?? '–'}{res.average !== null && '%'}</b></span>
            {res.duplicatesRemoved > 0 && <span className="card px-3 py-1" title="Each code is listed once; the student is flagged ⚑">Same code pasted again: {res.duplicatesRemoved}</span>}
            {res.entries.some((x) => x.flags.length) && <span className="card px-3 py-1" title="Worth a look: open a row to see why" data-testid="batch-flag-count">⚑ Worth a look: <b>{res.entries.filter((x) => x.flags.length).length}</b></span>}
          </div>
          {res.unreadable.length > 0 && <p className="mt-2 text-[14px] text-bad">Couldn’t read: {res.unreadable.join(', ')}</p>}
          <Leaderboards entries={res.entries} />
          {listen.now &&
            (() => {
              const cur = res.entries.find((x) => x.id === listen.now!.id);
              const withPerf = res.entries.filter((x) => x.submission.perf?.length);
              const next = withPerf[withPerf.findIndex((x) => x.id === listen.now!.id) + 1];
              return (
                <div className="sticky top-0 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-wal3 px-3 py-2 text-[13px] text-line" data-testid="batch-now">
                  <span className="h text-[14px] text-panel">▶ {cur?.label || `Student ${cur?.id}`}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, Math.round(listen.now.length))}
                    value={Math.round(listen.pos)}
                    onChange={(ev) => cur && void listen.play(cur, Number(ev.target.value))}
                    className="min-w-[120px] flex-1 accent-brass"
                    aria-label="Jump to a moment"
                    data-testid="batch-seek"
                  />
                  <span className="h w-24 text-right">
                    {formatLength(listen.pos)} / {formatLength(listen.now.length)}
                  </span>
                  <button className="btn btn-dark px-2 py-0.5 text-[12px]" onClick={listen.stop}>
                    ■ Stop
                  </button>
                  {next && (
                    <button className="btn btn-brass px-2 py-0.5 text-[12px]" data-testid="batch-next" onClick={() => void listen.play(next)}>
                      Next: {next.label || `Student ${next.id}`} ›
                    </button>
                  )}
                </div>
              );
            })()}
          <div className="mt-3 flex flex-col gap-1">
            {res.entries.map((e) => (
              <Row key={e.id} e={e} open={open === e.id} toggle={() => setOpen(open === e.id ? null : e.id)} playing={listen.now?.id === e.id} onListen={() => void listen.play(e)} onStop={listen.stop} />
            ))}
          </div>
        </div>
      )}
    </Shell>
  );
};

/** The class leaderboards for the games (Note Rush / Chord Rush), from the codes pasted in. Folded until opened; "Big"
 *  makes it readable on the projector. Names are what students typed into their codes (his call: full names). */
const Leaderboards: React.FC<{ entries: BatchEntry[] }> = ({ entries }) => {
  const boards = React.useMemo(() => leaderboards(entries), [entries]);
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(false);
  if (!boards.length) return null;
  return (
    <div className="mt-3 rounded-lg border border-line bg-page p-2" data-testid="leaderboards">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-brass px-3 py-1 text-[14px]" onClick={() => setOpen(!open)} data-testid="leaderboards-open">
          {open ? 'Hide leaderboards' : `🏆 Game leaderboards (${boards.length})`}
        </button>
        {open && (
          <button className="btn px-3 py-1 text-[13px]" onClick={() => setBig(!big)} data-testid="leaderboards-big">
            {big ? 'Normal size' : 'Big (for the projector)'}
          </button>
        )}
      </div>
      {open && (
        <div className={`mt-2 grid gap-2 ${big ? 'md:grid-cols-2' : 'sm:grid-cols-2 md:grid-cols-4'}`}>
          {boards.map((b) => (
            <div key={b.levelId} className="card p-2" data-testid={`leaderboard-${b.levelId}`}>
              <div className={`h text-wal3 ${big ? 'text-[24px]' : 'text-[15px]'}`}>{b.title}</div>
              <div className={`text-muted ${big ? 'text-[15px]' : 'text-[11px]'}`}>Lesson {b.lesson}</div>
              <ol className={`mt-1 ${big ? 'text-[22px]' : 'text-[13px]'}`}>
                {b.rows.map((r, i) => (
                  <li key={i} className={`flex justify-between gap-2 ${r.rank === 1 ? 'h text-brass2' : 'text-wal1'}`}>
                    <span className="truncate">
                      <span className="h mr-1 inline-block w-6 text-muted">{r.rank}</span>
                      {r.name}
                    </span>
                    <span className="h shrink-0">{scoreEmoji(r.score)} {points(r.score)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Teacher tools > Bring in a code (his request): a student moving to another computer keeps going from their last code.
 * Their grades (the better score per level), finished Learn lessons and Reps practice are added to this browser's work.
 * Nothing is replaced. The name in the code is only shown here, never saved; recordings stay in the code.
 */
export const ImportModal: React.FC<{ onImport: (sub: Submission) => void; onClose: () => void }> = ({ onImport, onClose }) => {
  const [text, setText] = useState('');
  const [sub, setSub] = useState<Submission | null>(null);
  const [bad, setBad] = useState(false);
  const [sure, setSure] = useState(false);
  const [done, setDone] = useState(false);
  const check = async () => {
    const s = await decodeSubmission(text);
    setSub(s);
    setBad(!s);
    setSure(false);
  };
  const levels = sub ? sub.results.filter((r) => levelInfo(r.levelId)).length : 0;
  const lessonsDone = sub ? (sub.learned ?? []).filter((id) => ALL_LESSONS.some((l) => l.id === id)).length : 0;
  const repsDays = sub?.reps ? Object.keys(sub.reps).length : 0;
  return (
    <Shell title="Bring in a student’s code" onClose={onClose}>
      {done ? (
        <div data-testid="import-done">
          <p className="rounded-lg border border-[#4f7a2c] bg-[#e4f1d8] p-3 text-[15px] text-[#2f4b17]">Done! This work is on this computer now.</p>
          <p className="mt-2 text-[14px] text-wal1">The student keeps going from here. Their next “Get my code” has everything in it, old and new.</p>
          <button className="btn btn-brass mt-3" onClick={onClose}>
            OK
          </button>
        </div>
      ) : (
        <>
          <p className="text-[14px] text-wal1">For a student on a different computer: paste the last code they made (from Google Classroom). Their grades, finished Learn lessons and Reps practice come onto this computer, and they keep going from there.</p>
          <textarea value={text} onChange={(e) => { setText(e.target.value); setSub(null); setBad(false); }} rows={4} data-testid="import-input" placeholder="Paste the code here…" className="mt-2 w-full rounded-lg border border-line2 bg-white p-2 font-mono text-[12px]" />
          <button className="btn btn-dark mt-2" onClick={() => void check()} disabled={!text.trim()} data-testid="import-check">
            Check code
          </button>
          {bad && <p className="mt-2 rounded-lg border border-[#a33a2a] bg-[#f7e0da] p-2 text-[14px] text-[#7a2618]" data-testid="import-bad">That code can’t be read. Copy the whole code again (it starts with v1.) and paste it in.</p>}
          {sub && (
            <div className="mt-3 rounded-lg border border-line p-3 text-[14px]" data-testid="import-summary">
              <p className="h text-[16px] text-wal3">{sub.name ? `${sub.name}’s work` : 'This code has:'}</p>
              <ul className="mt-1 list-disc pl-5 text-wal1">
                <li>{levels} Challenge or song {levels === 1 ? 'grade' : 'grades'}</li>
                <li>{lessonsDone} Learn {lessonsDone === 1 ? 'lesson' : 'lessons'} finished</li>
                {repsDays > 0 && <li>Reps practice on {repsDays} {repsDays === 1 ? 'day' : 'days'}</li>}
              </ul>
              <p className="mt-2 text-[13px] text-muted">Work already on this computer stays: each level keeps the better score. {sub.perf?.length ? 'The recording stays in the code (it isn’t brought in).' : ''}</p>
              {!sure ? (
                <button className="btn btn-brass mt-2" onClick={() => setSure(true)} data-testid="import-go">
                  Add this work to this computer
                </button>
              ) : (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[14px] text-wal3">Are you sure?</span>
                  <button
                    className="btn btn-brass"
                    data-testid="import-yes"
                    onClick={() => {
                      onImport(sub);
                      setDone(true);
                    }}
                  >
                    Yes, add it
                  </button>
                  <button className="btn" onClick={() => setSure(false)}>
                    No
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Shell>
  );
};

/**
 * The batch view's listener (his request: a "Listen" button per student, and hop in and out of their work): one
 * performance at a time, with its groove or track behind it (YouTube backings open in the Sandbox, where the video
 * shows). A bar on top says who is playing, with a slider to jump around and Next.
 */
interface Listening {
  id: number;
  start: number; // performance.now() when position 0 would have played
  length: number;
}
function useListener(engine: AudioEngine) {
  const [now, setNow] = useState<Listening | null>(null);
  const [pos, setPos] = useState(0);
  const timers = useRef<number[]>([]);
  const stopBack = useRef<() => void>(() => {});
  const held = useRef<Set<number>>(new Set());
  const raf = useRef(0);
  const stop = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    stopBack.current();
    stopBack.current = () => {};
    held.current.forEach((m) => engine.noteOff(m));
    held.current.clear();
    cancelAnimationFrame(raf.current);
    setNow(null);
  };
  useEffect(() => stop, []); // eslint-disable-line react-hooks/exhaustive-deps
  const play = async (e: BatchEntry, from = 0) => {
    stop();
    await engine.unlock();
    const notes = unpackPerf(e.submission.perf ?? []);
    const backing = cleanBacking(e.submission.jam).filter((x) => x.k !== 'y');
    const length = Math.max(perfLength(notes), backingEnd(backing));
    const start = performance.now() - from;
    for (const n of notes) {
      if (n.t < from) continue;
      timers.current.push(window.setTimeout(() => { engine.noteOn(n.m, n.v / 127); held.current.add(n.m); }, n.t - from));
      timers.current.push(window.setTimeout(() => { engine.noteOff(n.m); held.current.delete(n.m); }, n.t - from + n.d));
    }
    if (backing.length) stopBack.current = playBacking(backing, () => performance.now() - start, null);
    timers.current.push(window.setTimeout(stop, length - from + 600));
    setNow({ id: e.id, start, length });
    const loop = () => {
      setPos(Math.min(length, performance.now() - start));
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };
  return { now, pos, play, stop };
}

/** One student's performance: Listen (or Stop), its length, .mid, and the Sandbox for a YouTube backing. */
const PerfButtons: React.FC<{ e: BatchEntry; playing: boolean; onListen: () => void; onStop: () => void }> = ({ e, playing, onListen, onStop }) => {
  const notes = React.useMemo(() => unpackPerf(e.submission.perf ?? []), [e]);
  const backing = cleanBacking(e.submission.jam);
  const video = backing.some((x) => x.k === 'y');
  return (
    <span className="flex flex-wrap items-center gap-2 text-[13px] text-wal1" data-testid="batch-perf">
      <button className={`btn px-3 py-0.5 text-[13px] ${playing ? 'btn-dark' : 'btn-brass'}`} data-testid="batch-listen" onClick={playing ? onStop : onListen}>
        {playing ? '■ Stop' : '▶ Listen'}
      </button>
      {backing.length > 0 ? 'Jam Room' : 'Practice Room'} performance · {formatLength(perfLength(notes))}
      {backing.length > 0 && !video && ' · with its backing'}
      <button className="btn px-2 py-0.5 text-[12px]" onClick={() => downloadMidi(notes)}>
        .mid
      </button>
      {video && (
        // A YouTube backing needs the video showing: open it in the Sandbox.
        <button className="btn px-2 py-0.5 text-[12px]" data-testid="batch-with-backing" onClick={() => void perfLink(notes, backing).then((l) => window.open(l, '_blank'))}>
          ▶ With the video
        </button>
      )}
    </span>
  );
};

const Row: React.FC<{ e: BatchEntry; open: boolean; toggle: () => void; playing: boolean; onListen: () => void; onStop: () => void }> = ({ e, open, toggle, playing, onListen, onStop }) => (
  <div className={`rounded-lg border bg-panel ${playing ? 'border-brass2 ring-1 ring-brass' : 'border-line'}`}>
    <button className="flex w-full items-center gap-3 px-3 py-2 text-left" onClick={toggle}>
      <span className="flex w-40 flex-col">
        <span className="h truncate text-[14px] text-wal3">
          {e.label || `Student ${e.id}`}
          {e.flags.length > 0 && (
            <span className="ml-1 text-bad" title={e.flags.join('\n')} data-testid="batch-flag">
              ⚑{e.flags.length > 1 ? e.flags.length : ''}
            </span>
          )}
        </span>
        {e.submission.assignment !== DEFAULT_ASSIGNMENT && (
          <span className="truncate text-[11px] text-muted" data-testid="batch-assignment" title={`Assignment: ${e.submission.assignment}`}>
            {e.submission.assignment}
          </span>
        )}
      </span>
      {/* One chip per lesson: the average of the levels done in it (raw before the floor in brackets), and a dot for Learn. */}
      <span className="flex flex-1 flex-wrap gap-1">
        {ALL_LESSONS.map((les) => {
          const done = e.levels.filter((v) => !v.game && les.levels.some((l) => l.id === v.levelId));
          const learnedIt = e.submission.learned?.includes(les.id) || (les.id === 'lesson-1' && e.submission.learnDone);
          const avg = done.length ? Math.round(done.reduce((a, v) => a + v.grade, 0) / done.length) : null;
          const allPassed = les.levels.filter((l) => l.type !== 'game' && !l.unlisted).every((l) => done.some((v) => v.levelId === l.id && v.passed));
          return (
            <span key={les.id} title={`Lesson ${les.number}: ${les.title}. ${done.length}/${les.levels.filter((l) => !l.unlisted).length} levels${learnedIt ? ', Learn finished' : ''}`} className={`h rounded px-1.5 text-[12px] ${avg === null ? 'bg-page text-muted' : allPassed ? 'bg-[#cfe3b4] text-good' : 'bg-tint2 text-wal1'}`}>
              L{les.number}: {avg === null ? '–' : `${avg}%`}
              {learnedIt ? ' •' : ''}
            </span>
          );
        })}
        {(() => {
          // Songs (Practice Room): the best song, chords or piano part.
          const done = e.levels.filter((v) => ALL_SONGS.some((l) => l.id === v.levelId));
          if (!done.length) return null;
          const top = done.reduce((a, v) => (v.raw > a.raw ? v : a));
          return (
            <span title={done.map((v) => `${v.title}: ${v.grade}%`).join('\n')} className={`h rounded px-1.5 text-[12px] ${top.passed ? 'bg-[#cfe3b4] text-good' : 'bg-tint2 text-wal1'}`} data-testid="batch-songs">
              Songs: {done.length === 1 ? `${top.grade}%` : `${done.length}, best ${top.grade}%`}
            </span>
          );
        })()}
        {(() => {
          // Games (Note Rush / Chord Rush): the best score, every game in the tooltip.
          const games = e.levels.filter((v) => v.game);
          if (!games.length) return null;
          const top = games.reduce((a, v) => ((v.score ?? 0) > (a.score ?? 0) ? v : a));
          return (
            <span title={games.map((v) => `${v.title}: ${scoreEmoji(v.score ?? 0)} ${points(v.score ?? 0)}`).join('\n')} className="h rounded bg-tint2 px-1.5 text-[12px] text-wal1" data-testid="batch-games">
              Games {scoreEmoji(top.score ?? 0)} {points(top.score ?? 0)}
            </span>
          );
        })()}
      </span>
      <span className="h text-[15px] text-wal3">{e.headline !== null ? `${e.headline}%` : '–'}</span>
    </button>
    {e.submission.reps && Object.keys(e.submission.reps).length > 0 && <RepsStrip log={e.submission.reps} at={e.submission.timestamp} open={open} />}
    {e.submission.perf?.length ? (
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-1.5">
        <PerfButtons e={e} playing={playing} onListen={onListen} onStop={onStop} />
      </div>
    ) : null}
    {open && (
      <div className="border-t border-line px-3 py-2 text-[13px]">
        <div className="text-muted">Made {e.submission.timestamp ? new Date(e.submission.timestamp).toLocaleString() : 'unknown time'}. Numbers in ( ) are the raw score before the 50% floor (teacher only).</div>
        <div className="mt-1 text-muted">Learn finished: {ALL_LESSONS.filter((les) => e.submission.learned?.includes(les.id) || (les.id === 'lesson-1' && e.submission.learnDone)).map((les) => les.number).join(', ') || 'none'}. • on a lesson chip = Learn finished.</div>
        {e.levels.map((l) => (
          <div key={l.levelId} className="flex justify-between">
            <span>{l.title}</span>
            <span>
              {l.game ? `${scoreEmoji(l.score ?? 0)} ${points(l.score ?? 0)} points · labels: ${l.labels}` : <>
              {l.grade}% shown · raw {l.raw}% · {l.passed ? 'passed' : 'not passed'} · labels: {l.labels}{l.shapes ? ' · chord shapes on' : ''}{l.speed ? ` · at ${l.speed}% speed` : ''}{l.hand ? ` · ${l.hand === 'both' ? 'both hands' : `${l.hand} hand`}` : ''}
              </>}
            </span>
          </div>
        ))}
        {!e.counts && <div className="mt-1 text-bad">Left out of the class average (obvious failed attempt).</div>}
      </div>
    )}
  </div>
);

/**
 * A student's Reps practice log in the batch view: the 14 days up to when the code was made (a square per day, darker =
 * more sets), with totals; opened, each day's drills.
 */
const RepsStrip: React.FC<{ log: RepsLog; at: number; open: boolean }> = ({ log, at, open }) => {
  const end = today(at ? new Date(at) : new Date());
  // The 15 school days (Mon-Fri, weekend practice added to Friday) up to when the code was made.
  const days = lastSchoolDays(15, end);
  const inRange = Object.keys(log).filter((d) => d >= days[0] && d <= end);
  const t = dayTotals(log, inRange);
  const practised = days.filter((d) => schoolDayTotals(log, d).sets > 0).length;
  const run = schoolStreak(log, end);
  return (
    <div className="border-t border-line px-3 py-1.5 text-[13px]" data-testid="batch-reps">
      <div className="flex flex-wrap items-center gap-2">
        <span className="h text-[12px] uppercase tracking-wide text-muted">Reps</span>
        <span className="flex gap-[2px]" title="The 15 school days before this code was made (last square = that day)">
          {days.map((d, i) => {
            const c = schoolDayTotals(log, d).clean;
            return (
              <span key={d} title={`${d}: ${c} clean loop${c === 1 ? '' : 's'}`} className={`h-3 w-3 rounded-sm ${TIER_BOX[tierOf(c)]} ${i % 5 === 4 ? 'mr-1' : ''}`} />
            );
          })}
        </span>
        <span className="text-wal1">
          {practised} of 15 school days · {t.sets} set{t.sets === 1 ? '' : 's'} · {t.clean} clean loops · {fmtSecs(t.secs)}
          {run > 1 ? ` · ${run} school days in a row` : ''}
        </span>
      </div>
      {open && (
        <div className="mt-1">
          {Object.keys(log)
            .sort()
            .reverse()
            .map((d) => (
              <div key={d} className="flex gap-3">
                <span className="w-24 shrink-0 text-muted">{d}</span>
                <span>
                  {Object.entries(log[d])
                    .map(([k, v]) => {
                      const dr = drillFromKey(k);
                      return `${dr ? drillName(dr) : k}: ${v[0]} set${v[0] === 1 ? '' : 's'}, ${v[1]}/${v[2]} clean, ${fmtSecs(v[3])}, up to ${v[4]} BPM`;
                    })
                    .join(' · ')}
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

// ---------------- Assignment link (teacher) ----------------
const LABEL_CHOICES: [Labels, string][] = [
  ['all', 'Each level’s own setting'],
  ['c', 'At most Cs'],
  ['off', 'No note names'],
];
const CHOICE_LABEL: [Choice, string][] = [
  ['choose', 'Student chooses'],
  ['on', 'On'],
  ['off', 'Off'],
];
const OPEN_LABEL: [OpenTab | '', string][] = [
  ['', 'Automatic'],
  ['learn', 'Learn'],
  ['challenge', 'Challenges'],
  ['jam', 'Jam Room'],
  ['sandbox', 'Practice Room'],
];

/**
 * The teacher's assignment builder (SPEC section 8, "everything is assignable"): lessons' Learn and Challenge levels,
 * the most help allowed (note names, Echo, notes on screen for timed levels), the slowest tempo, a sound, a Jam Room
 * set up ahead of time, a Practice Room recording, and a note to the class. It makes a link to post in Google Classroom.
 * Students who open it see only that work, and their codes say which assignment they're for.
 */
export const AssignModal: React.FC<{ lessons: Lesson[]; onClose: () => void }> = ({ lessons, onClose }) => {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  /** Games: an optional target score per game level (typed digits). */
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [learn, setLearn] = useState<Set<string>>(new Set());
  // Lesson cards start folded (the list was a long scroll); a card with some levels picked stays open.
  const [unfolded, setUnfolded] = useState<Set<string>>(new Set());
  const [labels, setLabels] = useState<Labels>('all');
  const [echo, setEcho] = useState<EchoHelp>('watch');
  const [screen, setScreen] = useState<ScreenHelp>('blocks');
  const [shapes, setShapes] = useState<'' | 'on' | 'off'>('');
  const [tempo, setTempo] = useState('');
  const [sound, setSound] = useState('');
  const [open, setOpen] = useState<OpenTab | ''>('');
  // The Jam Room, set up ahead of time.
  const [jamOn, setJamOn] = useState(false);
  const [jSource, setJSource] = useState<JamSetup['source']>('groove');
  const [jGroove, setJGroove] = useState('pop');
  const [jKey, setJKey] = useState('C');
  const [jProg, setJProg] = useState('pop');
  const [jCustom, setJCustom] = useState('I IV V I');
  const [jBpm, setJBpm] = useState('');
  const [jTrack, setJTrack] = useState(TRACKS[0]?.id ?? '');
  const [jVideo, setJVideo] = useState('');
  const [jSheet, setJSheet] = useState('');
  const [jKeyLock, setJKeyLock] = useState<Choice>('choose');
  const [jMelody, setJMelody] = useState<Choice>('choose');
  // A Reps drill (Practice Room), locked for the student.
  const [repsOn, setRepsOn] = useState(false);
  const [rKind, setRKind] = useState<'chords' | 'scale'>('chords');
  const [rProg, setRProg] = useState('145');
  const [rShape, setRShape] = useState<'root' | 'close'>('root');
  const [rRhythm, setRRhythm] = useState<RepsRhythm>('whole');
  const [rKeys, setRKeys] = useState<KeySet>('C');
  const [rGroove, setRGroove] = useState('');
  const [rGoal, setRGoal] = useState('l5');
  const [rBpm, setRBpm] = useState('');
  // A song to play in the Practice Room (one song, or the student's choice).
  const [songOn, setSongOn] = useState(false);
  const [sSong, setSSong] = useState('');
  const [sMin, setSMin] = useState(1);
  const [sWhat, setSWhat] = useState<SongWhat>('chords');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const num = (t: string) => Number(t);
  const bpmOk = (t: string) => t === '' || (Number.isFinite(num(t)) && num(t) >= 40 && num(t) <= 200);
  const videoId = youTubeId(jVideo);
  const jamOk = !jamOn || (bpmOk(jBpm) && (jSource !== 'youtube' || !!videoId) && (jSource !== 'track' || !!jTrack));
  const somethingPicked = picked.size > 0 || learn.size > 0 || jamOn || repsOn || songOn || open === 'sandbox';
  const ready = title.trim() !== '' && somethingPicked && bpmOk(tempo) && jamOk && (!repsOn || bpmOk(rBpm)) && (!songOn || taskLevels(ALL_SONGS, { what: sWhat, ...(sSong ? { song: sSong } : sMin > 1 ? { minStars: sMin } : {}) }).length > 0);
  const pickedLevels = lessons.flatMap((l) => l.levels).filter((v) => picked.has(v.id));
  const hasEcho = pickedLevels.some((v) => v.type === 'echo');
  const hasTimed = pickedLevels.some((v) => v.type === 'play');

  useEffect(() => {
    setCopied(false);
    if (!ready) return setLink('');
    // Keep the lessons' order, whatever order the boxes were ticked in.
    const levels = lessons.flatMap((l) => l.levels.map((v) => v.id)).filter((id) => picked.has(id));
    const learnIds = lessons.map((l) => l.id).filter((id) => learn.has(id));
    const jam: JamSetup | undefined = jamOn
      ? {
          source: jSource,
          keyLock: jKeyLock,
          melody: jMelody,
          ...(jSource === 'groove' ? { groove: jGroove, key: jKey, prog: jProg, ...(jProg === 'custom' ? { custom: jCustom } : {}), ...(jBpm ? { bpm: num(jBpm) } : {}) } : {}),
          ...(jSource === 'track' ? { track: jTrack } : {}),
          ...(jSource === 'youtube' && videoId ? { video: videoId, key: jKey, ...(jSheet.trim() ? { custom: jSheet.trim() } : {}) } : {}),
        }
      : undefined;
    void encodeAssignment({
      title,
      levels,
      labels,
      ...(tempo ? { tempo: num(tempo) } : {}),
      ...(sound ? { sound } : {}),
      ...(Object.values(targets).some((t) => Number(t) > 0) ? { targets: Object.fromEntries(Object.entries(targets).filter(([, t]) => Number(t) > 0).map(([id, t]) => [id, Number(t)])) } : {}),
      ...(learnIds.length ? { learn: learnIds } : {}),
      ...(hasEcho && echo !== 'watch' ? { echo } : {}),
      ...(hasTimed && screen === 'names' ? { screen } : {}),
      ...(hasTimed && shapes ? { shapes } : {}),
      ...(open ? { open } : {}),
      ...(note.trim() ? { note } : {}),
      ...(jam ? { jam } : {}),
      ...(songOn ? { song: { what: sWhat, ...(sSong ? { song: sSong } : sMin > 1 ? { minStars: sMin } : {}) } } : {}),
      ...(repsOn ? { reps: { drill: { kind: rKind, prog: rProg, shape: rShape, rhythm: rRhythm, keySet: rKeys, goal: rGoal }, ...(rBpm ? { tempo: num(rBpm) } : {}), ...(rGroove ? { groove: rGroove } : {}) } } : {}),
    }).then((t) => setLink(assignmentLink(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, note, picked, targets, learn, labels, echo, screen, shapes, tempo, sound, open, jamOn, jSource, jGroove, jKey, jProg, jCustom, jBpm, jTrack, videoId, jSheet, jKeyLock, jMelody, repsOn, rKind, rProg, rShape, rRhythm, rKeys, rGoal, rBpm, rGroove, songOn, sSong, sMin, sWhat, ready]);

  const toggle = (ids: string[], on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      ids.forEach((id) => (on ? n.add(id) : n.delete(id)));
      return n;
    });
  const toggleLearn = (id: string, on: boolean) =>
    setLearn((p) => {
      const n = new Set(p);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      ref.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
  };
  const box = 'rounded-lg border border-line2 bg-white px-2 py-1 text-[14px]';
  const jamKey = keyById(jKey);
  const field = (label: string, el: React.ReactNode) => (
    <label className="flex flex-col">
      <span className="h text-wal3">{label}</span>
      {el}
    </label>
  );

  return (
    <Shell title="Make an assignment link" onClose={onClose} wide>
      <div className="flex flex-col gap-3 text-[14px] text-wal2" data-testid="assign-modal">
        <p className="text-wal1">Pick anything: a lesson’s Learn, Challenge levels, a Jam Room or a Practice Room recording. Students who open the link see only that work, with your limits. Their codes show the assignment’s name in the batch grader.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {field('Assignment name', <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="e.g. Week 3: Pop progressions" className={box} data-testid="assign-title" />)}
          {field(
            'Opens on',
            <>
              <select value={open} onChange={(e) => setOpen(e.target.value as OpenTab | '')} className={box} data-testid="assign-open">
                {OPEN_LABEL.map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
              <span className="mt-0.5 block text-[12px] text-muted" data-testid="assign-open-hint">
                The tab students see first. Automatic: Challenges if you pick levels, else Learn, else the Jam Room.
              </span>
            </>,
          )}
        </div>
        {field('Note to the class (optional)', <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. Play along with the groove and save 1 minute of your best." className={box} data-testid="assign-note" />)}
        <div className="grid gap-2 sm:grid-cols-2">
          {lessons.map((les) => {
            const listed = les.levels.filter((v) => !v.unlisted);
            const ids = listed.map((v) => v.id);
            const all = ids.every((id) => picked.has(id));
            const nPicked = ids.filter((id) => picked.has(id)).length;
            const shown = unfolded.has(les.id) || (nPicked > 0 && !all);
            return (
              <div key={les.id} className="rounded-lg border border-line bg-page p-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={all} onChange={(e) => toggle(ids, e.target.checked)} data-testid={`assign-lesson-${les.number}`} className="accent-brass2" />
                    <span className="h text-wal3">
                      Lesson {les.number}: {les.title}
                    </span>
                  </label>
                  <label className="flex shrink-0 items-center gap-1 text-[12px]" title="Assign this lesson’s Learn steps (Practice opens with it)">
                    <input type="checkbox" checked={learn.has(les.id)} onChange={(e) => toggleLearn(les.id, e.target.checked)} data-testid={`assign-learn-${les.number}`} className="accent-brass2" />
                    Learn
                  </label>
                </div>
                <button
                  className="ml-5 mt-0.5 text-[12px] text-muted underline decoration-dotted hover:text-wal2"
                  aria-expanded={shown}
                  onClick={() =>
                    setUnfolded((u) => {
                      const n = new Set(u);
                      if (shown) n.delete(les.id);
                      else n.add(les.id);
                      return n;
                    })
                  }
                  data-testid={`assign-fold-${les.number}`}
                >
                  {shown ? '▾ Hide levels' : `▸ ${listed.length} levels`}
                  {nPicked ? ` · ${nPicked} picked` : ''}
                </button>
                {shown &&
                  listed.map((v) => (
                  <div key={v.id} className="ml-5 flex flex-wrap items-center gap-x-3">
                    <label className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={picked.has(v.id)} onChange={(e) => toggle([v.id], e.target.checked)} data-testid={`assign-level-${v.id}`} className="accent-brass2" />
                      {v.title}
                    </label>
                    {v.type === 'game' && picked.has(v.id) && (
                      // A game can have a target score (reaching it = done); left empty, playing it once is enough.
                      <label className="flex items-center gap-1 text-[12px] text-muted">
                        Target score
                        <input
                          value={targets[v.id] ?? ''}
                          onChange={(e) => setTargets((t) => ({ ...t, [v.id]: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                          placeholder="none"
                          inputMode="numeric"
                          className="w-20 rounded border border-line2 bg-white px-1 py-0.5 text-[12px]"
                          data-testid={`assign-target-${v.id}`}
                        />
                      </label>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-4">
          {field(
            'Note names on the keys',
            <select value={labels} onChange={(e) => setLabels(e.target.value as Labels)} className={box} data-testid="assign-labels">
              {LABEL_CHOICES.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>,
          )}
          {hasTimed &&
            field(
              'Timed levels show',
              <select value={screen} onChange={(e) => setScreen(e.target.value as ScreenHelp)} className={box} data-testid="assign-screen">
                <option value="blocks">Each level’s own setting</option>
                <option value="names">Chord Names Only</option>
              </select>,
            )}
          {hasTimed &&
            field(
              'Chord shape helper',
              <select value={shapes} onChange={(e) => setShapes(e.target.value as '' | 'on' | 'off')} className={box} data-testid="assign-shapes">
                <option value="">Student chooses</option>
                <option value="on">Always on</option>
                <option value="off">Hidden</option>
              </select>,
            )}
          {hasTimed &&
            field(
              'Slowest tempo (timed levels)',
              <>
                <input value={tempo} onChange={(e) => setTempo(e.target.value.replace(/\D/g, ''))} placeholder="Level’s own" inputMode="numeric" className={`${box} w-36 ${bpmOk(tempo) ? '' : 'border-bad'}`} data-testid="assign-tempo" />
                {!bpmOk(tempo) && <span className="text-[12px] text-bad">40 to 200 BPM</span>}
              </>,
            )}
          {hasEcho &&
            field(
              'Echo difficulty',
              <select value={echo} onChange={(e) => setEcho(e.target.value as EchoHelp)} className={box} data-testid="assign-echo">
                <option value="watch">Each level’s own setting</option>
                <option value="hint">At most See First Note</option>
                <option value="ear">By Ear only</option>
              </select>,
            )}
          {field(
            'Sound',
            <select value={sound} onChange={(e) => setSound(e.target.value)} className={box} data-testid="assign-sound">
              <option value="">Student’s choice</option>
              {SOUNDS.filter((x) => x.id !== 'custom').map((x) => (
                <option key={x.id} value={x.id}>
                  {x.category === x.label ? x.label : `${x.category}: ${x.label}`}
                </option>
              ))}
            </select>,
          )}
        </div>
        <div className="rounded-lg border border-line bg-page p-2" data-testid="assign-reps">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={repsOn} onChange={(e) => setRepsOn(e.target.checked)} data-testid="assign-reps-on" className="accent-brass2" />
            <span className="h text-wal3">Set a Reps routine</span>
            <span className="text-[12px] text-muted">Opens the Practice Room on this routine. Their practice log comes in with their Grade Report code.</span>
          </label>
          {repsOn && (
            <div className="mt-2 flex flex-wrap gap-3">
              {field(
                'Routine',
                <select value={rKind} onChange={(e) => setRKind(e.target.value as 'chords' | 'scale')} className={box} data-testid="assign-reps-kind">
                  <option value="chords">Chord loop</option>
                  <option value="scale">Major scale</option>
                </select>,
              )}
              {rKind === 'chords' && (
                <>
                  {field(
                    'Loop',
                    <select value={rProg} onChange={(e) => setRProg(e.target.value)} className={box} data-testid="assign-reps-prog">
                      {REPS_PROGS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>,
                  )}
                  {field(
                    'Shapes',
                    <select value={rShape} onChange={(e) => setRShape(e.target.value as 'root' | 'close')} className={box} data-testid="assign-reps-shape">
                      <option value="root">Root position</option>
                      <option value="close">Inversions (smooth moves)</option>
                    </select>,
                  )}
                  {field(
                    'Rhythm',
                    <select value={rRhythm} onChange={(e) => setRRhythm(e.target.value as RepsRhythm)} className={box} data-testid="assign-reps-rhythm">
                      {RHYTHMS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name[0].toUpperCase() + r.name.slice(1)}
                        </option>
                      ))}
                    </select>,
                  )}
                </>
              )}
              {field(
                'Keys',
                <select value={rKeys} onChange={(e) => setRKeys(e.target.value as KeySet)} className={box} data-testid="assign-reps-keys">
                  {KEY_SETS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>,
              )}
              {field(
                'Set goal',
                <select value={rGoal} onChange={(e) => setRGoal(e.target.value)} className={box} data-testid="assign-reps-goal">
                  {GOALS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>,
              )}
              {field(
                'Slowest tempo',
                <input value={rBpm} onChange={(e) => setRBpm(e.target.value.replace(/\D/g, ''))} placeholder="60" inputMode="numeric" className={`${box} w-24 ${bpmOk(rBpm) ? '' : 'border-bad'}`} data-testid="assign-reps-bpm" />,
              )}
              {field(
                'Backing',
                <select value={rGroove} onChange={(e) => setRGroove(e.target.value)} className={box} data-testid="assign-reps-groove">
                  <option value="">Clicks (student can pick a groove)</option>
                  {REPS_GROOVES.map((id) => (
                    <option key={id} value={id}>
                      {GROOVES.find((g) => g.id === id)?.name ?? id} groove
                    </option>
                  ))}
                </select>,
              )}
            </div>
          )}
        </div>
        <div className="rounded-lg border border-line bg-page p-2" data-testid="assign-song">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={songOn} onChange={(e) => setSongOn(e.target.checked)} data-testid="assign-song-on" className="accent-brass2" />
            <span className="h text-wal3">Play a song</span>
            <span className="text-[12px] text-muted">Practice Room Songs. Done when the chords pass (80%) or the piano part is played through.</span>
          </label>
          {songOn && (
            <div className="mt-2 flex flex-wrap gap-3">
              {field(
                'Song',
                <select value={sSong} onChange={(e) => setSSong(e.target.value)} className={box} data-testid="assign-song-pick">
                  <option value="">Student’s choice</option>
                  {songList(ALL_SONGS).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>,
              )}
              {!sSong &&
                field(
                  'Hardness',
                  <select value={sMin} onChange={(e) => setSMin(Number(e.target.value))} className={box} data-testid="assign-song-stars">
                    <option value={1}>Any song</option>
                    <option value={2}>★★ or harder</option>
                    <option value={3}>★★★ only</option>
                  </select>,
                )}
              {field(
                'Play',
                <select value={sWhat} onChange={(e) => setSWhat(e.target.value as SongWhat)} className={box} data-testid="assign-song-what">
                  <option value="chords">The chords</option>
                  <option value="piano">The piano part</option>
                  <option value="either">Either (student’s choice)</option>
                </select>,
              )}
              {(() => {
                const n = taskLevels(ALL_SONGS, { what: sWhat, ...(sSong ? { song: sSong } : sMin > 1 ? { minStars: sMin } : {}) }).length;
                return <span className={`self-end text-[12px] ${n ? 'text-muted' : 'text-bad'}`} data-testid="assign-song-count">{n ? `${n} to choose from` : 'No song fits: change Hardness or Play.'}</span>;
              })()}
            </div>
          )}
        </div>
        <div className="rounded-lg border border-line bg-page p-2" data-testid="assign-jam">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={jamOn} onChange={(e) => setJamOn(e.target.checked)} data-testid="assign-jam-on" className="accent-brass2" />
            <span className="h text-wal3">Set up the Jam Room</span>
            <span className="text-[12px] text-muted">Students play along and turn in a saved performance.</span>
          </label>
          {jamOn && (
            <div className="mt-2 flex flex-wrap gap-3">
              {field(
                'Backing',
                <select value={jSource} onChange={(e) => setJSource(e.target.value as JamSetup['source'])} className={box} data-testid="assign-jam-source">
                  <option value="groove">Groove (made by the app)</option>
                  {TRACKS.length > 0 && <option value="track">One of your tracks</option>}
                  <option value="youtube">YouTube video</option>
                </select>,
              )}
              {jSource === 'groove' && (
                <>
                  {field(
                    'Style',
                    <select value={jGroove} onChange={(e) => setJGroove(e.target.value)} className={box} data-testid="assign-jam-groove">
                      {GROOVES.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>,
                  )}
                  {field(
                    'Key',
                    <select value={jKey} onChange={(e) => setJKey(e.target.value)} className={box} data-testid="assign-jam-key">
                      {JAM_KEYS.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>,
                  )}
                  {field(
                    'Chords',
                    <select value={jProg} onChange={(e) => setJProg(e.target.value)} className={box} data-testid="assign-jam-prog">
                      {PROGRESSIONS.filter((p) => p.id === jProg || !p.minorOnly || jamKey.mode === 'minor').map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}: {presetNumerals(p, jamKey).join(' – ')}
                        </option>
                      ))}
                      <option value="custom">Your own (a song you’re covering)…</option>
                    </select>,
                  )}
                  {jProg === 'custom' && field('Numerals, one per bar', <input value={jCustom} onChange={(e) => setJCustom(e.target.value)} maxLength={80} placeholder="e.g. I V vi IV" className={box} data-testid="assign-jam-custom" />)}
                  {field(
                    'Slowest tempo',
                    <>
                      <input value={jBpm} onChange={(e) => setJBpm(e.target.value.replace(/\D/g, ''))} placeholder="Style’s own" inputMode="numeric" className={`${box} w-32 ${bpmOk(jBpm) ? '' : 'border-bad'}`} data-testid="assign-jam-bpm" />
                      {!bpmOk(jBpm) && <span className="text-[12px] text-bad">40 to 200 BPM</span>}
                    </>,
                  )}
                </>
              )}
              {jSource === 'track' &&
                field(
                  'Track',
                  <select value={jTrack} onChange={(e) => setJTrack(e.target.value)} className={box} data-testid="assign-jam-track">
                    {TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>,
                )}
              {jSource === 'youtube' && (
                <>
                  {VIDEOS.length > 0 &&
                    field(
                      'From your list',
                      <select
                        value=""
                        onChange={(e) => {
                          const v = VIDEOS[Number(e.target.value)];
                          if (!v) return;
                          setJVideo(v.url);
                          setJKey(v.mode === 'minor' ? `${v.key}m` : v.key);
                          setJSheet(v.chords ?? '');
                        }}
                        className={box}
                        data-testid="assign-jam-videos"
                      >
                        <option value="">Pick a video…</option>
                        {VIDEOS.map((v, i) => (
                          <option key={i} value={i}>
                            {v.title}
                          </option>
                        ))}
                      </select>,
                    )}
                  {field(
                    'YouTube link',
                    <>
                      <input value={jVideo} onChange={(e) => setJVideo(e.target.value)} placeholder="Paste a YouTube link" className={`${box} w-64 ${jVideo && !videoId ? 'border-bad' : ''}`} data-testid="assign-jam-video" />
                      {jVideo && !videoId && <span className="text-[12px] text-bad">That isn’t a YouTube link</span>}
                    </>,
                  )}
                  {field('Chords (optional, shown in order)', <input value={jSheet} onChange={(e) => setJSheet(e.target.value)} maxLength={80} placeholder="e.g. Am F C G" className={`${box} w-56`} data-testid="assign-jam-sheet" />)}
                  {field(
                    'Key (for Melody mode / Key lock)',
                    <select value={jKey} onChange={(e) => setJKey(e.target.value)} className={box} data-testid="assign-jam-key">
                      {JAM_KEYS.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>,
                  )}
                </>
              )}
              {field(
                'Key lock',
                <select value={jKeyLock} onChange={(e) => setJKeyLock(e.target.value as Choice)} className={box} data-testid="assign-jam-keylock">
                  {CHOICE_LABEL.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>,
              )}
              {field(
                'Melody mode',
                <select value={jMelody} onChange={(e) => setJMelody(e.target.value as Choice)} className={box} data-testid="assign-jam-melody">
                  {CHOICE_LABEL.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>,
              )}
            </div>
          )}
        </div>
        {/* Always in view at the bottom (the Copy link button used to be a long scroll away). */}
        <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-col gap-2 border-t border-line bg-panel px-4 pb-4 pt-2" data-testid="assign-footer">
          <div className="text-[13px] text-wal1" data-testid="assign-summary">
            {(() => {
              const bits = [
                picked.size ? `${picked.size} level${picked.size === 1 ? '' : 's'}` : '',
                learn.size ? `${learn.size} Learn` : '',
                repsOn ? 'Reps' : '',
                songOn ? 'a song' : '',
                jamOn ? 'the Jam Room' : '',
              ].filter(Boolean);
              return bits.length ? `Picked: ${bits.join(', ')}` : 'Nothing picked yet.';
            })()}
            {!title.trim() && ' · Give it a name at the top.'}
          </div>
        <textarea ref={ref} readOnly value={link} rows={2} placeholder={ready ? '' : 'Name the assignment and pick something to assign (a Learn, a level, the Jam Room, or Opens on: Practice Room). The link shows up here.'} className="w-full rounded-lg border border-line2 bg-white p-2 font-mono text-[12px] break-all" data-testid="assign-link" onFocus={(e) => e.currentTarget.select()} />
        <div className="flex gap-2">
          <button className="btn btn-brass flex-1" onClick={copy} disabled={!link} data-testid="assign-copy">
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
          <a className={`btn ${link ? '' : 'pointer-events-none opacity-50'}`} href={link || undefined} target="_blank" rel="noreferrer">
            Try it
          </a>
        </div>
        </div>
      </div>
    </Shell>
  );
};
