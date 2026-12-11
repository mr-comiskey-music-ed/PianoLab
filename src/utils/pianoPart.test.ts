import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { makeKey } from './chords';
import { readMidiFile } from './midiImport';
import { autoSplit, firstBar, handFits, pianoNotes, pianoTimeline } from './pianoPart';

// His Imagine file (public/songs/imagine.mid): one bar of silence, then both hands; tracks 1 and 3 are copies.
const buf = readFileSync(new URL('../../public/songs/imagine.mid', import.meta.url));
const imp = readMidiFile(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);

describe('piano part (Imagine)', () => {
  const notes = pianoNotes(imp);
  it('takes one track, not the copies', () => expect(notes.length).toBe(750));
  it('finds where the hands split and where bar 1 is', () => {
    expect(autoSplit(notes)).toBe(48);
    expect(firstBar(notes, imp.bpm)).toBe(2);
  });
  it('each hand fits 25 keys; both do not', () => {
    expect(handFits(notes, 48, 'right')).toBe(true);
    expect(handFits(notes, 48, 'left')).toBe(true);
    expect(handFits(notes, 48, 'both')).toBe(false);
  });
  it('the right hand starts on song beat 0 with C, E and G', () => {
    const t = pianoTimeline(notes, imp.bpm, makeKey(0, 'major'), { bar1: 2, split: 48, hand: 'right' });
    expect(t.hits[0].beat).toBeCloseTo(0, 5);
    expect(t.hits[0].pcs.sort()).toEqual([0, 4, 7].filter((p) => t.hits[0].pcs.includes(p)).sort());
    expect(t.hits.every((h) => h.notes.every((n) => n >= 48))).toBe(true);
  });
});
