import { h, icon, linkButton, segmented, strings, pluck, formatDate, capital } from '../ui.js';
import { weekSummary, weekStart, streak, nextSession, completed, nextPlannedDay, TOTAL_SESSIONS } from '../schedule.js';
import { getSession, BLOCKS } from '../course.js';

export function instrumentSwitch(state, commit, render) {
  return segmented('Instrument', [['guitar', 'Guitar'], ['bass', 'Bass']], state.instrument, (value) => {
    state.instrument = value;
    commit();
    render();
  }, 'instrument');
}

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
  const { instrument, log } = state;
  const week = weekSummary(state, weekStart(today), today);
  const doneToday = log.some((e) => e.date === today);
  const playedThisToday = log.some((e) => e.date === today && e.instrument === instrument);
  const n = nextSession(log, instrument);
  const session = n && getSession(instrument, n);
  const done = completed(log, instrument);
  const weeks = streak(log, state.goalHistory, today);
  const art = strings(instrument);
  const resuming = state.draft?.date === today && state.draft.instrument === instrument && state.draft.session === n && (Object.values(state.draft.checks).some(Boolean) || Object.keys(state.draft.answers).length > 0);

  const hero = h('article', { class: 'band hero', onpointerdown: () => pluck(art) },
    art,
    session
      ? [
          h('p', { class: 'status' }, doneToday ? [icon('check'), ' Practised today. Keep going if you like.'] : `${formatDate(today, 'long')}, ${formatDate(today, 'date')}`),
          h('h2', {}, session.title),
          h('p', { class: 'meta' }, `Session ${n} of ${TOTAL_SESSIONS} · ${BLOCKS[session.block].name} · ${state.minutes} min`),
          h('p', { class: 'goal' }, session.goal),
          h('div', { class: 'actions' },
            linkButton(resuming ? 'Resume session' : playedThisToday ? 'Play the next one' : 'Start session', `#session/${instrument}/${n}`, { variant: 'accent' })),
        ]
      : [
          h('h2', {}, 'Course complete'),
          h('p', { class: 'goal' }, `All ${TOTAL_SESSIONS} ${instrument} sessions are done. Switch instrument, or revisit any session.`),
          h('div', { class: 'actions' }, linkButton('Revisit the course', '#course', { variant: 'accent' })),
        ]);

  const ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' },
    Array.from({ length: TOTAL_SESSIONS }, (_, i) => h('i', { class: done.has(i + 1) ? 'on' : i + 1 === n ? 'next' : '' })));

  const el = h('div', { class: 'page today' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Today'), instrumentSwitch(state, commit, render)),
    hero,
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
        h('h2', {}, `${capital(instrument)} course`),
        ticks,
        h('p', {}, `${done.size} of ${TOTAL_SESSIONS} sessions done`, icon('arrow')))));

  requestAnimationFrame(() => pluck(art));
  return { el, title: 'Today' };
}
