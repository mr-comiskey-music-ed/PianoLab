/**
 * What this browser remembers about each assignment link (his OK; no names): the day it was first opened, which
 * performances were saved for it, and whether its finished code was copied. So a reload or the next class keeps the
 * checklist's ticks, and Reps done on any day since the link was opened counts.
 * Key: `pianolab:v1:steps` = { [link id]: { o: "2026-12-01", s: ["jam"], c: 1 } }, the 20 most recent links.
 */
export const STEPS_KEY = 'pianolab:v1:steps';
const KEEP = 20;

export interface AssignMemo {
  /** The day the link was first opened here. */
  o: string;
  /** Performances saved for it ('jam' / 'sandbox'). */
  s: string[];
  /** Its code was copied once everything else was done. */
  c?: 1;
}

function readAll(): Record<string, AssignMemo & { t?: number }> {
  try {
    const d = JSON.parse(window.localStorage.getItem(STEPS_KEY) || '{}');
    return typeof d === 'object' && d ? d : {};
  } catch {
    return {};
  }
}
function writeAll(all: Record<string, AssignMemo & { t?: number }>) {
  const keep = Object.entries(all)
    .sort((a, b) => (b[1].t ?? 0) - (a[1].t ?? 0))
    .slice(0, KEEP);
  try {
    window.localStorage.setItem(STEPS_KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch {
    /* storage blocked: the ticks just won't survive a reload */
  }
}

/** The link's memo, made (dated today) the first time it is opened here. */
export function openMemo(id: string, today: string): AssignMemo {
  const all = readAll();
  const m = all[id];
  const memo: AssignMemo = m && typeof m.o === 'string' ? { o: m.o, s: Array.isArray(m.s) ? m.s.filter((x) => x === 'jam' || x === 'sandbox') : [], ...(m.c ? { c: 1 as const } : {}) } : { o: today, s: [] };
  all[id] = { ...memo, t: Date.now() };
  writeAll(all);
  return memo;
}
export function saveMemo(id: string, memo: AssignMemo) {
  const all = readAll();
  all[id] = { ...memo, t: Date.now() };
  writeAll(all);
}
