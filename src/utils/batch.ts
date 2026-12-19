import { Lesson, Level, Submission } from '../types';
import { decodeSubmission } from './codec';
import { bestByLevel, floored, passed } from './grading';
import lessons from '../data/lessons.json';

export const ALL_LESSONS: Lesson[] = lessons.lessons as unknown as Lesson[];
/** Songs (Practice Room): the chords level of each song, and its piano part (`<id>-piano`, unlisted) where there is one. */
export const ALL_SONGS: Level[] = (lessons as unknown as { songs: Level[] }).songs;
export const ALL_LEVELS: Level[] = [...ALL_LESSONS.flatMap((l) => l.levels), ...ALL_SONGS];
export const levelInfo = (id: string) => ALL_LEVELS.find((l) => l.id === id);

/** An attempt where every raw score is under this is treated as "obviously not a real try" and left out of the class average. */
export const FAILED_ATTEMPT_RAW = 25;

export interface LevelLine {
  levelId: string;
  title: string;
  raw: number;
  grade: number;
  passed: boolean;
  labels: string;
  /** Played with the chord shape helper showing. */
  shapes?: boolean;
  /** A MIDI song played slowed down (percent). */
  speed?: number;
  /** A song's piano part: the hand(s) played. */
  hand?: string;
  /** A game (Note Rush / Chord Rush): the best score. Games are left out of the % averages. */
  score?: number;
  game?: boolean;
  /** Which kind of game (the falling games' emoji tiers are scaled up). */
  kind?: Level['game'];
}

export interface BatchEntry {
  id: number;
  /** The name inside the code; if there is none (older codes), whatever was pasted next to it. Never stored. */
  label: string;
  submission: Submission;
  levels: LevelLine[];
  /** Average of the floored grades for the levels this student did. */
  headline: number | null;
  /** True when this attempt counts toward the class average. */
  counts: boolean;
}

export interface BatchResult {
  entries: BatchEntry[];
  unreadable: string[];
  duplicatesRemoved: number;
  top: number | null;
  average: number | null;
}

// New codes look like v1.<compressed>.<checksum>.
const LOOKS_LIKE_CODE = /^v\d+\.[A-Za-z0-9_-]{8,}\.[a-z0-9]{1,8}$/;
const LONG_TOKEN = 30;

export function summarize(sub: Submission): { levels: LevelLine[]; headline: number | null; counts: boolean } {
  const best = bestByLevel(sub.results);
  const levels: LevelLine[] = Object.values(best).map((r) => {
    const info = levelInfo(r.levelId);
    return {
      levelId: r.levelId,
      title: info?.title ?? r.levelId,
      raw: Math.round(r.raw),
      grade: floored(r.raw),
      passed: info ? passed(r.raw, info) : false,
      labels: r.labels,
      ...(r.shapes ? { shapes: true } : {}),
      ...(r.speed ? { speed: r.speed } : {}),
      ...(r.hand ? { hand: r.hand } : {}),
      ...(info?.type === 'game' ? { game: true, kind: info.game, score: r.score ?? 0 } : {}),
    };
  });
  // Games are scored in points, not percent: they stay out of the headline average (they have their own leaderboard).
  const graded = levels.filter((l) => !l.game);
  const headline = graded.length ? Math.round(graded.reduce((a, l) => a + l.grade, 0) / graded.length) : null;
  const counts = graded.some((l) => l.raw >= FAILED_ATTEMPT_RAW);
  return { levels, headline, counts };
}

/**
 * Pull every code out of pasted text (a column from Classroom or a spreadsheet, one per line, comma-separated,
 * mixed with names...), then decode each one. Same approach as SynthLab's batch grader.
 */
export async function parseBatch(text: string): Promise<BatchResult> {
  const seen = new Set<string>();
  const jobs: { token: string; label: string }[] = [];
  let duplicatesRemoved = 0;

  for (const line of text.split(/\r?\n/)) {
    const tokens = line.split(/[\s,;"'|]+/).filter(Boolean);
    const candidates = tokens.filter((t) => LOOKS_LIKE_CODE.test(t) || t.length >= LONG_TOKEN);
    const label = tokens.filter((t) => !candidates.includes(t)).join(' ').slice(0, 40);
    for (const token of candidates) {
      if (seen.has(token)) {
        duplicatesRemoved++;
        continue;
      }
      seen.add(token);
      jobs.push({ token, label });
    }
  }

  const decoded = await Promise.all(jobs.map((j) => decodeSubmission(j.token)));
  const entries: BatchEntry[] = [];
  const unreadable: string[] = [];
  decoded.forEach((sub, i) => {
    if (!sub) {
      unreadable.push(jobs[i].label || `${jobs[i].token.slice(0, 14)}...`);
      return;
    }
    entries.push({ id: entries.length + 1, label: sub.name || jobs[i].label, submission: sub, ...summarize(sub) });
  });

  const counted = entries.filter((e) => e.counts && e.headline !== null).map((e) => e.headline as number);
  const all = entries.filter((e) => e.headline !== null).map((e) => e.headline as number);
  return {
    entries,
    unreadable,
    duplicatesRemoved,
    top: all.length ? Math.max(...all) : null,
    average: counted.length ? Math.round(counted.reduce((a, b) => a + b, 0) / counted.length) : null,
  };
}

export interface Leaderboard {
  levelId: string;
  title: string;
  lesson: number;
  game?: Level['game'];
  rows: { rank: number; name: string; score: number }[];
}

/**
 * Class leaderboards for the games (his request), one per game, highest score first. A student who pasted more than
 * one code is listed once, with their best (matched by the name in the code). Equal scores share a rank.
 */
export function leaderboards(entries: BatchEntry[]): Leaderboard[] {
  const out: Leaderboard[] = [];
  for (const les of ALL_LESSONS)
    for (const lv of les.levels) {
      if (lv.type !== 'game') continue;
      const best = new Map<string, { name: string; score: number }>();
      for (const e of entries) {
        const line = e.levels.find((l) => l.levelId === lv.id);
        if (!line || line.score === undefined) continue;
        const name = e.label.trim() || `Student ${e.id}`;
        const key = e.label.trim() ? name.toLowerCase() : `#${e.id}`;
        const old = best.get(key);
        if (!old || line.score > old.score) best.set(key, { name, score: line.score });
      }
      if (!best.size) continue;
      const sorted = [...best.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
      const rows = sorted.map((r) => ({ ...r, rank: sorted.findIndex((x) => x.score === r.score) + 1 }));
      out.push({ levelId: lv.id, title: lv.title, lesson: les.number, game: lv.game, rows });
    }
  return out;
}
