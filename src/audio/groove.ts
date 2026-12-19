import * as Tone from 'tone';
import { AudioEngine } from './audioEngine';
import type { CustomPattern } from '../utils/performance';
export type { CustomPattern };
import tracksData from '../data/tracks.json';
import { chordPcs, parseChord } from '../utils/chords';
import type { Pattern } from '../data/pattern';

/**
 * Jam Room backing (SPEC section 10): grooves the app makes from the chosen progression (drums + bass, no downloads,
 * any key or tempo), and the teacher's own audio tracks (`src/data/tracks.json`, loaded only when picked). Everything
 * goes through one Backing fader (and meter), separate from the piano. Nothing is created until the Jam Room starts one.
 */

/** One bar of a groove in 16th notes (0-15). Bass steps say which note: R = root, 5 = fifth, O = root an octave up. */
export interface GrooveStyle {
  id: string;
  name: string;
  bpm: number;
  kick: number[];
  snare: number[];
  hat: number[];
  /** [16th, which note, length in 16ths (default 1.6; long for an 808)]. */
  bass: [number, 'R' | '5' | 'O', number?][];
  /** Snare hits played soft (ghost notes, e.g. the Funky Drummer's). */
  ghost?: number[];
  /** Open hi-hat hits (disco's off-beat "tss"). */
  open?: number[];
  /**
   * Each chord lasts this many bars (Trap: 2, his "twice as slow", like the Trap Challenges). The kick and bass steps
   * then run over that many bars (16 steps a bar); snare and hats still repeat every bar.
   */
  chordBars?: number;
  /** Which drum kit (a DRUM_KITS id); default his 909 kit. */
  kit?: string;
  /** Push every second 8th note late (0 = straight, 0.33 = a lazy lo-fi swing), in parts of a 16th. */
  swing?: number;
}

/**
 * Drum kits (his samples, `public/samples/drums/<kit>/kick|snare|hat|open.wav`). A groove style can name its kit
 * (`kit`); the default is his 909 kit. A kit loads the first time a groove needs it; until then the app's own synth
 * drums play, so nothing waits.
 */
export const DRUM_KITS: Record<string, string> = { '909': 'drums/909', trap: 'drums/trap', live: 'drums/live', soft: 'drums/soft' };
export const DEFAULT_KIT = '909';
type Drum = 'kick' | 'snare' | 'hat' | 'open';
const DRUMS: Drum[] = ['kick', 'snare', 'hat', 'open'];
/** Each drum's level (dB) in a kit, so the samples sit like the old synth drums. */
const DRUM_DB: Record<Drum, number> = { kick: -3, snare: -7, hat: -13, open: -14 };
/** Per-kit nudges on top of DRUM_DB (the soft kit's cross stick was still too quiet in his test: +5 dB). */
const KIT_DB: Record<string, Partial<Record<Drum, number>>> = { soft: { snare: 5 } };

/** Trap with a bass line to play: the kick follows the line's notes (kick and 808 always together, his rule). */
export const kickFollows = (styleId: string, p: Pattern) =>
  styleId === 'trap' && p.texture === 'line' && p.line?.length ? { span: Math.max(1, p.lineBars ?? 1), steps: p.line.map((n) => Math.round(n.b * 4)) } : undefined;

/** Each bar's chord as soft pad notes, low (root between F2 and E3, root position), under a riff. */
export const padChords = (symbols: string[]): number[][] =>
  symbols.map((sym) => {
    const c = parseChord(sym);
    if (!c) return [];
    const root = 41 + ((c.root - 5 + 12) % 12);
    return chordPcs(c).map((p) => root + ((p - c.root + 12) % 12));
  });

