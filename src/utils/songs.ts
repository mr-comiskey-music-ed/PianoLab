import type { Level, LevelResult } from '../types';
import type { SongTask } from './assignment';
import { passed } from './grading';

/**
 * Songs in the Practice Room (his call: students pick a song; a link can ask for one song or "a song of your choice").
 * Each song is its chords level; one with the real piano part has a twin level `<id>-piano`.
 */
export const pianoTwin = (songs: Level[], id: string) => songs.find((l) => l.id === `${id}-piano`);
/** The songs in the list (the chords levels; piano parts ride along with them). */
export const songList = (songs: Level[]) => songs.filter((l) => !l.unlisted);
/** The song (chords level) a level belongs to. */
export const songOf = (id: string) => (id.endsWith('-piano') ? id.slice(0, -6) : id);

/** The levels a song task accepts: which songs, and the chords and/or the piano part. */
export function taskLevels(songs: Level[], t: SongTask): Level[] {
  const out: Level[] = [];
  for (const s of songList(songs)) {
    if (t.song && s.id !== t.song) continue;
    const piano = pianoTwin(songs, s.id);
    const ok = (l: Level) => !t.minStars || (l.stars ?? 1) >= t.minStars;
    if (t.what !== 'piano' && ok(s)) out.push(s);
    if (t.what !== 'chords' && piano && ok(piano)) out.push(piano);
  }
  return out;
}

/** Done: the chords passed (80%), or the piano part played to the end (or a stopped-early score), on a song the task allows. */
export const songTaskDone = (songs: Level[], t: SongTask, results: LevelResult[]) =>
  taskLevels(songs, t).some((l) => results.some((r) => r.levelId === l.id && passed(r.raw, l)));

/** How the task reads to a student ("Play the chords of a song of your choice (★★ or harder)"). */
export function taskText(songs: Level[], t: SongTask): string {
  const what = t.what === 'chords' ? 'the chords' : t.what === 'piano' ? 'the piano part' : 'the chords or the piano part';
  if (t.song) return `Play ${what} of ${songs.find((s) => s.id === t.song)?.title ?? 'the song'}`;
  return `Play ${what} of a song you choose${t.minStars ? ` (${'★'.repeat(t.minStars)} or harder)` : ''}`;
}
export const stars = (n = 1) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 3 - n));
