// The groove course's tab format: what to play, on which step of the bar. Pure, so it can be tested.
//   step:STRINGfret[flags][*length]   e.g. "0:E0*3 3:Ax 4:A2>"   bars are separated by |
// x is a muted (dead) note. Flags: > accent, / slide in, h hammer on, p pop, s slap, ~ passing note.
import { NOTE_NAMES } from './quiz.js';

export const STRING_NAMES = ['E', 'A', 'D', 'G'];
const OPEN = [28, 33, 38, 43];
const MAX_FRET = 15;
const NOTE = /^(\d+):([EADG])(x|\d{1,2})([>/hps~]*)(?:\*(\d+))?$/;
const FLAG_WORDS = { '>': 'accent', '/': 'slide in', h: 'hammer on', p: 'pop', s: 'slap', '~': '' };

function parseBar(text, steps) {
  const notes = text.trim().split(/\s+/).map((token) => {
    const match = NOTE.exec(token);
    if (!match) throw new Error(`Bad note: "${token}"`);
    const [, step, string, fret, flags, len] = match;
    if (Number(step) >= steps) throw new Error(`Step past the bar: ${token}`);
    if (Number(fret) > MAX_FRET) throw new Error(`Fret too high: ${token}`);
    return { step: Number(step), string: STRING_NAMES.indexOf(string), fret: fret === 'x' ? null : Number(fret), flags, len: len ? Number(len) : 0 };
  });
  notes.forEach((note, i) => {
    const until = notes[i + 1]?.step ?? steps;
    if (until <= note.step) throw new Error(`Notes out of order in "${text}"`);
    note.len ||= until - note.step;
    if (note.step + note.len > until) throw new Error(`Notes overlap in "${text}"`);
  });
  return notes;
}

export const parseTab = (text, steps) => text.split('|').map((bar) => parseBar(bar, steps));

export const noteMidi = ({ string, fret }) => (fret === null ? null : OPEN[string] + fret);

export const noteName = (note) => (note.fret === null ? 'x' : NOTE_NAMES[noteMidi(note) % 12]);

// Meters the course uses. A step is the smallest slot you can play on; groups are the counted beats.
const METERS = {
  '4/4': { name: '4/4', perBeat: 4, groups: [4, 4, 4, 4] },
  swing: { name: '4/4, swung', perBeat: 3, groups: [3, 3, 3, 3] },
  '12/8': { name: '12/8', perBeat: 3, groups: [3, 3, 3, 3] },
  '3/4': { name: '3/4, swung', perBeat: 3, groups: [3, 3, 3] },
  '7/4': { name: '7/4', perBeat: 2, groups: [2, 2, 2, 2, 2, 2, 2] },
  '7/8': { name: '7/8, counted 3+2+2', perBeat: 2, groups: [3, 2, 2] },
  '9/8': { name: '9/8, counted 2+2+2+3', perBeat: 2, groups: [2, 2, 2, 3] },
};

export function meterOf(key) {
  const meter = METERS[key];
  if (!meter) throw new Error(`Unknown meter: ${key}`);
  return { ...meter, steps: meter.groups.reduce((a, b) => a + b, 0) };
}

/** What you say on each step: "1 e & a" for sixteenths, "1 & a" for triplets, or counting inside each group. */
export function countLabels({ perBeat, groups }) {
  const inside = { 4: ['e', '&', 'a'], 3: ['&', 'a'] }[perBeat];
  return groups.flatMap((size, beat) => Array.from({ length: size }, (_, i) => {
    if (inside && size === perBeat) return i ? inside[i - 1] : String(beat + 1);
    if (groups.every((g) => g === 2)) return i ? '&' : String(beat + 1);
    return String(i + 1);
  }));
}

/** Where each counted beat begins, from the grouping of steps, e.g. [2, 2, 3]. */
export const beatStarts = (groups) => groups.map((_, i) => groups.slice(0, i).reduce((a, b) => a + b, 0));

/** The tab as sentences, for people who cannot see the grid. */
export function spokenTab(bars) {
  return bars.map((bar, i) => `${bars.length > 1 ? `Bar ${i + 1}. ` : ''}${bar.map((n) => {
    const where = n.fret === null ? `muted ${STRING_NAMES[n.string]} string` : n.fret === 0 ? `open ${STRING_NAMES[n.string]} string` : `${STRING_NAMES[n.string]} string fret ${n.fret}`;
    const extra = [...n.flags].map((f) => FLAG_WORDS[f]).filter(Boolean);
    return `step ${n.step + 1}: ${[where, ...extra].join(', ')}`;
  }).join('; ')}.`).join(' ');
}

// "G♯" and "A♭" are the same fret.
const pitchClass = (name) => (NOTE_NAMES.indexOf(name[0]) + (name[1] === '♯' ? 1 : name[1] === '♭' ? 11 : 0)) % 12;

/** Notes that do not belong to `allowed` ("E G A"), and jumps no hand can make in one step. */
export function tabProblems(bars, allowed) {
  const set = new Set(allowed.split(' ').map(pitchClass));
  const problems = [];
  for (const bar of bars) {
    bar.forEach((note, i) => {
      if (note.fret === null) return;
      if (!note.flags.includes('~') && !set.has(noteMidi(note) % 12)) problems.push(`${noteName(note)} is not one of ${allowed} (step ${note.step})`);
      const next = bar[i + 1];
      if (next?.fret && note.fret && next.step - note.step === 1 && !next.flags.includes('/') && Math.abs(next.fret - note.fret) > 5) problems.push(`jump of more than 5 frets at step ${next.step}`);
    });
  }
  return problems;
}
