import React, { useState } from 'react';
import { LevelResult, Submission } from '../types';
import { decodeSubmission } from '../utils/codec';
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
  /** Load a code's progress into this browser; returns how many levels and Learn lessons it added or raised. */
  onLoad: (s: Submission) => { levels: number; lessons: number };
  /** The assignment's steps (what is left is listed above the code). */
  steps: StepItem[];
  onGo: (s: NextStep) => void;
  onCopied: () => void;
}> = ({ results, learned, assignment, onTeacher, onAssign, onChart, onLoad, steps, onGo, onCopied }) => (
  <div className="mx-auto grid w-full max-w-4xl gap-4 p-4 md:grid-cols-[minmax(0,1fr)_260px]" data-testid="grade-report">
    <section className="card p-4">
      <h2 className="h text-[24px] text-wal3">My grade report</h2>
      <div className="mt-2">
        {assignment && steps.length > 0 && <ReportSteps steps={steps} go={onGo} />}
        <CodePanel results={results} learned={learned} assignment={assignment} onCopied={onCopied} />
      </div>
      <p className="mt-3 text-[13px] text-muted">Recorded something in Sandbox? Turn it in with “Save performance” there.</p>
    </section>
    <TeacherTools onTeacher={onTeacher} onAssign={onAssign} onChart={onChart} onLoad={onLoad} />
  </div>
);

/**
 * Load a code (his request): a code's level scores and finished Learn lessons go into this browser's progress. Each level
 * keeps the better of the two scores; nothing is taken away. The name inside the code is shown, never saved.
 */
const LoadCode: React.FC<{ onLoad: (s: Submission) => { levels: number; lessons: number } }> = ({ onLoad }) => {
  const [text, setText] = useState('');
  const [found, setFound] = useState<Submission | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const read = async () => {
    setMsg(null);
    const s = await decodeSubmission(text.trim());
    if (!s) return setMsg('That doesn’t look like a PianoLab code. Copy the whole code and try again.');
    if (!s.results.length && !(s.learned ?? []).length) return setMsg('That code has no level scores or Learn progress in it.');
    setFound(s);
  };
  if (found)
    return (
      <div className="mt-2 rounded-lg border border-line2 bg-panel p-2 text-[14px] text-wal1" data-testid="load-code-confirm">
        <div>
          {found.name ? `${found.name}’s code: ` : 'This code: '}
          {found.results.length} level{found.results.length === 1 ? '' : 's'}, {(found.learned ?? []).length} Learn lesson{(found.learned ?? []).length === 1 ? '' : 's'}.
        </div>
        <div className="mt-1 text-[13px] text-muted">Each level keeps its better score. Nothing is taken away.</div>
        <div className="mt-2 flex gap-2">
          <button
            className="btn btn-brass flex-1"
            data-testid="load-code-yes"
            onClick={() => {
              const r = onLoad(found);
              setFound(null);
              setText('');
              setMsg(`✓ Loaded: ${r.levels} level${r.levels === 1 ? '' : 's'} and ${r.lessons} Learn lesson${r.lessons === 1 ? '' : 's'} added or raised.`);
            }}
          >
            Load it
          </button>
          <button className="btn flex-1" onClick={() => setFound(null)}>
            Cancel
          </button>
        </div>
      </div>
    );
  return (
    <>
      <textarea
        className="mt-2 h-16 w-full resize-none rounded-lg border border-line2 bg-panel p-2 text-[13px]"
        placeholder="Paste a code here"
        value={text}
        onChange={(e) => setText(e.target.value)}
        data-testid="load-code-text"
      />
      <button className="btn btn-dark mt-1 w-full" disabled={!text.trim()} onClick={() => void read()} data-testid="load-code">
        Load a code
      </button>
      {msg && (
        <p className="mt-1 text-[13px] text-wal1" data-testid="load-code-msg">
          {msg}
        </p>
      )}
    </>
  );
};

/** The teacher's tools, folded away behind one button so students aren't pointed at them (his call). Not a lock: there
 *  is no login in this app, and nothing here can see or change anyone's work. Open only for this visit. */
const TeacherTools: React.FC<{ onTeacher: () => void; onAssign: () => void; onChart: () => void; onLoad: (s: Submission) => { levels: number; lessons: number } }> = ({ onTeacher, onAssign, onChart, onLoad }) => {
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
          <p className="mt-1 text-[14px] text-wal1">Paste a class’s codes to see everyone’s grades, the class top and the class average.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onTeacher} data-testid="teacher">
            Batch grade codes
          </button>
          <p className="mt-3 text-[14px] text-wal1">Make a link that opens PianoLab on just the levels you pick, with your limits.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onAssign} data-testid="make-assignment">
            Make an assignment link
          </button>
          <p className="mt-3 text-[14px] text-wal1">Songs lesson: tap along with a YouTube video to find its tempo and where bar 1 starts.</p>
          <button className="btn btn-dark mt-2 w-full" onClick={onChart} data-testid="chart-song-open">
            Chart a song
          </button>
          <p className="mt-3 text-[14px] text-wal1">Load a code’s scores and Learn progress into this browser (to pick up on another computer, or to test).</p>
          <LoadCode onLoad={onLoad} />
        </>
      )}
    </section>
  );
};
