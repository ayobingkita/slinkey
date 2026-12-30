// The course drawn as one long neck: 24 frets, a fret per session.
import { h, icon } from '../ui.js';
import { completed, nextSession, track, played, sessionsIn } from '../schedule.js';
import { COURSE, blocksFor } from '../course.js';
import { instrumentSwitch, sketchLink } from './today.js';

export function neckView({ state, commit, render }) {
  const { log } = state;
  const course = track(state);
  const chords = course === 'chords';
  const grooves = course === 'grooves';
  const total = sessionsIn(course);
  const done = completed(log, course);
  const next = nextSession(log, course);
  const stringCount = played(course) === 'bass' ? 4 : 6;

  const fret = (s) => {
    const status = done.has(s.n) ? 'done' : s.n === next ? 'next' : 'todo';
    const double = s.checkpoint;
    return h('li', { class: `neck-fret ${status}` },
      h('a', { href: `#session/${course}/${s.n}`, 'data-key': `fret-${s.n}` },
        h('span', { class: 'board', 'aria-hidden': 'true' },
          Array.from({ length: stringCount }, () => h('i', { class: 'wire' })),
          h('span', { class: `inlay${double ? ' double' : ''}` }, h('b'), double && h('b'))),
        h('span', { class: 'fret-text' },
          h('span', { class: 'fret-title' }, s.title),
          h('span', { class: 'fret-meta' }, `${grooves ? 'Groove' : 'Session'} ${s.n}${s.checkpoint ? ' · record yourself' : ''} · ${status === 'done' ? 'done' : status === 'next' ? 'up next' : `${s.video.minutes}\u00a0min video`}`)),
        status === 'done' ? icon('check') : icon('arrow')));
  };

  const el = h('div', { class: 'page neck-page' },
    h('header', { class: 'page-head' }, h('h1', {}, chords ? 'Chord course' : grooves ? 'Groove course' : 'Your course'), instrumentSwitch(state, commit, render)),
    h('p', { class: 'lede' }, `${done.size} of ${total} ${grooves ? 'grooves done. One a day is plenty' : 'sessions done. Go in order'}, or jump to any one.`),
    chords && sketchLink(),
    h('div', { class: 'blocks' }, blocksFor(course).map((block, b) =>
      h('section', { class: 'block' },
        h('h2', {}, block.name),
        h('p', { class: 'muted' }, block.aim),
        h('ol', { class: 'neck', start: COURSE[course].findIndex((s) => s.block === b) + 1 }, COURSE[course].filter((s) => s.block === b).map(fret))))));

  return { el, title: 'Course' };
}
