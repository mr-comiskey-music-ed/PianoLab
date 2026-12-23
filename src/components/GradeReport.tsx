import React, { useState } from 'react';
import { LevelResult } from '../types';
import { Assignment } from '../utils/assignment';
import { CodePanel } from './Modals';
import { ReportSteps } from './AssignmentSteps';
import type { NextStep, StepItem } from '../utils/nextStep';

/**
 * Grade Report tab (like SynthLab and AudioPlot): students get their code here; the teacher's batch grader lives here too.
 */
export const GradeReport: React.FC<{
  results: LevelResult[];
  learned: string[];
  assignment: Assignment | null;
  onTeacher: () => void;
  onAssign: () => void;
  onChart: () => void;
  /** Bring in a student's code (moving to another computer). */
  onImport: () => void;
  /** Teacher Mode (whiteboard view). Left out on phones. */
  onTeacherMode?: () => void;
  /** The assignment's steps (what is left is listed above the code). */
  steps: StepItem[];
  onGo: (s: NextStep) => void;
  onCopied: () => void;
  /** Name on a code brought in on this computer (kept in memory only). */
  broughtIn?: string;
}> = ({ broughtIn, results, learned, assignment, onTeacher, onAssign, onChart, onImport, onTeacherMode, steps, onGo, onCopied }) => (
  <div className="mx-auto grid w-full max-w-4xl gap-4 p-4 md:grid-cols-[minmax(0,1fr)_260px]" data-testid="grade-report">
    <section className="card p-4">
      <h2 className="h text-[24px] text-wal3">Turn in your work</h2>
      <div className="mt-2">
        {assignment && steps.length > 0 && <ReportSteps steps={steps} go={onGo} />}
        <CodePanel results={results} learned={learned} assignment={assignment} onCopied={onCopied} broughtIn={broughtIn} />
      </div>
      <p className="mt-3 text-[13px] text-muted">Recorded something in the Practice Room? Turn it in with “Save performance” there.</p>
    </section>
    <TeacherTools onTeacher={onTeacher} onAssign={onAssign} onChart={onChart} onImport={onImport} onTeacherMode={onTeacherMode} />
  </div>
);

/** The teacher's tools, folded away behind one button so students aren't pointed at them (his call). Not a lock: there
 *  is no login in this app, and nothing here can see or change anyone's work. Open only for this visit. */
const TeacherTools: React.FC<{ onTeacher: () => void; onAssign: () => void; onChart: () => void; onImport: () => void; onTeacherMode?: () => void }> = ({ onTeacher, onAssign, onChart, onImport, onTeacherMode }) => {
  const [open, setOpen] = useState(false);
  return (
    <section className="card h-fit p-4">
      {!open ? (
        <button className="btn w-full" onClick={() => setOpen(true)} data-testid="teacher-tools">
          Teacher tools
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h2 className="h text-[18px] text-wal3">Teacher tools</h2>
            <button className="text-[13px] text-muted underline" onClick={() => setOpen(false)} data-testid="teacher-tools-hide">
              Hide
            </button>
          </div>
          {onTeacherMode && (
            <>
              <p className="mt-1 text-[14px] text-wal1">Teach from the front of the room: the piano moves up for the whiteboard, with big chord names under it.</p>
              <button className="btn btn-brass mt-2 w-full" onClick={onTeacherMode} data-testid="teacher-mode-on">
                Teacher Mode
              </button>
            </>
          )}
          <p className={`${onTeacherMode ? 'mt-3' : 'mt-1'} text-[14px] text-wal1`}>Paste a class’s codes to see everyone’s grades, the class top and the class average.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onTeacher} data-testid="teacher">
            Batch grade codes
          </button>
          <p className="mt-3 text-[14px] text-wal1">Make a link that opens PianoLab on just the levels you pick, with your limits.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onAssign} data-testid="make-assignment">
            Make an assignment link
          </button>
          <p className="mt-3 text-[14px] text-wal1">For Practice Room Songs: tap along with a YouTube video to find its tempo and where bar 1 starts.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onChart} data-testid="chart-song-open">
            Chart a song
          </button>
          <p className="mt-3 text-[14px] text-wal1">Student on a different computer? Bring in their last code so they keep going where they left off.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onImport} data-testid="import-open">
            Bring in a code
          </button>
        </>
      )}
    </section>
  );
};
