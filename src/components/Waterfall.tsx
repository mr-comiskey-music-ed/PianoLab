import { drawScale } from '../utils/screen';
import React, { useEffect, useRef } from 'react';
import { keyCount, letterOf } from '../utils/music';
import { Timeline, beatMs } from '../utils/patternEngine';
import { HitResult } from '../utils/timing';
import { themeColor, withAlpha } from '../utils/colors';
import { pcName } from '../utils/chords';
import { ScreenHelp } from '../types';
import { keyBox } from './PianoRoll';

/** Width (px) of the chord-name column left of the keys (the piano below leaves the same gap). */
export const CHORD_GUTTER = 56;
/** The name column for a timeline whose chord changes are named on dashed lines (his call: everywhere those lines show,
 *  the names sit in their own column instead of over the lowest keys). 0 for scales, unlabelled parts and no chords. */
export const nameColumn = (tl: Timeline | null | undefined) =>
  tl && !tl.scale && !tl.noLabels && tl.bars.some((b) => !!b.symbol) ? CHORD_GUTTER : 0;

/** How many beats of music fit between the top of the waterfall and the hit line. */
const BEATS_VISIBLE = 6;

/**
 * The waterfall (SPEC section 14): blocks in the chord's scale-degree colour fall onto a brass hit line just above the
 * keys, lined up with the keys below. Each chord change is a dashed line with its name. `screen` sets how much shows:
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
  /** A column (px) at the left for the chord names, not over any key (the piano below leaves the same gap). */
  gutter?: number;
}> = ({ timeline, tempo, startAt, now, viewStart, screen, results, gutter = 0 }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ timeline, tempo, startAt, now, viewStart, screen, results, gutter });
  live.current = { timeline, tempo, startAt, now, viewStart, screen, results, gutter };

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let raf = 0;
    // Pixels drawn per screen pixel: by the screen and how strong the computer is (old Chromebooks: 1).
    const scale = drawScale();
    // The accent colour, read from the page once a second rather than every frame (reading it every frame costs time).
    let accent = themeColor('brass');
    let frames = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = scale;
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
      // The keys' part of the width (right of the name column, if any): key x = G + k.x * KW.
      const G = L.gutter;
      const KW = W - G;
      if (G) {
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(0, 0, G, lineY);
      }
      if (++frames % 60 === 0) accent = themeColor('brass');
      // Key guides: faint lines between keys, stronger at every C.
      for (let m = L.viewStart; m < L.viewStart + keyCount(); m++) {
        const k = keyBox(m, L.viewStart);
        if (!k || letterOf(m).length > 1) continue;
        g.fillStyle = letterOf(m) === 'C' ? withAlpha(accent, 0.16) : 'rgba(255,255,255,0.04)';
        g.fillRect(Math.round(G + k.x * KW), 0, 1, lineY);
      }
      // The hit line, in the colour-way's accent.
      g.fillStyle = accent;
      g.fillRect(0, lineY, W, 3);
      const bm = beatMs(L.tempo);
      const meter = L.timeline.meter ?? 4;
      // 6/8 counts 8th notes (quick beats): show more of them, so the notes fall at a comfortable speed.
      const visible = meter === 6 ? BEATS_VISIBLE * 1.5 : BEATS_VISIBLE;
      const pxPerMs = lineY / (visible * bm);
      // Before the start, the music waits above the line (it falls in during the count-in).
      const t = L.startAt === null ? -visible * bm * 0.5 : L.now() - L.startAt;
      const yOf = (ms: number) => lineY - (ms - t) * pxPerMs;
      // Beat lines across the Stage (all modes; they show the beat, not the answer): beat 1 (the bar line) thickest,
      // beat 3 (the half-bar) medium, beats 2 and 4 thin. The count-in beats get lines too, so the grid is steady.
      // Songs in 3 or 6: the bar line every 3 or 6 beats (6/8: the half-bar line on 4).
      for (let beat = -meter; beat <= L.timeline.beats; beat++) {
        const y = yOf(beat * bm);
        if (y < -4 || y > lineY) continue;
        const pos = ((beat % meter) + meter) % meter;
        const [h, a] = pos === 0 ? [4, 0.32] : meter % 2 === 0 && pos === meter / 2 ? [2, 0.2] : [1, 0.11];
        g.fillStyle = `rgba(247,241,230,${a})`;
        g.fillRect(0, Math.round(y - h / 2), W, h);
      }
      // Chord changes (blocks mode; not for scales). His report: the old filled name boxes at the left edge looked like
      // note blocks to play. Now each chord change is a dashed line in the chord's colour across the WHOLE Stage (no one
      // piano key), with its name as plain outlined text on it. (A fixed Now / Next box was tried and dropped: the scroll shows it.)
      if (L.screen === 'blocks' && !L.timeline.scale && !L.timeline.noLabels) {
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
          const label = b.numeral ? `${b.symbol}  ${b.numeral}` : b.symbol;
          // In the name column when there is one (shrunk to fit it), else at the left edge.
          if (G) g.font = `600 ${Math.min(15, Math.max(10, Math.floor((15 * (G - 6)) / Math.max(1, g.measureText(label).width))))}px "Barlow Semi Condensed", sans-serif`;
          const lx = G ? 3 : 10;
          g.strokeStyle = 'rgba(20,16,12,0.85)';
          g.lineWidth = 4;
          g.strokeText(label, lx, y - 6);
          g.fillStyle = '#f7f1e6';
          g.fillText(label, lx, y - 6);
          g.font = '600 15px "Barlow Semi Condensed", sans-serif';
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
          h.notes.forEach((n, j) => {
            // Anything still off the keys (a chord wider than the view) is drawn on the same letter in view.
            let m = n + shift;
            while (m < L.viewStart) m += 12;
            while (m >= L.viewStart + keyCount()) m -= 12;
            const k = keyBox(m, L.viewStart);
            if (!k) return;
            g.fillStyle = withAlpha(color, alpha);
            g.beginPath();
            g.roundRect(G + k.x * KW + 2, top, Math.max(4, k.w * KW - 4), Math.max(4, Math.min(bottom, lineY) - top), 5);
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
              const size = Math.max(11, Math.min(15, k.w * KW * 0.42));
              g.font = `600 ${size}px "Barlow Semi Condensed", sans-serif`;
              g.textAlign = 'center';
              g.fillStyle = 'rgba(30,23,16,0.85)';
              g.fillText(h.names?.[j] ?? h.name ?? pcName(n, L.timeline.key.flats), G + k.x * KW + (k.w * KW) / 2, Math.min(bottom, lineY) - 6);
              // A word on the block (Root / 3rd / 5th), just above the note's name.
              const tag = h.tags?.[j];
              if (tag && bh >= 40) {
                g.font = `700 ${size}px "Barlow Semi Condensed", sans-serif`;
                g.fillStyle = '#1e1710';
                g.fillText(tag, G + k.x * KW + (k.w * KW) / 2, Math.min(bottom, lineY) - 10 - size);
              }
              g.textAlign = 'left';
            }
          });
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
    const n = notes.filter((m) => m + s >= viewStart && m + s < viewStart + keyCount()).length;
    if (n > bestIn) {
      best = s;
      bestIn = n;
    }
  }
  return best;
}
