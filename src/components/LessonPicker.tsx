import React from 'react';
import { Lesson, LevelResult } from '../types';
import { resultPassed } from '../utils/grading';

/**
 * Pick a lesson (all lessons are open; Mr. Comiskey sets the pace in class). A tick means every Challenge level in that
 * lesson is passed; a dot means its Learn is finished.
 */
export const LessonPicker: React.FC<{ lessons: Lesson[]; current: string; learned: string[]; results: LevelResult[]; onPick: (id: string) => void }> = ({
  lessons,
  current,
  learned,
  results,
  onPick,
}) => (
  <div className="mb-2" data-testid="lesson-picker">
    <div className="h text-[11px] uppercase text-muted">Lesson</div>
    <div className={`mt-1 grid gap-x-1 gap-y-2 ${lessons.length > 8 ? 'grid-cols-6' : 'grid-flow-col auto-cols-fr'}`} role="radiogroup" aria-label="Lesson">
      {lessons.map((l, idx) => {
        // Games without a target score are extra (for fun and reps): they don't hold back the lesson's tick.
        const all = l.levels.every((v) => {
          if ((v.type === 'game' && !v.target) || v.unlisted) return true;
          const r = results.find((x) => x.levelId === v.id);
          return r && resultPassed(r, v);
        });
        const sel = l.id === current;
        const soon = !!l.soon && !sel;
        const cols = lessons.length > 8 ? 6 : lessons.length;
        const col = idx % cols;
        // The name shows on hover or keyboard focus (the numbers alone didn't say what each lesson is), lined up so
        // the end columns don't run off the panel.
        const tipPlace = col === 0 ? 'left-0' : col === cols - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2';
        const status = all ? ' · Challenges passed ✓' : learned.includes(l.id) ? ' · Learn finished' : '';
        return (
          <button
            key={l.id}
            role="radio"
            aria-checked={sel}
            aria-label={`Lesson ${l.number}: ${l.title}`}
            data-testid={`lesson-${l.number}`}
            disabled={soon}
            onClick={() => onPick(l.id)}
            className={`group h relative flex h-8 items-center justify-center rounded-md border text-[15px] ${sel ? 'border-brass2 bg-brassfill text-brasstext' : soon ? 'cursor-default border-dashed border-line2 bg-panel text-line2' : 'border-line2 bg-panel text-wal2 hover:bg-hover'}`}
          >
            {l.number}
            <span
              className={`pointer-events-none absolute top-full z-30 mt-1 hidden w-max max-w-[220px] rounded-md bg-wal3 px-2 py-1 text-left text-[13px] leading-snug text-panel shadow group-hover:block group-focus-visible:block ${tipPlace}`}
              data-testid="lesson-tip"
            >
              {l.title}
              {soon ? ' (coming soon)' : status}
            </span>
            {soon ? (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-wal3 px-1 text-[9px] uppercase leading-[13px] text-brass" data-testid="lesson-soon">
                Soon
              </span>
            ) : all ? (
              <span className={`absolute -right-1 -top-1.5 rounded-full px-0.5 text-[10px] ${sel ? 'bg-wal3 text-brass' : 'bg-[#cfe3b4] text-good'}`}>✓</span>
            ) : learned.includes(l.id) ? (
              <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-good" />
            ) : null}
          </button>
        );
      })}
    </div>
  </div>
);
