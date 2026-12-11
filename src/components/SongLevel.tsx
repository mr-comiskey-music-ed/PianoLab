import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Level } from '../types';
import { chordName, diatonic, keyById, pcName } from '../utils/chords';
import { pc } from '../utils/music';
import { SongPart, SongUnit, UnitTally, chordOk, emptyTally, graded, melodyOk, melodyPcs, parseChart, songClock, songScore, unitAt } from '../utils/song';
import { JAM_MODES, sameFamily } from './ModeJam';
import { ModeCtx } from './modeTypes';
import { StageBox } from './StageRow';
import { YouTubeBox, YTControl, youTubeId } from './YouTubeBox';
import { Waterfall, timelineShift } from './Waterfall';
import { Level as LevelT } from '../types';
import { readMidiFile } from '../utils/midiImport';
import { PerfNote } from '../utils/performance';
import { HAND_LABEL, Hand, autoSplit, firstBar, handFits, pianoNotes, pianoTimeline } from '../utils/pianoPart';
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

export interface SongDone {
  right: number;
  total: number;
  part: SongPart;
}

/**
 * Songs lesson: a graded play-along with a YouTube video (his plan). The level's chart says where bar 1 lands in the
 * video and the tempo, so the video's own clock tells which bar is playing. Graded bar by bar (`utils/song.ts`).
 */
