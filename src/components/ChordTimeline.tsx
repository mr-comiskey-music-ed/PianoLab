import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AudioEngine } from '../audio/audioEngine';
import { Chord, chordName, diatonic, diatonicSevenths, keyById } from '../utils/chords';
import { textOn } from '../utils/colors';
import { outsideChords } from '../utils/teacher';
import { ChartSection, SongUnit, chartChord, chartVoicing, parseChartFull, songClock, writeChart } from '../utils/song';
import { sameFamily } from './ModeJam';

/**
 * Chart a song's chord timeline (his request; the idea of the Launcher's Chords & Notes progression creator, built the
 * PianoLab way): click or drag chords from the key's bank (or type your own: G/B, Gsus4), drag a chord's right edge to
 * make it longer or shorter (it snaps to 8th notes), label sections (Verse, Chorus), and play it back. Dragging a chord
 * onto a chord replaces it; onto an empty stretch, puts it there. Deleting leaves an empty stretch (the chords after it
 * stay where they were). It edits the chart TEXT: the text box under it is the same chart, so typing there and clicking
 * here both work. Four bars to a row, "1 & 2 & 3 & 4 &" on the ruler.
 */

const BARS_PER_ROW = 4;
/** Lengths a new chord can be added at, in beats (4/4; songs in 3 and 6 get their own: `lengthsFor`). */
const NEW_LENGTHS: { beats: number; label: string }[] = [
  { beats: 4, label: '1 bar' },
  { beats: 2, label: '2 beats' },
  { beats: 1, label: '1 beat' },
  { beats: 0.5, label: '½ beat' },
];
/** A new chord's lengths for a song's beats per bar. */
function lengthsFor(beats: number): { beats: number; label: string }[] {
  if (beats === 3) return [{ beats: 3, label: '1 bar' }, { beats: 1, label: '1 beat' }, { beats: 0.5, label: '½ beat' }];
  if (beats === 6) return [{ beats: 6, label: '1 bar' }, { beats: 3, label: '½ bar' }, { beats: 1, label: '1 eighth' }];
  return NEW_LENGTHS;
}
const NC = 'N.C.';

interface Item {
  text: string;
  len: number;
}
type Clock = ReturnType<typeof songClock>;

/** Units back from a plain list (each one starting where the last ended). */
function rebuild(items: Item[], beats: number): SongUnit[] {
  let at = 0;
  return items.map((it) => {
    const nc = it.text === NC;
    const u: SongUnit = { bar: Math.floor(at / beats + 1e-9), at, len: it.len, text: it.text, chord: nc ? null : chartChord(it.text) };
    at += it.len;
    return u;
  });
}

/** Tidy after an edit: empty stretches side by side become one, and an empty stretch at the very end goes. */
function normalize(items: Item[], sections: ChartSection[]): { items: Item[]; sections: ChartSection[] } {
  const out: Item[] = [];
  const map: number[] = [];
  items.forEach((it, i) => {
    if (it.len <= 1e-6) {
      map[i] = out.length;
      return;
    }
    const prev = out[out.length - 1];
    if (prev && prev.text === NC && it.text === NC && !sections.some((s) => s.unit === i)) {
      prev.len += it.len;
      map[i] = out.length - 1;
      return;
    }
    map[i] = out.length;
    out.push({ ...it });
  });
  while (out.length && out[out.length - 1].text === NC) out.pop();
  const secs = sections.map((s) => ({ ...s, unit: Math.min(s.unit < items.length ? map[s.unit] : out.length, out.length) }));
  return { items: out, sections: secs.filter((s, k) => secs.findIndex((x) => x.unit === s.unit) === k) };
}

/** A chord's colour: its scale step in the key, the outside-the-key row's colour, or a plain grey. */
function colorFor(c: Chord | null, keyId: string): string {
  if (!c) return '#3a2f24';
  const k = keyById(keyId);
  const own = diatonic(k).find((d) => sameFamily(d.chord, c));
  if (own) return own.color;
  const out = outsideChords(k).find((d) => d && d.chord.root === c.root && d.chord.quality === c.quality);
  return out?.color ?? '#66584a';
}

