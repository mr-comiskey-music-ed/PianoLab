import { SynthParams } from '../types';

/** Same defaults as SynthLab's DEFAULT_SYNTH_PARAMS (copied so patch codes decode the same way). */
export const DEFAULT_SYNTH_PARAMS: SynthParams = {
  masterVolume: 0.75,
  vco1Waveform: 'sawtooth', vco1Octave: 0, vco1Semi: 0, vco1Fine: 0, vco1Level: 0.8, vco1PulseWidth: 0.5,
  vco2Waveform: 'square', vco2Octave: 0, vco2Semi: 0, vco2Fine: 7, vco2Level: 0, vco2PulseWidth: 0.5,
  noiseLevel: 0, oscBalance: 0,
  filterCutoff: 20000, filterResonance: 0.1, filterEnvAmount: 40, filterKeyTracking: 0.5, filterRolloff: -24,
  ampAttack: 0.02, ampDecay: 0.4, ampSustain: 0.6, ampRelease: 0.3,
  modAttack: 0.03, modDecay: 0.5, modSustain: 0.2, modRelease: 0.4,
  lfoRate: 4, lfoWaveform: 'triangle', lfoDepth: 0, lfoDestination: 'pitch',
  voiceMode: 'poly', glide: 0,
};

/** PianoLab's two built-in Synth Keys presets. */
export const SYNTH_KEYS_WARM: SynthParams = {
  ...DEFAULT_SYNTH_PARAMS,
  vco1Waveform: 'triangle', vco2Waveform: 'sawtooth', vco2Level: 0.35, oscBalance: -0.3, vco2Fine: 6,
  filterCutoff: 1800, filterResonance: 0.8, filterEnvAmount: 25, filterKeyTracking: 0.7,
  ampAttack: 0.012, ampDecay: 0.7, ampSustain: 0.55, ampRelease: 0.5,
  modAttack: 0.01, modDecay: 0.6, modSustain: 0.3, modRelease: 0.5,
};

export const SYNTH_KEYS_BRIGHT: SynthParams = {
  ...DEFAULT_SYNTH_PARAMS,
  vco1Waveform: 'sawtooth', vco2Waveform: 'triangle', vco2Level: 0.3, oscBalance: -0.2, vco2Fine: 8,
  filterCutoff: 2600, filterResonance: 0.9, filterEnvAmount: 30, filterKeyTracking: 0.8,
  ampAttack: 0.006, ampDecay: 0.5, ampSustain: 0.5, ampRelease: 0.35,
  modAttack: 0.005, modDecay: 0.4, modSustain: 0.35, modRelease: 0.35,
};

/** Pad = muffled strings (his request, 2026-12-04; his old square-wave pad was harsh, mostly its filter swell): two
 *  detuned saws through a dark 4-pole filter that barely moves (no "wah" at the start), a bowed-string attack, a long
 *  soft release and a little vibrato that fades in. The ensemble chorus is added in audioEngine (`PAD_EXTRAS`). Poly. */
export const SYNTH_PAD: SynthParams = {
  ...DEFAULT_SYNTH_PARAMS,
  vco1Waveform: 'sawtooth', vco1Octave: 0, vco1Fine: -6, vco1Level: 0.6, vco1PulseWidth: 0.5,
  vco2Waveform: 'sawtooth', vco2Octave: 0, vco2Fine: 7, vco2Level: 0.6, vco2PulseWidth: 0.5,
  noiseLevel: 0, oscBalance: 0,
  filterCutoff: 950, filterResonance: 0.1, filterEnvAmount: 4, filterKeyTracking: 0.5, filterRolloff: -24,
  ampAttack: 0.4, ampDecay: 1.2, ampSustain: 0.85, ampRelease: 1.8,
  modAttack: 0.8, modDecay: 1.5, modSustain: 0.5, modRelease: 1.8,
  lfoRate: 5, lfoWaveform: 'sine', lfoDepth: 0, lfoDestination: 'pitch',
  voiceMode: 'poly', glide: 0,
};

/** Analog Bass (his request for the Bass lines lesson): two detuned oscillators an octave down, a low filter that opens a
 *  little on each note, quick and punchy. */
export const SYNTH_BASS: SynthParams = {
  ...DEFAULT_SYNTH_PARAMS,
  vco1Waveform: 'sawtooth', vco1Octave: -1, vco1Level: 0.8,
  vco2Waveform: 'square', vco2Octave: -1, vco2Fine: 5, vco2Level: 0.5, vco2PulseWidth: 0.5,
  oscBalance: -0.1,
  filterCutoff: 420, filterResonance: 1.4, filterEnvAmount: 45, filterKeyTracking: 0.3, filterRolloff: -24,
  ampAttack: 0.004, ampDecay: 0.3, ampSustain: 0.75, ampRelease: 0.12,
  modAttack: 0.003, modDecay: 0.22, modSustain: 0.15, modRelease: 0.12,
  voiceMode: 'poly', glide: 0,
};
