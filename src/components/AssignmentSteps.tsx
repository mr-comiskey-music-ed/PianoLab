import React from 'react';
import type { NextStep, StepItem } from '../utils/nextStep';

/**
 * The assignment's steps as a checklist (his request: many students thought they were done before they were).
 * Banner: one chip per step, ✓ when done, the next one in brass; each chip opens its step.
 */
export const StepChips: React.FC<{ steps: StepItem[]; next: NextStep | null; go: (s: NextStep) => void; compact?: boolean }> = ({ steps, next, go, compact }) => {
  const doneN = steps.filter((s) => s.done).length;
  if (compact) {
    // Phones: no room for the list. "Step 2 of 5" and the next one.
    return (
      <span className="shrink-0" data-testid="assignment-steps">
        {doneN === steps.length ? '✓ All done' : `Step ${Math.min(doneN + 1, steps.length)} of ${steps.length}`}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1" data-testid="assignment-steps">
      {steps.map((s, i) => {
        const isNext = !!next && !s.done && s.mode === next.mode && s.lessonId === next.lessonId && !!s.reps === !!next.reps && !!s.songs === !!next.songs;
        return (
          <React.Fragment key={`${s.mode}-${s.lessonId ?? ''}-${i}`}>
            {i > 0 && <span className="text-[12px] text-muted">›</span>}
            <button
              onClick={() => go(s)}
              data-testid="assignment-step"
              data-done={s.done ? '1' : '0'}
              title={s.done ? `Done: ${s.label}` : `Go to ${s.label}`}
              className={`flex items-center gap-1.5 rounded-md border py-[2px] pl-1.5 pr-2 text-[13px] font-semibold leading-tight ${
                s.done ? 'border-[#8fb46f] bg-[#dcebcc] text-[#3b5a22]' : isNext ? 'border-brass2 bg-brassfill text-brasstext' : 'border-line2 bg-panel text-wal2'
              }`}
            >
              {/* A real checkbox look: empty, or ticked in green once the step is done. */}
              <span
                aria-hidden
                className={`grid h-[14px] w-[14px] shrink-0 place-items-center rounded-[3px] border text-[11px] leading-none ${
                  s.done ? 'border-[#4f7a2c] bg-[#4f7a2c] text-white' : isNext ? 'border-wal3 bg-panel' : 'border-muted bg-white'
                }`}
              >
                {s.done ? '✓' : ''}
              </span>
              {s.short}
            </button>
          </React.Fragment>
        );
      })}
    </span>
  );
};

/**
 * Grade Report: what is left before the code is complete, with a button to each step. When everything is done, a clear
 * "copy your code and turn it in" message instead.
 */
export const ReportSteps: React.FC<{ steps: StepItem[]; go: (s: NextStep) => void }> = ({ steps, go }) => {
  const left = steps.slice(0, -1).filter((s) => !s.done);
  const perf = steps.some((s) => s.mode === 'jam' || (s.mode === 'sandbox' && !s.reps && !s.songs));
  if (!left.length)
    return (
      <div className="mb-3 rounded-lg border border-[#9cbf7e] bg-[#eef5e6] p-3 text-[15px] text-wal3" data-testid="report-steps-done">
        <div className="h text-[17px] text-good">✓ Every step of this assignment is done.</div>
        Type your name, copy your code, and paste it into Google Classroom to turn it in.
        {perf && <div className="mt-1 text-[13px] text-wal1">Turn in the performance code you saved too.</div>}
      </div>
    );
  return (
    <div className="mb-3 rounded-lg border-2 border-brass2 bg-tint p-3 text-[15px] text-wal3" data-testid="report-steps-left">
      <div className="h text-[18px]">Not finished yet!</div>
      <p className="text-[14px] text-wal1">Your code only has what you have finished. Do these first, then come back here for your code:</p>
      <div className="mt-2 flex flex-col gap-1.5">
        {left.map((s, i) => (
          <button key={i} className="btn btn-brass flex items-center justify-between px-3 py-1.5 text-left text-[15px]" onClick={() => go(s)} data-testid="report-step">
            <span>{s.label[0].toUpperCase() + s.label.slice(1)}</span>
            <span>Go ›</span>
          </button>
        ))}
      </div>
    </div>
  );
};