// His rule: the bass lines up with the kick. Exceptions, where the bass IS the style: House (off-beat bass), Disco
// (octaves on every 8th), Reggae (the bass sings over a kick on 3) and Reggaeton (his tresillo bass over four on the floor).
export const GROOVES: GrooveStyle[] = [
  { id: 'pop', name: 'Pop', bpm: 96, kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], kit: 'live', bass: [[0, 'R'], [6, 'R'], [8, 'R']] },
  // Drum parts marked "Launcher" come from his Project Launcher pattern library (his request); the bass lines are ours.
  // Rock: Launcher Rock Groove 03 (kick on 1, the + of 2, 3 and the + of 3; open hat at the end of the bar).
  { id: 'rock', name: 'Rock', bpm: 110, kick: [0, 7, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12], open: [14], kit: 'live', bass: [[0, 'R', 2], [7, 'R'], [8, 'R', 2], [10, 'R', 2]] },
  { id: 'ballad', name: 'Ballad', bpm: 70, kick: [0, 10], snare: [8], hat: [0, 4, 8, 12], kit: 'soft', bass: [[0, 'R', 8], [10, '5', 5]] },
  // Funk: Launcher "Funky Drummer" (ghost notes on the snare played soft), the bass locked to the kick.
  { id: 'funk', name: 'Funk', bpm: 100, kick: [0, 2, 6, 10, 13], snare: [4, 7, 9, 11, 12, 15], ghost: [7, 9, 11, 15], hat: [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 15], open: [7, 13], kit: 'live', bass: [[0, 'R'], [2, 'O'], [6, 'R'], [10, '5'], [13, 'R']] },
  // Lo-fi: Launcher Hip-Hop Groove 10, swung.
  { id: 'lofi', name: 'Lo-fi', bpm: 80, kick: [0, 2, 10, 11, 15], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], kit: 'live', bass: [[0, 'R', 12]], swing: 0.33 }, // his call: the bass only on beat 1,
  // His additions: reggaeton (the dembow: its bass is the tresillo), trap (half-time snare, fast hats, long 808s),
  // boom-bap (swung 90s hip hop) and bossa nova.
  { id: 'reggaeton', name: 'Reggaeton', bpm: 94, kick: [0, 4, 8, 12], snare: [3, 6, 11, 14], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [[0, 'R', 5], [6, 'R', 5], [12, 'R', 3]] },
  { id: 'trap', name: 'Trap', bpm: 140, chordBars: 2, kick: [0, 12, 20], snare: [8], hat: [0, 1, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15], kit: 'trap', bass: [[0, 'R', 12], [12, 'R', 8], [20, 'O', 12]] }, // his rules: the kick and the 808 always hit together; each chord two bars, the 808 line stretched to match (1, 4, 2 of bar 2 = the lesson's TRAP2)
  // Boom-bap: Launcher "Impeach the President", swung, the bass on the kicks.
  { id: 'boombap', name: 'Boom-bap', bpm: 90, kick: [0, 7, 8, 14], snare: [4, 12], hat: [0, 2, 4, 6, 7, 8, 12, 14], open: [10], kit: 'live', bass: [[0, 'R', 12]], swing: 0.25 }, // his call: the bass only on beat 1,
  // Bossa nova: Launcher Afro-Cuban Groove 03 (16th-note hats).
  { id: 'bossa', name: 'Bossa nova', bpm: 100, kick: [0, 3, 4, 7, 8, 11, 12, 15], snare: [0, 3, 6, 10, 13], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], kit: 'soft', bass: [[0, 'R', 3], [3, '5'], [4, '5', 3], [8, 'R', 3], [11, '5'], [12, '5', 3]] },
  // Reggae one drop (his request for the off-beat chords): no kick on 1, kick and rim together on 3, a laid-back bass.
  // One drop: Launcher Dub Groove 02 (8th-note hats) with our laid-back bass.
  { id: 'reggae', name: 'Reggae', bpm: 76, kick: [8], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 14], bass: [[0, 'R', 3], [3, '5', 1], [6, 'O', 2], [10, 'R', 2], [14, '5', 2]] },
  // Disco (his note: the octaves level needs a real disco beat): four on the floor, snare on 2 and 4, closed 16th hats
  // with the open hat on every off-beat, octave bass.
  { id: 'disco', name: 'Disco', bpm: 116, kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], open: [2, 6, 10, 14], bass: [[0, 'R'], [2, 'O'], [4, 'R'], [6, 'O'], [8, 'R'], [10, 'O'], [12, 'R'], [14, 'O']] },
  // House: Launcher Deep House (open hats on the off-beats).
  { id: 'house', name: 'House / EDM', bpm: 124, kick: [0, 4, 8, 12], snare: [4, 12], hat: [1, 7, 9], open: [2, 6, 10, 14], bass: [[2, 'R'], [6, 'R'], [10, 'R'], [14, 'R']] },
  { id: 'click', name: 'Just the beat (clicks)', bpm: 80, kick: [], snare: [], hat: [], bass: [] },
];

