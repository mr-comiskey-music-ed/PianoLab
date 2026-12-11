import { AudioEngine } from './audioEngine';
import { Groove } from './groove';
import { MidiSong } from '../utils/midiSong';

/** The band's sounds: chords and melody on the Electric Piano, low notes (below C3) on the Analog Bass. */
const KEYS = 'rhodes';
const BASS = 'bass-analog';
export const preloadBand = (engine: AudioEngine) => Promise.all([engine.preload(KEYS), engine.preload(BASS)]);

/**
 * Play a MIDI track's band (every part but the student's, drums included) with bar 1 heard at `bar1At`
 * (performance.now() ms), slowed by `speed` (0.75 = 75%). Notes are handed to the audio clock a little ahead, in small
 * batches, so they land in time even on a busy Chromebook. `from` (file ms) starts part-way through. Returns a stop.
 */
export function playMidiBand(engine: AudioEngine, song: MidiSong, bar1At: number, speed = 1, from = -Infinity): () => void {
  const groove = Groove.get();
  const ev = [
    ...song.band.filter((n) => n.t >= from).map((n) => ({ t: n.t, kind: 'n' as const, n })),
    ...song.drums.filter((d) => d.t >= from).map((d) => ({ t: d.t, kind: 'd' as const, d })),
  ].sort((a, b) => a.t - b.t);
  const when = (fileMs: number) => bar1At + fileMs / speed;
  const sounding = new Set<string>();
  let i = 0;
  let timer = 0;
  let stopped = false;
  const pump = () => {
    if (stopped) return;
    const horizon = performance.now() + 400; // short enough that Stop stops the band at once; long enough to ride out a hiccup (was 200)
    while (i < ev.length && when(ev[i].t) < horizon) {
      const e = ev[i++];
      const at = engine.perfToAudio(Math.max(performance.now() + 20, when(e.t)));
      if (e.kind === 'd') groove.drumHit(e.d.m, at, Math.min(1, e.d.v / 110));
      else {
        const id = e.n.m < 48 ? BASS : KEYS;
        engine.noteOnWith(id, e.n.m, (e.n.v / 127) * 0.55, at);
        engine.noteOffWith(id, e.n.m, engine.perfToAudio(when(e.t + e.n.d)));
        sounding.add(`${id}:${e.n.m}`);
      }
    }
    if (i < ev.length) timer = window.setTimeout(pump, 50);
  };
  pump();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    sounding.forEach((k) => {
      const [id, m] = k.split(':');
      engine.noteOffWith(id, Number(m));
    });
  };
}
