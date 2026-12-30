// The groove tab: a grid of strings and steps that plays itself and lights up where you are.
import { h, icon, button, toast } from '../ui.js';
import { createBand } from '../jam.js';
import { clampBpm } from '../metronome.js';
import { STRING_NAMES, countLabels, spokenTab } from '../groove.js';
import { bandBars } from '../grooves.js';

const MARKS = { '>': '>', '/': '/', h: 'h', p: 'p', s: 's' };

function grid(bars, meter) {
  const labels = countLabels(meter);
  const beatsAt = new Set(meter.groups.map((_, i) => meter.groups.slice(0, i).reduce((a, b) => a + b, 0)));
  const rows = [3, 2, 1, 0]; // G on top, as on tab paper
  const cells = [];
  const el = h('div', { class: 'tab-bars', 'aria-hidden': 'true' }, bars.map((bar, b) => {
    const at = cells.push({ notes: [], counts: [] }) - 1;
    const node = h('div', { class: 'tab-bar' });
    node.style.setProperty('--steps', meter.steps);
    const put = (child, row, column, span = 1) => {
      child.style.gridRow = row;
      child.style.gridColumn = `${column} / span ${span}`;
      node.append(child);
      return child;
    };
    rows.forEach((string, row) => {
      put(h('span', { class: 'tab-string' }, STRING_NAMES[string]), row + 1, 1);
      put(h('span', { class: 'tab-line' }), row + 1, 2, meter.steps);
    });
    for (const note of bar) {
      const mark = [...note.flags].map((f) => MARKS[f]).join('');
      cells[at].notes.push({
        step: note.step,
        end: note.step + note.len,
        node: put(h('span', { class: `tab-note${note.fret === null ? ' dead' : ''}` }, note.fret === null ? 'x' : String(note.fret), mark && h('sup', {}, mark)),
          rows.indexOf(note.string) + 1, note.step + 2, note.len),
      });
    }
    for (let step = 0; step < meter.steps; step += 1) {
      cells[at].counts.push(put(h('span', { class: `tab-count${beatsAt.has(step) ? ' beat' : ''}` }, labels[step]), 5, step + 2));
    }
    return h('div', {}, bars.length > 1 && h('p', { class: 'muted' }, `Bar ${b + 1}`), node);
  }));

  const light = (bar, step) => cells.forEach((cell, b) => {
    cell.notes.forEach((n) => n.node.classList.toggle('now', b === bar && step >= n.step && step < n.end));
    cell.counts.forEach((node, i) => node.classList.toggle('now', b === bar && i === step));
  });
  return { el, light };
}

/** One tab with its own player: the bass line over the style's drums, looping until stopped. */
export function tabPlayer({ session, jam, bars, targets, name, quiet }) {
  const view = grid(bars, session.meter);
  let bpm = session.drill.from;
  let touched = false;
  const tempo = h('output', { class: 'jam-bpm' });
  const toggle = h('button', { type: 'button', class: 'btn btn-accent', 'aria-label': `Play ${name}` });
  const band = createBand({
    bars: bars.map((_, i) => jam.bars[i]),
    style: jam.style,
    instrument: 'bass',
    voicings: bandBars(bars),
    onStep: ({ bar, step, countIn }) => {
      if (band.running && !countIn) view.light(bar, step);
    },
  });
  band.setRepeat(true);

  const setBpm = (value) => {
    bpm = clampBpm(value);
    band.setBpm(bpm);
    tempo.textContent = `${bpm}\u00a0BPM`;
  };
  const sync = () => {
    toggle.replaceChildren(h('span', {}, band.running ? 'Stop' : 'Hear it'), icon(band.running ? 'stop' : 'play'));
    toggle.setAttribute('aria-label', `${band.running ? 'Stop' : 'Play'} ${name}`);
    if (!band.running) view.light(-1, -1);
  };
  const stop = () => {
    band.stop();
    sync();
  };
  toggle.addEventListener('click', async () => {
    if (band.running) return stop();
    quiet(stop);
    touched = true;
    if (!(await band.start(0))) toast('This browser can’t play the groove. Try another browser.');
    sync();
  });
  setBpm(bpm);
  sync();

  const step = (delta, label) => h('button', {
    type: 'button',
    class: 'step',
    'aria-label': `${delta > 0 ? 'Raise' : 'Lower'} tempo of ${name} by ${Math.abs(delta)}`,
    onclick: () => {
      touched = true;
      setBpm(bpm + delta);
    },
  }, label);

  const el = h('div', { class: 'tab-player' },
    view.el,
    h('p', { class: 'sr-only' }, `${name}, ${session.meter.name}. ${spokenTab(bars)}`),
    h('div', { class: 'jam-tempo' }, step(-4, '−4'), tempo, step(4, '+4')),
    targets && h('div', { class: 'targets' },
      button(`Start at ${session.drill.from}`, { variant: 'line', onclick: () => setBpm(session.drill.from) }),
      button(`Target ${session.drill.to}`, { variant: 'line', onclick: () => setBpm(session.drill.to) })),
    toggle);

  return { el, stop, close: () => band.close(), used: () => (touched ? bpm : null) };
}

export const TAB_KEY = 'Each column is one count. A number is the fret, x is a muted note. > accent, / slide, h hammer on, s slap, p pop.';

const SOURCE_NOTES = {
  drum: 'No bass lesson was found for this rhythm, so the video is a drum lesson. The bass line here follows the drum’s low stroke: a starting point in this style.',
  starter: 'No written bass pattern was found to check this against. Treat it as a starting point in this style and let the recordings correct you.',
};

export const sourceNote = (session) => session.source && h('p', { class: 'source-note' }, SOURCE_NOTES[session.source]);
