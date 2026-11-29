import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { readMidiFile } from './midiImport';
import { midiTimeline, splitMidi } from './midiSong';

describe('MIDI backing tracks', () => {
  const file = readFileSync('public/tracks/sample-pop-c.mid');
  const imp = readMidiFile(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  it('reads the tempo and keeps the drums for the band', () => {
    expect(imp.bpm).toBe(96);
    expect(imp.drums.length).toBeGreaterThan(50);
  });
  it('splits the student part from the band, on the file clock', () => {
    const s = splitMidi(imp, { part: 'Melody', key: 'C', mode: 'major' });
    expect(s.partName).toBe('Melody');
    expect(s.part.length).toBe(18);
    expect(s.band.every((n) => n.m !== 0)).toBe(true);
    expect(Math.min(...s.part.map((n) => n.t))).toBe(0);
  });
  it('makes a timeline: 8 bars, melody notes as single hits, chords as chord hits', () => {
    const mel = midiTimeline(splitMidi(imp, { part: 'Melody', key: 'C', mode: 'major' }), 96);
    expect(mel.bars.length).toBe(8);
    expect(mel.hits[0]).toMatchObject({ beat: 0, kind: 'note', notes: [64] });
    expect(mel.scale).toBe(true);
    const ch = midiTimeline(splitMidi(imp, { part: 'Chords', key: 'C', mode: 'major' }), 96);
    expect(ch.hits.length).toBe(16);
    expect(ch.hits[0].kind).toBe('chord');
    expect(ch.bars[1].symbol).toMatch(/^G/);
  });
});
