import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Level } from '../types';
import { chordName, diatonic, keyById, pcName } from '../utils/chords';
import { keyCount, pc } from '../utils/music';
import { textOn } from '../utils/colors';
import { SongPart, SongUnit, UnitTally, isLoose, unitsNear, chordOk, emptyTally, graded, melodyOk, melodyPcs, parseChartFull, chartTimeline, songClock, songScore, unitAt } from '../utils/song';
import { JAM_MODES, sameFamily } from './ModeJam';
import { ModeCtx } from './modeTypes';
import { StageBox } from './StageRow';
import { YouTubeBox, YTControl, youTubeId } from './YouTubeBox';
import { Waterfall, nameColumn, timelineShift } from './Waterfall';
import { Level as LevelT } from '../types';
import { readMidiFile } from '../utils/midiImport';
import { PerfNote } from '../utils/performance';
import { HAND_LABEL, Hand, labelFromChart, loopNotes, autoSplit, firstBar, handFits, pianoNotes, pianoTimeline } from '../utils/pianoPart';
import { beatMs } from '../utils/patternEngine';
import { HitResult, TimingJudge, summarize } from '../utils/timing';

/** What the student plays, as the start screen and the result say it. */
const PART_TEXT: Record<SongPart, { play: string; rule: string; result: string }> = {
  chords: { play: 'Play the chords', rule: 'Any rhythm, any inversion', result: 'Right chord in' },
  bass: { play: 'Play the bass: each chord’s root', rule: 'Each chord’s root, any octave, any rhythm', result: 'Right root in' },
  melody: { play: 'Play a melody', rule: '3 of every 4 notes in the scale', result: 'In the key in' },
  piano: { play: 'Play the piano part', rule: 'Every note counts: half for timing, half for the right notes', result: 'Right notes in' },
};
/** If the video's time jumps more than this from where it should be, the student moved it: the run stops. */
const JUMP_S = 2;

/** How much of the song the strip shows: beats behind the playhead and ahead of it (zoomed in when the song has 8th-note
 *  chords, so their names can be read). */
const STRIP_BACK_ZOOM = 2;
const STRIP_AHEAD_ZOOM = 8;

/**
 * The whole progression laid out left to right, sliding under a fixed playhead (his request): what's playing now sits
 * on the line, what's coming slides in from the right. Bar numbers and section labels ride along; chords already played
 * get a green or red edge.
 */
