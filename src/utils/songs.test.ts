import { describe, expect, it } from 'vitest';
import { ALL_SONGS, levelInfo } from './batch';
import { songList, songTaskDone, taskLevels } from './songs';
import { decodeSubmission, encodeSubmission } from './codec';

describe('songs', () => {
  it('lists each song once (piano parts ride along) and every song is a known level', () => {
    expect(songList(ALL_SONGS).every((s) => !s.id.endsWith('-piano'))).toBe(true);
    expect(ALL_SONGS.every((s) => levelInfo(s.id) && s.stars)).toBe(true);
  });
  it('a task accepts the right songs and parts', () => {
    expect(taskLevels(ALL_SONGS, { what: 'piano' }).every((l) => l.id.endsWith('-piano'))).toBe(true);
    expect(taskLevels(ALL_SONGS, { what: 'chords', minStars: 2 }).every((l) => (l.stars ?? 1) >= 2)).toBe(true);
    const t = { what: 'chords' as const, song: 'ls-imagine' };
    expect(songTaskDone(ALL_SONGS, t, [{ levelId: 'ls-imagine', raw: 79, labels: 'c', at: 0 }])).toBe(false);
    expect(songTaskDone(ALL_SONGS, t, [{ levelId: 'ls-imagine', raw: 80, labels: 'c', at: 0 }])).toBe(true);
    // The piano part has no pass mark: any finished score counts.
    expect(songTaskDone(ALL_SONGS, { what: 'piano' }, [{ levelId: 'ls-imagine-piano', raw: 30, labels: 'c', at: 0 }])).toBe(true);
  });
  it('the code keeps the hand played', async () => {
    const code = await encodeSubmission({ assignment: 'x', timestamp: 1, learnDone: false, results: [{ levelId: 'ls-imagine-piano', raw: 70, labels: 'c', at: 0, hand: 'left' }] });
    expect((await decodeSubmission(code))?.results[0].hand).toBe('left');
  });
});
