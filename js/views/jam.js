// The jam sequence: a chord chart that follows the app's band through four stages.
import { h, icon, button, toast } from '../ui.js';
import { createBand, barsPerStage, STAGES, STYLES } from '../jam.js';
import { clampBpm } from '../metronome.js';

const LISTEN = 'Don’t play yet. Listen to the loop and count the bars.';
const OWN = 'The chords are hidden now. Keep your place and use what you just practised.';

export function jamPanel(instrument, jam, { quiet }) {
  const cues = { listen: LISTEN, simple: jam.simple, skill: jam.skill, own: OWN };
  let stage = 0;
  let repeat = false;
  let bpm = jam.bpm;

  const cells = jam.bars.map((chord, i) => h('li', { class: jam.mark.includes(i) ? 'marked' : '' }, h('span', { class: 'chord', translate: 'no' }, chord), jam.mark.includes(i) && h('span', { class: 'sr-only' }, ' (use the new skill here)')));
  const beats = jam.style.groups?.length ?? 4;
  const names = jam.stageNames ?? STAGES.map((s) => s.name);
  const chart = h('ol', { class: 'chart-bars', 'aria-label': `Chord chart, ${beats} beats to a bar` }, cells);
  const dots = h('div', { class: 'beats', 'aria-hidden': 'true' }, Array.from({ length: beats }, () => h('i')));
  const cue = h('p', { class: 'cue', 'aria-live': 'polite' });
  const where = h('p', { class: 'muted' });
  const tempo = h('output', { class: 'jam-bpm' });

  const band = createBand({
    bars: jam.bars,
    style: jam.style,
    instrument,
    voicings: jam.voicings,
    onBeat: ({ stage: at, bar, beat, countIn }) => {
      [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === beat));
      if (countIn) {
        where.textContent = `Count in: ${beat + 1}`;
        return;
      }
      if (at !== stage) show(at);
      cells.forEach((cell, i) => cell.classList.toggle('now', i === bar % jam.bars.length));
      where.textContent = `Bar ${bar + 1} of ${barsPerStage(jam.bars.length)}`;
    },
    onEnd: () => {
      sync();
      where.textContent = 'That’s all four stages. Run it again, or tick Done.';
    },
  });
  band.setBpm(bpm);

  const tabs = STAGES.map((s, i) =>
    h('button', {
      type: 'button',
      onclick: () => {
        show(i);
        band.goTo(i);
      },
    }, h('span', { class: 'stage-n' }, String(i + 1)), names[i]));

  function show(index) {
    stage = index;
    const { key } = STAGES[index];
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === index)));
    chart.dataset.stage = key;
    cue.textContent = cues[key];
    next.disabled = index === STAGES.length - 1;
  }

  const setBpm = (value) => {
    bpm = clampBpm(value);
    band.setBpm(bpm);
    tempo.textContent = `${bpm}\u00a0BPM`;
  };

  const toggle = h('button', { type: 'button', class: 'btn btn-accent' });
  const sync = () => {
    toggle.replaceChildren(h('span', {}, band.running ? 'Stop' : 'Start the band'), icon(band.running ? 'stop' : 'play'));
    if (!band.running) {
      [...dots.children].forEach((dot) => dot.classList.remove('on'));
      cells.forEach((cell) => cell.classList.remove('now'));
    }
  };
  const stop = () => {
    band.stop();
    sync();
    where.textContent = '';
  };
  toggle.addEventListener('click', async () => {
    if (band.running) return stop();
    quiet?.();
    if (!(await band.start(stage))) toast('This browser can’t play the band. Try another browser.');
    sync();
  });

  const loop = h('button', {
    type: 'button',
    class: 'btn btn-line',
    'aria-pressed': 'false',
    onclick: () => {
      repeat = !repeat;
      band.setRepeat(repeat);
      loop.setAttribute('aria-pressed', String(repeat));
    },
  }, h('span', {}, 'Repeat stage'));

  const next = button('Next stage', {
    variant: 'line',
    onclick: () => {
      const to = Math.min(stage + 1, STAGES.length - 1);
      show(to);
      band.goTo(to);
    },
  });

  show(0);
  setBpm(bpm);
  sync();

  const el = h('div', { class: 'jam' },
    h('p', { class: 'meta' }, `${jam.name ?? STYLES[jam.style].name} · ${jam.style.own ? 'Listen plays the line, then the band leaves your part out' : jam.voicings ? 'Listen plays your shapes, then the band leaves your part out' : 'the band leaves your part out'}`),
    h('div', { class: 'stages', role: 'group', 'aria-label': 'Stage' }, tabs),
    cue,
    chart,
    dots,
    where,
    h('div', { class: 'jam-tempo' },
      h('button', { type: 'button', class: 'step', 'aria-label': 'Lower band tempo by 4', onclick: () => setBpm(bpm - 4) }, '−4'),
      tempo,
      h('button', { type: 'button', class: 'step', 'aria-label': 'Raise band tempo by 4', onclick: () => setBpm(bpm + 4) }, '+4')),
    toggle,
    h('div', { class: 'targets' }, loop, next));

  return { el, stop, close: () => band.close() };
}
