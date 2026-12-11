import React, { useEffect, useRef } from 'react';
import { KEY_COUNT, letterOf } from '../utils/music';
import { Timeline, beatMs } from '../utils/patternEngine';
import { HitResult } from '../utils/timing';
import { themeColor, withAlpha } from '../utils/colors';
import { pcName } from '../utils/chords';
import { ScreenHelp } from '../types';
import { keyBox } from './PianoRoll';

/** How many beats of music fit between the top of the waterfall and the hit line. */
const BEATS_VISIBLE = 6;

/**
 * The waterfall (SPEC section 14): blocks in the chord's scale-degree colour fall onto a brass hit line just above the
 * keys, lined up with the keys below. Each chord change is a dashed line with its name, plus a fixed Now / Next box. `screen` sets how much shows:
 * blocks (easiest), or chord names only (full-width bands). `now()` is the time in ms on the same clock as `startAt`
 * (the first downbeat). Results colour the blocks: Perfect and Good glow, Miss fades.
 */
export const Waterfall: React.FC<{
  timeline: Timeline;
  tempo: number;
  startAt: number | null;
  now: () => number;
  viewStart: number;
  screen: ScreenHelp;
  results: (HitResult | undefined)[];
}> = ({ timeline, tempo, startAt, now, viewStart, screen, results }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ timeline, tempo, startAt, now, viewStart, screen, results });
  live.current = { timeline, tempo, startAt, now, viewStart, screen, results };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const W = c.clientWidth;
      const H = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const L = live.current;
      const lineY = H - 6;
      const accent = themeColor('brass');
      // Key guides: faint lines between keys, stronger at every C.
      for (let m = L.viewStart; m < L.viewStart + KEY_COUNT; m++) {
        const k = keyBox(m, L.viewStart);
        if (!k || letterOf(m).length > 1) continue;
        g.fillStyle = letterOf(m) === 'C' ? withAlpha(accent, 0.16) : 'rgba(255,255,255,0.04)';
        g.fillRect(Math.round(k.x * W), 0, 1, lineY);
      }
      // The hit line, in the colour-way's accent.
      g.fillStyle = accent;
      g.fillRect(0, lineY, W, 3);
      const bm = beatMs(L.tempo);
      const pxPerMs = lineY / (BEATS_VISIBLE * bm);
      // Before the start, the music waits above the line (it falls in during the count-in).
      const t = L.startAt === null ? -BEATS_VISIBLE * bm * 0.5 : L.now() - L.startAt;
      const yOf = (ms: number) => lineY - (ms - t) * pxPerMs;
      // Beat lines across the Stage (all modes; they show the beat, not the answer): beat 1 (the bar line) thickest,
      // beat 3 (the half-bar) medium, beats 2 and 4 thin. The count-in beats get lines too, so the grid is steady.
      for (let beat = -4; beat <= L.timeline.beats; beat++) {
        const y = yOf(beat * bm);
        if (y < -4 || y > lineY) continue;
        const pos = ((beat % 4) + 4) % 4;
        const [h, a] = pos === 0 ? [4, 0.32] : pos === 2 ? [2, 0.2] : [1, 0.11];
        g.fillStyle = `rgba(247,241,230,${a})`;
        g.fillRect(0, Math.round(y - h / 2), W, h);
      }
      // Chord changes (blocks mode; not for scales). His report: the old filled name boxes at the left edge looked like
      // note blocks to play. Now each chord change is a dashed line in the chord's colour across the WHOLE Stage (no one
      // piano key), with its name as plain outlined text on it, and a fixed Now / Next box at the top centre.
      if (L.screen === 'blocks' && !L.timeline.scale) {
        const bars = L.timeline.bars;
        const changes = bars.filter((b, i) => i === 0 || b.symbol !== bars[i - 1].symbol);
        g.font = '600 15px "Barlow Semi Condensed", sans-serif';
        g.lineJoin = 'round';
        for (const b of changes) {
          const y = yOf(b.beat * bm);
          if (y < -30 || y > lineY + 2) continue;
          g.save();
          g.strokeStyle = withAlpha(b.color, 0.9);
          g.lineWidth = 2;
          g.setLineDash([10, 7]);
          g.beginPath();
          g.moveTo(0, Math.round(y) + 0.5);
          g.lineTo(W, Math.round(y) + 0.5);
          g.stroke();
          g.restore();
          const label = `${b.symbol}  ${b.numeral}`;
          g.strokeStyle = 'rgba(20,16,12,0.85)';
          g.lineWidth = 4;
          g.strokeText(label, 10, y - 6);
          g.fillStyle = '#f7f1e6';
          g.fillText(label, 10, y - 6);
        }
        // Now / Next: fixed (it never falls, so it can't look like something to play). "Now" is the chord sounding
        // (before the start: nothing yet); "Next" is the next different chord.
        const beatNow = t / bm;
        let ci = -1;
        changes.forEach((b, i) => {
          if (b.beat <= beatNow + 1e-6) ci = i;
        });
        const end = bars.length ? bars[bars.length - 1].beat + 4 : 0;
        const nowBar = ci >= 0 && beatNow < end ? changes[ci] : null;
        const nextBar = beatNow < end ? changes[ci + 1] : undefined;
        if (nowBar || nextBar) {
          const big = '600 22px "Barlow Semi Condensed", sans-serif';
          const small = '600 12px "Barlow Semi Condensed", sans-serif';
          const parts: { tag: string; bar: (typeof bars)[number] | null | undefined; alpha: number }[] = [
            { tag: 'NOW', bar: nowBar, alpha: 1 },
            { tag: 'NEXT', bar: nextBar, alpha: 0.7 },
          ];
          const widths = parts.map((pt) => {
            g.font = small;
            const a = g.measureText(pt.tag).width;
            g.font = big;
            const b2 = g.measureText(pt.bar ? `${pt.bar.symbol} ${pt.bar.numeral}` : '–').width;
            return a + 6 + b2;
          });
          const boxW = widths[0] + widths[1] + 44;
          const x0 = Math.round((W - boxW) / 2); // top centre (the top corners have Stop, the tempo and the shapes helper)
          g.fillStyle = 'rgba(20,16,12,0.82)';
          g.beginPath();
          g.roundRect(x0, 8, boxW, 34, 8);
          g.fill();
          let x = x0 + 12;
          parts.forEach((pt, i) => {
            g.globalAlpha = pt.alpha;
            g.font = small;
            g.fillStyle = 'rgba(247,241,230,0.75)';
            g.fillText(pt.tag, x, 30);
            x += g.measureText(pt.tag).width + 6;
            g.font = big;
            g.fillStyle = pt.bar ? '#f7f1e6' : 'rgba(247,241,230,0.5)';
            const txt = pt.bar ? `${pt.bar.symbol} ${pt.bar.numeral}` : '–';
            g.fillText(txt, x, 32);
            const tw = g.measureText(txt).width;
            // The chord's colour as an underline (dark colours like purple don't read as text on black).
            if (pt.bar) {
              g.fillStyle = pt.bar.color;
              g.fillRect(x, 35, tw, 3);
            }
            x += tw + 20;
            g.globalAlpha = 1;
            if (i === 0) {
              g.fillStyle = 'rgba(247,241,230,0.25)';
              g.fillRect(x - 11, 14, 1, 22);
            }
          });
          g.textAlign = 'left';
        }
      }
      // Chord names only: each chord is a band across the whole Stage (not over any one piano key), named in the middle,
      // and it lands on the line when it's time to play.
      if (L.screen === 'names') {
        L.timeline.hits.forEach((h, i) => {
          const bottom = yOf(h.beat * bm);
          const top = yOf((h.beat + h.dur * 0.9) * bm);
          if (bottom < 0 || top > lineY) return;
          const bar = L.timeline.bars[h.bar];
          const r = L.results[i];
          const y2 = Math.min(bottom, lineY);
          g.fillStyle = withAlpha(bar?.color ?? '#d9a441', r ? (r.status === 'miss' && !r.notesRight ? 0.25 : 0.95) : 0.85);
          g.beginPath();
          g.roundRect(8, top, W - 16, Math.max(6, y2 - top), 8);
          g.fill();
          if (r && r.status !== 'miss' && r.notesRight) {
            g.strokeStyle = r.status === 'perfect' ? '#f7f1e6' : r.status === 'good' ? 'rgba(247,241,230,0.6)' : 'rgba(247,241,230,0.3)';
            g.lineWidth = 2;
            g.stroke();
          }
          if (!bar || y2 - top < 22) return;
          // The name sits near the band's bottom edge (the part that reaches the line first), kept on screen.
          const label = `${bar.symbol}   ${bar.numeral}`;
          const size = Math.min(34, Math.max(18, (y2 - top) * 0.5));
          g.font = `600 ${size}px "Barlow Semi Condensed", sans-serif`;
          g.fillStyle = '#1e1710';
          g.textAlign = 'center';
          g.fillText(label, W / 2, Math.max(top + size, y2 - Math.max(8, Math.min(18, (y2 - top) * 0.25))));
          g.textAlign = 'left';
        });
      }
      // Blocks.
      if (L.screen === 'blocks') {
        // The whole part moves by one shift, so chords keep their shape and lines keep their octaves.
        const runShift = timelineShift(L.timeline.hits, L.viewStart);
        L.timeline.hits.forEach((h, i) => {
          const bottom = yOf(h.beat * bm);
          const top = yOf((h.beat + h.dur * 0.9) * bm);
          if (bottom < 0 || top > lineY) return;
          const color = L.timeline.bars[h.bar]?.color ?? '#d9a441';
          const r = L.results[i];
          const alpha = r ? (r.status === 'miss' && !r.notesRight ? 0.25 : 0.95) : 0.85;
          // Off the keys on screen (a low bass line before Oct −, or the view moved an octave): move the whole chord by
          // octaves so it keeps its shape (note by note, G B D in C2–C4 was drawn as D G B, a 2nd inversion: his report).
          const shift = runShift;
          for (const n of h.notes) {
            // Anything still off the keys (a chord wider than the view) is drawn on the same letter in view.
            let m = n + shift;
            while (m < L.viewStart) m += 12;
            while (m >= L.viewStart + KEY_COUNT) m -= 12;
            const k = keyBox(m, L.viewStart);
            if (!k) continue;
            g.fillStyle = withAlpha(color, alpha);
            g.beginPath();
            g.roundRect(k.x * W + 2, top, Math.max(4, k.w * W - 4), Math.max(4, Math.min(bottom, lineY) - top), 5);
            g.fill();
            if (r && r.status !== 'miss' && r.notesRight) {
              g.strokeStyle = r.status === 'perfect' ? '#f7f1e6' : r.status === 'good' ? 'rgba(247,241,230,0.6)' : 'rgba(247,241,230,0.3)';
              g.lineWidth = 2;
              g.stroke();
            }
            // The note's name near the bottom of its block (spelled for the key: B♭ in F major), so it's easy to see
            // which notes to play even when you'd voice the chord differently.
            const bh = Math.min(bottom, lineY) - top;
            if (bh >= 18) {
              const size = Math.max(11, Math.min(15, k.w * W * 0.42));
              g.font = `600 ${size}px "Barlow Semi Condensed", sans-serif`;
              g.textAlign = 'center';
              g.fillStyle = 'rgba(30,23,16,0.85)';
              g.fillText(h.name ?? pcName(n, L.timeline.key.flats), k.x * W + (k.w * W) / 2, Math.min(bottom, lineY) - 6);
              g.textAlign = 'left';
            }
          }
        });
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="waterfall" aria-label="Waterfall: the chords to play fall onto the line above the keys" />;
};

/**
 * A part moves as ONE piece when the view is an octave off (his report: chords jumping between octaves, and a root
 * above its chord, looked like inversions). Single-note parts too (his Disco octaves report: moved note by note, C2 and
 * C3 both landed on the same key, so an octave line looked like one note over and over). Notes that still don't fit
 * (a line wider than the 25 keys) are drawn on the same letter in view.
 */
export function timelineShift(hits: { notes: number[] }[], viewStart: number): number {
  return viewShift(hits.flatMap((h) => h.notes), viewStart);
}

/** Whole octaves to move a chord so as many of its notes as possible are on the keys in view (the smallest move wins). */
export function viewShift(notes: number[], viewStart: number): number {
  let best = 0;
  let bestIn = -1;
  for (const s of [0, -12, 12, -24, 24, -36, 36]) {
    const n = notes.filter((m) => m + s >= viewStart && m + s < viewStart + KEY_COUNT).length;
    if (n > bestIn) {
      best = s;
      bestIn = n;
    }
  }
  return best;
}
