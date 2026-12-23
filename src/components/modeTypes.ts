import type { NextStep } from '../utils/nextStep';
import { ReactNode } from 'react';
import { AudioEngine } from '../audio/audioEngine';
import { Lesson, LevelResult } from '../types';
import { KeyDef } from '../utils/chords';
import { Assignment } from '../utils/assignment';
import { KeyMark } from './Piano';

export type Labels = 'off' | 'c' | 'all';

export interface NoteEvent {
  on: boolean;
  midi: number;
  /** 0-1 */
  vel: number;
}

/** Easiest to hardest. */
export const LABEL_ORDER: Labels[] = ['all', 'c', 'off'];

/** What App gives every mode. */
export interface ModeCtx {
  engine: AudioEngine;
  /** Hear every note the student plays (from MIDI, keyboard or touch). Returns an unsubscribe. */
  subscribe: (fn: (midi: number) => void) => () => void;
  /** Every note-on AND note-off, with velocity (0-1). For recording (Sandbox). Returns an unsubscribe. */
  subscribeNotes: (fn: (e: NoteEvent) => void) => () => void;
  viewStart: number;
  /** The keys held down right now (MIDI numbers), up to date even inside a note event. */
  getHeld: () => number[];
  /** The lesson picked in the lesson picker. Learn, Practice and Challenges all follow it. */
  lesson: Lesson;
  /** The chord strip's key (for Roman numerals). */
  keyDef: KeyDef;
  /** The student's latency from the latency check (ms), taken off timing grades. 0 if not checked. */
  latency: number;
  /** Turn the metronome off (timed levels bring their own clicks). */
  stopMetronome: () => void;
  /** A phone held sideways: the Stage is a short, wide strip, so lay things out left to right. */
  phone?: boolean;
  /** Open the latency check (offered when timing is steadily off). */
  openLatency: () => void;
  /** Two timed results in a row came out steadily early (-) or late (+) by about this many ms: ask for a latency check
   *  before the next timed level. Null otherwise. */
  latencyNudge: number | null;
  /** A timed result's steady offset (ms), or undefined if the timing wasn't steadily off. */
  noteTiming: (offset?: number) => void;
  /** "Skip for now" on the latency nudge. */
  skipLatency: () => void;
  /** The teacher's assignment, if the app was opened from one (the Jam Room reads its setup). */
  assignment?: Assignment | null;
  /** A teacher's assignment can set the slowest tempo allowed for timed levels. */
  minTempo?: number;
  results: LevelResult[];
  setResults: (fn: (prev: LevelResult[]) => LevelResult[]) => void;
  /** Learn progress for the current lesson. */
  learnDone: boolean;
  setLearnDone: (v: boolean) => void;
  learnStep: number;
  /** The furthest Learn step reached in this lesson: steps before it count as done. */
  learnMax: number;
  setLearnStep: (n: number) => void;
  goTo: (mode: 'learn' | 'challenge' | 'sandbox' | 'jam' | 'report') => void;
  /** With an assignment: the next unfinished part (`assume` = count this as done already). Null without one. */
  next: (assume?: { reps?: boolean }) => NextStep | null;
  /** Go to a next step (lesson, tab, Reps). */
  goNext: (s: NextStep) => void;
  /** Reps finished a set (the assignment's next step may have changed). */
  repsChanged: () => void;
  /** A Jam Room / Practice Room performance was saved (code, link or .mid): that assignment step is done. */
  markSaved: (m: 'jam' | 'sandbox') => void;
}

/** What a mode gives back to App: a left panel, a stage, and what to light on the piano. */
export interface ModeParts {
  left: ReactNode;
  stage: ReactNode;
  /** Which note labels the piano shows right now. */
  labels: Labels;
  /** Show the "Challenge Yourself" control. Leave out where labels aren't a choice (Learn). */
  labelControl?: { value: Labels; allowed: Labels[]; set: (l: Labels) => void; locked?: boolean; /** Heading over the buttons (default "Challenge Yourself"). */ title?: string };
  /** Shown at the bottom of the left panel, under Note Names (the Practice Room's tips). */
  leftBottom?: ReactNode;
  lit?: Set<number>;
  /** Show the live chord name in the readout bar (off in Challenges, where it would give answers away). */
  detector?: boolean;
  /** Show the chord strip above the stage (Lessons 2+; never in Challenges). */
  strip?: boolean;
  /** Keys that get a label even when labels are off (the note the app is demoing). */
  forceLabel?: Set<number>;
  /** px of empty space at the piano's left, lining the keys up with a Waterfall name column (falling chord games). */
  gutter?: number;
  marks?: Map<number, KeyMark>;
  /** Words on particular keys (Learn: Root / 3rd / 5th). */
  keyText?: Map<number, string>;
  start?: { label: string; onClick: () => void; disabled?: boolean };
  restart?: { label: string; onClick: () => void; disabled?: boolean };
  /** A pop-up the mode wants shown (e.g. Save performance). */
  overlay?: ReactNode;
  /** A sound this screen wants (a Bass lines step or level); App switches to it, and back when it's gone. */
  sound?: string;
  /** This screen's part sits an octave low (bass lines): App asks once per visit to press Oct −. */
  low?: boolean;
  /** The Piano size choice (37 / 49 keys) applies here: Songs levels. */
  wide?: boolean;
  /** Phones: where you are, for the lesson-menu button ("Step 2", "Level 3"). */
  navLabel?: string;
  /** Jam Room Melody mode: keys to mark with a brass dot (the key's notes). */
  tint?: Set<number>;
  /** Jam Room Key lock: keys greyed out, and `silence` says which notes make no sound (and don't count). */
  dim?: Set<number>;
  silence?: (midi: number) => boolean;
  /** Challenges, mid-level: 'run' = answers given (a lesson change would lose them), 'timed' = a timed level or game is
   *  playing (any lesson or tab change ends it). App asks "Leave this level?" first. */
  busy?: 'run' | 'timed';
  /** The busy thing is a game ("Leave this game?"). */
  busyGame?: boolean;
  /** "Leave this level?" is showing on the Stage (phones: App closes the level drawer so it can be seen). */
  asking?: boolean;
}
