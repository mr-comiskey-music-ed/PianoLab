import React from 'react';
import { KEYS, chordName, diatonic } from '../utils/chords';
import { pretty } from '../utils/music';

/** The keys on the chart, in his order (C, G, D, A, F, B♭). All of them, even ones a quiz doesn't ask about. */
const CHART_TONICS = [0, 7, 2, 9, 5, 10];

/**
 * The chord chart (his call, Lesson 3's other-keys quizzes): keys down the left, numerals across the top, every chord
 * filled in. Opening it costs 2% per question (said on the button and the start screen).
 */
export const ChordChart: React.FC<{ onClose: () => void; phone?: boolean }> = ({ onClose, phone }) => {
  const keys = CHART_TONICS.map((t) => KEYS.find((k) => k.mode === 'major' && k.tonic === t)!).filter(Boolean);
  const numerals = diatonic(keys[0]).map((d) => d.numeral);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1e1710]/90 p-2" data-testid="chord-chart">
      <div className={`rounded-lg bg-panel p-3 shadow-xl ${phone ? 'scale-90' : ''}`}>
        <div className="mb-2 flex items-center justify-between gap-4">
          <span className="h text-[16px] text-wal3">Chord chart</span>
          <button className="btn px-3 py-0.5 text-[13px]" onClick={onClose} data-testid="chord-chart-close">
            Close
          </button>
        </div>
        <table className="border-collapse text-center text-[15px]">
          <thead>
            <tr>
              <th className="h border border-line2 bg-wal3 px-2 py-1 text-[13px] text-panel">Key</th>
              {numerals.map((n) => (
                <th key={n} className="h border border-line2 bg-wal3 px-3 py-1 text-panel">
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keys.map((k, r) => (
              <tr key={k.id} className={r % 2 ? 'bg-page' : 'bg-white'}>
                <th className="h border border-line2 px-2 py-1 text-left text-wal3">{k.label}</th>
                {diatonic(k).map((d) => (
                  <td key={d.numeral} className="border border-line2 px-3 py-1 font-mono text-wal3">
                    {pretty(chordName(d.chord))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
