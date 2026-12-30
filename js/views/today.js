import { h, icon, linkButton, segmented, strings, pluck, formatDate, capital } from '../ui.js';
import { weekSummary, weekStart, streak, nextSession, completed, nextPlannedDay, track, played, sessionsIn } from '../schedule.js';
import { getSession, blocksFor } from '../course.js';

/** Anything worth coming back to in an unfinished session. */
const hasWork = (d) => Object.values(d.checks).some(Boolean) || Object.keys(d.answers).length > 0 ||
  Boolean(d.note || d.tempo || d.rating) || typeof d.advance === 'boolean';

export function instrumentSwitch(state, commit, render) {
  const instruments = segmented('Instrument', [['guitar', 'Guitar'], ['bass', 'Bass']], state.instrument, (value) => {
    state.instrument = value;
    commit();
    render();
  }, 'instrument');
  // Each instrument has one extra mode, with its own course.
  const [key, label] = state.instrument === 'guitar' ? ['songwriter', 'Songwriter mode'] : ['groove', 'Groove mode'];
  const mode = h('button', {
    type: 'button',
    class: 'mode-toggle',
    'aria-pressed': String(state[key]),
    'data-key': key,
    onclick: () => {
      state[key] = !state[key];
      commit();
      render();
    },
  }, h('span', { class: 'mode-knob', 'aria-hidden': 'true' }), h('span', {}, label));
  return h('div', { class: 'switches' }, instruments, mode);
}

export const sketchLink = () => h('a', { class: 'course-link', href: '#sketch' },
  h('h2', {}, 'Sketchpad'),
  h('p', {}, 'Put chords in a row, hear them and save your ideas', icon('arrow')));

export function weekStrip(week, since) {
  return h('ol', { class: 'week', 'aria-label': 'This week' }, week.days.map((d, i) => {
    const status = d.done ? 'done' : d.planned && d.key >= since ? (d.past ? 'missed' : 'planned') : 'rest';
    const dot = h('span', { class: 'dot' }, d.done && icon('check'));
    dot.style.setProperty('--i', i);
    return h('li', { class: `fret ${status}${d.today ? ' is-today' : ''}`, 'aria-label': `${formatDate(d.key, 'full')}${d.today ? ', today' : ''}: ${{ done: 'practised', rest: 'rest day' }[status] ?? status}`, 'aria-current': d.today ? 'date' : false },
      h('span', { class: 'fret-day', 'aria-hidden': 'true' }, formatDate(d.key, 'short')),
      dot,
      h('span', { class: 'fret-date', 'aria-hidden': 'true' }, formatDate(d.key, 'day')));
  }));
}

/** Today's groove, offered under the bass course. Opening it leaves the switch alone. */
function dailyCard(log, today) {
  const n = nextSession(log, 'grooves');
  const done = log.some((e) => e.date === today && e.instrument === 'grooves');
  if (!n) return null;
  const session = getSession('grooves', n);
  return h('a', { class: 'course-link daily', href: `#session/grooves/${n}` },
    h('h2', {}, 'Groove of the day'),
    h('p', {}, done ? `Today’s groove is done. Next: ${session.title}` : `${session.title}, ${session.region} · 20\u00a0min`, icon('arrow')));
}

function goalSentence(week, state, today, doneToday) {
  if (week.met) return 'Weekly goal met. Anything more is a bonus.';
  const need = week.goal - week.practiced;
  const open = week.days.filter((d) => d.key >= today && !d.done).length;
  if (need > open) return 'You can’t reach this week’s goal now, but practising still moves you through the course.';
  const next = nextPlannedDay(state.weekdays, today, doneToday);
  const when = next === today ? 'today' : next ? formatDate(next, 'long') : '';
  return `${need} more ${need === 1 ? 'day' : 'days'} to hit your goal.${when ? ` Next planned: ${when}.` : ''}`;
}

export function todayView({ state, today, commit, render }) {
  const { log } = state;
  const course = track(state);
  const chords = course === 'chords';
  const grooves = course === 'grooves';
  const total = sessionsIn(course);
  const unit = grooves ? 'Groove' : 'Session';
  const week = weekSummary(state, weekStart(today), today);
  const doneToday = log.some((e) => e.date === today);
  const playedThisToday = log.some((e) => e.date === today && e.instrument === course);
  const n = nextSession(log, course);
  const session = n && getSession(course, n);
  const done = completed(log, course);
  const weeks = streak(log, state.goalHistory, today);
  const art = strings(played(course));
  const resuming = state.draft?.date === today && state.draft.instrument === course && state.draft.session === n && hasWork(state.draft);

  const hero = h('article', { class: 'band hero', onpointerdown: () => pluck(art) },
    art,
    session
      ? [
          h('p', { class: 'status' }, grooves
            ? playedThisToday ? [icon('check'), ' Today’s groove is done. Come back tomorrow for the next one.'] : 'Today’s groove'
            : doneToday ? [icon('check'), ' Practised today. Keep going if you like.'] : `${formatDate(today, 'long')}, ${formatDate(today, 'date')}`),
          h('h2', {}, session.title),
          h('p', { class: 'meta' }, `${unit} ${n} of ${total} · ${blocksFor(course)[session.block].name} · ${grooves ? 20 : state.minutes}\u00a0min`),
          h('p', { class: 'goal' }, session.goal),
          h('div', { class: 'actions' },
            linkButton(resuming ? 'Resume session' : playedThisToday ? (grooves ? 'Play another' : 'Play the next one') : 'Start session', `#session/${course}/${n}`, { variant: 'accent' })),
        ]
      : [
          h('h2', {}, 'Course complete'),
          h('p', { class: 'goal' }, `All ${total} ${{ chords: 'chord sessions', grooves: 'grooves' }[course] ?? `${course} sessions`} are done. Switch course, or revisit any session.`),
          h('div', { class: 'actions' }, linkButton('Revisit the course', '#course', { variant: 'accent' })),
        ]);

  const ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' },
    Array.from({ length: total }, (_, i) => h('i', { class: done.has(i + 1) ? 'on' : i + 1 === n ? 'next' : '' })));

  const el = h('div', { class: 'page today' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Today'), instrumentSwitch(state, commit, render)),
    hero,
    course === 'bass' && dailyCard(log, today),
    h('section', { class: 'week-block' },
      h('div', { class: 'row-head' },
        h('h2', {}, 'This week'),
        h('p', { class: 'count' }, h('strong', {}, String(week.practiced)), ` of ${week.goal} ${week.goal === 1 ? 'day' : 'days'}`)),
      weekStrip(week, state.since),
      h('p', {}, goalSentence(week, state, today, doneToday))),
    h('section', { class: 'split' },
      h('div', { class: `streak${weeks ? ' lit' : ''}` },
        icon('flame'),
        h('div', {},
          h('h2', {}, weeks ? `${weeks}-week streak` : 'No streak yet'),
          h('p', {}, weeks ? 'Reach this week’s goal to keep it going.' : 'Reach your weekly goal once to start one.'))),
      h('a', { class: 'course-link', href: '#course' },
        h('h2', {}, chords ? 'Chord course' : grooves ? 'Groove course' : `${capital(course)} course`),
        ticks,
        h('p', {}, `${done.size} of ${total} ${grooves ? 'grooves' : 'sessions'} done`, icon('arrow'))),
      chords && sketchLink()));

  requestAnimationFrame(() => pluck(art));
  return { el, title: 'Today' };
}
