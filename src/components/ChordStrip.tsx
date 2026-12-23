import React from 'react';
import { Detected, Diatonic, KEYS, KeyDef, chordName, diatonic } from '../utils/chords';
import { outsideChords } from '../utils/teacher';

export { textOn } from '../utils/colors';
import { textOn } from '../utils/colors';

/**
 * The chord strip (SPEC section 14): the key's seven chords in scale-degree colours, with Roman numerals. Click one (or
 * press 1-7) to hear it; one chord sounds at a time. The chord you are playing lights up.
 */
export const ChordStrip: React.FC<{
  keyDef: KeyDef;
  onKey: (id: string) => void;
  active: Detected | null;
  /** The strip chord sounding right now (clicked or 1-7). */
  playing: number | null;
  onPlay: (degree: number) => void;
  onRelease: (degree: number) => void;
  /** Phones (Sandbox): one short row, name and numeral side by side. */
  compact?: boolean;
  /** Teacher Mode: bigger buttons, to read on a whiteboard. */
  big?: boolean;
  /** Teacher Mode: a second row of chords from outside the key (strip slots 7-13), each under the key's chord on the same step. */
  outside?: boolean;
}> = ({ keyDef, onKey, active, playing, onPlay, onRelease, compact, big, outside }) => {
  const same = (d: Diatonic | null) => !!active && !!d && d.chord.root === active.chord.root && d.chord.quality === active.chord.quality;
  const own = diatonic(keyDef);
  return (
    <div className={`wood flex items-center gap-1.5 rounded-t-lg ${compact ? 'px-1.5 py-1' : 'px-2 py-1.5'}`} data-testid="chord-strip">
      <select
        value={keyDef.id}
        onChange={(e) => onKey(e.target.value)}
        aria-label="Key"
        title="Key"
        data-testid="strip-key"
        className={`h shrink-0 self-start rounded-md border border-wal1 bg-wal3 text-panel ${compact ? 'px-1 py-0.5 text-[12px]' : big ? 'px-2 py-1.5 text-[16px]' : 'px-1.5 py-1 text-[13px]'}`}
      >
        {KEYS.map((k) => (
          <option key={k.id} value={k.id}>
            {k.label}
          </option>
        ))}
      </select>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <StripChips keyDef={keyDef} lit={(d) => playing === d || same(own[d])} onPlay={onPlay} onRelease={onRelease} compact={compact} teacher={big} />
        {outside && (
          <div className="flex min-w-0 flex-1 gap-1" data-testid="strip-outside">
            {outsideChords(keyDef).map((d, i) =>
              d ? (
                <ChipButton key={i} d={d} slot={7 + i} on={playing === 7 + i || same(d)} onPlay={onPlay} onRelease={onRelease} teacher={big} faded />
              ) : (
                <div key={i} className="min-w-0 flex-1" />
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** One chord button. `slot` is what it plays (0-6 the key's chords, 7-13 the row below). */
const ChipButton: React.FC<{
  d: Diatonic;
  slot: number;
  on: boolean;
  onPlay?: (slot: number) => void;
  onRelease?: (slot: number) => void;
  compact?: boolean;
  big?: boolean;
  /** Teacher Mode: bigger again, for a whiteboard. */
  teacher?: boolean;
  /** The row of chords from outside the key: lighter, with a dashed edge, so it reads as "not the key's own". */
  faded?: boolean;
}> = ({ d, slot, on, onPlay, onRelease, compact, big, teacher, faded }) => (
  <button
    onPointerDown={(e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      onPlay?.(slot);
    }}
    onPointerUp={() => onRelease?.(slot)}
    onPointerCancel={() => onRelease?.(slot)}
    onLostPointerCapture={() => onRelease?.(slot)}
    data-testid={`strip-${slot}`}
    data-on={on ? 'yes' : undefined}
    title={`${chordName(d.chord)} (${d.numeral}). Hold to hear it${onRelease && slot < 7 ? ` (or hold ${slot + 1})` : ''}.`}
    className={`h relative flex min-w-0 flex-1 items-center rounded-md leading-tight ${compact ? 'flex-row justify-center gap-1 px-0.5 py-1' : teacher ? (faded ? 'flex-col px-1 py-0.5' : 'flex-col px-1 py-1') : big ? 'flex-col px-1 py-2' : 'flex-col px-1 py-0.5'} transition-transform ${on ? 'scale-105 ring-2 ring-panel' : faded ? 'opacity-75 hover:opacity-100' : 'opacity-90 hover:opacity-100'} ${faded ? 'border-2 border-dashed border-panel/70' : ''}`}
    style={{ background: d.color, color: textOn(d.color) }}
  >
    {!compact && slot < 7 && <span className="absolute left-1 top-0.5 text-[11px] leading-none opacity-80">{slot + 1}</span>}
    <span className={`truncate ${compact ? 'text-[14px]' : teacher ? (faded ? 'text-[19px]' : 'text-[24px]') : big ? 'text-[20px]' : 'text-[15px]'}`}>{chordName(d.chord)}</span>
    <span className={`truncate ${compact ? 'text-[11px]' : teacher ? (faded ? 'text-[14px]' : 'text-[17px]') : big ? 'text-[15px]' : 'text-[12px]'}`}>{d.numeral}</span>
  </button>
);

/** The seven coloured chord buttons of a key (used by the chord strip, and on the Stage in Learn). */
export const StripChips: React.FC<{
  keyDef: KeyDef;
  lit: (degree: number) => boolean;
  /** Press: the chord starts. Release (or slide off): it stops. */
  onPlay?: (degree: number) => void;
  onRelease?: (degree: number) => void;
  testid?: string;
  compact?: boolean;
  /** Bigger buttons (Learn's Stage strips on a phone, where there's room; his report that they looked cramped). */
  big?: boolean;
  teacher?: boolean;
}> = ({ keyDef, lit, onPlay, onRelease, testid, compact, big, teacher }) => (
  <div className="flex min-w-0 flex-1 gap-1" data-testid={testid}>
    {diatonic(keyDef).map((d) => (
      <ChipButton key={d.degree} d={d} slot={d.degree} on={lit(d.degree)} onPlay={onPlay} onRelease={onRelease} compact={compact} big={big} teacher={teacher} />
    ))}
  </div>
);
