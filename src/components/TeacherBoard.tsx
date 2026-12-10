import React from 'react';
import { Detected, INVERSION_NAMES, KeyDef, pcName } from '../utils/chords';
import { pitchColor, textOn } from '../utils/colors';
import { intervalOf, teacherNumeral } from '../utils/teacher';

/**
 * Teacher Mode (his request, 2026-12-10): the piano moves up for a whiteboard, and under it a big readout of what is
 * being played. Each part can be switched off in the right panel (to quiz the class by ear and eye). Nothing is saved:
 * the switches reset when the page reloads.
 */
export interface TeacherShow {
  /** Chord or interval name, and the notes held. */
  name: boolean;
  numeral: boolean;
  inversion: boolean;
  /** The last few chords played, left to right. */
  trail: boolean;
  /** The chord strip's second row: chords from outside the key. */
  outside: boolean;
  /** How many chords the trail shows (his "Show ___ chords" box; 4 to start). */
  trailCount: number;
}
export const TEACHER_DEFAULTS: TeacherShow = { name: true, numeral: true, inversion: true, trail: false, outside: false, trailCount: 4 };

/** One readout: a chord (3+ notes), an interval (2 keys), or notes that make neither. Kept after the keys are let go. */
export interface Readout {
  notes: number[];
  chord: Detected | null;
  /** Spellings for chords from outside the key (pitch class -> "B♭"). */
  names?: Record<number, string>;
}
export interface TrailItem {
  symbol: string;
  numeral?: string;
  color?: string;
}
/** The most chords the trail keeps (and the most the "Show ___ chords" box takes). */
export const TRAIL_MAX = 12;

/** "Show [4] chords": a small number box. Outside the board component on purpose (inside, React rebuilt it every render). */
const TrailCountBox: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Math.round(Number(text));
    if (n >= 1 && n <= TRAIL_MAX) onChange(n);
    else setText(String(value));
  };
  return (
    <label className="flex shrink-0 items-center gap-1 text-[13px] text-wal2">
      Show
      <input
        type="text"
        inputMode="numeric"
        value={text}
        maxLength={2}
        onChange={(e) => {
          const t = e.target.value.replace(/[^0-9]/g, '');
          setText(t);
          const n = Number(t);
          if (n >= 1 && n <= TRAIL_MAX) onChange(n);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur(); // the typing keyboard goes back to the piano
        }}
        onFocus={(e) => e.currentTarget.select()}
        aria-label="How many chords to show"
        data-testid="teacher-trail-count"
        className="h w-9 rounded-md border border-line2 bg-white px-1 py-0.5 text-center text-[14px]"
      />
      chords
    </label>
  );
};

/** The chord's name without its slash bass ("C7/E" -> "C7"), for when inversions are switched off and for the trail. */
export const plainSymbol = (det: Detected) => (det.bass && !det.triad ? det.symbol.replace(/\/[^/]+$/, '') : det.symbol);