/** One chord to pick (click) or drag. Outside the timeline component on purpose: inside, React rebuilt it every render. */
const BankButton: React.FC<{
  name: string;
  sub?: string;
  color: string;
  faded?: boolean;
  onPick: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  dragged: React.MutableRefObject<boolean>;
}> = ({ name, sub, color, faded, onPick, onDragStart, dragged }) => (
  <button
    className={`h flex min-w-0 flex-1 cursor-grab flex-col items-center rounded-md px-1 py-1 leading-tight hover:opacity-100 ${faded ? 'border-2 border-dashed border-panel/70 opacity-75' : 'opacity-90'}`}
    style={{ background: color, color: textOn(color), touchAction: 'none' }}
    onPointerDown={onDragStart}
    onClick={(e) => {
      if (!dragged.current) onPick();
      dragged.current = false;
      e.currentTarget.blur();
    }}
    title={`Click to add ${name}, or drag it onto the timeline`}
    data-testid={`bank-${name}`}
  >
    <span className="truncate text-[15px]">{name}</span>
    {sub && <span className="truncate text-[11px] opacity-90">{sub}</span>}
  </button>
);

const TrashIcon = () => (
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" style={{ fill: 'currentColor' }}>
    <path d="M6 1h4l1 1h3v2H2V2h3zM3 5h10l-1 10H4z" />
  </svg>
);