/** A Custom pattern as a groove style (id "custom"). */
export const customStyle = (p: CustomPattern, bpm = 90): GrooveStyle => ({ id: 'custom', name: 'Custom pattern', bpm, kick: p.k, snare: p.s, hat: p.h, open: p.o ?? [], bass: p.b.map((st) => [st, 'R'] as [number, 'R']) });


/** A teacher's audio track (`src/data/tracks.json`). The file lives in `public/tracks/`. */
export interface BackingTrack {
  id: string;
  title: string;
  /** e.g. "/tracks/pop-in-c.mp3" */
  url: string;
  /** Audio tracks: needed. MIDI tracks: optional (the file's own tempo). */
  bpm?: number;
  key: string;
  mode: 'major' | 'minor';
  /** Numerals, one per bar, repeating (e.g. ["I","V","vi","IV"]). Audio tracks only. */
  progression?: string[];
  /** Seconds from the start of the file to the first downbeat. */
  offset?: number;
  /** A MIDI file (.mid) instead of audio: one part is the student's (falling notes), the rest is the band. */
  midi?: boolean;
  /** MIDI: the student's part, by its track name in the file (e.g. "Melody") or number (1 = first part). */
  part?: string | number;
  /** MIDI: the slowest speed a student may choose (0.75 = 75%). Default 0.5. */
  minSpeed?: number;
}

/** Mr. Comiskey's tracks (`src/data/tracks.json`). */
export const TRACKS = (tracksData as { tracks: BackingTrack[] }).tracks;

/** How far ahead (seconds) drums are lined up on the audio clock. Longer rides out a busy moment on an old Chromebook
 *  (was 0.3 s: a hiccup longer than that dropped or bunched drum hits). Stop still silences at once (the gate). */
const LOOKAHEAD = 0.8;

export class Groove {
  private static inst: Groove | null = null;
  static get() {
    return (Groove.inst ??= new Groove());
  }
  /** Load a drum kit ahead of time (the Jam Room opening, a level with a groove picked), so the first bar has it. */
  static preloadKit(id = DEFAULT_KIT) {
    Groove.get().loadKit(DRUM_KITS[id] ? id : DEFAULT_KIT);
  }
  /** Made yet? (Only when the Jam Room first plays something.) */
  static isMade() {
    return Groove.inst !== null;
  }

