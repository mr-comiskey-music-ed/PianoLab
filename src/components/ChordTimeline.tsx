import React, { useMemo, useRef, useState } from 'react';
import { AudioEngine } from '../audio/audioEngine';
import { Chord, Diatonic, chordName, diatonic, diatonicSevenths, keyById, voicing } from '../utils/chords';
import { textOn } from '../utils/colors';
import { outsideChords } from '../utils/teacher';
import { ChartSection, SongUnit, chartChord, parseChartFull, writeChart } from '../utils/song';
import { sameFamily } from './ModeJam';

/**
 * Chart a song's chord timeline (his request; the idea of the Launcher's Chords & Notes progression creator, built the
 * PianoLab way): click chords from the key's bank to add them, drag a chord's right edge to make it longer or shorter
 * (it snaps to 8th notes), label sections (Verse, Chorus). It edits the chart TEXT: the text box under it is the same
 * chart, so typing there and clicking here both work. Four bars to a row, "1 & 2 & 3 & 4 &" on the ruler.
 */

const BARS_PER_ROW = 4;
/** Lengths a new chord can be added at, in beats. */
const NEW_LENGTHS: { beats: number; label: string }[] = [
  { beats: 4, label: '1 bar' },
  { beats: 2, label: '2 beats' },
  { beats: 1, label: '1 beat' },
  { beats: 0.5, label: '½ beat' },
];

interface Item {
  text: string;
  len: number;
}

