import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Level, ScreenHelp } from '../types';
import { Timeline, beatMs, buildTimeline, chordSummary, hitAlt } from '../utils/patternEngine';
import { HitResult, NotesCheck, TimingJudge, TimingSummary, pitchClassCheck, steadyOffset, summarize } from '../utils/timing';
import { chordName, chordPcs, diatonic, moveDistance, moveSizes, parseChord } from '../utils/chords';
import { GROOVES, Groove, TRACKS, kickFollows, padChords } from '../audio/groove';
import { MidiSong, loadMidiSong, midiTimeline } from '../utils/midiSong';
import { playMidiBand, preloadBand } from '../audio/midiBand';
import { keyCount, pc } from '../utils/music';
import { ModeCtx } from './modeTypes';
import { Waterfall, nameColumn, timelineShift } from './Waterfall';
import { MiniKeys } from './MiniKeys';
import { Col, StageBox } from './StageRow';
import { useNoteListener } from './chordInput';

/** Easiest to hardest. A level's `screen` is the most help allowed; students can take less. ("Nothing (memory)" was
 *  removed at his request: it doesn't make sense for a waterfall.) */
export const SCREEN_ORDER: ScreenHelp[] = ['blocks', 'names'];
const SCREEN_LABEL: Record<ScreenHelp, string> = { blocks: 'Falling Note Blocks', names: 'Chord Names Only' };
const COUNT_IN = 4;
const LEAD_MS = 350;
/** The groove's level in timed levels and Learn: Pop 25% louder (his call), the rest as made. */
/** Playing a part for the student: notes are handed to the audio clock this long before they sound. */
export const SCHED_MS = 150;
export const grooveLevel = (id: string) => (id === 'pop' ? Math.sqrt(1.25) : 1);
/** The fastest a student may push a level's tempo. */
const MAX_TEMPO_UP = 60;

type Phase = 'idle' | 'count' | 'run' | 'listen';

/**
 * Progression Play (SPEC section 5): play a pattern in time with the waterfall. A count-in of 4 wood-block clicks,
 * then the clicks keep the beat. Each hit is graded for timing (Perfect / Good / Miss) and notes; the grade is half of
 * each (`utils/timing.ts`). "Listen first" plays it through without grading.
 */
