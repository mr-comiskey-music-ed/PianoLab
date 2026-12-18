import { Level, LevelResult } from '../types';

/** A completed attempt never records below this, because raw percentages are brutal at first. */
export const GRADE_FLOOR = 50;
export const DEFAULT_PASS = 80;

/** The grade the student sees. Only for a completed attempt. */
export const floored = (raw: number) => Math.max(GRADE_FLOOR, Math.round(raw));

/** Pass/fail always uses the RAW score. The floor never changes whether a level is passed. */
export const passed = (raw: number, level: Pick<Level, 'pass'>) => Math.round(raw) >= (level.pass ?? DEFAULT_PASS);

/** Best result for each level (highest raw wins). */
export function bestByLevel(results: LevelResult[]): Record<string, LevelResult> {
  const out: Record<string, LevelResult> = {};
  for (const r of results) if (!out[r.levelId] || better(r, out[r.levelId])) out[r.levelId] = r;
  return out;
}

/** True when `a` beats `b`: a higher raw, or (games, where raw is always 100) a higher score. */
export const better = (a: LevelResult, b: LevelResult) => a.raw > b.raw || (a.raw === b.raw && (a.score ?? 0) > (b.score ?? 0));

/** A level is done: games when the score reaches the target (any finished game when there is no target); the rest by
 *  the pass mark. */
export const resultPassed = (r: LevelResult, level: Pick<Level, 'pass' | 'type' | 'target'>) =>
  level.type === 'game' ? (r.score ?? 0) >= (level.target ?? 0) : passed(r.raw, level);

/** Points with thousands commas: 12,450. */
export const points = (n: number) => Math.round(n).toLocaleString('en-US');

/** Credit for one prompt: right first try = 1, right on the second try = half, after that = 0. */
export const credit = (misses: number) => (misses === 0 ? 1 : misses === 1 ? 0.5 : 0);

/** Accuracy percent from the credit earned over the number of prompts. */
export function accuracy(points: number, total: number): number {
  return total > 0 ? (points / total) * 100 : 0;
}