/** Units back from a plain list (each one starting where the last ended). */
function rebuild(items: Item[], beats: number): SongUnit[] {
  let at = 0;
  return items.map((it) => {
    const nc = it.text === 'N.C.';
    const u: SongUnit = { bar: Math.floor(at / beats + 1e-9), at, len: it.len, text: it.text, chord: nc ? null : chartChord(it.text) };
    at += it.len;
    return u;
  });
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

/** One bank button (outside the timeline component on purpose: inside, React rebuilt it every render). */
const BankButton: React.FC<{ d: Diatonic; faded?: boolean; onPick: (d: Diatonic) => void }> = ({ d, faded, onPick }) => (
  <button
    className={`h flex min-w-0 flex-1 flex-col items-center rounded-md px-1 py-1 leading-tight hover:opacity-100 ${faded ? 'border-2 border-dashed border-panel/70 opacity-75' : 'opacity-90'}`}
    style={{ background: d.color, color: textOn(d.color) }}
    onClick={(e) => {
      onPick(d);
      e.currentTarget.blur();
    }}
    title={`Add ${chordName(d.chord)} (${d.numeral})`}
    data-testid={`bank-${chordName(d.chord)}`}
  >
    <span className="truncate text-[15px]">{chordName(d.chord)}</span>
    <span className="truncate text-[11px] opacity-90">{d.numeral}</span>
  </button>
);

export const ChordTimeline: React.FC<{
  engine: AudioEngine;
  keyId: string;
  text: string;
  onText: (t: string) => void;
  beats?: number;
  /** Where the video is (beats from bar 1), while it plays: a line across the timeline. */
  beatNow?: number | null;
}> = ({ engine, keyId, text, onText, beats = 4, beatNow }) => {
  const parsed = useMemo(() => parseChartFull(text, beats), [text, beats]);
  const [sel, setSel] = useState<number | null>(null);
  const [newLen, setNewLen] = useState(4);
  const [sevenths, setSevenths] = useState(false);
  const [sectionName, setSectionName] = useState('Verse');
  const [drag, setDrag] = useState<{ i: number; len: number } | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const key = keyById(keyId);

  const items: Item[] = parsed.units.map((u) => ({ text: u.text, len: u.len }));
  const shown = drag ? rebuild(items.map((it, i) => (i === drag.i ? { ...it, len: drag.len } : it)), beats) : parsed.units;
  const total = shown.length ? shown[shown.length - 1].at + shown[shown.length - 1].len : 0;
  const rowBeats = BARS_PER_ROW * beats;
  const rows = Math.max(1, Math.ceil((total + (sel === null ? 0.01 : 0)) / rowBeats - 1e-9));

  const commit = (next: Item[], sections: ChartSection[] = parsed.sections) => onText(writeChart(rebuild(next, beats), sections, beats));

  /** Hear a chord (short, from the bank or a clip). */
  const audition = (c: Chord | null) => {
    if (!c) return;
    void engine.unlock().then(() => {
      const notes = voicing(c, 0, 53);
      const t = engine.perfToAudio(performance.now() + 20);
      notes.forEach((n) => {
        engine.noteOn(n, 0.55, t);
        engine.noteOff(n, t + 0.6);
      });
    });
  };

  const add = (name: string, c: Chord | null) => {
    audition(c);
    const at = sel === null ? items.length : sel + 1;
    const next = [...items.slice(0, at), { text: name, len: newLen }, ...items.slice(at)];
    const sections = parsed.sections.map((s) => (s.unit >= at && !(s.unit === at && sel === null) ? { ...s, unit: s.unit + 1 } : s));
    commit(next, sections);
    setSel(at);
  };
  const remove = (i: number) => {
    const next = items.filter((_, k) => k !== i);
    commit(next, parsed.sections.map((s) => (s.unit > i ? { ...s, unit: s.unit - 1 } : s)));
    setSel(next.length ? Math.min(i, next.length - 1) : null);
  };
  const resize = (i: number, len: number) => commit(items.map((it, k) => (k === i ? { ...it, len: Math.max(0.5, len) } : it)));
  const addSection = () => {
    const name = sectionName.trim().replace(/[:[\]]/g, '') || 'Section';
    const unit = sel === null ? items.length : sel;
    commit(items, [...parsed.sections.filter((s) => s.unit !== unit), { name, unit }].sort((a, b) => a.unit - b.unit));
  };
  const removeSection = (unit: number) => commit(items, parsed.sections.filter((s) => s.unit !== unit));

  const bank = sevenths ? diatonicSevenths(key) : diatonic(key);
  const selUnit = sel !== null ? parsed.units[sel] : null;

  /** Drag a chord's right edge: 8th-note steps. */
  const startDrag = (e: React.PointerEvent, i: number) => {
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
      setDrag({ i, len });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      if (len !== len0) resize(i, len);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const counts = Array.from({ length: beats * 2 }, (_, k) => (k % 2 ? '&' : String(k / 2 + 1)));

  return (
    <div className="flex flex-col gap-2" data-testid="chord-timeline">
      {/* The bank: the key's chords, the non-diatonic row under them, and No chord. */}
      <div className="flex flex-col gap-1 rounded-lg bg-wal3 p-1.5">
        <div className="flex gap-1">
          {bank.map((d) => (
            <BankButton key={d.degree} d={d} onPick={(x) => add(chordName(x.chord), x.chord)} />
          ))}
        </div>
        <div className="flex gap-1">
          {outsideChords(key).map((d, i) => (d ? <BankButton key={i} d={d} faded onPick={(x) => add(chordName(x.chord), x.chord)} /> : <div key={i} className="min-w-0 flex-1" />))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <span className="flex items-center gap-1">
          <span className="h text-wal3">New chords:</span>
          {NEW_LENGTHS.map((l) => (
            <button key={l.beats} className={`btn px-2 py-0.5 text-[13px] ${newLen === l.beats ? 'btn-brass' : ''}`} aria-pressed={newLen === l.beats} onClick={(e) => { setNewLen(l.beats); e.currentTarget.blur(); }} data-testid={`newlen-${l.beats}`}>
              {l.label}
            </button>
          ))}
        </span>
        <button className={`btn px-2 py-0.5 text-[13px] ${sevenths ? 'btn-brass' : ''}`} aria-pressed={sevenths} onClick={(e) => { setSevenths((v) => !v); e.currentTarget.blur(); }}>
          7ths
        </button>
        <button className="btn px-2 py-0.5 text-[13px]" onClick={(e) => { add('N.C.', null); e.currentTarget.blur(); }} data-testid="bank-nc">
          No chord
        </button>
      </div>

      {/* The timeline: four bars to a row. */}
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-panel p-2" data-testid="timeline-rows">
        {Array.from({ length: rows }, (_, r) => {
          const r0 = r * rowBeats;
          const r1 = r0 + rowBeats;
          const pct = (b: number) => `${((b - r0) / rowBeats) * 100}%`;
          return (
            <div key={r} className="relative" ref={r === 0 ? rowRef : undefined}>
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
                  const color = colorFor(u.chord, keyId);
                  const first = a === u.at;
                  const last = b === u.at + u.len;
                  return (
                    <div
                      key={i}
                      className={`h absolute inset-y-1 flex cursor-pointer items-center overflow-hidden px-1.5 text-[15px] leading-none ${first ? 'rounded-l-md' : ''} ${last ? 'rounded-r-md' : ''} ${sel === i ? 'z-10 ring-2 ring-wal3' : ''}`}
                      style={{ left: `calc(${pct(a)} + 1px)`, width: `calc(${((b - a) / rowBeats) * 100}% - 2px)`, background: color, color: textOn(color) }}
                      onClick={() => {
                        setSel(i);
                        audition(u.chord);
                      }}
                      data-testid={`clip-${i}`}
                    >
                      {first && <span className="truncate">{u.chord ? u.text : 'N.C.'}</span>}
                      {last && (
                        <span
                          className="absolute inset-y-0 right-0 flex w-2.5 cursor-ew-resize items-center justify-center bg-black/25 text-[9px]"
                          style={{ touchAction: 'none' }}
                          onPointerDown={(e) => startDrag(e, i)}
                          title="Drag to make it longer or shorter"
                          data-testid={`clip-edge-${i}`}
                        >
                          ‖
                        </span>
                      )}
                    </div>
                  );
                })}
                {beatNow != null && beatNow >= r0 && beatNow < r1 && <div className="pointer-events-none absolute inset-y-0 z-20 w-0.5 bg-bad" style={{ left: pct(beatNow) }} />}
              </div>
            </div>
          );
        })}
        {!shown.length && <div className="text-[13px] text-muted">Click chords above to add them, one after another.</div>}
      </div>

      {/* The selected chord, and section labels. */}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        {selUnit ? (
          <>
            <span className="h text-wal3" data-testid="timeline-selected">
              {selUnit.chord ? selUnit.text : 'No chord'}: {selUnit.len % 1 === 0 ? selUnit.len : selUnit.len.toFixed(1)} beat{selUnit.len === 1 ? '' : 's'}
            </span>
            <button className="btn px-2 py-0.5 text-[13px]" disabled={selUnit.len <= 0.5} onClick={(e) => { resize(sel!, selUnit.len - 0.5); e.currentTarget.blur(); }} data-testid="clip-shorter">
              ◀ ½ beat shorter
            </button>
            <button className="btn px-2 py-0.5 text-[13px]" onClick={(e) => { resize(sel!, selUnit.len + 0.5); e.currentTarget.blur(); }} data-testid="clip-longer">
              ½ beat longer ▶
            </button>
            <button className="btn px-2 py-0.5 text-[13px]" onClick={(e) => { remove(sel!); e.currentTarget.blur(); }} data-testid="clip-delete">
              Delete
            </button>
            <button className="btn px-2 py-0.5 text-[13px]" onClick={(e) => { setSel(null); e.currentTarget.blur(); }}>
              Add at the end
            </button>
          </>
        ) : (
          <span className="text-muted">New chords go at the end. Click a chord in the timeline to add after it instead.</span>
        )}
        <span className="ml-auto flex items-center gap-1">
          <input className="w-24 rounded-md border border-line2 bg-white px-1.5 py-0.5 text-[13px]" value={sectionName} maxLength={20} onChange={(e) => setSectionName(e.target.value)} aria-label="Section name" data-testid="section-name" />
          <button className="btn px-2 py-0.5 text-[13px]" onClick={(e) => { addSection(); e.currentTarget.blur(); }} data-testid="section-add">
            Label {selUnit ? 'from this chord' : 'from here'}
          </button>
        </span>
      </div>
    </div>
  );
};
