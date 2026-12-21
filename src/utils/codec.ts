import { LevelResult, Submission } from '../types';
import { logFromCode, logToCode } from './reps';

/**
 * PianoLab codes: the only way student work leaves the app (the student pastes it into Google Classroom).
 *
 * Compression is the same method AudioPlot and SynthLab use: pack the work into short keys, deflate it with the
 * browser's built-in CompressionStream, then URL-safe base64. A short checksum catches typos and edits.
 *
 *   Submission code:  v1.<compressed>.<checksum>
 *
 * The leading "v1" is the FORMAT VERSION. Rules so old codes keep grading:
 *   - Never change what an existing key means. Add new keys instead, and bump the version only when unavoidable.
 *   - decodeSubmission() must keep a branch for every version ever shipped.
 *   - Level ids (in lessons.json) are saved in codes. Never rename or remove one.
 * The student's name (key `n`) lives ONLY inside the code, like SynthLab. The app never stores it in the browser.
 * Codes made before the name was added have no `n`; they still decode.
 * Key `p` (added later, still v1) carries a Sandbox performance; older codes simply don't have it.
 * Key `L` (Phase 2, still v1) lists the lessons whose Learn is finished; `l` still means Lesson 1's Learn.
 * Results can have a sixth number: a game's score (Note Rush / Chord Rush, still v1; older apps ignore it).
 * Key `r` (still v1) carries the Reps practice log: [[day number, drill key, sets, clean, loops, secs, tempo, best], ...].
 */
export const FORMAT_VERSION = 1;
export const DEFAULT_ASSIGNMENT = 'open';

const LABEL_CODES = { off: 0, c: 1, all: 2 } as const;
const HAND_CODES = ['right', 'left', 'both'] as const;
const LABEL_NAMES = ['off', 'c', 'all'] as const;

// ---------- Compression (same as SynthLab/AudioPlot) ----------
export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