export const ChordTimeline: React.FC<{
  engine: AudioEngine;
  keyId: string;
  text: string;
  onText: (t: string) => void;
  beats?: number;
  /** Where the video is (beats from bar 1), while it plays: a line across the timeline. */
  beatNow?: number | null;
  /** The song's tapped timing, when there is one: playback follows it (a live band's drift too). */
  clock?: Clock | null;
  /** Play the video from this beat with the chords along (Chart a song does the video part). */
  onPlayVideo?: (beat: number) => void;
}> = ({ engine, keyId, text, onText, beats = 4, beatNow, clock, onPlayVideo }) => {
  const parsed = useMemo(() => parseChartFull(text, beats), [text, beats]);
  const [sel, setSel] = useState<number | null>(null);
  const [newLen, setNewLen] = useState(beats);
  useEffect(() => setNewLen(beats), [beats]);
  const lengths = lengthsFor(beats);
  const [sevenths, setSevenths] = useState(false);
  const [sectionName, setSectionName] = useState('Verse');
  const [resizing, setResizing] = useState<{ i: number; len: number } | null>(null);
  /** A chord being dragged from the bank: where the pointer is, and what it would land on. */
  const [carry, setCarry] = useState<{ name: string; x: number; y: number; beat: number | null } | null>(null);
  const dragged = useRef(false);
  const [custom, setCustom] = useState('');
  const [customs, setCustoms] = useState<string[]>([]);
  const [customBad, setCustomBad] = useState(false);
  const [aloneBeat, setAloneBeat] = useState<number | null>(null);
  const [bpm, setBpm] = useState(80);
  const rowRef = useRef<HTMLDivElement>(null);
  const key = keyById(keyId);

  const items: Item[] = parsed.units.map((u) => ({ text: u.chord ? u.text : NC, len: u.len }));
  const shown = resizing ? rebuild(items.map((it, i) => (i === resizing.i ? { ...it, len: resizing.len } : it)), beats) : parsed.units;
  const total = shown.length ? shown[shown.length - 1].at + shown[shown.length - 1].len : 0;
  const rowBeats = BARS_PER_ROW * beats;
  // Always some room after the last chord, to drop the next one.
  const rows = Math.max(1, Math.ceil((total + 0.01) / rowBeats - 1e-9));

  const commit = (next: Item[], sections: ChartSection[] = parsed.sections) => {
    const n = normalize(next, sections);
    onText(writeChart(rebuild(n.items, beats), n.sections, beats));
    return n.items;
  };

  /** Hear a chord (short, from the bank or a clip). */
  const audition = (name: string) => {
    const c = chartChord(name);
    if (!c) return;
    void engine.unlock().then(() => {
      const t = engine.perfToAudio(performance.now() + 20);
      chartVoicing(name, c).forEach((n) => {
        engine.noteOn(n, 0.55, t);
        engine.noteOff(n, t + 0.6);
      });
    });
  };

  /** Put a chord at a beat: replaces the chord there, fills part of an empty stretch, or goes after the end. */
  const placeAt = (beat: number, name: string) => {
    const s = Math.max(0, Math.floor(beat * 2 + 1e-6) / 2);
    const i = shown.findIndex((u) => s >= u.at - 1e-6 && s < u.at + u.len - 1e-6);
    if (i >= 0 && shown[i].chord) {
      commit(items.map((it, k) => (k === i ? { ...it, text: name } : it)));
      setSel(i);
      return;
    }
    if (i < 0) {
      // After the end: an empty stretch up to it, then the chord.
      const next = [...items, ...(s > total + 1e-6 ? [{ text: NC, len: s - total }] : []), { text: name, len: newLen }];
      commit(next);
      setSel(next.length - 1);
      return;
    }
    const u = shown[i];
    const len = Math.min(newLen, u.at + u.len - s);
    const parts = [
      { text: NC, len: s - u.at },
      { text: name, len },
      { text: NC, len: u.at + u.len - s - len },
    ];
    const kept = parts.filter((p) => p.len > 1e-6);
    const added = kept.length - 1;
    const next = [...items.slice(0, i), ...kept, ...items.slice(i + 1)];
    commit(next, parsed.sections.map((sec) => (sec.unit > i ? { ...sec, unit: sec.unit + added } : sec)));
    setSel(i + (parts[0].len > 1e-6 ? 1 : 0));
  };

  /** Click a chord in the bank: fills the selected empty stretch, or goes after the selected chord (or at the end). */
  const add = (name: string) => {
    audition(name);
    if (sel !== null && shown[sel] && !shown[sel].chord) {
      placeAt(shown[sel].at, name);
      return;
    }
    const at = sel === null ? items.length : sel + 1;
    const next = [...items.slice(0, at), { text: name, len: newLen }, ...items.slice(at)];
    const sections = parsed.sections.map((s) => (s.unit >= at && !(s.unit === at && sel === null) ? { ...s, unit: s.unit + 1 } : s));
    commit(next, sections);
    setSel(at);
  };
  /** Delete: the chord's stretch is left empty; the chords after it stay where they were. */
  const remove = (i: number) => {
    const next = commit(items.map((it, k) => (k === i ? { ...it, text: NC } : it)));
    setSel(i < next.length ? i : null);
  };
  /** Close up an empty stretch: the chords after it move back. */
  const closeGap = (i: number) => {
    const next = items.filter((_, k) => k !== i);
    commit(next, parsed.sections.map((s) => (s.unit > i ? { ...s, unit: s.unit - 1 } : s)));
    setSel(null);
  };
  const resize = (i: number, len: number) => commit(items.map((it, k) => (k === i ? { ...it, len: Math.max(0.5, len) } : it)));
  const addSection = () => {
    const name = sectionName.trim().replace(/[:[\]]/g, '') || 'Section';
    const unit = sel === null ? items.length : sel;
    commit(items, [...parsed.sections.filter((s) => s.unit !== unit), { name, unit }].sort((a, b) => a.unit - b.unit));
  };
  const removeSection = (unit: number) => commit(items, parsed.sections.filter((s) => s.unit !== unit));

  const bank = sevenths ? diatonicSevenths(key) : diatonic(key);
  const outside = outsideChords(key);
  // Chords typed in (G/B, Gsus4...), and any in the chart that aren't in the bank, to click or drag again.
  const bankNames = new Set([...diatonic(key), ...diatonicSevenths(key), ...outside.filter((d) => !!d)].map((d) => chordName(d!.chord)));
  const yours = [...new Set([...customs, ...parsed.units.filter((u) => u.chord).map((u) => u.text)])].filter((n) => !bankNames.has(n));
  const selUnit = sel !== null ? shown[sel] ?? null : null;

  const addCustom = () => {
    const name = custom.trim().replace(/[\s,[\]:*()%]/g, '').replace(/^([a-g])/, (m) => m.toUpperCase()).replace(/\/([a-g])/, (m) => m.toUpperCase());
    if (!name || !chartChord(name)) {
      setCustomBad(true);
      return;
    }
    setCustomBad(false);
    setCustoms((old) => (old.includes(name) ? old : [...old, name]));
    setCustom('');
    add(name);
  };

  /** Which beat of the timeline is under the pointer (null when it isn't over the timeline). */
  const beatAtPoint = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest('[data-lane]') as HTMLElement | null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const frac = Math.min(0.999, Math.max(0, (x - r.left) / r.width));
    return Number(el.dataset.lane) * rowBeats + frac * rowBeats;
  };
  /** Drag a chord from the bank onto the timeline (a plain click still adds it). */
  const startCarry = (e: React.PointerEvent, name: string) => {
    if (e.button !== 0) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let moving = false;
    let last: number | null = null;
    dragged.current = false;
    const move = (ev: PointerEvent) => {
      if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moving = true;
      dragged.current = true;
      last = beatAtPoint(ev.clientX, ev.clientY);
      setCarry({ name, x: ev.clientX, y: ev.clientY, beat: last });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setCarry(null);
      if (moving && last !== null) {
        audition(name);
        placeAt(last, name);
      }
      // The click that follows a drag must not add the chord a second time.
      if (moving) window.setTimeout(() => (dragged.current = false), 0);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  /** Drag a chord's right edge: 8th-note steps. */
  const startResize = (e: React.PointerEvent, i: number) => {
    e.preventDefault();
    e.stopPropagation();
    const row = rowRef.current;
    if (!row) return;
    const pxPerBeat = row.clientWidth / rowBeats;
    const x0 = e.clientX;
    const len0 = items[i].len;
    let len = len0;
    setSel(i);
    const move = (ev: PointerEvent) => {
      len = Math.max(0.5, Math.round((len0 + (ev.clientX - x0) / pxPerBeat) * 2) / 2);
      setResizing({ i, len });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setResizing(null);
      if (len !== len0) resize(i, len);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Play the chart back on its own (no video): at the tapped timing when there is one, otherwise at a set tempo.
  const unitsRef = useRef(parsed.units);
  unitsRef.current = parsed.units;
  const player = useRef<number | null>(null);
  const stopAlone = () => {
    if (player.current === null) return;
    window.clearInterval(player.current);
    player.current = null;
    engine.allOff();
    setAloneBeat(null);
  };
  const playAlone = (from: number) => {
    stopAlone();
    void engine.unlock();
    const ck = clock ?? songClock({ bpm, beat1: 0 });
    const sec0 = ck.secAt(from);
    const p0 = performance.now() + 150;
    const sent = new Set<number>();
    let shownAt = 0;
    setAloneBeat(from);
    player.current = window.setInterval(() => {
      const now = performance.now();
      const sec = sec0 + (now - p0) / 1000;
      const units = unitsRef.current;
      const end = units.length ? units[units.length - 1].at + units[units.length - 1].len : 0;
      const beat = Math.max(from, ck.beatAt(sec));
      if (beat >= end) {
        stopAlone();
        return;
      }
      const audioAt = (s: number) => engine.perfToAudio(p0 + (s - sec0) * 1000);
      units.forEach((u, i) => {
        if (sent.has(i) || !u.chord || u.at + u.len <= from) return;
        const start = Math.max(ck.secAt(u.at), sec0);
        if (start - sec > 0.15) return;
        sent.add(i);
        const on = audioAt(start);
        const off = audioAt(ck.secAt(u.at + u.len)) - 0.03;
        chartVoicing(u.text, u.chord).forEach((n) => {
          engine.noteOn(n, 0.5, on);
          engine.noteOff(n, off);
        });
      });
      if (now - shownAt > 50) {
        shownAt = now;
        setAloneBeat(beat);
      }
    }, 25);
  };
  const stopRef = useRef(stopAlone);
  stopRef.current = stopAlone;
  useEffect(() => () => stopRef.current(), []);
  const lineAt = aloneBeat ?? beatNow ?? null;
  const playFrom = selUnit ? Math.floor(selUnit.at / beats) * beats : 0;
  const playFromLabel = selUnit ? `from bar ${Math.floor(selUnit.at / beats) + 1}` : 'from the start';

  // 6/8 counts its six 8th notes (1 2 3 4 5 6); 4/4 and 3/4 count 1 & 2 & ...
  const counts = beats === 6 ? Array.from({ length: 6 }, (_, k) => String(k + 1)) : Array.from({ length: beats * 2 }, (_, k) => (k % 2 ? '&' : String(k / 2 + 1)));
  const small = 'btn px-2 py-0.5 text-[13px]';
  const blurAfter = (f: () => void) => (e: React.MouseEvent<HTMLElement>) => {
    f();
    e.currentTarget.blur();
  };

  return (
    <div className="flex flex-col gap-2" data-testid="chord-timeline">
      {/* The bank: the key's chords, the non-diatonic row under them, and the chords you typed. */}
      <div className="flex flex-col gap-1 rounded-lg bg-wal3 p-1.5">
        <div className="flex gap-1">
          {bank.map((d) => {
            const n = chordName(d.chord);
            return <BankButton key={d.degree} name={n} sub={d.numeral} color={d.color} onPick={() => add(n)} onDragStart={(e) => startCarry(e, n)} dragged={dragged} />;
          })}
        </div>
        <div className="flex gap-1">
          {outside.map((d, i) => {
            if (!d) return <div key={i} className="min-w-0 flex-1" />;
            const n = chordName(d.chord);
            return <BankButton key={i} name={n} sub={d.numeral} color={d.color} faded onPick={() => add(n)} onDragStart={(e) => startCarry(e, n)} dragged={dragged} />;
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1" data-testid="bank-yours">
          <span className="h px-1 text-[12px] text-panel">Your own:</span>
          {yours.map((n) => (
            <span key={n} className="flex w-[64px]">
              <BankButton name={n} color={colorFor(chartChord(n), keyId)} onPick={() => add(n)} onDragStart={(e) => startCarry(e, n)} dragged={dragged} />
            </span>
          ))}
          <input
            className={`w-24 rounded-md border bg-white px-1.5 py-0.5 text-[13px] ${customBad ? 'border-bad' : 'border-line2'}`}
            value={custom}
            maxLength={12}
            placeholder="e.g. G/B"
            onChange={(e) => {
              setCustom(e.target.value);
              setCustomBad(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addCustom();
            }}
            aria-label="Type a chord"
            data-testid="custom-chord"
          />
          <button className="btn px-2 py-0.5 text-[13px]" onClick={blurAfter(addCustom)} data-testid="custom-add">
            Add
          </button>
          {customBad && <span className="text-[12px] text-panel">Can't read that one. Try G/B, Gsus4, F#m7, Bb.</span>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className="flex items-center gap-1">
          <span className="h text-wal3">New chords:</span>
          {lengths.map((l) => (
            <button key={l.beats} className={`${small} ${newLen === l.beats ? 'btn-brass' : ''}`} aria-pressed={newLen === l.beats} onClick={blurAfter(() => setNewLen(l.beats))} data-testid={`newlen-${l.beats}`}>
              {l.label}
            </button>
          ))}
        </span>
        <button className={`${small} ${sevenths ? 'btn-brass' : ''}`} aria-pressed={sevenths} onClick={blurAfter(() => setSevenths((v) => !v))}>
          7ths
        </button>
        <button className={small} onClick={blurAfter(() => add(NC))} data-testid="bank-nc">
          No chord
        </button>
      </div>

      {/* Playback, to check the chart. */}
      <div className="flex flex-wrap items-center gap-2 text-[13px]" data-testid="timeline-play">
        {aloneBeat === null ? (
          <button className={small} disabled={!parsed.units.length} onClick={blurAfter(() => playAlone(playFrom))} data-testid="timeline-play-alone">
            ▶ Play the chords {playFromLabel}
          </button>
        ) : (
          <button className={`${small} btn-brass`} onClick={blurAfter(stopAlone)} data-testid="timeline-stop">
            ■ Stop
          </button>
        )}
        {onPlayVideo && (
          <button
            className={small}
            disabled={!parsed.units.length}
            onClick={blurAfter(() => {
              stopAlone();
              onPlayVideo(playFrom);
            })}
            data-testid="timeline-play-video"
          >
            ▶ With the video {playFromLabel}
          </button>
        )}
        {!clock && (
          <label className="flex items-center gap-1 text-muted">
            at
            <input
              type="number"
              min={40}
              max={200}
              className="w-14 rounded-md border border-line2 bg-white px-1 py-0.5 text-[13px]"
              value={bpm}
              onChange={(e) => setBpm(Math.min(200, Math.max(40, Number(e.target.value) || 80)))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              aria-label="Tempo"
            />
            BPM (tap along above to use the song's own timing)
          </label>
        )}
      </div>

      {/* The timeline: four bars to a row. */}
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-panel p-2" data-testid="timeline-rows">
        {Array.from({ length: rows }, (_, r) => {
          const r0 = r * rowBeats;
          const r1 = r0 + rowBeats;
          const pct = (b: number) => `${((b - r0) / rowBeats) * 100}%`;
          // Where a dragged chord would land in this row.
          let drop: React.ReactNode = null;
          if (carry && carry.beat !== null && carry.beat >= r0 && carry.beat < r1) {
            const s = Math.floor(carry.beat * 2 + 1e-6) / 2;
            const i = shown.findIndex((u) => s >= u.at - 1e-6 && s < u.at + u.len - 1e-6);
            const onChord = i >= 0 && !!shown[i].chord;
            const a = onChord ? Math.max(shown[i].at, r0) : s;
            const e = Math.min(r1, onChord ? shown[i].at + shown[i].len : i >= 0 ? Math.min(s + newLen, shown[i].at + shown[i].len) : s + newLen);
            drop = (
              <div className="pointer-events-none absolute inset-y-0 z-30 rounded-md border-2 border-dashed border-wal3 bg-wal3/15" style={{ left: pct(a), width: `${((e - a) / rowBeats) * 100}%` }}>
                <span className="h absolute -top-5 left-0 whitespace-nowrap text-[11px] text-wal3">{onChord ? `Replace ${shown[i].text}` : 'Put it here'}</span>
              </div>
            );
          }
          return (
            <div key={r} className="relative" ref={r === 0 ? rowRef : undefined} data-lane={r}>
              {/* Section labels for chords starting in this row. */}
              <div className="relative h-5">
                {parsed.sections.map((s) => {
                  const at = s.unit < shown.length ? shown[s.unit].at : total;
                  if (at < r0 - 1e-6 || at >= r1 - 1e-6) return null;
                  return (
                    <span key={s.unit} className="h absolute top-0 flex items-center gap-1 rounded bg-wal3 px-1.5 text-[12px] text-panel" style={{ left: pct(at) }} data-testid="timeline-section">
                      {s.name}
                      <button className="text-line2 hover:text-panel" onClick={() => removeSection(s.unit)} aria-label={`Remove the ${s.name} label`}>
                        ✕
                      </button>
                    </span>
                  );
                })}
              </div>
              {/* Ruler: bar numbers and 1 & 2 & 3 & 4 &. */}
              <div className="flex">
                {Array.from({ length: BARS_PER_ROW }, (_, b) => (
                  <div key={b} className="flex flex-1 border-l-2 border-wal2">
                    {counts.map((c, k) => (
                      <span key={k} className={`flex-1 text-center text-[10px] leading-4 ${k === 0 ? 'h text-wal3' : 'text-muted'}`}>
                        {k === 0 ? `${r * BARS_PER_ROW + b + 1}` : c}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
              {/* The chords. */}
              <div className="relative h-11 rounded bg-line/40">
                {Array.from({ length: BARS_PER_ROW * beats }, (_, k) => (
                  <div key={k} className={`absolute inset-y-0 w-px ${k % beats === 0 ? 'bg-wal2/60' : 'bg-line2/60'}`} style={{ left: pct(r0 + k) }} />
                ))}
                {shown.map((u, i) => {
                  const a = Math.max(u.at, r0);
                  const b = Math.min(u.at + u.len, r1);
                  if (b <= a + 1e-6) return null;
                  const first = a === u.at;
                  const last = b === u.at + u.len;
                  const box = { left: `calc(${pct(a)} + 1px)`, width: `calc(${((b - a) / rowBeats) * 100}% - 2px)` };
                  const round = `${first ? 'rounded-l-md' : ''} ${last ? 'rounded-r-md' : ''}`;
                  if (!u.chord) {
                    // An empty stretch (No chord, or where a chord was deleted): drop a chord here.
                    return (
                      <div
                        key={i}
                        className={`absolute inset-y-1 flex cursor-pointer items-center overflow-hidden border-2 border-dashed border-line2 px-1.5 text-[12px] text-muted ${round} ${sel === i ? 'z-10 ring-2 ring-wal3' : ''}`}
                        style={box}
                        onClick={() => setSel(i)}
                        data-testid={`clip-${i}`}
                      >
                        {first && <span className="truncate">no chord</span>}
                      </div>
                    );
                  }
                  const color = colorFor(u.chord, keyId);
                  return (
                    <div
                      key={i}
                      className={`h group absolute inset-y-1 flex cursor-pointer items-center overflow-hidden px-1.5 text-[15px] leading-none ${round} ${sel === i ? 'z-10 ring-2 ring-wal3' : ''}`}
                      style={{ ...box, background: color, color: textOn(color) }}
                      onClick={() => {
                        setSel(i);
                        audition(u.text);
                      }}
                      data-testid={`clip-${i}`}
                    >
                      {first && <span className="truncate">{u.text}</span>}
                      {last && (
                        <button
                          className={`absolute right-3 top-0.5 items-center justify-center rounded bg-black/35 p-0.5 text-white hover:bg-bad ${sel === i ? 'flex' : 'hidden group-hover:flex'}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            remove(i);
                            e.currentTarget.blur();
                          }}
                          title={`Delete ${u.text} (the chords after it stay where they are)`}
                          aria-label={`Delete ${u.text}`}
                          data-testid={`clip-trash-${i}`}
                        >
                          <TrashIcon />
                        </button>
                      )}
                      {last && (
                        <span
                          className="absolute inset-y-0 right-0 flex w-2.5 cursor-ew-resize items-center justify-center bg-black/25 text-[9px]"
                          style={{ touchAction: 'none' }}
                          onPointerDown={(e) => startResize(e, i)}
                          title="Drag to make it longer or shorter"
                          data-testid={`clip-edge-${i}`}
                        >
                          ‖
                        </span>
                      )}
                    </div>
                  );
                })}
                {drop}
                {lineAt != null && lineAt >= r0 && lineAt < r1 && <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-bad" style={{ left: pct(lineAt) }} />}
              </div>
            </div>
          );
        })}
        {!shown.length && <div className="text-[13px] text-muted">Click chords above to add them one after another, or drag them onto the timeline.</div>}
      </div>

      {/* The selected chord, and section labels. */}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {selUnit ? (
          <>
            <span className="h text-wal3" data-testid="timeline-selected">
              {selUnit.chord ? selUnit.text : 'No chord'}: {selUnit.len % 1 === 0 ? selUnit.len : selUnit.len.toFixed(1)} beat{selUnit.len === 1 ? '' : 's'}
            </span>
            <button className={small} disabled={selUnit.len <= 0.5} onClick={blurAfter(() => resize(sel!, selUnit.len - 0.5))} data-testid="clip-shorter">
              ◀ ½ beat shorter
            </button>
            <button className={small} onClick={blurAfter(() => resize(sel!, selUnit.len + 0.5))} data-testid="clip-longer">
              ½ beat longer ▶
            </button>
            {selUnit.chord ? (
              <button className={small} onClick={blurAfter(() => remove(sel!))} data-testid="clip-delete">
                Delete
              </button>
            ) : (
              <button className={small} onClick={blurAfter(() => closeGap(sel!))} data-testid="clip-close-gap">
                Close up the gap
              </button>
            )}
            <button className={small} onClick={blurAfter(() => setSel(null))}>
              Add at the end
            </button>
          </>
        ) : (
          <span className="text-muted">New chords go at the end. Click a chord in the timeline to add after it instead.</span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <input className="w-24 rounded-md border border-line2 bg-white px-1.5 py-0.5 text-[13px]" value={sectionName} maxLength={20} onChange={(e) => setSectionName(e.target.value)} aria-label="Section name" data-testid="section-name" />
          <button className={small} onClick={blurAfter(addSection)} data-testid="section-add">
            Label {selUnit ? 'from this chord' : 'from here'}
          </button>
        </span>
      </div>

      {/* The chord being dragged, under the pointer. */}
      {carry &&
        createPortal(
          <div
            className="h pointer-events-none fixed z-[100] -translate-x-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-[15px] shadow-lg"
            style={{ left: carry.x, top: carry.y, background: colorFor(chartChord(carry.name), keyId), color: textOn(colorFor(chartChord(carry.name), keyId)) }}
          >
            {carry.name}
          </div>,
          document.body,
        )}
    </div>
  );
};