const ProgressionStrip: React.FC<{
  units: SongUnit[];
  sections: { name: string; unit: number }[];
  beatNow: number;
  beats: number;
  colorOf: (u: SongUnit) => string;
  label: (u: SongUnit) => string;
  numeral: (u: SongUnit) => string;
  graded: (i: number) => boolean;
  done: (i: number) => boolean;
}> = ({ units, sections, beatNow, beats, colorOf, label, numeral, graded: isGraded, done }) => {
  const zoom = units.some((u) => u.chord && u.len < 1 - 1e-6);
  // 6/8 counts 8th notes, so the strip shows half as many beats again (about the same stretch of time as 4/4).
  const k = beats === 6 ? 1.5 : 1;
  const STRIP_BACK = (zoom ? STRIP_BACK_ZOOM : 4) * k;
  const STRIP_AHEAD = (zoom ? STRIP_AHEAD_ZOOM : 14) * k; // beats behind / ahead of the playhead
  const span = STRIP_BACK + STRIP_AHEAD;
  const x = (beat: number) => `${((beat - beatNow + STRIP_BACK) / span) * 100}%`;
  const w = (len: number) => `calc(${(len / span) * 100}% - 4px)`;
  const inView = (a: number, b: number) => b > beatNow - STRIP_BACK - 1 && a < beatNow + STRIP_AHEAD + 1;
  const end = units.length ? units[units.length - 1].at + units[units.length - 1].len : 0;
  const barLines = [];
  for (let b = Math.max(0, Math.floor((beatNow - STRIP_BACK) / beats) * beats); b <= Math.min(end, beatNow + STRIP_AHEAD); b += beats) barLines.push(b);
  return (
    <div className="relative h-[124px] w-full overflow-hidden bg-fall/85" data-testid="song-strip">
      {barLines.map((b) => (
        <div key={b} className="absolute inset-y-0 border-l border-line2/40" style={{ left: x(b) }}>
          <span className="h absolute left-1 top-0.5 text-[11px] text-line2/80">{b / beats + 1}</span>
        </div>
      ))}
      {sections.map((sec) =>
        sec.unit < units.length && inView(units[sec.unit].at, units[sec.unit].at + 1) ? (
          <span key={sec.unit} className="h absolute top-0.5 ml-6 rounded bg-brass px-1.5 text-[12px] text-panel" style={{ left: x(units[sec.unit].at) }}>
            {sec.name}
          </span>
        ) : null,
      )}
      {units.map((u, i) => {
        if (!u.chord || !inView(u.at, u.at + u.len)) return null;
        const past = beatNow >= u.at + u.len;
        const now = beatNow >= u.at && !past;
        const mark = past && isGraded(i) ? (done(i) ? 'ring-4 ring-[#7fb04f]' : 'ring-4 ring-[#c0574f] opacity-60') : '';
        return (
          <div
            key={i}
            className={`h absolute flex flex-col justify-center overflow-hidden rounded-lg ${u.len < 1 ? 'items-center px-0' : 'px-2'} leading-none shadow ${isGraded(i) ? 'top-6 h-[88px]' : 'top-10 h-[60px]'} ${now ? 'ring-4 ring-panel' : ''} ${mark}`}
            style={{ left: `calc(${x(u.at)} + 2px)`, width: w(u.len), background: colorOf(u), color: textOn(colorOf(u)) }}
            data-testid={now ? 'song-now' : undefined}
          >
            <span className={u.len >= 2 ? 'text-[36px]' : u.len >= 1 ? 'text-[22px]' : 'text-[18px]'}>{label(u)}</span>
            {u.len >= 1 && <span className="mt-1 text-[13px] opacity-90">{numeral(u)}</span>}
          </div>
        );
      })}
      {/* The playhead: now. */}
      <div className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-brass shadow-[0_0_8px_rgba(0,0,0,0.6)]" style={{ left: `${(STRIP_BACK / span) * 100}%` }} />
    </div>
  );
};

/** Stopping early still gets a score once this many bars are played (his call). */
export const EARLY_SCORE_BARS = 12;

export interface SongDone {
  right: number;
  total: number;
  part: SongPart;
  /** Stopped early: the bars played (the score covers only those). */
  early?: number;
  /** The piano part: the hand(s) played. */
  hand?: Hand;
  /** Played with the video slowed down (percent). Left out at full speed. */
  speed?: number;
}
/** Video speeds a student can pick (his request: slow the song down to learn it). */
export const SONG_SPEEDS = [0.75, 0.8, 0.85, 0.9, 0.95, 1];

/**
 * Songs lesson: a graded play-along with a YouTube video (his plan). The level's chart says where bar 1 lands in the
 * video and the tempo, so the video's own clock tells which bar is playing. Graded bar by bar (`utils/song.ts`).
 */
