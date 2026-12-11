import * as Tone from 'tone';

/**
 * Smooth sound (his request: on old Chromebooks the sound crackled, then stopped). Imported first in main.tsx, before
 * anything makes a sound, because the browser's sound engine can only be set up this way at the start.
 *  - Off (normal): the browser works in small chunks of sound, for the quickest response to a key press.
 *  - On: bigger chunks ("balanced"). Each key sounds a few hundredths of a second later, but a slow computer can keep up,
 *    so it doesn't crackle. The latency check takes the extra delay off timing grades. Saved as
 *    `pianolab:v1:smooth` = "1" (his OK; not student data).
 * Also, always: if the browser stops the sound (it can after crackling, or when the Chromebook sleeps), it is started
 * again.
 */
export const SMOOTH_KEY = 'pianolab:v1:smooth';

export function smoothOn(): boolean {
  try {
    return window.localStorage.getItem(SMOOTH_KEY) === '1';
  } catch {
    return false;
  }
}

/** Turn Smooth sound on or off. The page reloads, since the sound engine can only be set up when the page opens. */
export function setSmooth(on: boolean) {
  try {
    if (on) window.localStorage.setItem(SMOOTH_KEY, '1');
    else window.localStorage.removeItem(SMOOTH_KEY);
  } catch {
    /* storage blocked: nothing to change */
  }
  window.location.reload();
}

if (smoothOn()) Tone.setContext(new Tone.Context({ latencyHint: 'balanced' }));

// The sound watchdog: if the sound engine is stopped ("suspended" or "interrupted"), start it again once the student has
// clicked or played (browsers only allow it then). Checked every second, and on every click or key press.
const wake = () => {
  const raw = Tone.getContext().rawContext as unknown as { state: string; resume?: () => Promise<void> };
  const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
  if (active && raw.state !== 'running' && raw.state !== 'closed') void raw.resume?.().catch(() => {});
};
if (typeof window !== 'undefined') {
  window.setInterval(wake, 1000);
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
}
