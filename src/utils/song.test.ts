import { describe, expect, it } from 'vitest';
import { songClock, tidyBarTaps, chartSummary, chordOk, emptyTally, fitTaps, parseChart, parseChartFull, songScore, unitAt, writeChart, chartBass, chartChord, chartVoicing, chartTimeline } from './song';
import { chordName, keyById, parseChord } from './chords';

describe('song charts', () => {
  it('reads bars, repeats, held bars, split bars and no-chord bars', () => {
    const u = parseChart('(Am F)x2 C*2 G,D % N.C.');
    expect(u.map((x) => x.text)).toEqual(['Am', 'F', 'Am', 'F', 'C', 'C', 'G', 'D', 'G', 'D', 'N.C.']);
    expect(u.map((x) => x.bar)).toEqual([0, 1, 2, 3, 4, 5, 6, 6, 7, 7, 8]);
    expect(u[7]).toMatchObject({ at: 26, len: 2 });
    expect(u[10].chord).toBeNull();
  });
  it('reads chords as charts write them', () => {
    const u = parseChart('C/E Gsus4 Am7 Bbadd9 F#m');
    expect(u.map((x) => x.chord && `${x.chord.root}:${x.chord.quality}`)).toEqual(['0:maj', '7:maj', '9:min7', '10:maj', '6:min']);
  });
  it('summarises a loop', () => {
    expect(chartSummary(parseChart('(Am F C G)x4'))).toBe('Am – F – C – G × 4 · 16 bars');
    expect(chartSummary(parseChart('D A Bm G D A G G'))).toBe('D – A – Bm – G – D – A – G – G · 8 bars');
  });
  it('a 7th chord also takes its plain triad', () => {
    const am7 = parseChord('Am7')!;
    expect(chordOk([57, 60, 64, 67], am7)).toBe(true);
    expect(chordOk([57, 60, 64], am7)).toBe(true);
    expect(chordOk([57, 60, 65], am7)).toBe(false);
  });
  it('leans a quarter beat early and scores by length', () => {
    const u = parseChart('C G,F');
    expect(unitAt(u, -0.5)).toBe(-1);
    expect(unitAt(u, -0.2)).toBe(0);
    expect(unitAt(u, 3.8)).toBe(1);
    expect(unitAt(u, 5.9)).toBe(2);
    const t = [emptyTally(), { ...emptyTally(), ok: true }, emptyTally()];
    t[0].ok = true;
    expect(songScore('chords', u, t)).toEqual({ raw: 75, right: 2, total: 3 });
    expect(songScore('melody', u, [{ ok: false, notes: 4, inKey: 3 }, emptyTally(), { ok: false, notes: 2, inKey: 1 }])).toEqual({ raw: 50, right: 1, total: 3 });
  });
});

describe('8th-note charts', () => {
  it('reads slots: chords start, dots hold', () => {
    const u = parseChart('[C . . . . Dm . Em] F');
    expect(u.map((x) => [x.text, x.at, x.len])).toEqual([['C', 0, 2.5], ['Dm', 2.5, 1], ['Em', 3.5, 0.5], ['F', 4, 4]]);
  });
  it('a push runs on into the next bar, and dots or [.] hold the chord before', () => {
    expect(parseChart('[F . . . . . . C] C G').map((x) => [x.text, x.at, x.len])).toEqual([['F', 0, 3.5], ['C', 3.5, 4.5], ['G', 8, 4]]);
    expect(parseChart('C [.] [. . G .]').map((x) => [x.text, x.at, x.len])).toEqual([['C', 0, 10], ['G', 10, 2]]);
    // A chord on beat 1 of its own bar is not a push: C C stays two bars.
    expect(parseChart('C C').length).toBe(2);
  });
  it('slots repeat and sections label', () => {
    const f = parseChartFull('Verse: ([C . . Dm] G)x2 Chorus: %*2 Last_bit: Am');
    expect(f.units.map((x) => x.text)).toEqual(['C', 'Dm', 'G', 'C', 'Dm', 'G', 'G', 'G', 'Am']);
    expect(f.sections).toEqual([{ name: 'Verse', unit: 0 }, { name: 'Chorus', unit: 6 }, { name: 'Last bit', unit: 8 }]);
  });
  it('writes back what it reads', () => {
    for (const text of ['Verse:\nC [C . . . . Dm . Em] [F . . . . . . C] C\nChorus:\nG,D Am*2 [.] N.C.', '(D A Bm G)x2', '[C . . . . . F G] [. . . Am]', 'C [G . Am _]']) {
      const f = parseChartFull(text);
      const again = parseChartFull(writeChart(f.units, f.sections));
      expect(again).toEqual(f);
    }
    expect(writeChart(parseChart('[C . . . . Dm . Em] F C,G'))).toBe('[C . . . . Dm . Em] F [C G]');
    // A chart can end part way through a bar.
    expect(parseChart('C [G _]').map((x) => [x.text, x.len])).toEqual([['C', 4], ['G', 2]]);
    expect(writeChart(parseChart('C [G _]'))).toBe('C [G _]');
    expect(chartSummary(parseChart('C [.] G'))).toBe('C – C – G · 3 bars');
  });
});