export function useSongLevel(ctx: ModeCtx, level: Level, opts: { onFinish: (raw: number, done: SongDone) => void; levels?: LevelT[]; onSwitch?: (id: string) => void }) {
  const song = level.song;
  const beats = song?.beats ?? 4;
  const parsedChart = useMemo(() => (song ? parseChartFull(song.chart, beats) : { units: [], sections: [] }), [song, beats]);
  const units: SongUnit[] = parsedChart.units;
  /** Chords: the scrolling chord strip (default), or falling notes (the blocks show the keys: less to learn from). */
  const [view, setView] = useState<'strip' | 'falling'>('strip');
  const isPiano = song?.part === 'piano';
  // A song with both: the chords level "x" and the piano part level "x-piano" (his toggle).
  const twin = level.id.endsWith('-piano') ? level.id.slice(0, -6) : `${level.id}-piano`;
  const hasTwin = !!opts.levels?.some((l) => l.id === twin);
  // The piano part's MIDI file: loaded only when this level is opened.
  const [midi, setMidi] = useState<{ notes: PerfNote[]; bpm: number; split: number; bar1: number } | null>(null);
  const [midiErr, setMidiErr] = useState('');
  const [hand, setHand] = useState<Hand>('right');
  useEffect(() => {
    setMidi(null);
    setMidiErr('');
    const spec = song?.piano;
    if (!isPiano || !spec) return;
    let gone = false;
    fetch(spec.midi)
      .then((r) => {
        if (!r.ok) throw new Error('missing');
        return r.arrayBuffer();
      })
      .then((buf) => {
        if (gone) return;
        const imp = readMidiFile(buf);
        const notes = pianoNotes(imp, spec.track);
        setMidi({ notes, bpm: imp.bpm, split: spec.split ?? autoSplit(notes), bar1: spec.bar1 ?? firstBar(notes, imp.bpm, song?.beats ?? 4) });
      })
      .catch(() => !gone && setMidiErr('The piano part could not be loaded. Check the internet and open the song again.'));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);
  const fits = (h: Hand) => !!midi && handFits(midi.notes, midi.split, h);
  const useHand: Hand = midi && !fits(hand) && hand === 'both' ? 'right' : hand;
  const timeline = useMemo(
    () => {
      if (!midi || !song) return null;
      const chartBars = units.length ? Math.ceil((units[units.length - 1].at + units[units.length - 1].len) / beats) : 0;
      // A looped file (`loop` bars) repeats to the end of the chart.
      const notes = song.piano?.loop ? loopNotes(midi.notes, song.piano.loop, beats, midi.bpm, chartBars) : midi.notes;
      const t = pianoTimeline(notes, midi.bpm, keyById(song.key), { bar1: midi.bar1, split: midi.split, hand: useHand, beats: song.beats });
      // The piano part stops where the chart does (the tapped timing goes no further).
      const end = units.length ? units[units.length - 1].at + units[units.length - 1].len : Infinity;
      const cut = { ...t, hits: t.hits.filter((h) => h.beat >= -0.01 && h.beat < end - 0.01) };
      // Labels and colours from the chord chart, made exact by what the piano plays (both hands).
      return labelFromChart(cut, units, notes, midi.bpm, midi.bar1, keyById(song.key), song.beats);
    },
    [midi, song, useHand, units, beats],
  );
  const judge = useRef<TimingJudge | null>(null);
  const [results, setResults] = useState<(HitResult | undefined)[]>([]);
  const [lit, setLit] = useState<Set<number> | undefined>(undefined);
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;
  const loose = !!song && isLoose(song);
  const key = keyById(song?.key ?? 'C');
  const falling = song?.part === 'chords' && view === 'falling';
  const fallTimeline = useMemo(
    () => (falling && song ? chartTimeline(units, keyById(song.key), ctx.viewStart, ctx.viewStart + keyCount() - 1, song.bpm, beats) : null),
    [falling, song, units, ctx.viewStart],
  );
  const scale = useMemo(() => (song ? melodyPcs(song, song.scale ? JAM_MODES.find((m) => m.id === song.scale)?.steps : undefined) : []), [song]);
  const videoId = song ? youTubeId(song.video) : null;
  const control = useRef<YTControl | null>(null);
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const [clicks, setClicks] = useState(false);
  const [note, setNote] = useState('');
  /** Beats from bar 1 (negative = before it), refreshed for the screen. */
  const [beatNow, setBeatNow] = useState(-99);
  const tallies = useRef<UnitTally[]>([]);
  const [, bump] = useState(0);
  const playing = useRef(false);
  const anchor = useRef({ v: 0, p: 0 });
  const lastClick = useRef(-99);
  const finishRef = useRef(opts.onFinish);
  finishRef.current = opts.onFinish;

  // One steady tempo, or the teacher's tapped bars for songs not recorded to a click (`songClock`).
  const clock = useMemo(() => (song ? songClock(song) : null), [song]);
  /** Where the video is now (seconds), smoothed between YouTube's own time reports. */
  /**
   * A song that starts right at the top has no room for two bars before bar 1, so Start clicks a count-in first and
   * then starts the video on time. Until then (`leadUntil`, performance.now() ms) the song's clock runs on its own,
   * from before 0:00.
   */
  const leadUntil = useRef(0);
  const leadTimer = useRef<number | undefined>(undefined);
  const inLead = (at = performance.now()) => at < leadUntil.current;
  /** The video's speed: video seconds per real second. */
  const [speed, setSpeed] = useState(1);
  const rate = useRef(1);
  const videoNow = (at = performance.now()) => (playing.current || inLead(at) ? anchor.current.v + ((at - anchor.current.p) / 1000) * rate.current : anchor.current.v);
  const slow = () => (rate.current < 1 ? { speed: Math.round(rate.current * 100) } : {});
  const beatAt = (seconds: number) => (clock ? clock.beatAt(seconds) : -99);
  /** The song beat a played key belongs to: the video's time, less the student's latency. */
  const playedBeat = () => beatAt(videoNow(performance.now() - ctx.latency));

  /** Stop: after EARLY_SCORE_BARS bars, score what was played so far; before that, just stop. */
  const stopButton = () => {
    control.current?.pause();
    const beat = beatNow;
    if (!song || beat < EARLY_SCORE_BARS * beats) {
      stop();
      return;
    }
    const playedBars = Math.floor(beat / beats);
    if (judge.current && timeline) {
      judge.current.tick(videoNow() * 1000);
      const sum = summarize(judge.current.results.filter((_, i) => timeline.hits[i].beat + timeline.hits[i].dur <= beat));
      stop();
      finishRef.current(sum.raw, { right: sum.notesRight, total: sum.total, part: 'piano', early: playedBars, hand: useHand, ...slow() });
      return;
    }
    const k = units.findIndex((u) => u.at + u.len > beat + 1e-6);
    const n = k < 0 ? units.length : k;
    const sc = songScore(song.part, units.slice(0, n), tallies.current.slice(0, n), loose);
    stop();
    finishRef.current(sc.raw, { right: sc.right, total: sc.total, part: song.part, early: playedBars, ...slow() });
  };
  const stop = (msg = '') => {
    judge.current = null;
    setLit(undefined);
    window.clearTimeout(leadTimer.current);
    leadUntil.current = 0;
    runningRef.current = false;
    setRunning(false);
    setNote(msg);
  };
  // A new level: back to the start screen.
  useEffect(() => {
    stop();
    setBeatNow(-99);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  /** Mark the unit a moment belongs to, from what's held (chords) or the key just pressed (bass, melody). */
  const judgeUnit = (beat: number, pressed?: number) => {
    if (!song || !runningRef.current || isPiano) return;
    if (song.part !== 'melody') {
      // Chords and bass: the unit playing now, and on loose songs the ones just before and after too.
      for (const i of unitsNear(units, beat, loose)) {
        const u = units[i];
        const t = (tallies.current[i] ??= emptyTally());
        if (!u.chord || t.ok) continue;
        if (song.part === 'chords' ? chordOk(ctx.getHeld(), u.chord) : pressed !== undefined && pc(pressed) === u.chord.root) t.ok = true;
      }
      return;
    }
    const i = unitAt(units, beat);
    if (i < 0) return;
    const t = (tallies.current[i] ??= emptyTally());
    if (pressed !== undefined) {
      {
        t.notes++;
        if (scale.includes(pc(pressed))) t.inKey++;
      }
    }
  };
  const judgeRef = useRef(judgeUnit);
  judgeRef.current = judgeUnit;
  useEffect(
    () =>
      ctx.subscribeNotes((e) => {
        if (!runningRef.current) return;
        // The piano part: every key press goes to the timing judge, on the video's clock (ms).
        if (judge.current) {
          if (e.on) judge.current.press(videoNow() * 1000, e.midi);
          return;
        }
        judgeRef.current(playedBeat(), e.on ? e.midi : undefined);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.subscribeNotes],
  );

  // The song's clock: follow the video, judge held chords, click along if asked, and end after the last bar.
  useEffect(() => {
    if (!running || !song) return;
    const last = units[units.length - 1];
    const endBeat = isPiano ? (timeline ? Math.max(...timeline.hits.map((h) => h.beat + h.dur), 0) : 0) : last ? last.at + last.len : 0;
    let litKey = '';
    const id = window.setInterval(() => {
      const c = control.current;
      if (!c) return;
      const now = performance.now();
      const rep = c.time();
      const est = videoNow(now);
      const pianoTick = (beat: number) => {
        const tl = judge.current ? timeline : fallTimeline;
        if (!tl) return;
        judge.current?.tick(videoNow(now) * 1000);
        // The keys of the notes now falling onto the line light up, in the octave the blocks show them.
        const h = tl.hits.find((x) => beat >= x.beat - 0.1 && beat < x.beat + x.dur * 0.9);
        const k = h ? h.notes.join() : '';
        if (k !== litKey) {
          litKey = k;
          const shift = timelineShift(tl.hits, viewRef.current);
          setLit(h ? new Set(h.notes.map((n) => n + shift)) : undefined);
        }
      };
      if (inLead(now)) {
        // The count-in before the video starts: the clock runs on its own.
        const beat = beatAt(videoNow(now));
        pianoTick(beat);
        setBeatNow(beat);
        return;
      }
      if (Math.abs(rep - est) > JUMP_S && playing.current) {
        c.pause();
        stop('The video jumped, so the run stopped. Press Start to go again from the top.');
        return;
      }
      // YouTube may round the speed asked for: follow the speed it really plays at.
      const real = c.rate();
      if (playing.current && Math.abs(real - rate.current) > 0.01) {
        anchor.current = { v: rep, p: now };
        rate.current = real;
      }
      if (!playing.current || Math.abs(rep - est) > 0.3) anchor.current = { v: rep, p: now };
      const beat = beatAt(videoNow(now));
      judgeRef.current(beatAt(videoNow(now - ctx.latency)));
      pianoTick(beat);
      // Clicks along (a check that the chart lines up, or a help): each beat scheduled just before it's due.
      if (clicks && playing.current) {
        const next = Math.floor(beat) + 1;
        const wait = clock ? clock.secAt(next) - videoNow(now) : 1;
        if (next > lastClick.current && wait / rate.current < 0.12) {
          lastClick.current = next;
          ctx.engine.clickAt(ctx.engine.perfToAudio(now + (wait * 1000) / rate.current), ((next % beats) + beats) % beats === 0 ? 0 : 1);
        }
      }
      setBeatNow(beat);
      if (beat >= endBeat + 0.25) {
        c.pause();
        runningRef.current = false;
        setRunning(false);
        setLit(undefined);
        if (judge.current) {
          judge.current.tick(Infinity);
          const sum = summarize(judge.current.results);
          judge.current = null;
          finishRef.current(sum.raw, { right: sum.notesRight, total: sum.total, part: 'piano', hand: useHand, ...slow() });
          return;
        }
        const s = songScore(song.part, units, tallies.current, loose);
        finishRef.current(s.raw, { right: s.right, total: s.total, part: song.part, ...slow() });
      }
    }, 25);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, song, units, clicks, timeline, fallTimeline]);
  // Leaving the level or the tab: stop the video.
  useEffect(
    () => () => {
      window.clearTimeout(leadTimer.current);
      control.current?.pause();
    },
    [],
  );

  const start = () => {
    const c = control.current;
    if (!song || !c) {
      setNote('The video is still loading. Try Start again in a moment.');
      return;
    }
    if (isPiano && !timeline) {
      setNote(midiErr || 'The piano part is still loading. Try Start again in a moment.');
      return;
    }
    if (isPiano && timeline) {
      const expected = timeline.hits.map((h) => ({ t: clock!.secAt(h.beat) * 1000, pcs: h.pcs }));
      const res: (HitResult | undefined)[] = expected.map(() => undefined);
      setResults(res);
      judge.current = new TimingJudge(
        expected,
        ctx.latency,
        (i, r) => {
          res[i] = r;
          setResults([...res]);
        },
        { getHeld: ctx.getHeld },
      );
    } else judge.current = null;
    ctx.stopMetronome();
    void ctx.engine.unlock();
    rate.current = speed;
    c.setRate(speed);
    tallies.current = units.map(() => emptyTally());
    lastClick.current = -99;
    const want = song.start ?? clock!.secAt(-2 * beats);
    const from = Math.max(0, want);
    const now = performance.now();
    window.clearTimeout(leadTimer.current);
    if (song.start === undefined && want < -0.05) {
      // Not enough video before bar 1: click the count-in, then start the video at 0:00 right on time.
      const lead = -want;
      leadUntil.current = now + (lead * 1000) / speed;
      anchor.current = { v: want, p: now };
      c.seekTo(0);
      c.pause();
      for (let b = -2 * beats; clock!.secAt(b) < -0.01; b++) {
        const t = now + ((clock!.secAt(b) - want) * 1000) / speed;
        ctx.engine.clickAt(ctx.engine.perfToAudio(t), ((b % beats) + beats) % beats === 0 ? 0 : 1);
        lastClick.current = b;
      }
      leadTimer.current = window.setTimeout(() => {
        if (runningRef.current) c.play();
      }, (lead * 1000) / speed - 60);
    } else {
      leadUntil.current = 0;
      anchor.current = { v: from, p: now };
      c.seekTo(from);
      c.play();
    }
    setNote('');
    setBeatNow(beatAt(Math.min(from, want)));
    runningRef.current = true;
    setRunning(true);
    bump((n) => n + 1);
  };

  if (!song || !videoId) return { stage: <div className="p-6 text-line2">This song has no video yet.</div>, running: false, lit: undefined as Set<number> | undefined, stop: () => stop() };

  const text = PART_TEXT[song.part];
  const colorOf = (u: SongUnit) => (u.chord ? (diatonic(key).find((d) => sameFamily(d.chord, u.chord!))?.color ?? '#66584a') : '#3a2f24');
  const label = (u: SongUnit) => (!u.chord ? 'N.C.' : song.part === 'bass' ? pcName(u.chord.root, key.flats) : chordName(u.chord));
  const cur = unitAt(units, beatNow);
  // The start screen: each chord once, in the order it first comes (bass: each root once).
  const used = units.filter((u, i) => u.chord && units.findIndex((x) => (song.part === 'bass' ? x.chord?.root === u.chord!.root : x.text === u.text)) === i);
  const done = (i: number) => (song.part === 'melody' ? melodyOk(tallies.current[i] ?? emptyTally()) : !!tallies.current[i]?.ok);
  const sofar = units.map((u, i) => ({ u, i })).filter(({ u, i }) => graded(song.part, u, loose) && (cur < 0 ? beatNow >= u.at + u.len : i < cur));
  const right = sofar.filter(({ i }) => done(i)).length;
  const toGo = Math.ceil(-beatNow);

  const video = (
    <div className={`pointer-events-auto absolute inset-0 flex items-center justify-center ${running ? 'opacity-60' : 'opacity-35'}`} data-testid="song-video">
      <div className={ctx.phone ? 'absolute inset-0' : 'h-full max-h-full'}>
        <YouTubeBox
          cover={ctx.phone}
          videoId={videoId}
          volume={1}
          control={control}
          keys={running}
          onPlayState={(on, seconds) => {
            playing.current = on;
            if (on) leadUntil.current = 0; // the video took over from the count-in
            else if (inLead()) return; // paused at 0:00 waiting for the count-in: keep its clock
            anchor.current = { v: seconds, p: performance.now() };
          }}
        />
      </div>
    </div>
  );

  const pianoDone = results.filter((r) => !!r);
  const pianoRight = pianoDone.filter((r) => r!.notesRight).length;
  const stage = running && isPiano && timeline ? (
    <div className="relative h-full w-full overflow-hidden" data-testid="song-run">
      {video}
      <div className="pointer-events-none absolute inset-y-0 left-[2px] right-[2px] z-10">
        <Waterfall timeline={timeline} tempo={song.bpm} startAt={0} now={() => beatAt(videoNow(performance.now() - ctx.latency)) * beatMs(song.bpm)} viewStart={ctx.viewStart} screen="blocks" results={results} gutter={nameColumn(timeline)} />
      </div>
      {beatNow < 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center">
          <div className="h rounded-xl bg-fall/85 px-5 py-2 text-center text-panel" data-testid="song-countdown">
            <div className="text-[15px] text-line2">
              {text.play}: {HAND_LABEL[useHand].toLowerCase()}
            </div>
            <div className="text-[44px] leading-none">{toGo <= beats ? toGo : 'Get ready'}</div>
          </div>
        </div>
      )}
      <div className="absolute right-3 top-2 z-10 flex items-center gap-3">
        <span className="h rounded-md bg-fall/85 px-2 py-1 text-[15px] text-panel" data-testid="song-score">
          {pianoRight} of {pianoDone.length} notes
        </span>
        <button className="btn btn-dark px-3 py-1" onClick={stopButton} data-testid="song-stop">
          {beatNow >= EARLY_SCORE_BARS * beats ? '■ Stop and get my score' : '■ Stop'}
        </button>
      </div>
    </div>
  ) : running ? (
    <div className="relative h-full w-full overflow-hidden" data-testid="song-run">
      {video}
      {falling && fallTimeline ? (
        <div className="pointer-events-none absolute inset-y-0 left-[2px] right-[2px] z-10">
          <Waterfall timeline={fallTimeline} tempo={song.bpm} startAt={0} now={() => beatAt(videoNow(performance.now() - ctx.latency)) * beatMs(song.bpm)} viewStart={ctx.viewStart} screen="blocks" results={[]} gutter={nameColumn(fallTimeline)} />
        </div>
      ) : song.part === 'melody' ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center">
          <div className="h rounded-md bg-fall/80 px-3 py-1 text-[22px] text-panel">Melody in {key.label}</div>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2">
          <ProgressionStrip
            units={units}
            sections={parsedChart.sections}
            beatNow={beatNow}
            beats={beats}
            colorOf={colorOf}
            label={label}
            numeral={(u) => (u.chord ? (diatonic(key).find((d) => sameFamily(d.chord, u.chord!))?.numeral ?? '') : '')}
            graded={(i) => graded(song.part, units[i], loose)}
            done={done}
          />
        </div>
      )}
      {beatNow < 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
          <div className="h rounded-xl bg-fall/85 px-5 py-2 text-center text-panel" data-testid="song-countdown">
            <div className="text-[15px] text-line2">{text.play}{song.part === 'melody' ? ` in ${key.label}` : ''}</div>
            <div className="text-[44px] leading-none">{toGo <= beats ? toGo : 'Get ready'}</div>
          </div>
        </div>
      )}
      <div className="absolute bottom-2 right-3 z-10 flex items-center gap-3">
        <span className="h rounded-md bg-fall/85 px-2 py-1 text-[15px] text-panel" data-testid="song-score">
          {right} of {sofar.length} {song.part === 'melody' ? 'bars' : 'chords'}
        </span>
        <button className="btn btn-dark px-3 py-1" onClick={stopButton} data-testid="song-stop">
          {beatNow >= EARLY_SCORE_BARS * beats ? '■ Stop and get my score' : '■ Stop'}
        </button>
      </div>
    </div>
  ) : (
    <div className="relative h-full w-full overflow-hidden">
      {video}
      <div className="absolute inset-0 z-10 bg-fall/55">
        <StageBox phone={ctx.phone} className="gap-2 px-6" testid="song-start">
          <div className="h text-[14px] tracking-wide text-brass" data-testid="song-title">
            {level.title.replace(' · piano part', '')} · Key of {key.label}
          </div>
          <div className="h text-[28px] leading-tight text-panel">{level.blurb}</div>
          {hasTwin && opts.onSwitch && (
            <div className="flex gap-1" role="radiogroup" aria-label="What to play" data-testid="song-what">
              {(
                [
                  ['chords', 'The chords'],
                  ['piano', 'The piano part'],
                ] as const
              ).map(([w, label]) => {
                const on = (w === 'piano') === isPiano;
                return (
                  <button
                    key={w}
                    role="radio"
                    aria-checked={on}
                    className={`btn px-3 py-1 text-[14px] ${on ? 'btn-brass' : 'btn-dark'}`}
                    onClick={(e) => {
                      if (!on) opts.onSwitch!(twin);
                      e.currentTarget.blur();
                    }}
                    data-testid={`song-what-${w}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {isPiano ? (
            <div className="flex flex-col items-center gap-1 text-[15px] text-line2">
              <div className="flex gap-1" role="radiogroup" aria-label="Which hand" data-testid="song-hands">
                {(['right', 'left', 'both'] as const).map((h) => {
                  const ok = fits(h) || h !== 'both';
                  return (
                    <button
                      key={h}
                      role="radio"
                      aria-checked={useHand === h}
                      disabled={!midi || !ok}
                      className={`btn px-3 py-1 text-[14px] ${useHand === h ? 'btn-brass' : 'btn-dark'} disabled:opacity-40`}
                      onClick={(e) => {
                        setHand(h);
                        e.currentTarget.blur();
                      }}
                      title={ok ? undefined : `Both hands are too far apart for ${keyCount()} keys on this song`}
                      data-testid={`song-hand-${h}`}
                    >
                      {HAND_LABEL[h]}
                    </button>
                  );
                })}
              </div>
              {midiErr ? <div className="text-panel">{midiErr}</div> : !midi ? <div>Loading the piano part…</div> : null}
              <div className="text-[14px]">
                Half timing, half right notes · no pass mark{midi && !fits('both') ? ` · both hands need ${handFits(midi.notes, midi.split, 'both', 49) ? 'a bigger Piano size (right panel)' : 'more than 49 keys'}` : ''}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 text-line2">
              {song.part === 'melody' ? (
                <div className="h text-[26px] text-panel">Melody in {key.label}</div>
              ) : (
                <div className="flex max-w-[640px] flex-wrap justify-center gap-2" data-testid="song-chords">
                  {used.map((u) => {
                    const d = diatonic(key).find((x) => sameFamily(x.chord, u.chord!));
                    return (
                      <div key={u.text} className="h flex min-w-[64px] flex-col items-center rounded-lg px-3 py-1.5 leading-none shadow" style={{ background: colorOf(u), color: textOn(colorOf(u)) }}>
                        <span className="text-[30px]">{song.part === 'bass' ? pcName(u.chord!.root, key.flats) : u.text}</span>
                        {d && <span className="mt-1 text-[13px] opacity-90">{d.numeral}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="text-[14px]">
                {text.rule} · {level.pass}% to pass
              </div>
              {song.part === 'chords' && (
                <div className="flex items-center gap-1 text-[13px]" role="radiogroup" aria-label="What to show" data-testid="song-view">
                  <span className="mr-1">Show:</span>
                  {(
                    [
                      ['strip', 'Chord names'],
                      ['falling', 'Falling notes (easier, but you learn less)'],
                    ] as const
                  ).map(([v, l]) => (
                    <button
                      key={v}
                      role="radio"
                      aria-checked={view === v}
                      className={`btn px-2 py-0.5 text-[13px] ${view === v ? 'btn-brass' : 'btn-dark'}`}
                      onClick={(e) => {
                        setView(v);
                        e.currentTarget.blur();
                      }}
                      data-testid={`song-view-${v}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-1 text-[13px] text-line2" role="radiogroup" aria-label="Video speed" data-testid="song-speed">
            <span className="mr-1">Speed:</span>
            {SONG_SPEEDS.map((r) => (
              <button
                key={r}
                role="radio"
                aria-checked={speed === r}
                className={`btn px-2 py-0.5 text-[13px] ${speed === r ? 'btn-brass' : 'btn-dark'}`}
                onClick={(e) => {
                  setSpeed(r);
                  e.currentTarget.blur();
                }}
                data-testid={`song-speed-${Math.round(r * 100)}`}
              >
                {r === 1 ? 'Full' : `${Math.round(r * 100)}%`}
              </button>
            ))}
            {speed < 1 && <span className="ml-1">(your score shows the speed)</span>}
          </div>
          <label className="flex items-center gap-2 text-[14px] text-line2">
            <input type="checkbox" checked={clicks} onChange={(e) => { setClicks(e.target.checked); e.currentTarget.blur(); }} data-testid="song-clicks" />
            Clicks along with the beat
          </label>
          {note && <div className="max-w-[560px] rounded-lg bg-tint2 px-3 py-1 text-[14px] text-wal2" data-testid="song-note">{note}</div>}
          <button className="btn btn-brass mt-1 text-[18px]" data-testid="start" onClick={start}>
            Start
          </button>
        </StageBox>
      </div>
    </div>
  );

  // The chord-name column (fixed for the song and view, so the piano doesn't jump when the song starts).
  const gutter = isPiano ? nameColumn(timeline) : falling ? nameColumn(fallTimeline) : 0;
  return { gutter, stage, running, lit: isPiano || falling ? lit : undefined, stop: () => { control.current?.pause(); stop(); } };
}
