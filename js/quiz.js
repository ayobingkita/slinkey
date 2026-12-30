// Pure quiz rules: option order, comeback questions, and answers that can be worked out from music itself.
import { parseChord, chordNotes } from './jam.js';

export const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const OPEN_STRINGS = { guitar: [40, 45, 50, 55, 59, 64], bass: [28, 33, 38, 43] };
const INTERVALS = ['Unison', 'Minor second', 'Major second', 'Minor third', 'Major third', 'Fourth', 'Tritone', 'Fifth', 'Minor sixth', 'Major sixth', 'Minor seventh', 'Major seventh', 'Octave'];
const NUMERALS = { 0: 'I', 2: 'II', 3: '♭III', 4: 'III', 5: 'IV', 7: 'V', 8: '♭VI', 9: 'VI', 10: '♭VII' };
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11, 12], minor: [0, 2, 3, 5, 7, 8, 10, 12], dorian: [0, 2, 3, 5, 7, 9, 10, 12], mixolydian: [0, 2, 4, 5, 7, 9, 10, 12] };
const QUALITY_NAMES = { '4,7': 'Major', '3,7': 'Minor', '4,7,10': 'Dominant 7th', '4,7,11': 'Major 7th', '3,7,10': 'Minor 7th', '2,7': 'Sus2', '5,7': 'Sus4', '4,7,14': 'Add 9', '3,7,14': 'Minor add 9', '3,6,10': 'Half-diminished' };

export function shuffledOrder(length, random = Math.random) {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const same = (a, b) => a.instrument === b.instrument && a.session === b.session && a.q === b.q;

/** The comeback list after one answer: right removes the question, wrong sends it to the back. */
export function recordAnswer(review, instrument, session, q, right) {
  const item = { instrument, session, q };
  const rest = review.filter((r) => !same(r, item));
  return right ? rest : [...rest, item];
}

export const dueReviews = (review, instrument, session, max = 2) =>
  review.filter((r) => r.instrument === instrument && r.session !== session).slice(0, max);

export const fretNote = (instrument, string, fret) => NOTE_NAMES[(OPEN_STRINGS[instrument][string] + fret) % 12];

const quality = (chord) => QUALITY_NAMES[parseChord(chord).tones.slice(1).join()];

/** The correct label for a sound question. */
export function expected(sound) {
  switch (sound.kind) {
    case 'quality':
      return quality(sound.chord);
    case 'interval':
      return INTERVALS[sound.semitones];
    case 'mode':
      return sound.mode[0].toUpperCase() + sound.mode.slice(1);
    case 'progression': {
      const home = parseChord(sound.chords[0]).root;
      return sound.chords.map((c) => {
        const { root, tones } = parseChord(c);
        const numeral = NUMERALS[(root - home + 12) % 12];
        return tones[1] === 3 ? numeral.toLowerCase() : numeral;
      }).join(' ');
    }
    case 'key': {
      const { root, tones } = parseChord(sound.chords.at(-1));
      return `${NOTE_NAMES[root]}${tones[1] === 3 ? ' minor' : ''}`;
    }
    default:
      throw new Error(`Unknown sound: ${sound.kind}`);
  }
}

/** Groups of MIDI notes, played one after another. */
export function soundGroups(sound) {
  if (sound.kind === 'quality') return [chordNotes(sound.chord, 52)];
  if (sound.kind === 'interval') return [[sound.root], [sound.root + sound.semitones]];
  if (sound.kind === 'mode') return SCALES[sound.mode].map((s) => [sound.root + s]);
  return sound.chords.map((c) => chordNotes(c, 52));
}
