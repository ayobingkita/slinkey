// Chord diagrams you can tap to hear, the retuning helper, and the hand-off to the sketchpad.
import { h, button, confirmButton, toast } from '../ui.js';
import { TUNINGS, parseFrets, shapeNotes, degree } from '../voicing.js';
import { NOTE_NAMES } from '../quiz.js';
import { playStrum } from '../jam.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, text) => {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text !== undefined) el.textContent = text;
  return el;
};

const x = (string) => 22 + string * 13;
const TOP = 18;
const ROW = 14;

/** A chord box, low string on the left. Under each string is the note's job in the chord. */
function fretboard({ name, frets, capo }, tuning) {
  const parsed = parseFrets(frets);
  const fretted = parsed.filter((f) => f > 0);
  const base = Math.max(0, ...fretted) > 5 ? Math.min(...fretted) : 1;
  const { strings } = TUNINGS[tuning];
  const root = svg('svg', { viewBox: '0 0 95 104', 'aria-hidden': 'true', class: 'box-art' });
  for (let row = 0; row <= 5; row += 1) root.append(svg('line', { x1: x(0), x2: x(5), y1: TOP + row * ROW, y2: TOP + row * ROW, class: row === 0 && base === 1 ? 'nut' : 'wire-line' }));
  if (base > 1) root.append(svg('text', { x: 0, y: TOP + 10, class: 'base' }, `${base}fr`));

  parsed.forEach((fret, i) => {
    root.append(svg('line', { x1: x(i), x2: x(i), y1: TOP, y2: TOP + 5 * ROW, class: 'wire-line' }));
    if (fret === null) {
      root.append(svg('text', { x: x(i), y: 12, class: 'mute' }, '×'));
      return;
    }
    const job = degree(name, strings[i] + fret + capo);
    const cls = job === 'R' ? 'dot-root' : 'dot-note';
    if (fret === 0) root.append(svg('circle', { cx: x(i), cy: 9, r: 3.2, class: 'open' }));
    else root.append(svg('circle', { cx: x(i), cy: TOP + (fret - base + 0.5) * ROW, r: 4.8, class: cls }));
    root.append(svg('text', { x: x(i), y: 100, class: job === 'R' ? 'job job-root' : 'job' }, job));
  });
  return root;
}

const spoken = (frets) => parseFrets(frets).map((f) => (f === null ? 'muted' : f === 0 ? 'open' : `fret ${f}`)).join(', ');

export function chordCard(shape, tuning, { onPick, action = 'Play' } = {}) {
  const capo = shape.capo ? `capo ${shape.capo}` : '';
  return h('button', {
    type: 'button',
    class: 'chord-card',
    'aria-label': `${action} ${shape.name}${capo ? `, ${capo}` : ''}. Low string to high: ${spoken(shape.frets)}`,
    onclick: onPick,
  },
    h('span', { class: 'chord', translate: 'no' }, shape.name),
    h('span', { class: 'capo' }, capo || '\u00a0'),
    fretboard(shape, tuning));
}

export async function hear(notes) {
  if (!(await playStrum(notes))) toast('This browser can’t play sounds. Try another browser.');
}

export function chordGrid(shapes, tuning, quiet) {
  return h('div', { class: 'chord-grid' }, shapes.map((shape) => chordCard(shape, tuning, {
    onPick: () => {
      quiet?.();
      hear(shapeNotes(shape.frets, tuning, shape.capo));
    },
  })));
}

const move = (steps) => (steps === 0 ? 'leave it' : `${steps < 0 ? 'down' : 'up'} ${Math.abs(steps)} half ${Math.abs(steps) === 1 ? 'step' : 'steps'}`);

/** Each string's target note, how far to turn it from standard, and a note to tune against. */
export function tuningHelper(tuning, quiet) {
  const { name, strings } = TUNINGS[tuning];
  const standard = TUNINGS.std.strings;
  const note = (midi) => NOTE_NAMES[midi % 12];
  return h('div', { class: 'tuner' },
    h('h3', {}, `Tune to ${name}`),
    h('ul', {}, strings.map((target, i) => h('li', {},
      h('span', {}, `String ${6 - i}: `, h('strong', { translate: 'no' }, note(target)), h('span', { class: 'muted' }, ` · ${move(target - standard[i])}`)),
      h('button', {
        type: 'button',
        class: 'btn btn-line',
        'aria-label': `Play ${note(target)} for string ${6 - i}`,
        onclick: () => {
          quiet?.();
          hear([target]);
        },
      }, 'Play')))),
    h('p', { class: 'muted' }, strings.some((t, i) => t > standard[i]) ? 'Turn slowly when tuning up, so the string does not snap. Go back to standard afterwards.' : 'Go back to standard tuning afterwards.'));
}

/** Copies a session's sequence into the sketchpad, asking first if that would replace unsaved work. */
export function sketchButton(ctx, session, jam) {
  const open = () => {
    ctx.state.sketch = {
      id: '',
      name: session.title,
      note: '',
      tuning: session.tuning,
      style: jam.style,
      bpm: jam.bpm,
      bars: jam.shapes.map(({ name, frets, capo }) => ({ name, frets, capo })),
      dirty: false,
    };
    ctx.commit();
    ctx.go('#sketch');
  };
  return ctx.state.sketch?.dirty
    ? confirmButton('Open in sketchpad', 'Tap again: replaces your unsaved sketch', open)
    : button('Open in sketchpad', { variant: 'line', iconName: 'arrow', onclick: open });
}
