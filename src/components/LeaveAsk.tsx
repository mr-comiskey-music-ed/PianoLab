import { useEffect } from 'react';

/**
 * "Leave this level?" over the Stage (his round after the design look-through): clicking another level, lesson or tab in
 * the middle of a Challenge used to end it without a word. Asked inside the app, never a browser pop-up. Esc = Keep going.
 * Buttons hand focus back to the piano after a click (the typing keyboard belongs to the piano).
 */
export function LeaveAsk({ game, phone, onStay, onLeave }: { game: boolean; phone?: boolean; onStay: () => void; onLeave: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onStay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStay]);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-fall/80 p-2" data-testid="leave-ask">
      <div
        role="alertdialog"
        aria-labelledby="leave-ask-title"
        aria-describedby="leave-ask-body"
        className={`pop flex flex-col items-center rounded-xl border border-line2 bg-panel text-center shadow-xl ${phone ? 'gap-1.5 px-4 py-2' : 'gap-2 px-7 py-5'}`}
      >
        <div id="leave-ask-title" className={`h leading-tight text-wal3 ${phone ? 'text-[18px]' : 'text-[24px]'}`}>
          Leave this {game ? 'game' : 'level'}?
        </div>
        <div id="leave-ask-body" className={`text-wal2 ${phone ? 'text-[13px]' : 'text-[15px]'}`}>
          {game ? 'The points from this game won’t count.' : 'Your answers so far won’t count.'}
        </div>
        <div className="mt-1 flex gap-2">
          <button
            className="btn btn-brass"
            data-testid="leave-stay"
            onClick={(e) => {
              e.currentTarget.blur();
              onStay();
            }}
          >
            Keep going
          </button>
          <button
            className="btn"
            data-testid="leave-go"
            onClick={(e) => {
              e.currentTarget.blur();
              onLeave();
            }}
          >
            Leave {game ? 'game' : 'level'}
          </button>
        </div>
      </div>
    </div>
  );
}
