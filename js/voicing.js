// Guitar tunings and what a chord shape sounds: notes, each note's job, and whether the shape matches its name.
import { parseChord } from './jam.js';

// MIDI note of each open string, low to high.
export const TUNINGS = {
  std: { name: 'Standard', strings: [40, 45, 50, 55, 59, 64] },
  dropD: { name: 'Drop D', strings: [38, 45, 50, 55, 59, 64] },
  dadgad: { name: 'DADGAD', strings: [38, 45, 50, 55, 57, 62] },
  openD: { name: 'Open D', strings: [38, 45, 50, 54, 57, 62] },
  openC: { name: 'Open C', strings: [36, 43, 48, 55, 60, 64] },
};

const HIGHEST_FRET = 19;

/** 'x32010', or 'x-7-10-x-8-x' once a fret needs two digits. null if it is not six strings of frets. */
export function parseFrets(text) {
  const parts = String(text).includes('-') ? String(text).split('-') : [...String(text)];
  if (parts.length !== 6) return null;
  const frets = parts.map((p) => (p === 'x' ? null : /^\d{1,2}$/.test(p) && Number(p) <= HIGHEST_FRET ? Number(p) : NaN));
  return frets.some(Number.isNaN) ? null : frets;
}

/** MIDI notes of the strings that sound, low string first. */
export function shapeNotes(frets, tuning, capo = 0) {
  const { strings } = TUNINGS[tuning];
  return parseFrets(frets).flatMap((fret, i) => (fret === null ? [] : [strings[i] + fret + capo]));
}

/** What a note does in the chord: R, 3, ♭7, 9 … */
export function degree(name, midi) {
  const { root, tones } = parseChord(name);
  const minor = tones[1] === 3;
  const diminished = minor && tones[2] === 6;
  return [
    'R', '♭9', tones[1] === 2 ? '2' : '9', minor ? '♭3' : '♯9', '3', tones[1] === 5 ? '4' : '11',
    diminished ? '♭5' : '♯11', '5', '♭13', diminished ? '♭♭7' : tones.includes(21) ? '13' : '6', '♭7', '7',
  ][(midi - root + 120) % 12];
}

/** Why a shape would teach the wrong thing. Empty when it is right. */
export function shapeProblems({ name, frets, capo = 0 }, tuning) {
  const parsed = parseFrets(frets);
  if (!parsed) return [`${name}: frets "${frets}" are not six strings`];
  const { root, tones, bass = root } = parseChord(name);
  const notes = shapeNotes(frets, tuning, capo);
  const heard = new Set(notes.map((n) => n % 12));
  const allowed = new Set([...tones.map((t) => (root + t) % 12), bass]);
  // The fifth can be left out, and so can the ninth under an 11th or 13th.
  const optional = (t) => (t === 7 && tones.length > 2) || (t === 14 && (tones.includes(17) || tones.includes(21)));
  const fretted = parsed.filter((f) => f > 0);
  const lowest = Math.min(...fretted);

  const problems = [];
  if ([...heard].some((pc) => !allowed.has(pc))) problems.push(`${name} ${frets}: a note does not belong`);
  if (tones.some((t) => !optional(t) && !heard.has((root + t) % 12))) problems.push(`${name} ${frets}: a note is missing`);
  if (Math.min(...notes) % 12 !== bass) problems.push(`${name} ${frets}: wrong lowest note`);
  if (fretted.length && Math.max(...fretted) - lowest > 4) problems.push(`${name} ${frets}: too wide a stretch`);
  if (fretted.length > 4 && fretted.filter((f) => f > lowest).length > 3) problems.push(`${name} ${frets}: needs more than four fingers`);
  return problems;
}