/** What sits under the raised piano. */
export const TeacherBoard: React.FC<{ show: TeacherShow; readout: Readout | null; held: boolean; keyDef: KeyDef; trail: TrailItem[]; onClearTrail: () => void; onTrailCount: (n: number) => void }> = ({
  show,
  readout,
  held,
  keyDef,
  trail,
  onClearTrail,
  onTrailCount,
}) => {
  const shownTrail = trail.slice(-show.trailCount);
  const det = readout?.chord ?? null;
  const iv = readout && !det ? intervalOf(readout.notes) : null;
  const num = det && show.numeral ? teacherNumeral(det, keyDef) : null;
  const inversion = det && show.inversion ? (det.triad ? INVERSION_NAMES[det.inversion] : det.bass ? `${det.bass} in the bass` : 'Root position') : null;
  const notes = readout ? Array.from(new Set(readout.notes)).sort((a, b) => a - b) : [];
  const nothing = !readout || (!show.name && !num && !inversion);
  return (
    <div className="flex h-[clamp(170px,30vh,300px)] shrink-0 flex-col overflow-hidden bg-panel" data-testid="teacher-board">
      <div className={`flex min-h-0 flex-1 flex-col items-center justify-center gap-1 px-4 py-2 transition-opacity ${held ? '' : 'opacity-60'}`} data-testid="teacher-readout">
        {nothing ? (
          <div className="h text-[20px] text-muted">{readout ? '' : 'Play something'}</div>
        ) : (
          <>
            <div className="flex items-center justify-center gap-5">
              {show.name && det && (
                <span className="h leading-none text-wal3 text-[clamp(40px,9vh,110px)]" data-testid="teacher-chord">
                  {show.inversion ? det.symbol : plainSymbol(det)}
                </span>
              )}
              {show.name && !det && !iv && notes.length === 1 && (
                <span className="h leading-none text-wal3 text-[clamp(40px,9vh,110px)]" data-testid="teacher-note">
                  {pcName(notes[0], keyDef.flats)}
                </span>
              )}
              {show.name && iv && (
                <span className="h leading-none text-wal3 text-[clamp(32px,7vh,84px)]" data-testid="teacher-interval">
                  {iv.name}
                </span>
              )}
              {num && (
                <span className="h rounded-xl px-4 py-1 leading-none text-[clamp(30px,7vh,80px)]" style={{ background: num.color ?? 'var(--color-wal3)', color: num.color ? textOn(num.color) : 'var(--color-panel)' }} data-testid="teacher-numeral">
                  {num.numeral}
                </span>
              )}
            </div>
            {((show.name && (det || iv)) || inversion) && (
              <div className="flex flex-wrap items-baseline justify-center gap-x-3 text-[clamp(16px,3.2vh,28px)]">
                {show.name && det && <span className="text-wal1">{det.longName}</span>}
                {show.name && iv && <span className="text-wal1">{iv.halfSteps} half step{iv.halfSteps === 1 ? '' : 's'}</span>}
                {show.name && det && inversion && <span className="text-muted">·</span>}
                {inversion && (
                  <span className="h text-brass2" data-testid="teacher-inversion">
                    {inversion}
                  </span>
                )}
              </div>
            )}
            {show.name && notes.length > 1 && (
              <div className="mt-1 flex flex-wrap justify-center gap-1.5" data-testid="teacher-notes">
                {notes.map((m) => (
                  <span key={m} className="h min-w-[2.2em] rounded-md px-2 py-0.5 text-center text-[clamp(16px,3vh,26px)]" style={{ background: pitchColor(m), color: textOn(pitchColor(m)) }}>
                    {readout?.names?.[m % 12] ?? pcName(m, keyDef.flats)}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {show.trail && (
        <div className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-1.5" data-testid="teacher-trail">
          <span className="h shrink-0 text-[12px] uppercase text-muted">Chords played</span>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {trail.length === 0 && <span className="text-[15px] text-muted">The chords you play line up here.</span>}
            {shownTrail.map((t, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span className="text-[20px] text-muted">→</span>}
                <span className="flex flex-col items-center leading-tight">
                  {show.name && <span className="h text-[clamp(18px,3.4vh,30px)] text-wal3">{t.symbol}</span>}
                  {show.numeral && t.numeral && (
                    <span className="h rounded px-1.5 text-[clamp(14px,2.4vh,20px)]" style={{ background: t.color ?? 'var(--color-wal3)', color: t.color ? textOn(t.color) : 'var(--color-panel)' }}>
                      {t.numeral}
                    </span>
                  )}
                  {!show.name && !(show.numeral && t.numeral) && <span className="h text-[clamp(18px,3.4vh,30px)] text-wal3">?</span>}
                </span>
              </React.Fragment>
            ))}
          </div>
          <TrailCountBox value={show.trailCount} onChange={onTrailCount} />
          {trail.length > 0 && (
            <button className="btn shrink-0 px-2 py-0.5 text-[13px]" onClick={onClearTrail} data-testid="teacher-trail-clear">
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** One on/off switch. Outside the panel component on purpose (inside, React rebuilt it every render). */
const Switch: React.FC<{ label: string; on: boolean; onToggle: () => void; testid: string }> = ({ label, on, onToggle, testid }) => (
  <button className="flex w-full items-center justify-between gap-2 rounded-md px-1 py-0.5 text-left text-[14px] text-wal3 hover:bg-panel" role="switch" aria-checked={on} onClick={onToggle} data-testid={testid}>
    <span>{label}</span>
    <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-brass' : 'bg-line2'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </span>
  </button>
);

/** The Teacher Mode section at the top of the right panel. */
export const TeacherPanel: React.FC<{ show: TeacherShow; onChange: (s: TeacherShow) => void; onExit: () => void }> = ({ show, onChange, onExit }) => {
  const flip = (k: keyof TeacherShow) => () => onChange({ ...show, [k]: !show[k] });
  return (
    <div className="rounded-lg border-2 border-brass bg-tint p-2" data-testid="teacher-panel">
      <div className="h mb-1 text-[11px] uppercase text-muted">Teacher Mode · show under the piano</div>
      <Switch label="Chord / interval name" on={show.name} onToggle={flip('name')} testid="teacher-show-name" />
      <Switch label="Roman numeral" on={show.numeral} onToggle={flip('numeral')} testid="teacher-show-numeral" />
      <Switch label="Inversion" on={show.inversion} onToggle={flip('inversion')} testid="teacher-show-inversion" />
      <Switch label="Chords played (trail)" on={show.trail} onToggle={flip('trail')} testid="teacher-show-trail" />
      <div className="h mb-1 mt-2 text-[11px] uppercase text-muted">Chord strip</div>
      <Switch label="Non-Diatonic Chords (from outside the key)" on={show.outside} onToggle={flip('outside')} testid="teacher-show-outside" />
      <button className="btn mt-2 w-full py-1 text-[13px]" onClick={onExit} data-testid="teacher-exit-panel">
        Turn off Teacher Mode
      </button>
    </div>
  );
};
