// The app's own backing band: chord names, what each player hits in a bar, and the four practice stages.
import { createClock } from './clock.js';
import { beatStarts } from './groove.js';

const PITCH = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// Semitones above the root. Past 12 means the note is heard above the octave (9, 11, 13).
const QUALITIES = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], mMaj7: [0, 3, 7, 11], '7sus4': [0, 5, 7, 10], dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10], maj7sus2: [0, 2, 7, 11],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], '6/9': [0, 4, 7, 9, 14],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], add11: [0, 4, 7, 17], '7add11': [0, 4, 7, 10, 17],
  9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14],
  m11: [0, 3, 7, 10, 14, 17], 13: [0, 4, 7, 10, 14, 21], 'maj7#11': [0, 4, 7, 11, 18], '7b13': [0, 4, 7, 10, 20],
};

const pitch = (letter, accidental) => (PITCH[letter] + (accidental === '#' || accidental === '♯' ? 1 : accidental ? -1 : 0) + 12) % 12;

/** { root, tones } as pitch classes, plus bass for a slash chord. */
export function parseChord(name) {
  const match = /^([A-G])([#♯b♭]?)(.*?)(?:\/([A-G])([#♯b♭]?))?$/.exec(name);
  const quality = match?.[3].replaceAll('♯', '#').replaceAll('♭', 'b');
  if (!match || !Object.hasOwn(QUALITIES, quality)) throw new Error(`Unknown chord: ${name}`);
  const [, letter, accidental, , bassLetter, bassAccidental] = match;
  return { root: pitch(letter, accidental), tones: QUALITIES[quality], ...(bassLetter && { bass: pitch(bassLetter, bassAccidental) }) };
}

/** MIDI notes of a chord, with its root in the octave that starts at `low`. */
export function chordNotes(name, low) {
  const { root, tones } = parseChord(name);
  const base = low + ((root - (low % 12) + 12) % 12);
  return tones.map((t) => base + t);
}

const every = (count) => Array.from({ length: count }, (_, i) => i);

// perBeat is how many steps a beat is cut into. bass rows are [step, chord tone].
export const STYLES = {
  rock: { name: 'Rock', perBeat: 2, kick: [0, 4], snare: [2, 6], hat: every(8), bass: [[0, 0], [2, 0], [4, 2], [6, 0]], chord: [0, 4] },
  ballad: { name: 'Ballad', perBeat: 2, kick: [0, 5], snare: [2, 6], hat: every(8), bass: [[0, 0], [4, 2]], chord: [0] },
  funk: { name: 'Funk', perBeat: 4, kick: [0, 3, 10], snare: [4, 12], hat: every(16), bass: [[0, 0], [3, 0], [7, 2], [10, 0], [14, 3]], chord: [4, 7, 12] },
  shuffle: { name: 'Blues shuffle', perBeat: 3, kick: [0, 6], snare: [3, 9], hat: [0, 2, 3, 5, 6, 8, 9, 11], bass: [[0, 0], [2, 0], [3, 1], [5, 1], [6, 2], [8, 2], [9, 1], [11, 1]], chord: [3, 9] },
  swing: { name: 'Swing', perBeat: 3, kick: [0], snare: [3, 9], hat: [0, 3, 5, 6, 9, 11], bass: [[0, 0], [3, 1], [6, 2], [9, 1]], chord: [0, 5] },
  reggae: { name: 'Reggae', perBeat: 2, kick: [4], snare: [4], hat: every(8), bass: [[0, 0], [3, 0], [5, 2]], chord: [1, 3, 5, 7] },
};

const DRUMS = ['kick', 'snare', 'hat', 'low', 'high', 'shaker', 'bell'];
const stepList = (text) => (text ? String(text).split(' ').map(Number) : []);

/** A groove's own meter and drum parts, written as step numbers, turned into a band style. */
export function grooveStyle({ steps, perBeat, groups, drums, comp }) {
  return {
    own: true,
    perBeat,
    steps,
    groups,
    bass: [],
    chord: stepList(comp),
    ...Object.fromEntries(DRUMS.map((voice) => [voice, stepList(drums[voice])])),
  };
}

/**
 * Everything the band plays in one bar. Your part is left out, unless a voicing is given to show how it sounds:
 * strummed chords for the named styles, or the bass line itself for a groove.
 */
export function barEvents(style, chord, instrument, voicing) {
  const s = typeof style === 'string' ? STYLES[style] : style;
  const events = DRUMS.flatMap((voice) => (s[voice] ?? []).map((step) => ({ step, voice })));
  if (instrument === 'bass') {
    const notes = chordNotes(chord, 52);
    events.push(...s.chord.map((step) => ({ step, voice: 'chord', notes })));
  } else {
    const [root] = chordNotes(chord, 36);
    const { tones, bass } = parseChord(chord);
    const low = bass === undefined ? root : 36 + bass;
    events.push(...s.bass.map(([step, tone]) => ({ step, voice: 'bass', notes: [tone === 0 ? low : root + (tones[tone] ?? 12)] })));
  }
  if (voicing && s.own) events.push(...voicing.map((n) => ({ step: n.step, voice: n.midi === null ? 'dead' : 'pluck', notes: [n.midi], len: n.len, accent: n.accent })));
  else if (voicing) events.push(...s.chord.map((step) => ({ step, voice: 'strum', notes: voicing })));
  return events;
}

export const STAGES = [
  { key: 'listen', name: 'Listen' },
  { key: 'simple', name: 'Keep it simple' },
  { key: 'skill', name: 'Add the skill' },
  { key: 'own', name: 'On your own' },
];

/** Short loops go round twice per stage so there is time to settle in. */
export const barsPerStage = (bars) => (bars <= 4 ? bars * 2 : bars);

export function nextBar({ stage, bar }, bars, repeat = false) {
  if (bar + 1 < barsPerStage(bars)) return { stage, bar: bar + 1 };
  if (repeat) return { stage, bar: 0 };
  return stage + 1 < STAGES.length ? { stage: stage + 1, bar: 0 } : null;
}

// ---- Sound. Everything is synthesised, so the band works offline and downloads nothing. ----

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function envelope(audio, time, peak, length) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(peak, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
  gain.connect(audio.destination);
  return gain;
}

function tone(audio, time, midi, { type, peak, length, cutoff }) {
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.value = hz(midi);
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  osc.connect(filter).connect(envelope(audio, time, peak, length));
  osc.start(time);
  osc.stop(time + length + 0.02);
}

const noise = new WeakMap();

function hiss(audio, time, { peak, length, from }) {
  let buffer = noise.get(audio);
  if (!buffer) {
    buffer = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    noise.set(audio, buffer);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = from;
  source.connect(filter).connect(envelope(audio, time, peak, length));
  source.start(time);
  source.stop(time + length + 0.02);
}

/**
 * A plucked string (Karplus-Strong): a burst of noise fed back through a gentle filter.
 * Whole-sample periods are slightly out of tune, so `rate` is the pitch the buffer really has.
 */
export function stringSamples(freq, sampleRate, seconds, random = Math.random) {
  const period = Math.max(2, Math.round(sampleRate / freq - 0.5));
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = i <= period ? random() * 2 - 1 : 0.498 * (samples[i - period] + samples[i - period - 1]);
  }
  return { samples, rate: sampleRate / (period + 0.5) };
}

const plucked = new WeakMap();

function string(audio, time, midi, peak, length, cutoff = 3800) {
  let notes = plucked.get(audio);
  if (!notes) plucked.set(audio, (notes = new Map()));
  let note = notes.get(midi);
  if (!note) {
    const { samples, rate } = stringSamples(hz(midi), audio.sampleRate, 2);
    const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
    buffer.getChannelData(0).set(samples);
    notes.set(midi, (note = { buffer, tune: hz(midi) / rate }));
  }
  const source = audio.createBufferSource();
  source.buffer = note.buffer;
  source.playbackRate.value = note.tune;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  source.connect(filter).connect(envelope(audio, time, peak, length));
  source.start(time);
  source.stop(time + length + 0.02);
}

/** Notes low to high, a few milliseconds apart, as a pick crosses the strings. */
const strum = (audio, time, notes, peak, length) => notes.forEach((midi, i) => string(audio, time + i * 0.022, midi, peak, length));

function kick(audio, time) {
  const osc = audio.createOscillator();
  osc.frequency.setValueAtTime(150, time);
  osc.frequency.exponentialRampToValueAtTime(48, time + 0.12);
  osc.connect(envelope(audio, time, 0.6, 0.18));
  osc.start(time);
  osc.stop(time + 0.2);
}

// Hand drums, shaker and bell for the groove course.
const PERCUSSION = {
  low: (audio, time) => tone(audio, time, 40, { type: 'sine', peak: 0.55, length: 0.22, cutoff: 600 }),
  high: (audio, time) => hiss(audio, time, { peak: 0.22, length: 0.07, from: 2600 }),
  shaker: (audio, time) => hiss(audio, time, { peak: 0.06, length: 0.06, from: 5200 }),
  bell: (audio, time) => [79, 86].forEach((midi) => tone(audio, time, midi, { type: 'square', peak: 0.05, length: 0.12, cutoff: 5000 })),
};

function play(audio, time, event, beat, step) {
  if (PERCUSSION[event.voice]) PERCUSSION[event.voice](audio, time);
  else if (event.voice === 'pluck') string(audio, time, event.notes[0], event.accent ? 0.75 : 0.55, Math.max(0.08, step * event.len * 0.95), 1500);
  else if (event.voice === 'dead') hiss(audio, time, { peak: 0.18, length: 0.035, from: 900 });
  else if (event.voice === 'kick') kick(audio, time);
  else if (event.voice === 'snare') hiss(audio, time, { peak: 0.28, length: 0.14, from: 1400 });
  else if (event.voice === 'hat') hiss(audio, time, { peak: 0.08, length: 0.04, from: 7000 });
  else if (event.voice === 'strum') strum(audio, time, event.notes, 0.2, beat * 1.8);
  else if (event.voice === 'bass') tone(audio, time, event.notes[0], { type: 'sawtooth', peak: 0.3, length: beat * 0.8, cutoff: 700 });
  else for (const note of event.notes) tone(audio, time, note, { type: 'triangle', peak: 0.13, length: beat * 0.7, cutoff: 2600 });
}

/**
 * Plays a chart through the four stages after a one-bar count-in.
 * voicings, one per bar, are strummed during the first stage so you hear your part before playing it.
 * onBeat gets { stage, bar, beat, countIn } in time with the sound; onEnd fires after the last stage.
 */
export function createBand({ bars, style, instrument, voicings, onBeat, onStep: onTick, onEnd }) {
  const s = typeof style === 'string' ? STYLES[style] : style;
  const steps = s.steps ?? 4 * s.perBeat;
  const starts = s.groups ? beatStarts(s.groups) : [0, 1, 2, 3].map((i) => i * s.perBeat);
  let bpm = 90;
  let repeat = false;
  let position = { stage: 0, bar: 0 };
  let step = 0;
  let countIn = true;
  let events = [];
  let jumpTo = null;

  const clock = createClock({
    stepSeconds: () => 60 / bpm / s.perBeat,
    onStep: (time) => {
      if (position === null) return;
      if (step === 0 && jumpTo !== null) {
        position = { stage: jumpTo, bar: 0 };
        jumpTo = null;
      }
      if (step === 0 && !countIn) {
        const at = position.bar % bars.length;
        events = barEvents(s, bars[at], instrument, position.stage === 0 ? voicings?.[at] : undefined);
      }
      const beat = starts.indexOf(step); // -1 between beats
      if (countIn) {
        if (beat >= 0) tone(clock.audio, time, beat === 0 ? 91 : 84, { type: 'triangle', peak: 0.4, length: 0.08, cutoff: 8000 });
      } else {
        for (const event of events) if (event.step === step) play(clock.audio, time, event, 60 / bpm, 60 / bpm / s.perBeat);
      }
      if (onTick) {
        const at = { bar: position.bar % bars.length, step, countIn };
        clock.later(time, () => onTick(at));
      }
      if (beat >= 0) {
        const now = { ...position, beat, countIn };
        clock.later(time, () => onBeat?.(now));
      }
      step += 1;
      if (step < steps) return;
      step = 0;
      if (countIn) {
        countIn = false;
        return;
      }
      position = nextBar(position, bars.length, repeat);
      if (position === null && jumpTo === null) {
        clock.later(time + 60 / bpm / s.perBeat, () => {
          clock.stop();
          onEnd?.();
        });
      } else position ??= { stage: jumpTo, bar: 0 };
    },
  });

  return {
    get running() {
      return clock.running;
    },
    setBpm(v) {
      bpm = v;
    },
    setRepeat(v) {
      repeat = v;
    },
    /** Takes effect at the next bar line. */
    goTo(stage) {
      jumpTo = stage;
    },
    start(stage = 0) {
      position = { stage, bar: 0 };
      step = 0;
      countIn = true;
      jumpTo = null;
      return clock.start();
    },
    stop: () => clock.stop(),
    close: () => clock.close(),
  };
}

let ear = null;

/** Plays note groups one after another, for the ear questions. Returns false without Web Audio. */
export async function playGroups(groups) {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return false;
  ear?.close();
  ear = new Audio();
  await ear.resume();
  const gap = groups.length > 4 ? 0.35 : 0.9;
  groups.forEach((notes, i) => {
    for (const note of notes) tone(ear, ear.currentTime + 0.05 + i * gap, note, { type: 'triangle', peak: 0.4 / notes.length, length: gap * 1.3, cutoff: 3000 });
  });
  return true;
}

/** One strummed chord, or a single reference note. Returns false without Web Audio. */
export async function playStrum(notes) {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return false;
  ear?.close();
  ear = new Audio();
  await ear.resume();
  strum(ear, ear.currentTime + 0.05, notes, notes.length > 1 ? 0.3 : 0.5, 2);
  return true;
}

export function stopGroups() {
  ear?.close();
  ear = null;
}
