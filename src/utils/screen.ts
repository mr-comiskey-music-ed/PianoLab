import { useEffect, useState } from 'react';

/**
 * Which layout to use (mobile is a nice-to-have; Chromebooks always get the full layout):
 *  - 'phone': a phone held sideways (short screen). Compact top bar, side panels become pull-out drawers, short Stage,
 *    big piano.
 *  - 'upright': a phone held upright. 25 keys don't fit, so it asks to turn the phone (the Grade Report still works).
 *  - 'full': Chromebooks, laptops, tablets.
 */
export type ScreenKind = 'full' | 'phone' | 'upright';

export function screenKind(w = window.innerWidth, h = window.innerHeight): ScreenKind {
  if (h > w && w < 700) return 'upright';
  if (h <= 500 && w > h) return 'phone';
  return 'full';
}

export function useScreenKind(): ScreenKind {
  const [kind, setKind] = useState<ScreenKind>(() => screenKind());
  useEffect(() => {
    const on = () => setKind(screenKind());
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return kind;
}

/**
 * A slower computer (an old Chromebook: 4 or fewer processor cores, or 4 GB of memory or less), or Smooth sound turned
 * on. Used to draw the falling notes with less work.
 */
export function lowPower(): boolean {
  try {
    if (window.localStorage.getItem('pianolab:v1:smooth') === '1') return true; // Smooth sound (audio/smooth.ts)
  } catch {
    /* storage blocked: go by the hardware */
  }
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 4;
}

/**
 * How many canvas pixels to draw per screen pixel. A sharp (Retina) screen on a strong computer gets up to 2, so it stays
 * crisp; a slower computer draws 1 to 1 (up to 4 times fewer pixels each frame). Never more than the screen has.
 */
export function drawScale(): number {
  const dpr = window.devicePixelRatio || 1;
  return lowPower() ? Math.min(dpr, 1) : Math.min(dpr, 2);
}
