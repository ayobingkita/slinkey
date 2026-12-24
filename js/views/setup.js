import { h, button, segmented, strings, pluck, toast } from '../ui.js';
import { setGoal } from '../schedule.js';
import { MINUTES } from '../store.js';
import { importBackup } from './progress.js';

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Weekday chips shared by setup and settings. */
export function dayPicker(selected, onchange) {
  const days = new Set(selected);
  const count = h('p', { class: 'muted', 'aria-live': 'polite' });
  const describe = () => {
    count.textContent = days.size ? `${days.size} ${days.size === 1 ? 'day' : 'days'} a week` : 'Pick at least one day.';
  };
  const chips = DAY_NAMES.map((name, i) =>
    h('button', {
      type: 'button',
      class: 'day-chip',
      'aria-pressed': String(days.has(i)),
      'data-key': `day-${i}`,
      onclick: (event) => {
        if (days.has(i)) days.delete(i);
        else days.add(i);
        event.currentTarget.setAttribute('aria-pressed', String(days.has(i)));
        describe();
        onchange([...days].sort());
      },
    }, name));
  describe();
  return h('div', {}, h('div', { class: 'day-chips', role: 'group', 'aria-label': 'Practice days' }, chips), count);
}

export function setupView({ state, today, commit, go }) {
  let weekdays = [...state.weekdays];
  const art = strings(state.instrument);
  const start = button('Start practising', {
    variant: 'accent',
    iconName: 'arrow',
    onclick: () => {
      state.weekdays = weekdays;
      if (!state.log.length) state.since = today;
      state.goalHistory = setGoal(state.goalHistory, today, weekdays.length);
      state.setup = true;
      commit();
      go('#today');
    },
  });

  const el = h('div', { class: 'page setup' },
    h('header', { class: 'band' },
      art,
      h('h1', {}, 'Set your week'),
      h('p', {}, 'Pick what you are playing and which days. You can change all of it later.')),
    h('section', {},
      h('h2', {}, 'Instrument'),
      segmented('Instrument', [['guitar', 'Guitar'], ['bass', 'Bass']], state.instrument, (value) => {
        state.instrument = value;
        document.documentElement.dataset.instrument = value;
        art.replaceChildren(...strings(value).children);
        pluck(art);
        commit();
      }, 'instrument')),
    h('section', {},
      h('h2', {}, 'Practice days'),
      dayPicker(weekdays, (days) => {
        weekdays = days;
        start.disabled = !days.length;
      })),
    h('section', {},
      h('h2', {}, 'Minutes per session'),
      segmented('Minutes per session', MINUTES.map((m) => [m, `${m}`]), state.minutes, (value) => {
        state.minutes = value;
        commit();
      }, 'minutes')),
    h('div', { class: 'actions' }, start),
    h('p', { class: 'muted' }, 'Moving from another phone? ', importBackup(() => {
      toast('Backup restored.');
      go('#today');
    })));

  return { el, title: 'Set up' };
}
