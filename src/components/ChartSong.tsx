import React, { useEffect, useRef, useState } from 'react';
import { AudioEngine } from '../audio/audioEngine';
import { chartSummary, chartVoicing, fitTaps, parseChart, songClock, tidyBarTaps } from '../utils/song';
import { ChordTimeline } from './ChordTimeline';
import { MidiImport, readMidiFile } from '../utils/midiImport';
import { autoSplit, firstBar, pianoNotes } from '../utils/pianoPart';
import { noteName } from '../utils/music';
import { JAM_KEYS } from './ModeJam';
import { Shell } from './Modals';
import { YouTubeBox, YTControl, youTubeId } from './YouTubeBox';

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

/**
 * Teacher tool (Grade Report > Chart a song): work out a song's timing by tapping along with the video, check it with
 * clicks (and the chords played along), build the chords on a timeline, and copy the chart to send in for the Songs
 * lesson. Two kinds of timing: a song recorded to a click (tap every beat: one steady tempo), or a live band that drifts
 * (tap beat 1 of every bar: the song follows the taps). Nothing is saved.
 */
export const ChartSongModal: React.FC<{ engine: AudioEngine; onClose: () => void }> = ({ engine, onClose }) => {
  const [link, setLink] = useState('');
  const videoId = youTubeId(link);
  const control = useRef<YTControl | null>(null);
  const playing = useRef(false);
  const anchor = useRef({ v: 0, p: 0 });
  const [taps, setTaps] = useState<number[]>([]);
  /** 'beat' = recorded to a click (tap every beat); 'bar' = a live band (tap beat 1 of every bar). */
  const [mode, setMode] = useState<'beat' | 'bar'>('beat');
  /** Beats per bar (his request: songs in 3). 6/8 counts 8th notes, but he taps the two big beats of each bar (1 and 4). */
  const [meter, setMeter] = useState<4 | 3 | 6>(4);
  /** Taps per beat counted: 6/8 taps dotted quarters, three 8th-note beats each. */
  const tapBeats = meter === 6 ? 3 : 1;
  const [playChords, setPlayChords] = useState(false);
  const [beatNow, setBeatNow] = useState<number | null>(null);
  /** Fixing bar 1 after tapping (his request): whole beats earlier/later, and a fine nudge in ms. */
  const [shiftBeats, setShiftBeats] = useState(0);
  const [nudgeMs, setNudgeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const clearTaps = () => {
    setTaps([]);
    setUndo([]);
    setShiftBeats(0);
    setNudgeMs(0);
    setAsk(null);
  };
  /** Each tap's taps-before, so a stray tap can be undone. */
  const [undo, setUndo] = useState<number[][]>([]);
  /** Throwing away 5+ taps asks first (his request: a stray click lost 30-45 s of tapping): 'clear', or a mode to switch to. */
  const [ask, setAsk] = useState<null | 'clear' | 'beat' | 'bar'>(null);
  const askOr = (what: 'clear' | 'beat' | 'bar', go: () => void) => (taps.length >= 5 ? setAsk(what) : go());
  const [flash, setFlash] = useState(0);
  const [clicks, setClicks] = useState(false);
  const [title, setTitle] = useState('');
  const [key, setKey] = useState('C');
  const [part, setPart] = useState<'chords' | 'bass' | 'melody'>('chords');
  const [chords, setChordsNow] = useState('');
  /** Undo / redo for the chords (his request: a stray click lost his work). Typing in the box saves a step per pause. */
  const [chordPast, setChordPast] = useState<string[]>([]);
  const [chordFuture, setChordFuture] = useState<string[]>([]);
  const lastTyped = useRef(0);
  const setChords = (t: string, typing = false) => {
    if (t === chords) return;
    const now = performance.now();
    if (!typing || now - lastTyped.current > 1200) setChordPast((p) => [...p.slice(-200), chords]);
    lastTyped.current = typing ? now : 0;
    setChordFuture([]);
    setChordsNow(t);
  };
  const undoChords = () => {
    if (!chordPast.length) return;
    setChordFuture((f) => [chords, ...f]);
    setChordsNow(chordPast[chordPast.length - 1]);
    setChordPast((p) => p.slice(0, -1));
    lastTyped.current = 0;
  };
  const redoChords = () => {
    if (!chordFuture.length) return;
    setChordPast((p) => [...p, chords]);
    setChordsNow(chordFuture[0]);
    setChordFuture((f) => f.slice(1));
    lastTyped.current = 0;
  };
  const [copied, setCopied] = useState(false);
  /** The real piano part (optional): a MIDI file lined up with bar 1, to check along with the video and send in. */
  const [pf, setPf] = useState<{ name: string; imp: MidiImport; track: number; bar1: number; split: number } | null>(null);
  const [pfErr, setPfErr] = useState('');
  const [playPiano, setPlayPiano] = useState(false);
  const pfNotes = pf ? pianoNotes(pf.imp, pf.track) : [];
  const loadMidi = async (file: File) => {
    try {
      const imp = readMidiFile(await file.arrayBuffer());
      const track = [...imp.tracks].sort((a, b) => b.count - a.count)[0];
      const notes = pianoNotes(imp, track ? imp.tracks.indexOf(track) + 1 : undefined);
      setPf({ name: file.name, imp, track: track ? imp.tracks.indexOf(track) + 1 : 1, bar1: firstBar(notes, imp.bpm), split: autoSplit(notes) });
      setPfErr('');
    } catch (e) {
      setPfErr(e instanceof Error ? e.message : 'That file could not be read.');
    }
  };
  const fit = mode === 'beat' ? fitTaps(taps) : null;
  const barFit = mode === 'bar' ? tidyBarTaps(taps, meter) : null;
  /** The song's timing from the taps alone (null until there are enough taps). */
  const tapped = fit ? { bpm: fit.bpm * tapBeats, beat1: fit.beat1, beats: meter } : barFit ? { bpm: barFit.bpm, beat1: barFit.bars[0], bars: barFit.bars, beats: meter } : null;
  /** ...then with bar 1 moved: every bar line moves with it, along the tapped beats (so a drifting song still lines up). */
  const timing = (() => {
    if (!tapped || (!shiftBeats && !nudgeMs)) return tapped;
    const c = songClock(tapped);
    const at = (beat: number) => c.secAt(beat + shiftBeats) + nudgeMs / 1000;
    if (!tapped.bars) return { ...tapped, beat1: at(0) };
    // Every bar line from the new bar 1 up to the last tap (moving bar 1 a bar earlier adds a bar; later drops one).
    const lastTap = tapped.bars[tapped.bars.length - 1];
    const bars: number[] = [];
    for (let k = 0; at(k * meter) <= lastTap + nudgeMs / 1000 + 0.01 && k < 2000; k++) bars.push(at(k * meter));
    return { ...tapped, beat1: at(0), bars: bars.length >= 2 ? bars : tapped.bars };
  })();
  const clock = timing ? songClock(timing) : null;
  const units = chords.trim() ? parseChart(chords, meter) : [];

  /** The video's time now (seconds), smoothed between YouTube's own reports. */
  const videoNow = () => {
    const c = control.current;
    if (!c) return 0;
    const now = performance.now();
    const est = playing.current ? anchor.current.v + (now - anchor.current.p) / 1000 : anchor.current.v;
    const rep = c.time();
    if (!playing.current || Math.abs(rep - est) > 0.3) {
      anchor.current = { v: rep, p: now };
      return rep;
    }
    return est;
  };
  const tap = () => {
    if (!playing.current) return;
    const t = videoNow();
    // Went back in the video to redo a stretch: each new tap replaces the old tap near it (within 40% of the usual gap),
    // and the taps further on stay.
    setUndo((u) => [...u.slice(-200), taps]);
    setTaps((old) => {
      if (!old.length || t > old[old.length - 1] + 0.05) return [...old, t];
      const s = [...old].sort((a, b) => a - b);
      const gaps = s.slice(1).map((x, i) => x - s[i]).sort((a, b) => a - b);
      const usual = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 2;
      return [...old.filter((x) => Math.abs(x - t) > usual * 0.4), t].sort((a, b) => a - b);
    });
    setFlash((n) => n + 1);
  };
  const tapRef = useRef(tap);
  tapRef.current = tap;
  // Space bar = tap (not while typing in a box).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text'))) return;
      e.preventDefault();
      e.stopPropagation();
      tapRef.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // While the video plays: clicks along with the beat, the chords played along (both to check the timing), and the
  // timeline's play line. Everything is put on the audio clock just before it's due.
  // The piano part in song beats (beat 0 = bar 1).
  const pianoBeats = pf && playPiano ? pfNotes.map((n) => ({ m: n.m, beat: n.t / (60000 / pf.imp.bpm) - (pf.bar1 - 1) * meter, len: n.d / (60000 / pf.imp.bpm) })) : [];
  const loop = useRef({ clock, units, clicks, playChords, pianoBeats, meter });
  loop.current = { clock, units, clicks, playChords, pianoBeats, meter };
  useEffect(() => {
    let lastClick = -99;
    let lastBeat = -99;
    let shownAt = 0;
    const sent = new Set<number>();
    const sentPiano = new Set<number>();
    const id = window.setInterval(() => {
      const L = loop.current;
      if (!playing.current || !L.clock) {
        if (beatNowRef.current !== null) setBeatNow((beatNowRef.current = null));
        return;
      }
      const v = videoNow();
      const beat = L.clock.beatAt(v);
      if (beat < lastBeat - 0.5) {
        sent.clear(); // moved back in the video
        sentPiano.clear();
        lastClick = Math.floor(beat);
      }
      lastBeat = beat;
      const now = performance.now();
      const at = (sec: number) => engine.perfToAudio(now + (sec - v) * 1000);
      if (L.clicks) {
        const next = Math.floor(beat) + 1;
        const wait = L.clock.secAt(next) - v;
        if (next > lastClick && wait < 0.12) {
          lastClick = next;
          void engine.unlock();
          engine.clickAt(at(L.clock.secAt(next)), ((next % L.meter) + L.meter) % L.meter === 0 ? 0 : 1);
        }
      }
      if (L.playChords) {
        L.units.forEach((u, i) => {
          if (sent.has(i) || !u.chord || u.at + u.len <= beat) return;
          const start = L.clock!.secAt(u.at);
          if (start - v > 0.12) return;
          sent.add(i);
          void engine.unlock();
          const on = at(Math.max(v, start));
          const off = at(L.clock!.secAt(u.at + u.len)) - 0.03;
          chartVoicing(u.text, u.chord).forEach((n) => {
            engine.noteOn(n, 0.5, on);
            engine.noteOff(n, off);
          });
        });
      }
      L.pianoBeats.forEach((n, i) => {
        if (sentPiano.has(i) || n.beat < beat - 0.05) return;
        const start = L.clock!.secAt(n.beat);
        if (start - v > 0.12) return;
        sentPiano.add(i);
        void engine.unlock();
        engine.noteOn(n.m, 0.5, at(start));
        engine.noteOff(n.m, at(L.clock!.secAt(n.beat + n.len)));
      });
      if (now - shownAt > 60) {
        shownAt = now;
        setBeatNow((beatNowRef.current = beat));
      }
    }, 25);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const beatNowRef = useRef<number | null>(null);

  const chart =
    timing && videoId
      ? [
          `Song: ${title.trim() || '(name it)'}`,
          `Video: https://youtu.be/${videoId}`,
          `Key: ${key}`,
          `Part: ${part}`,
          ...(meter !== 4 ? [`Time: ${meter === 6 ? '6/8 (6 eighth-note beats a bar; tempo in 8th notes)' : '3/4'}`] : []),
          `Recorded: ${mode === 'beat' ? 'to a click (steady tempo)' : 'live band (tapped bars)'}`,
          `Tempo: ${timing.bpm.toFixed(2)} BPM${mode === 'bar' ? ' (average)' : ''}`,
          `Bar 1 at: ${timing.beat1.toFixed(2)} s`,
          ...(timing.bars ? [`Bars at: ${timing.bars.map((x) => x.toFixed(2)).join(', ')}`] : []),
          ...(pf ? [`Piano part: ${pf.name} · track ${pf.track} (${pf.imp.tracks[pf.track - 1]?.name || 'no name'}) · MIDI bar ${pf.bar1} = bar 1 · left hand below ${noteName(pf.split)} (send the .mid file too)`] : []),
          `Chords:`,
          chords.trim() || '(add the chords)',
        ].join('\n')
      : '';
  const blur = (e: React.SyntheticEvent<HTMLElement>) => e.currentTarget.blur();
  const field = 'rounded-md border border-line2 bg-white px-2 py-1 text-[14px]';

  return (
    <Shell title="Chart a song" onClose={onClose} wide>
      <div className="flex flex-col gap-3 text-[14px] text-wal2" data-testid="chart-song">
        <p className="text-wal1">For Practice Room Songs: tap along with a video to find its timing, build its chords, then copy the chart and send it in.</p>
        <label className="flex flex-col gap-1">
          <span className="h text-[12px] uppercase text-muted">1 · YouTube link</span>
          <input className={field} value={link} onChange={(e) => { setLink(e.target.value); clearTaps(); }} placeholder="Paste a YouTube link" data-testid="chart-link" />
        </label>
        {videoId && (
          <>
            <div className="mx-auto aspect-video w-full max-w-[520px] overflow-hidden rounded-lg bg-black">
              <YouTubeBox
                videoId={videoId}
                volume={1}
                control={control}
                onPlayState={(on, seconds) => {
                  // Playing: let go of the link box, so the space bar taps.
                  if (on && (document.activeElement as HTMLElement | null)?.dataset.testid === 'chart-link') (document.activeElement as HTMLElement).blur();
                  playing.current = on;
                  setIsPlaying(on);
                  anchor.current = { v: seconds, p: performance.now() };
                }}
              />
            </div>
            {/* Our own buttons: clicking the video itself moves the keyboard into YouTube, and the space bar stops tapping. */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                className="btn px-3 py-1"
                onClick={(e) => {
                  control.current?.seekTo(0);
                  control.current?.play();
                  e.currentTarget.blur();
                }}
                data-testid="chart-play-start"
              >
                ⏮ Play from the start
              </button>
              <button
                className="btn px-3 py-1"
                onClick={(e) => {
                  if (playing.current) control.current?.pause();
                  else control.current?.play();
                  e.currentTarget.blur();
                }}
                data-testid="chart-play-pause"
              >
                {isPlaying ? '❚❚ Pause' : '▶ Play'}
              </button>
              <button
                className="btn px-3 py-1"
                onClick={(e) => {
                  control.current?.seekTo(Math.max(0, videoNow() - 5));
                  e.currentTarget.blur();
                }}
                data-testid="chart-back5"
              >
                ↺ Back 5 s
              </button>
              <span className="text-[13px] text-muted">Use these, not the video, so the space bar keeps tapping.</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="h text-[12px] uppercase text-muted">2 · Tap along</span>
              <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Time signature">
                <span className="mr-1">Time:</span>
                {(
                  [
                    [4, '4/4 (most songs)'],
                    [3, '3/4 (waltz: 1 2 3)'],
                    [6, '6/8 (1 2 3 4 5 6)'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={meter === m}
                    className={`btn px-2.5 py-1 text-[13px] ${meter === m ? 'btn-brass' : ''}`}
                    onClick={(e) => {
                      setMeter(m);
                      setShiftBeats(0);
                      e.currentTarget.blur();
                    }}
                    data-testid={`chart-meter-${m}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="How the song was recorded">
                {(
                  [
                    ['beat', 'Recorded to a click: tap every beat'],
                    ['bar', 'Live band, the tempo moves: tap every bar'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={mode === m}
                    className={`btn px-2.5 py-1 text-[13px] ${mode === m ? 'btn-brass' : ''}`}
                    onClick={(e) => {
                      if (mode !== m)
                        askOr(m, () => {
                          setMode(m);
                          clearTaps();
                        });
                      e.currentTarget.blur();
                    }}
                    data-testid={`chart-mode-${m}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span>
                {mode === 'beat'
                  ? meter === 6
                    ? 'Play the video. Start tapping on beat 1 of bar 1, then tap the TWO big beats of every bar (1 and 4: ONE two three FOUR five six). Tap at least 4 bars; a whole verse makes it more exact. A missed beat is fine.'
                    : 'Play the video. Start tapping on beat 1 of bar 1, then tap every beat. Tap at least 2 bars; a whole verse makes it more exact. A missed beat is fine.'
                  : 'Play the video. Tap on beat 1 of bar 1, then on beat 1 of EVERY bar, through the verse and chorus. A missed bar is filled in. Tapped a stretch badly? Go back in the video to just before it and tap it again: each new tap replaces the old one near it, and the taps after it stay.'}
              </span>
              <div className="flex items-center gap-2">
                <button key={flash} className="btn btn-brass pop flex-1 py-3 text-[18px]" onClick={(e) => { tap(); e.currentTarget.blur(); }} data-testid="chart-tap">
                  Tap (or space bar)
                </button>
                <button
                  className="btn py-3"
                  onClick={(e) => {
                    const last = undo[undo.length - 1];
                    if (last) {
                      setTaps(last);
                      setUndo((u) => u.slice(0, -1));
                    }
                    e.currentTarget.blur();
                  }}
                  disabled={!undo.length}
                  data-testid="chart-undo"
                >
                  ↶ Undo last tap
                </button>
                <button className="btn py-3" onClick={(e) => { askOr('clear', clearTaps); e.currentTarget.blur(); }} disabled={!taps.length} data-testid="chart-clear">
                  Start over
                </button>
              </div>
              {ask && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-bad bg-white px-2 py-1.5" data-testid="chart-ask">
                  <span className="h text-wal3">
                    Are you sure? {ask === 'clear' ? 'Start over' : 'Changing how you tap'} throws away your {taps.length} taps.
                  </span>
                  <button
                    className="btn px-2 py-0.5 text-[13px]"
                    onClick={(e) => {
                      if (ask !== 'clear') setMode(ask);
                      clearTaps();
                      e.currentTarget.blur();
                    }}
                    data-testid="chart-ask-yes"
                  >
                    Yes, throw them away
                  </button>
                  <button className="btn btn-brass px-2 py-0.5 text-[13px]" onClick={(e) => { setAsk(null); e.currentTarget.blur(); }} data-testid="chart-ask-no">
                    No, keep them
                  </button>
                </div>
              )}
              <div data-testid="chart-fit">
                {taps.length === 0
                  ? 'No taps yet.'
                  : mode === 'beat'
                    ? !fit
                      ? `${taps.length} taps. Keep going…`
                      : `${fit.beats} beats tapped · Tempo ${(fit.bpm * tapBeats).toFixed(1)} BPM${meter === 6 ? ' (8th notes)' : ''} · Bar 1 at ${fmt(fit.beat1)} · ${fit.spreadMs <= 40 ? `steady (taps within ${fit.spreadMs} ms)` : `uneven (taps off by up to ${fit.spreadMs} ms): try again, or tap longer`}`
                    : !barFit
                      ? `${taps.length} taps. Keep going…`
                      : `${barFit.bars.length} bars tapped · Bar 1 at ${fmt(barFit.bars[0])} · about ${barFit.bpm.toFixed(0)} BPM (bars from ${barFit.minBpm.toFixed(0)} to ${barFit.maxBpm.toFixed(0)} BPM)${barFit.filled ? ` · ${barFit.filled} missed bar${barFit.filled === 1 ? '' : 's'} filled in` : ''}`}
              </div>
            </div>
            {timing && (
              <div className="flex flex-col gap-1">
                <span className="h text-[12px] uppercase text-muted">3 · Check it</span>
                <div className="flex flex-wrap gap-x-4">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={clicks} onChange={(e) => { setClicks(e.target.checked); blur(e); }} data-testid="chart-clicks" />
                    Clicks along with the beat (accent on beat 1)
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={playChords} onChange={(e) => { setPlayChords(e.target.checked); blur(e); }} data-testid="chart-play-chords" />
                    Play the chords along (from step 5)
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1" data-testid="chart-bar1">
                  <span className="h mr-1 text-wal3">
                    Bar 1 at {fmt(timing.beat1)}
                    {shiftBeats || nudgeMs ? ` (moved ${shiftBeats ? `${shiftBeats > 0 ? '+' : ''}${shiftBeats} beat${Math.abs(shiftBeats) === 1 ? '' : 's'}` : ''}${shiftBeats && nudgeMs ? ', ' : ''}${nudgeMs ? `${nudgeMs > 0 ? '+' : ''}${nudgeMs} ms` : ''})` : ''}
                  </span>
                  {(
                    [
                      ['−1 bar', -meter, 0],
                      ['−1 beat', -1, 0],
                      ['−50 ms', 0, -50],
                      ['−10 ms', 0, -10],
                      ['+10 ms', 0, 10],
                      ['+50 ms', 0, 50],
                      ['+1 beat', 1, 0],
                      ['+1 bar', meter, 0],
                    ] as [string, number, number][]
                  ).map(([label, b, ms]) => (
                    <button
                      key={label}
                      className="btn px-1.5 py-0.5 text-[12px]"
                      onClick={(e) => {
                        setShiftBeats((v) => v + b);
                        setNudgeMs((v) => v + ms);
                        e.currentTarget.blur();
                      }}
                      data-testid={`chart-move-${b}-${ms}`}
                    >
                      {label}
                    </button>
                  ))}
                  {(shiftBeats !== 0 || nudgeMs !== 0) && (
                    <button className="btn px-1.5 py-0.5 text-[12px]" onClick={(e) => { setShiftBeats(0); setNudgeMs(0); e.currentTarget.blur(); }}>
                      Back to the taps
                    </button>
                  )}
                </div>
                <span className="text-muted">
                  Started tapping late, or on bar 2? Move bar 1 here (a ms is a thousandth of a second), then play from just before bar 1 and listen for the accented click.
                  {timing.beat1 < -0.02 ? ' Bar 1 is now before the video starts: move it later.' : ''}
                </span>
                <button
                  className="btn self-start"
                  onClick={() => {
                    setClicks(true);
                    control.current?.seekTo(Math.max(0, clock!.secAt(-4)));
                    control.current?.play();
                  }}
                  data-testid="chart-play-bar1"
                >
                  ▶ Play from just before bar 1
                </button>
                <span className="text-muted">
                  {mode === 'beat'
                    ? 'The accented click should land on bar 1, and the clicks should still be on the beat near the end of the song.'
                    : 'The accented click should land on every bar 1. If a stretch drifts, go back and tap it again.'}
                </span>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <span className="h text-[12px] uppercase text-muted sm:col-span-2">{timing ? '4' : '3'} · The song</span>
              <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Song name (as students will see it)" data-testid="chart-title" />
              <div className="flex gap-2">
                <select className={field} value={key} onChange={(e) => { setKey(e.target.value); blur(e); }} aria-label="Key" data-testid="chart-key">
                  {JAM_KEYS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <select className={field} value={part} onChange={(e) => { setPart(e.target.value as typeof part); blur(e); }} aria-label="What students play" data-testid="chart-part">
                  <option value="chords">Chords</option>
                  <option value="bass">Bass (roots)</option>
                  <option value="melody">Melody</option>
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="h text-[12px] uppercase text-muted">{timing ? '5' : '4'} · The chords</span>
                <button
                  className="btn px-2 py-0.5 text-[13px]"
                  disabled={!chordPast.length}
                  onClick={(e) => {
                    undoChords();
                    e.currentTarget.blur();
                  }}
                  data-testid="chords-undo"
                >
                  ↶ Undo
                </button>
                <button
                  className="btn px-2 py-0.5 text-[13px]"
                  disabled={!chordFuture.length}
                  onClick={(e) => {
                    redoChords();
                    e.currentTarget.blur();
                  }}
                  data-testid="chords-redo"
                >
                  ↷ Redo
                </button>
              </div>
              <ChordTimeline
                engine={engine}
                keyId={key}
                text={chords}
                onText={(t) => setChords(t)}
                beats={meter}
                beatNow={beatNow}
                clock={clock}
                onPlayVideo={
                  clock
                    ? (beat) => {
                        setPlayChords(true);
                        control.current?.seekTo(Math.max(0, clock.secAt(beat - meter)));
                        control.current?.play();
                      }
                    : undefined
                }
              />
              <span className="mt-1 text-muted">The same chart as text (type here, or build it above). One bar each: C · C*2 = two bars · G,D = half each · [C . . . . Dm . Em] = 8th notes (1 &amp; 2 &amp; 3 &amp; 4 &amp;), a dot holds · (…)x4 repeats · Verse: labels.</span>
              <textarea className={`${field} h-24 font-mono text-[13px]`} value={chords} onChange={(e) => setChords(e.target.value, true)} placeholder="e.g. Verse: C [C . . . . Dm . Em] F [F . . . . Em . Dm]" data-testid="chart-chords" />
              {units.length > 0 && <span className="text-muted" data-testid="chart-summary">Reads as: {chartSummary(units)}</span>}
            </div>
            <div className="flex flex-col gap-1" data-testid="chart-piano">
              <span className="h text-[12px] uppercase text-muted">{timing ? '6' : '5'} · The piano part (optional)</span>
              <span>Have a MIDI file of the real piano part? Load it: students can play it (right hand, left hand, or both) instead of the chords.</span>
              <input
                type="file"
                accept=".mid,.midi,audio/midi"
                className="text-[13px]"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void loadMidi(f);
                  e.currentTarget.blur();
                }}
                data-testid="chart-midi"
              />
              {pfErr && <span className="text-bad">{pfErr}</span>}
              {pf && (
                <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-tint px-2 py-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h text-wal3">{pf.name}</span>
                    {pf.imp.tracks.length > 1 && (
                      <select
                        className={field}
                        value={pf.track}
                        onChange={(e) => {
                          const track = Number(e.target.value);
                          const notes = pianoNotes(pf.imp, track);
                          setPf({ ...pf, track, bar1: firstBar(notes, pf.imp.bpm), split: autoSplit(notes) });
                          blur(e);
                        }}
                        aria-label="Which track"
                      >
                        {pf.imp.tracks.map((t, i) => (
                          <option key={i} value={i + 1}>
                            Track {i + 1}: {t.name || 'no name'} ({t.count} notes)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1" data-testid="chart-midi-bar1">
                    <span className="mr-1">The song’s bar 1 is the MIDI file’s bar <b>{pf.bar1}</b></span>
                    <button className="btn px-1.5 py-0.5 text-[12px]" disabled={pf.bar1 <= 1} onClick={(e) => { setPf({ ...pf, bar1: pf.bar1 - 1 }); e.currentTarget.blur(); }}>
                      − 1
                    </button>
                    <button className="btn px-1.5 py-0.5 text-[12px]" onClick={(e) => { setPf({ ...pf, bar1: pf.bar1 + 1 }); e.currentTarget.blur(); }}>
                      + 1
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1" data-testid="chart-midi-split">
                    <span className="mr-1">Left hand = notes below <b>{noteName(pf.split)}</b></span>
                    <button className="btn px-1.5 py-0.5 text-[12px]" onClick={(e) => { setPf({ ...pf, split: pf.split - 1 }); e.currentTarget.blur(); }}>
                      − 1 key
                    </button>
                    <button className="btn px-1.5 py-0.5 text-[12px]" onClick={(e) => { setPf({ ...pf, split: pf.split + 1 }); e.currentTarget.blur(); }}>
                      + 1 key
                    </button>
                    <span className="text-muted">
                      (right hand {pfNotes.filter((n) => n.m >= pf.split).length} notes, left hand {pfNotes.filter((n) => n.m < pf.split).length})
                    </span>
                  </div>
                  {timing ? (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={playPiano} onChange={(e) => { setPlayPiano(e.target.checked); blur(e); }} data-testid="chart-play-piano" />
                      Play the piano part along with the video (to check it lines up)
                    </label>
                  ) : (
                    <span className="text-muted">Tap along first (step 2), then you can play it along with the video to check it lines up.</span>
                  )}
                </div>
              )}
            </div>
            {chart && (
              <div className="flex flex-col gap-1">
                <span className="h text-[12px] uppercase text-muted">7 · Copy and send it</span>
                <textarea readOnly className={`${field} h-36 font-mono text-[13px]`} value={chart} data-testid="chart-out" onFocus={(e) => e.currentTarget.select()} />
                <button
                  className="btn btn-dark self-start"
                  onClick={() => {
                    void navigator.clipboard?.writeText(chart).then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1500);
                    });
                  }}
                  data-testid="chart-copy"
                >
                  {copied ? '✓ Copied' : 'Copy'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Shell>
  );
};
