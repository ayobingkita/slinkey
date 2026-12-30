// The songwriter's sketchpad: put course shapes in a row, hear them looped, keep the ideas you like.
// The sketch being edited is saved on every change, so leaving the page never loses it.
import { h, icon, button, confirmButton, linkButton, toast, newId } from '../ui.js';
import { COURSE } from '../course.js';
import { createBand, stopGroups, STYLES } from '../jam.js';
import { TUNINGS, shapeNotes } from '../voicing.js';
import { MAX_BARS } from '../store.js';
import { clampBpm } from '../metronome.js';
import { chordCard, hear } from './chord.js';

const blank = () => ({ id: '', name: '', note: '', tuning: 'std', style: 'ballad', bpm: 80, bars: [], dirty: false });
const copy = (sketch) => ({ ...sketch, bars: sketch.bars.map((b) => ({ ...b })) });

// Which session's shapes are on show. Remembered while the app is open.
let from = 1;

export function sketchView({ state, commit }) {
  let sketch = copy(state.sketch ?? blank());
  let band = null;
  let cells = [];

  const save = () => {
    sketch.dirty = sketch.bars.length > 0 || Boolean(sketch.name || sketch.note);
    state.sketch = copy(sketch);
    commit();
  };

  // ---- Playing ----
  const toggle = h('button', { type: 'button', class: 'btn btn-accent', 'data-key': 'loop' });
  const sync = () => {
    toggle.replaceChildren(h('span', {}, band ? 'Stop' : 'Play the loop'), icon(band ? 'stop' : 'play'));
    toggle.disabled = !sketch.bars.length;
    if (!band) cells.forEach((cell) => cell.classList.remove('now'));
  };
  const stop = () => {
    band?.close();
    band = null;
    sync();
  };
  toggle.addEventListener('click', async () => {
    if (band) return stop();
    stopGroups();
    band = createBand({
      bars: sketch.bars.map((b) => b.name),
      style: sketch.style,
      instrument: 'guitar',
      voicings: sketch.bars.map((b) => shapeNotes(b.frets, sketch.tuning, b.capo)),
      onBeat: ({ bar, countIn }) => {
        if (!countIn) cells.forEach((cell, i) => cell.classList.toggle('now', i === bar % sketch.bars.length));
      },
    });
    band.setBpm(sketch.bpm);
    band.setRepeat(true);
    const started = band.start(0);
    sync();
    if (!(await started)) {
      toast('This browser can’t play the band. Try another browser.');
      stop();
    }
  });

  // ---- The row of bars ----
  const barList = h('ol', { class: 'sketch-bars', 'aria-label': 'Your bars' });
  const barHint = h('p', { class: 'muted', 'aria-live': 'polite' });
  const clearHost = h('div', {});

  const change = (bars, focusKey) => {
    stop();
    sketch.bars = bars;
    save();
    drawBars();
    if (focusKey) (el.querySelector(`[data-key="${focusKey}"]:not(:disabled)`) ?? toggle).focus();
  };
  const shift = (i, by) => {
    const bars = [...sketch.bars];
    [bars[i], bars[i + by]] = [bars[i + by], bars[i]];
    const to = i + by;
    const edge = to === 0 ? 'later' : to === bars.length - 1 ? 'earlier' : by < 0 ? 'earlier' : 'later';
    change(bars, `${edge}-${to}`);
  };
  const small = (label, text, key, onclick, disabled = false) => h('button', { type: 'button', class: 'step', 'aria-label': label, 'data-key': key, disabled, onclick }, text);

  function drawBars() {
    cells = sketch.bars.map((bar, i) => h('li', {},
      h('span', { class: 'chord', translate: 'no' }, bar.name),
      h('span', { class: 'muted' }, bar.capo ? `capo ${bar.capo}` : bar.frets),
      h('span', { class: 'bar-tools' },
        small(`Move bar ${i + 1}, ${bar.name}, earlier`, '←', `earlier-${i}`, () => shift(i, -1), i === 0),
        small(`Remove bar ${i + 1}, ${bar.name}`, '×', `remove-${i}`, () => change(sketch.bars.filter((_, at) => at !== i), `remove-${Math.min(i, sketch.bars.length - 2)}`)),
        small(`Move bar ${i + 1}, ${bar.name}, later`, '→', `later-${i}`, () => shift(i, 1), i === sketch.bars.length - 1))));
    barList.replaceChildren(...cells);
    barHint.textContent = sketch.bars.length
      ? `${sketch.bars.length} of ${MAX_BARS} bars, four beats each.`
      : 'No chords yet. Tap a shape below to add one.';
    clearHost.replaceChildren(sketch.bars.length ? confirmButton('Clear bars', 'Tap again to clear', () => change([], 'from')) : '');
    tuning.disabled = sketch.bars.length > 0;
    sync();
  }

  // ---- Settings ----
  const select = (id, options, value, onchange) => {
    const node = h('select', { id, name: id, autocomplete: 'off', 'data-key': id, onchange: (e) => onchange(e.target.value) },
      options.map(([v, text]) => h('option', { value: v }, text)));
    node.value = value;
    return node;
  };
  const tuning = select('tuning', Object.entries(TUNINGS).map(([key, t]) => [key, t.name]), sketch.tuning, (value) => {
    sketch.tuning = value;
    save();
    drawPalette();
  });
  const style = select('feel', Object.entries(STYLES).map(([key, s]) => [key, s.name]), sketch.style, (value) => {
    stop();
    sketch.style = value;
    save();
  });
  const tempo = h('output', { class: 'jam-bpm' }, `${sketch.bpm}\u00a0BPM`);
  const nudge = (by) => {
    sketch.bpm = clampBpm(sketch.bpm + by);
    tempo.textContent = `${sketch.bpm}\u00a0BPM`;
    band?.setBpm(sketch.bpm);
    save();
  };

  // ---- Shapes to choose from ----
  const paletteHost = h('div', { class: 'palette' });
  function drawPalette() {
    const sessions = COURSE.chords.filter((s) => s.tuning === sketch.tuning);
    const current = sessions.find((s) => s.n === from) ?? sessions[0];
    const grid = h('div', { class: 'chord-grid' });
    const show = (session) => grid.replaceChildren(...session.shapes.map((shape) => chordCard(shape, sketch.tuning, {
      action: 'Add',
      onPick: () => {
        if (sketch.bars.length >= MAX_BARS) return toast(`A sketch holds ${MAX_BARS} bars. Remove one first.`);
        const { name, frets, capo } = shape;
        change([...sketch.bars, { name, frets, capo }]);
        hear(shapeNotes(frets, sketch.tuning, capo));
      },
    })));
    const picker = select('from', sessions.map((s) => [String(s.n), `${s.n}. ${s.title}`]), String(current.n), (value) => {
      from = Number(value);
      show(sessions.find((s) => s.n === from));
    });
    show(current);
    paletteHost.replaceChildren(h('label', { for: 'from' }, 'Shapes from session'), picker, grid);
  }

  // ---- Keeping ideas ----
  const name = h('input', { id: 'sketch-name', name: 'sketch-name', autocomplete: 'off', maxlength: '60', placeholder: 'e.g. Rainy verse…' });
  const note = h('textarea', { id: 'sketch-note', name: 'sketch-note', autocomplete: 'off', rows: '3', maxlength: '500', placeholder: 'e.g. Lyric idea, what comes next…' });
  name.value = sketch.name;
  note.value = sketch.note;
  name.addEventListener('input', () => {
    sketch.name = name.value;
    save();
  });
  note.addEventListener('input', () => {
    sketch.note = note.value;
    save();
  });

  const open = (next) => {
    stop();
    sketch = copy(next);
    state.sketch = copy(sketch);
    commit();
    name.value = sketch.name;
    note.value = sketch.note;
    tuning.value = sketch.tuning;
    style.value = sketch.style;
    tempo.textContent = `${sketch.bpm}\u00a0BPM`;
    drawBars();
    drawPalette();
    drawSaved();
    name.focus();
  };

  const keep = () => {
    if (!sketch.bars.length) return toast('Add at least one chord before saving.');
    sketch.id ||= newId();
    sketch.name = name.value.trim() || 'Untitled sketch';
    name.value = sketch.name;
    sketch.dirty = false;
    const { dirty, ...entry } = copy(sketch);
    state.sketches = [entry, ...state.sketches.filter((s) => s.id !== entry.id)];
    state.sketch = copy(sketch);
    commit();
    drawSaved();
    toast('Sketch saved.');
  };

  // Loading over unsaved work takes a second tap.
  const guarded = (label, context, action) => () => (sketch.dirty
    ? confirmButton(label, 'Tap again: unsaved changes go', action, { context })
    : h('button', { type: 'button', class: 'btn btn-line', onclick: action }, label, context && h('span', { class: 'sr-only' }, ` ${context}`)));

  const savedHost = h('div', {});
  const newHost = h('div', {});
  let shownDirty = null;

  function drawNew() {
    shownDirty = sketch.dirty;
    newHost.replaceChildren(guarded('New sketch', '', () => open(blank()))());
  }

  function drawSaved() {
    drawNew();
    savedHost.replaceChildren(state.sketches.length
      ? h('ul', { class: 'log' }, state.sketches.map((s, i) => {
        const openHost = h('span', { class: 'open-host' }, guarded('Open', s.name, () => open({ ...s, dirty: false }))());
        openHost.dataset.sketch = String(i);
        return h('li', {},
          h('div', {},
            h('span', { class: 'link-title' }, s.name),
            h('span', { class: 'muted' }, [TUNINGS[s.tuning].name, `${s.bpm}\u00a0BPM`, s.bars.map((b) => b.name).join(' ')].join(' · ')),
            s.note && h('q', {}, s.note)),
          h('div', { class: 'row-actions' }, openHost, confirmButton('Remove', 'Tap to remove', () => {
            state.sketches = state.sketches.filter((x) => x.id !== s.id);
            if (sketch.id === s.id) {
              sketch.id = '';
              save();
            }
            commit();
            drawSaved();
            const left = savedHost.querySelectorAll('[data-remove]');
            (left[Math.min(i, left.length - 1)] ?? name).focus();
          }, { context: s.name, 'data-remove': '' })));
      }))
      : h('p', { class: 'empty' }, 'Nothing saved yet.'));
  }

  const el = h('div', { class: 'page sketch' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Sketchpad'), linkButton('Chord course', '#course', { variant: 'line', iconName: null })),
    h('section', {},
      h('div', { class: 'sketch-settings' },
        h('div', {}, h('label', { for: 'tuning' }, 'Tuning'), tuning),
        h('div', {}, h('label', { for: 'feel' }, 'Feel'), style)),
      h('div', { class: 'jam-tempo' },
        h('button', { type: 'button', class: 'step', 'aria-label': 'Lower tempo by 4', onclick: () => nudge(-4) }, '−4'),
        tempo,
        h('button', { type: 'button', class: 'step', 'aria-label': 'Raise tempo by 4', onclick: () => nudge(4) }, '+4'))),
    h('section', {},
      h('h2', {}, 'Your bars'),
      barHint,
      barList,
      h('div', { class: 'actions' }, toggle, clearHost)),
    h('section', {}, h('h2', {}, 'Add chords'), paletteHost),
    h('section', { class: 'finish' },
      h('h2', {}, 'Keep it'),
      h('label', { for: 'sketch-name' }, 'Name'), name,
      h('label', { for: 'sketch-note' }, 'Note'), note,
      h('div', { class: 'actions' }, button('Save sketch', { variant: 'ink', onclick: keep }), newHost)),
    h('section', {}, h('h2', {}, 'Saved sketches'), savedHost));

  // Once there is something to lose, the buttons that replace the sketch start asking.
  el.addEventListener('input', () => sketch.dirty !== shownDirty && drawSaved());
  el.addEventListener('click', (event) => {
    if (!event.target.closest('.row-actions, .open-host') && sketch.dirty !== shownDirty) drawSaved();
  });

  drawBars();
  drawPalette();
  drawSaved();

  return {
    el,
    title: 'Sketchpad',
    cleanup() {
      stop();
      stopGroups();
    },
  };
}