export function useSongLevel(ctx: ModeCtx, level: Level, opts: { onFinish: (raw: number, done: SongDone) => void; levels?: LevelT[]; onSwitch?: (id: string) => void }) {
  const song = level.song;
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
    () => (midi && song ? pianoTimeline(midi.notes, midi.bpm, keyById(song.key), { bar1: midi.bar1, split: midi.split, hand: useHand, beats: song.beats }) : null),
    [midi, song, useHand],
  );
  const judge = useRef<TimingJudge | null>(null);
  const [results, setResults] = useState<(HitResult | undefined)[]>([]);
  const [lit, setLit] = useState<Set<number> | undefined>(undefined);
  const viewRef = useRef(ctx.viewStart);
  viewRef.current = ctx.viewStart;
  const beats = song?.beats ?? 4;
  const units: SongUnit[] = useMemo(() => (song ? parseChart(song.chart, beats) : []), [song, beats]);
  const key = keyById(song?.key ?? 'C');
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
  const videoNow = (at = performance.now()) => (playing.current || inLead(at) ? anchor.current.v + (at - anchor.current.p) / 1000 : anchor.current.v);
  const beatAt = (seconds: number) => (clock ? clock.beatAt(seconds) : -99);
  /** The song beat a played key belongs to: the video's time, less the student's latency. */
  const playedBeat = () => beatAt(videoNow(performance.now() - ctx.latency));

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
    const i = unitAt(units, beat);
    if (i < 0) return;
    const u = units[i];
    const t = (tallies.current[i] ??= emptyTally());
    if (song.part === 'chords') {
      if (u.chord && !t.ok && chordOk(ctx.getHeld(), u.chord)) t.ok = true;
    } else if (pressed !== undefined) {
      if (song.part === 'bass') {
        if (u.chord && pc(pressed) === u.chord.root) t.ok = true;
      } else {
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
        if (!judge.current || !timeline) return;
        judge.current.tick(videoNow(now) * 1000);
        // The keys of the notes now falling onto the line light up, in the octave the blocks show them.
        const h = timeline.hits.find((x) => beat >= x.beat - 0.1 && beat < x.beat + x.dur * 0.9);
        const k = h ? h.notes.join() : '';
        if (k !== litKey) {
          litKey = k;
          const shift = timelineShift(timeline.hits, viewRef.current);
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
      if (!playing.current || Math.abs(rep - est) > 0.3) anchor.current = { v: rep, p: now };
      const beat = beatAt(videoNow(now));
      judgeRef.current(beatAt(videoNow(now - ctx.latency)));
      pianoTick(beat);
      // Clicks along (a check that the chart lines up, or a help): each beat scheduled just before it's due.
      if (clicks && playing.current) {
        const next = Math.floor(beat) + 1;
        const wait = clock ? clock.secAt(next) - videoNow(now) : 1;
        if (next > lastClick.current && wait < 0.12) {
          lastClick.current = next;
          ctx.engine.clickAt(ctx.engine.perfToAudio(now + wait * 1000), ((next % beats) + beats) % beats === 0 ? 0 : 1);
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
          finishRef.current(sum.raw, { right: sum.notesRight, total: sum.total, part: 'piano' });
          return;
        }
        const s = songScore(song.part, units, tallies.current);
        finishRef.current(s.raw, { right: s.right, total: s.total, part: song.part });
      }
    }, 25);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, song, units, clicks, timeline]);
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
    tallies.current = units.map(() => emptyTally());
    lastClick.current = -99;
    const want = song.start ?? clock!.secAt(-2 * beats);
    const from = Math.max(0, want);
    const now = performance.now();
    window.clearTimeout(leadTimer.current);
    if (song.start === undefined && want < -0.05) {
      // Not enough video before bar 1: click the count-in, then start the video at 0:00 right on time.
      const lead = -want;
      leadUntil.current = now + lead * 1000;
      anchor.current = { v: want, p: now };
      c.seekTo(0);
      c.pause();
      for (let b = -2 * beats; clock!.secAt(b) < -0.01; b++) {
        const t = now + (clock!.secAt(b) - want) * 1000;
        ctx.engine.clickAt(ctx.engine.perfToAudio(t), ((b % beats) + beats) % beats === 0 ? 0 : 1);
        lastClick.current = b;
      }
      leadTimer.current = window.setTimeout(() => {
        if (runningRef.current) c.play();
      }, lead * 1000 - 60);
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
  const sofar = units.map((u, i) => ({ u, i })).filter(({ u, i }) => graded(song.part, u) && (cur < 0 ? beatNow >= u.at + u.len : i < cur));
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
        <Waterfall timeline={timeline} tempo={song.bpm} startAt={0} now={() => beatAt(videoNow()) * beatMs(song.bpm)} viewStart={ctx.viewStart} screen="blocks" results={results} />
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
        <button className="btn btn-dark px-3 py-1" onClick={() => { control.current?.pause(); stop(); }} data-testid="song-stop">
          ■ Stop
        </button>
      </div>
    </div>
  ) : running ? (
    <div className="relative h-full w-full overflow-hidden" data-testid="song-run">
      {video}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col items-center gap-2 p-3">
        {/* One square per graded bar: green right, red missed, grey still to come. */}
        <div className="flex max-w-full flex-wrap justify-center gap-[3px]" data-testid="song-marks">
          {units.map((u, i) =>
            graded(song.part, u) ? (
              <span key={i} className={`h-2.5 w-2.5 rounded-sm ${i === cur ? 'bg-brass' : (cur < 0 ? beatNow >= u.at + u.len : i < cur) ? (done(i) ? 'bg-[#7fb04f]' : 'bg-[#c0574f]') : 'bg-muted'}`} />
            ) : null,
          )}
        </div>
        {beatNow < 0 ? (
          <div className="h rounded-xl bg-fall/85 px-5 py-2 text-center text-panel" data-testid="song-countdown">
            <div className="text-[15px] text-line2">{text.play}{song.part === 'melody' ? ` in ${key.label}` : ''}</div>
            <div className="text-[44px] leading-none">{toGo <= beats ? toGo : 'Get ready'}</div>
          </div>
        ) : (
          <div className="flex items-end gap-2" data-testid="song-bars">
            {units.slice(Math.max(0, cur), Math.max(0, cur) + 4).map((u, k) => {
              const i = Math.max(0, cur) + k;
              const now = i === cur;
              const prog = now ? Math.min(1, Math.max(0, (beatNow + 0.25 - u.at) / u.len)) : 0;
              return (
                <div
                  key={i}
                  className={`h relative overflow-hidden rounded-lg text-center text-panel shadow ${now ? 'px-5 py-2 text-[40px] ring-2 ring-brass' : 'px-3 py-1 text-[22px] opacity-80'}`}
                  style={{ background: colorOf(u) }}
                  data-testid={now ? 'song-now' : undefined}
                >
                  {label(u)}
                  {now && <span className="absolute bottom-0 left-0 h-1.5 bg-panel/80" style={{ width: `${prog * 100}%` }} />}
                </div>
              );
            })}
          </div>
        )}
        {song.part === 'melody' && beatNow >= 0 && <div className="h rounded-md bg-fall/80 px-2 py-0.5 text-[14px] text-line2">Melody in {key.label}</div>}
      </div>
      <div className="absolute bottom-2 right-3 z-10 flex items-center gap-3">
        <span className="h rounded-md bg-fall/85 px-2 py-1 text-[15px] text-panel" data-testid="song-score">
          {right} of {sofar.length} bars
        </span>
        <button className="btn btn-dark px-3 py-1" onClick={() => { control.current?.pause(); stop(); }} data-testid="song-stop">
          ■ Stop
        </button>
      </div>
    </div>
  ) : (
    <div className="relative h-full w-full overflow-hidden">
      {video}
      <div className="absolute inset-0 z-10 bg-fall/55">
        <StageBox phone={ctx.phone} className="gap-2 px-6" testid="song-start">
          <div className="h text-[14px] tracking-wide text-brass">Song: {level.title}</div>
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
                      title={ok ? undefined : 'Both hands are too far apart for 25 keys on this song'}
                      data-testid={`song-hand-${h}`}
                    >
                      {HAND_LABEL[h]}
                    </button>
                  );
                })}
              </div>
              {midiErr ? <div className="text-panel">{midiErr}</div> : !midi ? <div>Loading the piano part…</div> : null}
              <div className="text-[14px]">
                Half timing, half right notes · no pass mark{midi && !fits('both') ? ' · both hands don’t fit on 25 keys here' : ''}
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
                      <div key={u.text} className="h flex min-w-[64px] flex-col items-center rounded-lg px-3 py-1.5 leading-none text-panel shadow" style={{ background: colorOf(u) }}>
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
            </div>
          )}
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

  return { stage, running, lit: isPiano ? lit : undefined, stop: () => { control.current?.pause(); stop(); } };
}