describe('tap-along', () => {
  it('finds tempo and bar 1 from wobbly taps, with a missed beat and a double tap', () => {
    const beat = 60 / 96;
    const taps = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11].map((i, k) => 12.3 + i * beat + (k % 2 ? 0.015 : -0.012));
    taps.splice(3, 0, taps[3] + 0.05);
    const f = fitTaps(taps)!;
    expect(f.bpm).toBeCloseTo(96, 0);
    expect(Math.abs(f.beat1 - 12.3)).toBeLessThan(0.02);
    expect(f.spreadMs).toBeLessThan(25);
    expect(f.beats).toBe(12);
  });
});

describe('tapped bars (songs not on a click)', () => {
  it('follows the tapped bars, beats spread evenly', () => {
    const c = songClock({ bpm: 100, beat1: 10, bars: [10, 12, 14.5] });
    expect(c.beatAt(10)).toBe(0);
    expect(c.beatAt(11)).toBe(2);
    expect(c.beatAt(12)).toBe(4);
    expect(c.beatAt(13.25)).toBe(6);
    expect(c.beatAt(17)).toBe(12); // carries on at the last bar's tempo
    expect(c.secAt(6)).toBe(13.25);
    expect(c.secAt(-4)).toBe(8); // before bar 1: the first bar's tempo
  });
  it('steady songs keep one tempo', () => {
    const c = songClock({ bpm: 120, beat1: 2 });
    expect(c.beatAt(3)).toBe(2);
    expect(c.secAt(4)).toBe(4);
  });
  it('drops double taps and fills missed bars', () => {
    const r = tidyBarTaps([5, 7, 7.1, 9.1, 13.1, 15])!;
    expect(r.bars.map((x) => +x.toFixed(2))).toEqual([5, 7, 9.1, 11.1, 13.1, 15]);
    expect(r.filled).toBe(1);
    expect(r.bpm).toBeCloseTo(120, 0);
  });
});

describe('slash and custom chords', () => {
  it('reads the bass of a slash chord and plays it under the chord', () => {
    expect(chartBass('G/B')).toBe(11);
    expect(chartBass('G')).toBeNull();
    const c = chartChord('G/B')!;
    expect(chordName(c)).toBe('G');
    const notes = chartVoicing('G/B', c);
    expect(notes[0] % 12).toBe(11);
    expect(notes[0]).toBeLessThan(notes[1]);
    expect(chartVoicing('Gsus4', chartChord('Gsus4')!).length).toBe(3);
  });
  it('keeps a slash chord in the chart text', () => {
    const u = parseChart('[. . . . C Dm Em G/B] [. . . C . . . .]');
    expect(u.find((x) => x.text === 'G/B')?.len).toBe(2);
    expect(writeChart(u)).toContain('G/B');
  });
  it('Lean On Me: 32 bars from his 8', () => {
    const t = '([C . . . C Dm Em F] [. . . . F Em Dm C] [. . . . C Dm Em Em] [. . . Dm . . . .] [C . . . C Dm Em F] [. . . . F Em Dm C] [. . . . C Dm Em G/B] [. . . C . . . .])x4';
    const u = parseChart(t);
    expect(u[u.length - 1].at + u[u.length - 1].len).toBe(128);
  });
});

describe('songs in 3 and 6 (his request)', () => {
  it('reads a 6/8 chart: one chord a bar = 6 beats, slots are 8th notes', () => {
    const u = parseChart('C [Am . . F . .] G', 6);
    expect(u.map((x) => [x.text, x.at, x.len, x.bar])).toEqual([
      ['C', 0, 6, 0],
      ['Am', 6, 3, 1],
      ['F', 9, 3, 1],
      ['G', 12, 6, 2],
    ]);
  });
  it('reads a 3/4 chart and writes it back the same', () => {
    const { units, sections } = parseChartFull('Verse: C [G . Am] F', 3);
    expect(units.map((x) => [x.text, x.at, x.len])).toEqual([
      ['C', 0, 3],
      ['G', 3, 2],
      ['Am', 5, 1],
      ['F', 6, 3],
    ]);
    expect(writeChart(units, sections, 3)).toBe('Verse: C [G . Am] F');
  });
  it('falling notes know the bar length', () => {
    const t = chartTimeline(parseChart('C G', 6), keyById('C'), 48, 72, 150, 6);
    expect(t.meter).toBe(6);
    expect(t.beats).toBe(12);
  });
  it('a steady 6/8 clock counts 8th notes', () => {
    const c = songClock({ bpm: 120, beat1: 1, beats: 6 });
    expect(c.secAt(6)).toBeCloseTo(4);
  });
});