  readonly out = new Tone.Gain(0.8);
  /** Closes the instant Stop is pressed, so drums already lined up ahead (LOOKAHEAD) don't play on after it. */
  private gate = new Tone.Gain(1);
  readonly meter = new Tone.Meter({ smoothing: 0.85 });
  private kick = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 6, envelope: { attack: 0.001, decay: 0.35, sustain: 0 } });
  private snare = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.16, sustain: 0 } });
  private snareFilter = new Tone.Filter(1400, 'highpass');
  private hat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } });
  private hatFilter = new Tone.Filter(8000, 'highpass');
  private openHat = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.002, decay: 0.22, sustain: 0 } });
  private openFilter = new Tone.Filter(7000, 'highpass');
  private bass = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { Q: 1, type: 'lowpass' },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.15 },
    filterEnvelope: { attack: 0.005, decay: 0.15, sustain: 0.3, release: 0.2, baseFrequency: 120, octaves: 2.5 },
  });
  /** Soft chords under a riff (Riffs and melodies: his "play the chords in a lower octave"), made when first used. */
  private pad: Tone.PolySynth | null = null;
  private player: Tone.Player | null = null;
  /** The Trap groove's bass: his 808 sample (a C1), loaded the first time Trap plays. */
  private eight08: Tone.Sampler | null = null;
  private eight08Loading = false;
  private playerUrl = '';
  private timer = 0;
  private running = false;
  /** Stop shut the gate; the next groove, track or drum hit opens it. */
  private closed = false;
  /** The latest audio-clock time anything was lined up for (up to LOOKAHEAD ahead): the next run's gate opens after it. */
  private lastSched = 0;
  /** Audio-clock time of the first downbeat, and seconds per beat. */
  private t0 = 0;
  private spb = 0.75;

  /** Loaded drum kits: one sampler per drum. */
  private kits = new Map<string, Record<Drum, Tone.Sampler>>();
  private kitLoading = new Set<string>();
  /** The kit the running groove (or a MIDI song's band) uses. */
  private kitId = DEFAULT_KIT;
  private loadKit(id: string) {
    const dir = DRUM_KITS[id];
    if (!dir || this.kits.has(id) || this.kitLoading.has(id)) return;
    this.kitLoading.add(id);
    const made: Partial<Record<Drum, Tone.Sampler>> = {};
    let left = DRUMS.length;
    for (const d of DRUMS) {
      const smp = new Tone.Sampler({
        urls: { C3: `${d}.wav` },
        baseUrl: `${import.meta.env.BASE_URL}samples/${dir}/`,
        release: d === 'open' ? 0.06 : 0.3,
        onload: () => {
          if (--left === 0) {
            this.kits.set(id, made as Record<Drum, Tone.Sampler>);
            this.kitLoading.delete(id);
          }
        },
      });
      smp.volume.value = DRUM_DB[d] + (KIT_DB[id]?.[d] ?? 0);
      smp.connect(this.out);
      made[d] = smp;
    }
  }
  /** One drum hit: the kit's sample once it has loaded, else the synth drum. A closed hat chokes the open one. */
  private hit(d: Drum, time: number, vel: number) {
    this.lastSched = Math.max(this.lastSched, time);
    const kit = this.kits.get(this.kitId);
    if (kit) {
      if (d === 'hat') kit.open.triggerRelease('C3', time);
      kit[d].triggerAttack('C3', time, vel);
      return;
    }
    if (d === 'kick') this.kick.triggerAttackRelease('C1', '8n', time, vel);
    else if (d === 'snare') this.snare.triggerAttackRelease('16n', time, vel);
    else if (d === 'open') this.openHat.triggerAttackRelease('8n', time, vel);
    else this.hat.triggerAttackRelease('32n', time, vel);
  }

  private constructor() {
    this.kick.volume.value = -4;
    this.snare.volume.value = -12;
    this.hat.volume.value = -24;
    this.bass.volume.value = -10;
    this.kick.connect(this.out);
    this.snare.chain(this.snareFilter, this.out);
    this.hat.chain(this.hatFilter, this.out);
    this.openHat.volume.value = -22;
    this.openHat.chain(this.openFilter, this.out);
    this.bass.connect(this.out);
    this.out.connect(this.meter);
    this.out.chain(this.gate, Tone.getDestination());
    // For browser tests: where the groove is (no student data).
    (window as unknown as { __groove?: Groove }).__groove = this;
  }

  private load808() {
    if (this.eight08 || this.eight08Loading) return;
    this.eight08Loading = true;
    const s = new Tone.Sampler({ urls: { C1: '808-c1.wav' }, baseUrl: `${import.meta.env.BASE_URL}samples/808/`, release: 0.2, onload: () => (this.eight08 = s) });
    s.volume.value = -3;
    s.connect(this.out);
  }

  /** One drum hit from a MIDI file (General MIDI drum notes) at an audio-clock time: a MIDI track's band. */
  drumHit(note: number, time: number, vel = 0.8) {
    if (this.closed) this.openGate(time);
    try {
      this.loadKit(this.kitId);
      if (note === 35 || note === 36) this.hit('kick', time, vel);
      else if ([37, 38, 39, 40].includes(note)) this.hit('snare', time, vel);
      else if (note === 46) this.hit('open', time, vel * 0.9);
      else if ([42, 44, 49, 51, 52, 53, 55, 57, 59].includes(note)) this.hit('hat', time, vel * 0.7);
    } catch {
      /* two hits on the same drum at the same moment: skip one */
    }
  }

  /** Backing fader, 0-1.5 (squared, like the metronome's volume). */
  setLevel(v: number) {
    this.out.gain.value = 0.8 * v * v;
  }
  /** Backing level for the meter, 0-1. */
  level(): number {
    const db = this.meter.getValue() as number;
    return Math.max(0, Math.min(1, (db + 48) / 48));
  }

  /**
   * Start an app-made groove: `roots` = each bar's chord root (pitch class), repeating. Starts `lead` seconds from now
   * (a 1-bar count-in of clicks first). Returns when beat 1 of bar 1 will be heard (performance.now() ms).
   */
  /**
   * `chords`: soft pad chords per bar (riffs). `kickLine`: the kick follows a bass line instead of the style's own kick
   * (Trap: his rule that the kick and the 808 always hit together), as 16th-note steps over `span` bars.
   */
  /**
   * `end` (timed levels): stop on this beat with one last kick, the home `root` in the bass (unless the style has no
   * bass) and `chord` on the pad, held, instead of looping on.
   */
  startGroove(style: GrooveStyle, bpm: number, roots: number[], lead = 0.3, fromBeat = -4, chords?: number[][], kickLine?: { span: number; steps: number[] }, end?: { beat: number; root: number; chord?: number[] }): number {
    this.stop();
    if (chords?.length && !this.pad) {
      this.pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.06, decay: 0.4, sustain: 0.55, release: 0.8 } });
      this.pad.volume.value = -15;
      this.pad.connect(this.out);
    }
    const engine = AudioEngine.get();
    if (style.id === 'trap') this.load808();
    this.kitId = style.kit && DRUM_KITS[style.kit] ? style.kit : DEFAULT_KIT;
    this.loadKit(this.kitId);
    this.spb = 60 / bpm;
    const now = Tone.getContext().currentTime;
    this.openGate(now + lead);
    // A bar of clicks to count in (beats -4 to -1), then the groove from beat 1 (beat 0). Play back of a saved
    // performance can start part-way through (`fromBeat`): beat `fromBeat` sounds `lead` seconds from now.
    this.t0 = now + lead - fromBeat * this.spb;
    for (let b = -4; b < 0; b++) if (b >= fromBeat - 0.01) engine.clickAt(this.t0 + b * this.spb, b + 4);
    this.running = true;
    const sixteenth = this.spb / 4;
    const span = Math.max(1, style.chordBars ?? 1);
    let step = Math.max(0, Math.ceil(fromBeat * 4 - 0.01)); // the next 16th to schedule
    const pump = () => {
      if (!this.running) return;
      const horizon = Tone.getContext().currentTime + LOOKAHEAD;
      for (;;) {
        const bar = Math.floor(step / 16);
        const s = step % 16;
        let t = this.t0 + step * sixteenth;
        if (style.swing && s % 4 === 2) t += style.swing * sixteenth;
        if (t > horizon) break;
        if (end && step >= end.beat * 4) {
          // The ending: a last downbeat, then nothing more is scheduled.
          try {
            if (style.id !== 'click') {
              this.hit('kick', t, 0.9);
              (window as unknown as { __trace?: { kick: number[] } }).__trace?.kick.push(t);
              if (style.open?.length) this.hit('open', t, 0.6);
              if (style.bass.length) {
                const midi = 36 + end.root;
                if (style.id === 'trap' && this.eight08?.loaded) this.eight08.triggerAttackRelease(Tone.Frequency(midi - 12, 'midi').toNote(), this.spb * 2, t, 0.9);
                else this.bass.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), this.spb * 2, t, 0.8);
              }
            }
            if (end.chord && this.pad) this.pad.triggerAttackRelease(end.chord.map((m) => Tone.Frequency(m, 'midi').toFrequency()), this.spb * 2, t, 0.6);
          } catch {
            /* stopping */
          }
          return;
        }
        if (style.id === 'click') {
          if (s % 4 === 0) engine.clickAt(t, s / 4);
          if (s === 0 && chords?.length && this.pad) this.pad.triggerAttackRelease(chords[bar % chords.length].map((m) => Tone.Frequency(m, 'midi').toFrequency()), this.spb * 3.85, t, 0.6);
        } else {
          try {
            if (s === 0 && chords?.length && this.pad) {
              const c = chords[bar % chords.length];
              this.pad.triggerAttackRelease(c.map((m) => Tone.Frequency(m, 'midi').toFrequency()), this.spb * 3.85, t, 0.6);
            }
            const ls = step % (16 * span); // the step in the kick / bass pattern
            if (kickLine ? kickLine.steps.includes(step % (kickLine.span * 16)) : style.kick.includes(ls)) {
              this.hit('kick', t, 0.9);
              (window as unknown as { __trace?: { kick: number[] } }).__trace?.kick.push(t);
            }
            if (style.snare.includes(s)) this.hit('snare', t, style.ghost?.includes(s) ? 0.22 : 0.8);
            if (style.hat.includes(s)) this.hit('hat', t, s % 4 === 0 ? 0.7 : 0.45);
            if (style.open?.includes(s)) this.hit('open', t, 0.7);
            const b = style.bass.find(([at]) => at === ls);
            if (b) {
              const root = roots[Math.floor(bar / span) % roots.length];
              const midi = 36 + root + (b[1] === '5' ? 7 : b[1] === 'O' ? 12 : 0);
              if (style.id === 'trap' && this.eight08?.loaded) this.eight08.triggerAttackRelease(Tone.Frequency(midi - 12, 'midi').toNote(), sixteenth * (b[2] ?? 1.6), t, 0.9);
              else this.bass.triggerAttackRelease(Tone.Frequency(midi, 'midi').toFrequency(), sixteenth * (b[2] ?? 1.6), t, 0.8);
            }
          } catch {
            /* a note scheduled just as the groove stops: skip it */
          }
        }
        this.lastSched = Math.max(this.lastSched, t);
        step++;
      }
      this.timer = window.setTimeout(pump, 60);
    };
    pump();
    return engine.audioToPerf(this.t0);
  }

  /** Play one of the teacher's tracks (loaded the first time it's picked). Returns when its first downbeat is heard. */
  async startTrack(track: BackingTrack, lead = 0.3, fileOffset = 0): Promise<number> {
    this.stop();
    if (!this.player || this.playerUrl !== track.url) {
      this.player?.dispose();
      this.player = new Tone.Player().connect(this.out);
      await this.player.load(track.url);
      this.playerUrl = track.url;
    }
    this.spb = 60 / (track.bpm ?? 120);
    const start = Tone.getContext().currentTime + lead;
    this.openGate(start);
    this.player.start(start, Math.max(0, fileOffset));
    this.running = true;
    this.t0 = start + (track.offset ?? 0) - fileOffset;
    return AudioEngine.get().audioToPerf(this.t0);
  }

  /** When the start of the current track's file is (or was) heard, performance.now() ms. */
  trackStartHeard(track: BackingTrack) {
    return AudioEngine.get().audioToPerf(this.t0 - (track.offset ?? 0));
  }

  /** Open the gate again just before the next run's first sound (anything left over from the last run stays silent). */
  private gateRun = 0;
  private openGate(at: number) {
    this.closed = false;
    const g = this.gate.gain;
    const now = Tone.getContext().currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    // Not before the last run's lined-up hits (up to LOOKAHEAD ahead) have passed: a new groove started straight after
    // another (a game's next level) used to open the gate in the middle of them, and stray drum hits came through (his
    // report). The count-in clicks don't go through the gate, and a game's first drum comes after them.
    const leftover = this.lastSched > now ? this.lastSched + 0.25 : 0;
    const when = Math.max(now, at - 0.03, leftover);
    g.setValueAtTime(1, when);
    // Backup: Chrome sometimes never carries out that timed opening (a browser test caught the gate still at 0 many
    // seconds later, the drums playing behind it: whole game speeds with no groove, his report). So a moment after it,
    // if this run's gate should be open and isn't, open it now.
    const run = ++this.gateRun;
    window.setTimeout(() => {
      if (run !== this.gateRun || this.closed) return;
      const p = (g as unknown as { _param: AudioParam })._param;
      if (p.value < 0.5) {
        g.cancelScheduledValues(0);
        g.setValueAtTime(1, Tone.getContext().currentTime);
        const w = window as unknown as { __gateFix?: number }; // for browser tests
        w.__gateFix = (w.__gateFix ?? 0) + 1;
      }
    }, (when - now) * 1000 + 120);
  }

  stop() {
    this.running = false;
    window.clearTimeout(this.timer);
    // The gate stays shut until the next thing plays (it opens itself then). It used to open again by itself after the
    // look-ahead, and the ringing tail of drums already lined up came through: a beat played on after Stop (his report).
    const g = this.gate.gain;
    const now = Tone.getContext().currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    this.closed = true;
    try {
      this.player?.stop();
    } catch {
      /* not playing */
    }
    this.bass.triggerRelease();
    this.pad?.releaseAll();
  }

  /** Where the music is now: beats since beat 1 of bar 1 (negative during the count-in), on the audio clock as heard. */
  beatsNow(): number {
    if (!this.running) return -Infinity;
    const heard = Tone.getContext().currentTime - AudioEngine.get().outputDelayMs() / 1000;
    return (heard - this.t0) / this.spb;
  }

  get isRunning() {
    return this.running;
  }
}
