import { useEffect, useRef } from 'react';
import { NoteEvent } from './modeTypes';

/** How long the held keys must stay the same before a chord is judged (lets a rolled chord on a MIDI keyboard land). */
const SETTLE_MS = 90;

/**
 * Watches the keys held down and calls `judge` once per chord attempt: when 3 or more keys have been held steady for a
 * moment. After a judgement it waits until every key is let go before judging again, so one chord = one answer.
 * Returns a note-event handler to pass to ctx.subscribeNotes, plus a reset.
 */
/**
 * What a judge can answer: nothing (judged: wait for every key to be let go), `false` (not an answer: keep watching
 * these keys), or `{ after }` (not sure yet: if the very same keys are still held after `after` ms, ask again with
 * `long` = true). Smooth Mover uses the last two so a passing wrong note or a 4th key doesn't count (his call).
 */
export type JudgeReply = void | false | { after: number };

export function chordWatcher(getHeld: () => number[], judge: (held: number[], long: boolean) => JudgeReply, minNotes: () => number = () => 3) {
  let timer: number | undefined;
  let armed = true;
  /** The most keys held together since the last answer: a quick tap (let go before the keys settled) is judged on it. */
  let peak: number[] = [];
  const fire = (long: boolean, same?: string) => {
    const now = [...getHeld()].sort((a, b) => a - b);
    if (!armed || now.length < minNotes()) return;
    if (same !== undefined && now.join() !== same) return;
    const reply = judge(now, long);
    if (reply === false) return;
    if (reply && typeof reply === 'object') {
      timer = window.setTimeout(() => fire(true, now.join()), reply.after);
      return;
    }
    armed = false;
    peak = [];
  };
  const handle = (e: NoteEvent) => {
    window.clearTimeout(timer);
    const held = getHeld();
    if (e.on && held.length >= peak.length) peak = [...held].sort((a, b) => a - b);
    // A quick tap (his report: fast chords didn't count): the keys went down together and came up before they had
    // settled. Judge the chord they made. (A judge that wants a long hold, Smooth Mover's wrong chords, won't count it.)
    if (!e.on && armed && held.length < minNotes() && peak.length >= minNotes()) {
      const tapped = peak;
      peak = [];
      const reply = judge(tapped, false);
      if (reply === undefined) armed = false;
    }
    if (held.length === 0) {
      armed = true;
      peak = [];
      return;
    }
    if (!armed) return;
    // Letting go of one key can leave a chord to judge too (4 keys down, then 3), while nothing has been judged yet.
    if (!e.on && held.length < minNotes()) return;
    timer = window.setTimeout(() => fire(false), SETTLE_MS);
  };
  return {
    handle,
    reset: () => {
      window.clearTimeout(timer);
      armed = getHeld().length === 0;
      peak = [];
    },
    dispose: () => window.clearTimeout(timer),
  };
}

/**
 * Listen for chords for as long as the screen is open. The listener is created ONCE (not on every render) and always
 * calls the latest `judge`, so one chord can never be judged twice. (When it was re-created on every render, a real MIDI
 * keyboard's separate note messages could leave an old listener's timer running, and the same chord was judged again
 * against the next question.)
 */
export function useChordWatcher(
  getHeld: () => number[],
  subscribeNotes: (fn: (e: NoteEvent) => void) => () => void,
  judge: (held: number[], long: boolean) => JudgeReply,
  /** How many keys make an answer (3 for chords; 2 for intervals). Read fresh each time. */
  minNotes: () => number = () => 3,
) {
  const latest = useRef(judge);
  latest.current = judge;
  const min = useRef(minNotes);
  min.current = minNotes;
  useEffect(() => {
    const w = chordWatcher(getHeld, (held, long) => latest.current(held, long), () => min.current());
    const off = subscribeNotes(w.handle);
    return () => {
      off();
      w.dispose();
    };
  }, [getHeld, subscribeNotes]);
}

/** Listen for single notes for as long as the screen is open, always calling the latest handler. */
export function useNoteListener(subscribe: (fn: (midi: number) => void) => () => void, fn: (midi: number) => void) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => subscribe((m) => latest.current(m)), [subscribe]);
}