export async function compress(text: string): Promise<string> {
  return toBase64Url(await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw')));
}

export async function decompress(code: string): Promise<string | null> {
  try {
    return new TextDecoder().decode(await pipe(fromBase64Url(code), new DecompressionStream('deflate-raw')));
  } catch {
    return null;
  }
}

/** Short checksum so a mistyped, cut-off or hand-edited code is caught. */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  const str = text + 'PIANOLAB_V1_CODE_SALT_2026';
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Pull `name=` out of a pasted link; otherwise return the text as-is. */
export function extractParam(text: string, name: string): string {
  const t = text.trim();
  const match = t.match(new RegExp(`[?&]${name}=([^&#\\s]+)`));
  return match ? match[1] : t;
}

// ---------- Submission codes ----------
export async function encodeSubmission(sub: Submission): Promise<string> {
  const k: Record<string, number[]> = {};
  // [raw, note labels] and, if the chord shape helper was showing, a third number 1 (older apps ignore it).
  for (const r of sub.results)
    // A third number 1 = played with the chord shapes showing; a fourth = the speed (%) of a slowed-down MIDI song.
    // A fifth = the hand(s) on a song's piano part (1 right, 2 left, 3 both).
    k[r.levelId] = r.score !== undefined
      ? [Math.round(r.raw), LABEL_CODES[r.labels], r.shapes ? 1 : 0, r.speed ?? 0, r.hand ? HAND_CODES.indexOf(r.hand) + 1 : 0, Math.round(r.score)]
      : r.hand
      ? [Math.round(r.raw), LABEL_CODES[r.labels], r.shapes ? 1 : 0, r.speed ?? 0, HAND_CODES.indexOf(r.hand) + 1]
      : r.speed
        ? [Math.round(r.raw), LABEL_CODES[r.labels], r.shapes ? 1 : 0, r.speed]
        : r.shapes
          ? [Math.round(r.raw), LABEL_CODES[r.labels], 1]
          : [Math.round(r.raw), LABEL_CODES[r.labels]];
  const packed: Record<string, unknown> = {
    t: Math.floor(sub.timestamp / 1000),
    k,
  };
  if (sub.name?.trim()) packed.n = sub.name.trim().slice(0, 60);
  if (sub.assignment && sub.assignment !== DEFAULT_ASSIGNMENT) packed.a = sub.assignment;
  if (sub.learnDone) packed.l = 1;
  if (sub.learned?.length) packed.L = sub.learned.slice(0, 40); // lesson ids whose Learn is finished (Phase 2)
  if (sub.take) packed.m = sub.take; // reserved for Play Along takes (later phase)
  if (sub.perf?.length) packed.p = sub.perf; // a Sandbox performance (packPerf)
  if (sub.jam?.length) packed.j = sub.jam; // its Jam Room backing (BackingSeg list)
  if (sub.reps && Object.keys(sub.reps).length) packed.r = logToCode(sub.reps); // the Reps practice log
  if (sub.broughtInFrom?.trim()) packed.o = sub.broughtInFrom.trim().slice(0, 60); // brought in from another name's code
  const json = JSON.stringify(packed);
  return `v${FORMAT_VERSION}.${await compress(json)}.${checksum(json)}`;
}

/** Returns the student's work, or null if the code is incomplete, mistyped or edited. */
export async function decodeSubmission(code: string): Promise<Submission | null> {
  const r = await decodeSubmissionForGrading(code);
  return r && !r.edited ? r.sub : null;
}

/**
 * For the batch grader: a code that reads fine but fails its checksum (likely changed by hand) still comes back,
 * marked `edited`, so the teacher sees it with a flag instead of losing it among the unreadable ones.
 */
export async function decodeSubmissionForGrading(code: string): Promise<{ sub: Submission; edited: boolean } | null> {
  const raw = extractParam(code, 'code').replace(/\s+/g, '');
  const m = raw.match(/^v(\d+)\.(.+)\.([a-z0-9]{1,8})$/);
  if (!m) return null;
  const version = Number(m[1]);
  if (version !== 1) return null; // a newer version than this app knows
  const json = await decompress(m[2]);
  if (!json) return null;
  const sub = decodeV1(json);
  return sub ? { sub, edited: checksum(json) !== m[3] } : null;
}

function decodeV1(json: string): Submission | null {
  try {
    const d = JSON.parse(json);
    if (!d || typeof d.k !== 'object' || d.k === null) return null;
    const at = (Number(d.t) || 0) * 1000;
    const results: LevelResult[] = Object.entries(d.k as Record<string, unknown>).flatMap(([levelId, v]) => {
      if (!Array.isArray(v)) return [];
      const rawScore = Math.max(0, Math.min(100, Number(v[0]) || 0));
      const labels = LABEL_NAMES[Number(v[1])] ?? 'all';
      const speed = Number(v[3]);
      // A sixth number: a game's score (Note Rush / Chord Rush).
      const score = Number(v[5]);
      return [{ levelId, raw: rawScore, labels, at, ...(v[2] === 1 ? { shapes: true } : {}), ...(speed > 0 && speed < 100 ? { speed: Math.round(speed) } : {}), ...(HAND_CODES[Number(v[4]) - 1] ? { hand: HAND_CODES[Number(v[4]) - 1] } : {}), ...(v.length > 5 && Number.isFinite(score) && score >= 0 ? { score: Math.min(9999999, Math.round(score)) } : {}) }];
    });
    return {
      ...(typeof d.n === 'string' && d.n.trim() ? { name: d.n.trim().slice(0, 60) } : {}),
      assignment: typeof d.a === 'string' ? d.a : DEFAULT_ASSIGNMENT,
      timestamp: at,
      learnDone: d.l === 1 || (Array.isArray(d.L) && d.L.includes('lesson-1')),
      learned: Array.from(new Set([...(d.l === 1 ? ['lesson-1'] : []), ...(Array.isArray(d.L) ? (d.L as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 40) : [])])),
      results,
      ...(typeof d.m === 'string' ? { take: d.m } : {}),
      ...(Array.isArray(d.p) ? { perf: (d.p as unknown[]).map(Number).filter(Number.isFinite) } : {}),
      ...(Array.isArray(d.j) ? { jam: d.j as unknown[] } : {}),
      ...(Array.isArray(d.r) ? { reps: logFromCode(d.r) } : {}),
      ...(typeof d.o === 'string' && d.o.trim() ? { broughtInFrom: d.o.trim().slice(0, 60) } : {}),
    };
  } catch {
    return null;
  }
}