export function usePlayLevel(
  ctx: ModeCtx,
  level: Level,
  opts: {
    minTempo?: number;
    onFinish: (raw: number, summary: TimingSummary, settings: { tempo: number; screen: ScreenHelp; shapes: boolean; speed?: number }, detail: { results: (HitResult | undefined)[]; timeline: Timeline }) => void;
    /** Each hit as it's judged (Reps counts clean loops as they go by). */
    onResult?: (i: number, r: HitResult, timeline: Timeline) => void;
    /** Shown on the start screen instead of the level's blurb (Reps: the last set's result). */
    blurb?: React.ReactNode;
    /** Shown instead of the chords-and-bars line (Reps: "C – F – G – C, looped"). */
    summary?: string;
    /** false: no Backing (groove / clicks) toggle on the start screen; the screen picks the groove itself (Reps). */
    backingPick?: boolean;
  },
) {
  const pattern = level.pattern;
  // A MIDI song (his tracks): its part falls and is graded; the rest of the file plays as the band. Loaded when opened.
  const midiTrack = level.midiTrack ? TRACKS.find((t) => t.id === level.midiTrack) : undefined;
  const [song, setSong] = useState<MidiSong | null>(null);
  const [songErr, setSongErr] = useState('');
  useEffect(() => {
    setSong(null);
    setSongErr('');
    if (!midiTrack) return;
    let gone = false;
    void preloadBand(ctx.engine);
    loadMidiSong(midiTrack)
      .then((s) => !gone && setSong(s))
      .catch(() => !gone && setSongErr('This song could not be loaded. Check the connection and try again.'));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);
  /** A MIDI song: its own tempo is full speed; students may slow it down to the track's `minSpeed` (default 50%). */
  const songBpm = song?.bpm ?? 0;
  // The level's own tempo (where it starts); `slower` lets students go that many BPM below it (his call, Lesson 8).
  const levelTempo = Math.max(pattern?.tempo ?? 80, opts.minTempo ?? 0);
  const floorTempo = midiTrack ? Math.max(Math.round(songBpm * (midiTrack.minSpeed ?? 0.5)), opts.minTempo ?? 0) : Math.max((pattern?.tempo ?? 80) - (level.slower ?? 0), opts.minTempo ?? 0);
  const maxTempo = midiTrack ? Math.max(floorTempo, songBpm) : levelTempo + MAX_TEMPO_UP;
  /** − / +: 5 BPM, or for a MIDI song 5% of its speed (96 BPM -> 91, 86, 82, 77, 72 = 75%...). */
  const stepTempo = (t: number, dir: 1 | -1) => (midiTrack && songBpm ? Math.round(songBpm * (Math.round((t / songBpm) * 20) + dir) / 20) : t + 5 * dir);
  const [tempo, setTempo] = useState(midiTrack ? floorTempo : levelTempo);
  const [screen, setScreen] = useState<ScreenHelp>(level.screen ?? 'blocks');
  const [phase, setPhase] = useState<Phase>('idle');
  const [startAt, setStartAt] = useState<number | null>(null);
  const [results, setResults] = useState<(HitResult | undefined)[]>([]);
  const [pop, setPop] = useState<{ text: string; kind: 'perfect' | 'good' | 'off' | 'miss'; id: number } | null>(null);
  const [count, setCount] = useState(0);
  const [litNow, setLitNow] = useState<Set<number> | undefined>(undefined);
  /**
   * The chord shape helper (SPEC section 5): two small keyboards with this chord's keys and the next chord's. Chord
   * patterns only, Chromebooks only (no room on a phone). An assignment can fix it on or hide it; the code records it.
   */
  const shapesRule = ctx.assignment?.shapes ?? 'choose';
  const hasChords = !!pattern && ['block', 'bassChord', 'broken', 'brokenSplit'].includes(pattern.texture);
  // Only with Chord Names Only (the falling blocks already show the shape), and not in Chord rhythms, where inversions
  // are part of the point (his call: the shapes steer students away from them).
  const shapesAllowed = hasChords && !ctx.phone && shapesRule !== 'off' && screen === 'names' && ctx.lesson.id !== 'lesson-rhythm';
  const [shapesPick, setShapesPick] = useState(false);
  const shapes = shapesAllowed && (shapesRule === 'on' || shapesPick);
  const [barNow, setBarNow] = useState(-1);
  /** Levels with a groove: play along with drums and bass (the default), or just the clicks. */
  const [withGroove, setWithGroove] = useState(true);
  /** Levels that let the student pick the groove (`grooves`): the pick, starting on the level's own. */
  const [groovePick, setGroovePick] = useState(level.groove);
  const grooveStyle = groovePick ? GROOVES.find((g) => g.id === groovePick) : undefined;
  const judge = useRef<TimingJudge | null>(null);
  /** Ends the run now and grades it (Reps: the goal was reached before the end of the timeline). */
  const finishRef = useRef<() => void>(() => {});
  const stopClicks = useRef<() => void>(() => {});
  const timers = useRef<number[]>([]);
  /** Every key pressed in a run, for `fill` levels. */
  const fillPresses = useRef<{ t: number; midi: number }[]>([]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  // A new level: back to its own starting settings.
  useEffect(() => {
    setTempo(midiTrack ? Math.max(floorTempo, songBpm) : levelTempo);
    setScreen(level.screen ?? 'blocks');
    setGroovePick(level.groove);
    // Backing chords on another sound (the Electric Piano under the bass): load it now, while the start screen shows.
    if (level.keys) void ctx.engine.preload(level.keys);
    // A groove or a MIDI band: load the drum kit now too.
    if (level.groove || level.grooves?.length || level.midiTrack) Groove.preloadKit(GROOVES.find((g) => g.id === level.groove)?.kit);
    stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id, floorTempo, songBpm]);

  // The groove picked outside the start screen (Reps' Backing list; its level id stays the same): follow it.
  useEffect(() => {
    setGroovePick(level.groove);
    setWithGroove(true);
    if (level.groove) Groove.preloadKit(GROOVES.find((g) => g.id === level.groove)?.kit);
  }, [level.groove]);

  const timeline: Timeline | null = useMemo(() => (pattern ? buildTimeline(pattern, tempo) : song ? midiTimeline(song, tempo) : null), [pattern, song, tempo]);

  const stop = () => {
    stopClicks.current();
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    judge.current = null;
    ctx.engine.allOff();
    setPhase('idle');
    setStartAt(null);
    setLitNow(undefined);
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (listenOnly: boolean) => {
    if (!timeline) return;
    stop();
    ctx.stopMetronome();
    void ctx.engine.unlock();
    const bm = beatMs(tempo);
    // Everything follows the clicks as they are HEARD (audio clock + the device's output delay), so the blocks land on
    // the line with the click and a key played with the click is on time.
    let firstHeardAt: number;
    const backing = grooveStyle && withGroove ? grooveStyle : level.pad ? GROOVES.find((g) => g.id === 'click') : undefined;
    if (song) {
      // A MIDI song: a bar of clicks to count in, then the band (every other part of the file, drums too) carries the beat.
      const clicks = ctx.engine.scheduleBeatClicks(LEAD_MS, COUNT_IN, tempo);
      firstHeardAt = clicks.firstHeardAt;
      const stopBand = playMidiBand(ctx.engine, song, firstHeardAt + COUNT_IN * bm, tempo / song.bpm);
      stopClicks.current = () => {
        clicks.cancel();
        stopBand();
      };
    } else if (backing) {
      // A groove (drums + bass on each bar's root) with its own bar of clicks to count in. It loops; Stop ends it.
      const g = Groove.get();
      g.setLevel(grooveLevel(backing.id));
      const roots = timeline.bars.map((b) => parseChord(b.symbol)?.root ?? timeline.key.tonic);
      const style = level.grooveBass === false ? { ...backing, bass: [] } : backing;
      // Riff levels: soft chords low under the line, with the groove or the clicks.
      // It ends on the 1 after the last bar (or on the bass line's last note): one kick, the home root (and the home
      // chord under a riff), then silence. It used to loop on until the result came up (his report).
      const home = diatonic(timeline.key)[0];
      const end = {
        beat: pattern?.end ? pattern.bars * 4 : timeline.beats,
        root: home.chord.root,
        ...(level.pad ? { chord: padChords([chordName(home.chord)])[0] } : {}),
      };
      const beat1 = g.startGroove(style, tempo, roots, LEAD_MS / 1000, -COUNT_IN, level.pad ? padChords(timeline.bars.map((b) => b.symbol)) : undefined, pattern ? kickFollows(backing.id, pattern) : undefined, end);
      stopClicks.current = () => g.stop();
      firstHeardAt = beat1 - COUNT_IN * bm;
    } else {
      const clicks = ctx.engine.scheduleBeatClicks(LEAD_MS, COUNT_IN + timeline.beats, tempo);
      stopClicks.current = clicks.cancel;
      firstHeardAt = clicks.firstHeardAt;
    }
    const heard = firstHeardAt - performance.now();
    const t0 = firstHeardAt + COUNT_IN * bm;
    if (level.keys) {
      // Backing chords on their own sound (the Electric Piano), one per bar, on the audio clock.
      const id = level.keys;
      padChords(timeline.bars.map((b) => b.symbol)).forEach((c, bar) => {
        const notes = c.map((m) => m + 12);
        const on = t0 + bar * 4 * bm;
        const off = on + 3.9 * bm;
        timers.current.push(window.setTimeout(() => notes.forEach((m) => ctx.engine.noteOnWith(id, m, 0.45, ctx.engine.perfToAudio(on))), on - performance.now() - SCHED_MS));
        timers.current.push(window.setTimeout(() => notes.forEach((m) => ctx.engine.noteOffWith(id, m, ctx.engine.perfToAudio(off))), off - performance.now() - SCHED_MS));
      });
    }
    setStartAt(t0);
    setResults(timeline.hits.map(() => undefined));
    fillPresses.current = [];
    setPop(null);
    setPhase(listenOnly ? 'listen' : 'count');
    // Count-in numbers on the Stage: 1, 2, 3, 4 with the clicks, like counting a band in.
    for (let i = 0; i < COUNT_IN; i++) timers.current.push(window.setTimeout(() => setCount(i + 1), heard + i * bm));
    timers.current.push(window.setTimeout(() => setPhase((p) => (p === 'count' ? 'run' : p)), heard + COUNT_IN * bm - 120));
    if (listenOnly) {
      // The app plays it, keys lit, nothing graded. Each note is scheduled on the audio clock a little ahead
      // (SCHED_MS), so it lands exactly with the groove/clicks even when the Chromebook is busy drawing (a plain
      // timer fired late: his "listen first is late on every note").
      for (const h of timeline.hits) {
        const on = t0 + h.beat * bm;
        const off = t0 + (h.beat + h.dur * 0.92) * bm;
        timers.current.push(window.setTimeout(() => h.notes.forEach((n) => ctx.engine.noteOn(n, 0.7, ctx.engine.perfToAudio(on))), on - performance.now() - SCHED_MS));
        timers.current.push(window.setTimeout(() => setLitNow(new Set(h.notes)), on - performance.now()));
        timers.current.push(window.setTimeout(() => h.notes.forEach((n) => ctx.engine.noteOff(n, ctx.engine.perfToAudio(off))), off - performance.now() - SCHED_MS));
      }
    } else {
      // Root-only hits in a chord pattern (root, then chord) also accept the whole chord in any inversion: with Chord
      // Names Only you can't see it's just the root. Wrong chords can be fixed for half the chord's length (at least 0.4 s).
      const expected = timeline.hits.map((h) => ({
        t: t0 + h.beat * bm,
        pcs: h.pcs,
        ...(pattern && hitAlt(pattern.texture, h) ? { alt: hitAlt(pattern.texture, h) } : {}),
        slideMs: Math.max(400, h.dur * bm * 0.5),
      }));
      // For browser tests: when each hit is due and its keys (no student data).
      (window as unknown as { __play?: unknown }).__play = timeline.hits.map((h, i) => ({ t: expected[i].t, notes: h.notes, dur: h.dur * bm }));
      const results: (HitResult | undefined)[] = timeline.hits.map(() => undefined);
      let id = 0;
      // Smooth levels: the right chord AND a smooth move from the chord the student just played. The smoothest move is
      // full credit for notes, the second-smoothest 0.75 ("Almost smooth"), anything bigger is "Not smooth": the right
      // notes still earn 25% of the chord (his call). So "Chord Names Only" really tests smooth moving. The first chord
      // (or one after a gap) can be any voicing.
      const byNames = pitchClassCheck(expected);
      let prev: number[] | null = null;
      const smooth = pattern?.voicing === 'smoothest';
      const checkNotes: NotesCheck = (i, keys) => {
        const basic = byNames(i, keys);
        if (!smooth || basic.credit === 0) return basic;
        const notes = [...new Set(keys)].sort((a, b) => a - b);
        const chord = parseChord(timeline.bars[timeline.hits[i].bar]?.symbol ?? '');
        let res: { credit: number; why?: string; partial?: number } = { credit: 1 };
        if (prev && chord) {
          const size = chordPcs(chord).length; // 3 for triads, 4 for 7th chords
          const moved = moveDistance(prev, notes.slice(0, size));
          // Only moves that fit on the piano keys on screen count as the smoothest.
          const sizes = moveSizes(prev, chord, [ctx.viewStart, ctx.viewStart + keyCount() - 1]);
          res =
            notes.length === size && moved <= sizes[0]
              ? { credit: 1 }
              : notes.length === size && moved <= (sizes[1] ?? sizes[0])
                ? { credit: 0.75, why: 'Almost smooth' }
                : { credit: 1, why: 'Not smooth', partial: 0.25 };
        }
        if (res.credit > 0) prev = notes;
        return res;
      };
      judge.current = new TimingJudge(
        expected,
        ctx.latency,
        (i, r) => {
          results[i] = r;
          setResults([...results]);
          opts.onResult?.(i, r, timeline);
          if (r.status === 'miss' && r.dt === undefined) prev = null; // not played: the next chord starts fresh
          const when = r.status === 'perfect' ? 'Perfect!' : r.status === 'good' ? 'Good' : (r.dt ?? 0) < 0 ? 'Early' : 'Late';
          const text = !r.notesRight ? (r.dt === undefined ? 'Miss' : (r.why ?? 'Wrong notes')) : r.why ? `${when} · ${r.why}` : when;
          setPop({ text, kind: !r.notesRight ? 'miss' : r.status, id: ++id });
        },
        { checkNotes, getHeld: ctx.getHeld },
      );
    }
    // End: a beat after the last bar, then the result.
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      {
        const j = judge.current;
        if (j) j.tick(Infinity);
        const s = j ? summarize(j.results) : null;
        // Steadily early or late by about the same amount? The latency setting may be wrong (see the result screen).
        if (j && s) {
          const off = steadyOffset(j.presses, timeline.hits.map((h) => t0 + h.beat * bm), bm / 2);
          if (off !== null) s.offset = off;
        }
        if (s && level.fill) {
          // Your own bass line: each bar also needs the root (any octave) or the 5th after beat 1. Half the score.
          const bars = timeline.bars.filter((b) => !pattern?.end || b.bar < pattern.bars);
          const filled = bars.filter((b) => {
            const c = parseChord(b.symbol);
            if (!c) return false;
            const ok = [c.root, (c.root + 7) % 12];
            const from = t0 + (b.beat + 0.4) * bm;
            const to = t0 + (b.beat + 3.9) * bm;
            return fillPresses.current.some((x) => x.t >= from && x.t < to && ok.includes(((x.midi % 12) + 12) % 12));
          }).length;
          s.fill = [filled, bars.length];
          s.raw = Math.round(s.raw / 2 + (50 * filled) / Math.max(1, bars.length));
        }
        const full = song ? song.bpm : (pattern?.tempo ?? 0);
        const settings = { tempo, screen, shapes, ...(full && tempo < full ? { speed: Math.round((tempo / full) * 100) } : {}) };
        const detail = { results: j ? [...j.results] : [], timeline };
        stop();
        if (s && !listenOnly) opts.onFinish(s.raw, s, settings, detail);
      }
    };
    finishRef.current = finish;
    timers.current.push(window.setTimeout(finish, t0 - performance.now() + (timeline.beats + 1) * bm + 300));
  };

  // Space bar stops a run (his request), anywhere a falling-notes level runs (Challenges, Reps). Not while typing.
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => {
    if (phase === 'idle') return;
    const isSpace = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey) return false;
      const t = e.target as HTMLElement | null;
      return !(t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((t as HTMLInputElement).type))));
    };
    const onDown = (e: KeyboardEvent) => {
      if (!isSpace(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) stopRef.current();
    };
    window.addEventListener('keydown', onDown, true);
    return () => window.removeEventListener('keydown', onDown, true);
  }, [phase]);

  // Key presses go to the judge (during the count-in too: an early first chord still counts if it's close enough).
  useNoteListener(ctx.subscribe, (midi) => {
    if (phaseRef.current !== 'run' && phaseRef.current !== 'count') return;
    judge.current?.press(performance.now(), midi);
    fillPresses.current.push({ t: performance.now() - ctx.latency, midi });
  });

  // While it runs: hits that went by unplayed become misses; with blocks showing, the keys of the current hit light up.
  useEffect(() => {
    if ((phase !== 'run' && phase !== 'count') || !timeline || startAt === null) return;
    const bm = beatMs(tempo);
    let raf = 0;
    let lastKey = '';
    const loop = () => {
      const now = performance.now();
      judge.current?.tick(now);
      const b = Math.floor((now - startAt) / bm / 4);
      setBarNow((x) => (x === b ? x : b));
      if (screen === 'blocks') {
        const t = now - startAt;
        const h = timeline.hits.find((x) => t >= x.beat * bm - 60 && t < (x.beat + x.dur * 0.9) * bm);
        const key = h ? h.notes.join() : '';
        if (key !== lastKey) {
          lastKey = key;
          // The keys light in the octave the falling blocks show them in (the whole part moved as one when the view
          // is off), so chords keep their shape and an octave line lights two different keys.
          const shift = timelineShift(timeline.hits, viewRef.current);
          setLitNow(h ? new Set(h.notes.map((n) => n + shift)) : undefined);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, timeline, startAt, tempo, screen]);
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;

  const running = phase !== 'idle';
  // Scales (Lesson 7) and arpeggios fall as note blocks only: "Chord Names Only" has nothing to show for a scale.
  const shownScreens: ScreenHelp[] = !pattern || ['scale', 'arpeggio', 'arp3', 'line'].includes(pattern.texture) ? ['blocks'] : SCREEN_ORDER;
  const allowedScreens = shownScreens.filter((s) => SCREEN_ORDER.indexOf(s) >= SCREEN_ORDER.indexOf(level.screen ?? 'blocks'));

  const settingsUI = (
    <div className="flex flex-wrap items-center justify-center gap-3 text-[14px] text-line">
      <span className="flex items-center gap-1.5" data-testid="tempo-setting">
        <span className="h text-[12px] uppercase tracking-wider text-brass">Tempo</span>
        <button className="btn btn-dark px-2 py-0.5" disabled={tempo <= floorTempo} onClick={() => setTempo((t) => Math.max(floorTempo, stepTempo(t, -1)))} aria-label="Slower">
          −
        </button>
        <span className="h w-16 text-center text-[16px]" data-testid="tempo-value">
          {tempo} BPM
        </span>
        {song && <span className="text-[13px] text-line2" data-testid="song-speed">({Math.round((tempo / song.bpm) * 100)}% speed)</span>}
        {!song && tempo < levelTempo && <span className="text-[13px] text-line2" data-testid="slowed">(slowed down from {levelTempo})</span>}
        <button className="btn btn-dark px-2 py-0.5" disabled={tempo >= maxTempo} onClick={() => setTempo((t) => Math.min(maxTempo, stepTempo(t, 1)))} aria-label="Faster">
          +
        </button>
      </span>
      {level.grooves?.length ? (
        <span className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Groove">
          <span className="h text-[12px] uppercase tracking-wider text-brass">Groove</span>
          {level.grooves.map((id) => (
            <button key={id} role="radio" aria-checked={groovePick === id} data-testid={`groove-${id}`} className={`btn px-2 py-0.5 text-[13px] ${groovePick === id ? 'btn-brass' : 'btn-dark'}`} onClick={() => setGroovePick(id)}>
              {GROOVES.find((g) => g.id === id)?.name ?? id}
            </button>
          ))}
        </span>
      ) : grooveStyle && opts.backingPick !== false && (
        <span className="flex items-center gap-1.5" role="radiogroup" aria-label="Backing">
          <span className="h text-[12px] uppercase tracking-wider text-brass">Backing</span>
          {([true, false] as const).map((on) => (
            <button key={String(on)} role="radio" aria-checked={withGroove === on} data-testid={`backing-${on ? 'groove' : 'clicks'}`} className={`btn px-2 py-0.5 text-[13px] ${withGroove === on ? 'btn-brass' : 'btn-dark'}`} onClick={() => setWithGroove(on)}>
              {on ? `${grooveStyle.name} groove` : 'Clicks'}
            </button>
          ))}
        </span>
      )}
      {shapesAllowed && shapesRule === 'choose' && (
        <span className="flex items-center gap-1.5" role="radiogroup" aria-label="Chord shapes">
          <span className="h text-[12px] uppercase tracking-wider text-brass">Chord shapes</span>
          {([false, true] as const).map((on) => (
            <button key={String(on)} role="radio" aria-checked={shapesPick === on} data-testid={`shapes-${on ? 'on' : 'off'}`} className={`btn px-2 py-0.5 text-[13px] ${shapesPick === on ? 'btn-brass' : 'btn-dark'}`} onClick={() => setShapesPick(on)}>
              {on ? 'Show' : 'Hide'}
            </button>
          ))}
        </span>
      )}
      <span className="flex items-center gap-1.5" role="radiogroup" aria-label="What shows on the waterfall">
        <span className="h text-[12px] uppercase tracking-wider text-brass">Show</span>
        {shownScreens.map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={screen === s}
            disabled={!allowedScreens.includes(s)}
            data-testid={`screen-${s}`}
            className={`btn px-2 py-0.5 text-[13px] ${screen === s ? 'btn-brass' : 'btn-dark'} disabled:opacity-40`}
            onClick={() => setScreen(s)}
          >
            {SCREEN_LABEL[s]}
          </button>
        ))}
      </span>
    </div>
  );

  const stage = timeline ? (
    <div className="relative h-full w-full" data-testid="play-stage">
      <div className="absolute inset-y-0 left-[2px] right-[2px]">
        {/* While the student plays, the blocks reach the line when a press counts as on time: the latency setting is
            taken off presses, so the picture is moved the same amount (his report: the line and the grades disagreed).
            Listen first stays with the sound. */}
        <Waterfall timeline={timeline} tempo={tempo} startAt={startAt === null ? null : startAt + (phase === 'listen' ? 0 : ctx.latency)} now={() => performance.now()} viewStart={ctx.viewStart} screen={screen} results={results} gutter={nameColumn(timeline)} />
      </div>
      {!running && (
        <div className="absolute inset-0 bg-fall/80">
        <StageBox phone={ctx.phone} className="gap-3 px-6">
          <Col phone={ctx.phone} className="max-w-[40%]">
          <div className="h text-[14px] tracking-wide text-brass">{level.title}</div>
          <div className="h max-w-[680px] text-[26px] leading-tight text-panel">{opts.blurb ?? level.blurb}</div>
          <div className="flex flex-col gap-0.5 text-[14px] text-line2">
            <span data-testid="play-summary">
              {opts.summary ?? (
                <>
                  {song ? `You play: ${song.partName} · the band plays the rest` : pattern?.texture === 'scale' ? `${timeline.key.label} scale, up and down` : chordSummary(timeline.bars.map((b) => b.symbol))} · {timeline.bars.length} bars
                </>
              )}
            </span>
            {!opts.blurb && !opts.summary && <span>{level.pass}% to pass, half on timing, half on correct notes</span>}
          </div>
          </Col>
          {ctx.latencyNudge !== null ? (
            // Two results in a row steadily early or late: probably the latency setting, not the student (his call:
            // asked for in response to how they play, not before the first timed challenge).
            <div className="flex max-w-[560px] flex-col items-center gap-2 rounded-lg bg-tint2 px-4 py-3 text-[15px] text-wal2" data-testid="latency-first">
              <span className="h text-[17px] text-wal3">Your last two tries were both about {Math.abs(ctx.latencyNudge)} ms {ctx.latencyNudge > 0 ? 'late' : 'early'}.</span>
              <span>That is usually the latency setting, not you ({ctx.latency ? `it's set to ${ctx.latency} ms` : 'it was never checked'}).</span>
              <span>A quick latency check (about 10 seconds) makes your timing grades fair.</span>
              <span>Use wired headphones: Bluetooth ones lag too much to play in time.</span>
              <div className="mt-1 flex gap-2">
                <button className="btn btn-brass" onClick={ctx.openLatency} data-testid="latency-first-check">
                  Check latency
                </button>
                <button className="btn" onClick={ctx.skipLatency} data-testid="latency-first-skip">
                  Skip for now
                </button>
              </div>
            </div>
          ) : (
            <>
              <Col phone={ctx.phone} className="max-w-[34%]">
              {settingsUI}
              </Col>
              <Col phone={ctx.phone}>
              <div className={`flex gap-2 ${ctx.phone ? 'flex-col' : ''}`}>
                <button className="btn btn-dark text-[16px]" onClick={() => begin(true)} data-testid="listen-first">
                  ▶ Listen first
                </button>
                <button className="btn btn-brass text-[18px]" onClick={() => begin(false)} data-testid="start">
                  Start
                </button>
              </div>
              </Col>
            </>
          )}
        </StageBox>
        </div>
      )}
      {shapes && running && timeline && (
        // This bar's chord and the next one (during the count-in: the first chord, and the one after it).
        <div className="pointer-events-none absolute left-3 top-2 z-10 flex gap-3 rounded-md bg-fall/85 px-2 py-1.5" data-testid="chord-shapes">
          {[0, 1].map((k) => {
            const b = Math.max(0, barNow) + k;
            const bar = timeline.bars[b];
            const keys = Array.from(new Set(timeline.hits.filter((h) => h.bar === b).flatMap((h) => h.notes)));
            return bar ? <MiniKeys key={k} start={ctx.viewStart} keys={keys} color={bar.color} faint={k === 1} label={`${k ? 'Next' : 'Now'}: ${bar.symbol}`} testid={`shape-${k ? 'next' : 'now'}`} /> : null;
          })}
        </div>
      )}
      {phase === 'count' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h text-[96px] leading-none text-brass" data-testid="count-in">
            {count || ''}
          </div>
        </div>
      )}
      {running && (
        <div className="absolute right-3 top-2 flex items-center gap-2">
          <span className="h text-[12px] uppercase tracking-wider text-brass">{phase === 'listen' ? 'Listening' : `${tempo} BPM`}</span>
          <button className="btn btn-dark px-3 py-1 text-[13px]" onClick={stop} data-testid="restart">
            Stop
          </button>
        </div>
      )}
      {pop && phase === 'run' && (
        <div key={pop.id} className={`pop pointer-events-none absolute -translate-x-1/2 ${shapes ? 'left-3/4' : 'left-1/2'} ${screen === 'names' ? 'top-3' : 'bottom-8'}`} data-testid="hit-pop">
          <span className={`h rounded-lg px-3 py-1 text-[22px] ${pop.kind === 'perfect' ? 'bg-[#cfe3b4] text-good' : pop.kind === 'good' ? 'bg-tint2 text-wal2' : pop.kind === 'off' ? 'bg-[#efd6a8] text-wal2' : 'bg-[#f0c4bf] text-[#7a2420]'}`}>{pop.text}</span>
        </div>
      )}
    </div>
  ) : (
    <div className="flex h-full items-center justify-center px-6 text-center text-[18px] text-line2" data-testid="song-loading">{midiTrack ? songErr || 'Loading the song…' : 'This level has no pattern.'}</div>
  );

  // For a settings panel outside the Stage (Reps: tempo and view sit with its other settings too).
  const tempoStep = (dir: 1 | -1) => setTempo((t) => (dir < 0 ? Math.max(floorTempo, stepTempo(t, -1)) : Math.min(maxTempo, stepTempo(t, 1))));
  return { gutter: nameColumn(timeline), tempoStep, maxTempo, shownScreens, allowedScreens, floorTempo, levelTempo, stage, running, lit: phase === 'listen' || screen === 'blocks' ? litNow : undefined, stop, tempo, screen, setTempo, setScreen, finishNow: () => finishRef.current() };
}
