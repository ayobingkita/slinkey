// The course drawn as one long neck: 24 frets, a fret per session.
import { h, icon } from '../ui.js';
import { completed, nextSession, TOTAL_SESSIONS } from '../schedule.js';
import { COURSE, BLOCKS } from '../course.js';
import { instrumentSwitch } from './today.js';

export function neckView({ state, commit, render }) {
  const { instrument, log } = state;
  const done = completed(log, instrument);
  const next = nextSession(log, instrument);
  const stringCount = instrument === 'bass' ? 4 : 6;

  const fret = (s) => {
    const status = done.has(s.n) ? 'done' : s.n === next ? 'next' : 'todo';
    const double = s.checkpoint;
    return h('li', { class: `neck-fret ${status}` },
      h('a', { href: `#session/${instrument}/${s.n}`, 'data-key': `fret-${s.n}` },
        h('span', { class: 'board', 'aria-hidden': 'true' },
          Array.from({ length: stringCount }, () => h('i', { class: 'wire' })),
          h('span', { class: `inlay${double ? ' double' : ''}` }, h('b'), double && h('b'))),
        h('span', { class: 'fret-text' },
          h('span', { class: 'fret-title' }, s.title),
          h('span', { class: 'fret-meta' }, `Session ${s.n}${s.checkpoint ? ' · record yourself' : ''} · ${status === 'done' ? 'done' : status === 'next' ? 'up next' : `${s.video.minutes} min video`}`)),
        status === 'done' ? icon('check') : icon('arrow')));
  };

  const el = h('div', { class: 'page neck-page' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Your course'), instrumentSwitch(state, commit, render)),
    h('p', { class: 'lede' }, `${done.size} of ${TOTAL_SESSIONS} frets played. Go in order, or open any session.`),
    h('div', { class: 'blocks' }, BLOCKS.map((block, b) =>
      h('section', { class: 'block' },
        h('h2', {}, block.name),
        h('p', { class: 'muted' }, block.aim),
        h('ol', { class: 'neck', start: b * 4 + 1 }, COURSE[instrument].filter((s) => s.block === b).map(fret))))));

  return { el, title: 'Course' };
}
