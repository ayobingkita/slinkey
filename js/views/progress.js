import { h, button, segmented, confirmButton, toast, formatDate, capital } from '../ui.js';
import { history, streak, completed, bestBpm, setGoal, TOTAL_SESSIONS, sessionsIn } from '../schedule.js';
import { getSession } from '../course.js';
import { exportJSON, importJSON, defaultState, MINUTES } from '../store.js';
import { dayPicker } from './setup.js';
import { app } from '../app.js';

/** File picker that previews a backup and asks before replacing anything. */
export function importBackup(onDone) {
  const host = h('span', { class: 'import' });
  const input = h('input', { type: 'file', name: 'backup', autocomplete: 'off', accept: 'application/json,.json', hidden: true, tabindex: '-1' });
  const pick = button('Import a backup', { variant: 'line', 'data-key': 'import', onclick: () => input.click() });
  input.addEventListener('change', async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('That file is too large to be a SLINKEY backup. Pick the .json file you exported.');
      const data = importJSON(await file.text());
      const replace = () => {
        app.replaceState(data);
        onDone();
      };
      if (!app.state.setup && !app.state.log.length) return replace();
      const cancel = button('Cancel', {
        variant: 'line',
        onclick: () => {
          host.replaceChildren(input, pick);
          pick.focus();
        },
      });
      const entries = `${data.log.length} practice ${data.log.length === 1 ? 'entry' : 'entries'}`;
      host.replaceChildren(
        h('span', { class: 'notice', role: 'alert' }, `Backup has ${entries}. Replace what is on this device?`),
        button('Replace data', { variant: 'accent', 'data-key': 'import', onclick: replace }),
        cancel);
      cancel.focus();
    } catch (error) {
      toast(error.message);
    }
  });
  host.append(input, pick);
  return host;
}

function download(state, today) {
  const href = URL.createObjectURL(new Blob([exportJSON(state)], { type: 'application/json' }));
  const a = h('a', { href, download: `slinkey-${today}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function chart(weeks) {
  return h('figure', { class: 'chart' },
    h('div', { class: 'columns', 'aria-hidden': 'true' }, weeks.map((w, i) => {
      const column = h('div', { class: `column${w.met ? ' met' : ''}` },
        h('div', { class: 'cells' }, Array.from({ length: 7 }, (_, d) => h('i', { class: `${d < w.practiced ? 'on' : ''}${d === w.goal - 1 ? ' goal-line' : ''}` }))),
        h('span', {}, i % 3 === 2 ? formatDate(w.weekStart, 'date') : ''));
      column.style.setProperty('--i', i);
      return column;
    })),
    h('figcaption', { class: 'muted' }, 'Days practised in each of the last 12 weeks. The line marks your goal; yellow weeks met it.'),
    h('table', { class: 'sr-only' },
      h('caption', {}, 'Practice by week'),
      h('thead', {}, h('tr', {}, ['Week of', 'Days', 'Goal', 'Minutes'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, weeks.map((w) => h('tr', {}, [formatDate(w.weekStart, 'date'), w.practiced, w.goal, w.minutes].map((v) => h('td', {}, String(v))))))));
}

export function progressView({ state, today, commit, render, go }) {
  const { log } = state;
  const weeks = history(log, state.goalHistory, today, 12);
  const minutes = log.reduce((a, e) => a + e.minutes, 0);
  const run = streak(log, state.goalHistory, today);
  const quizzes = log.filter((e) => e.quiz);
  const answered = quizzes.reduce((a, e) => a + e.quiz.total, 0);
  const facts = [
    ['Week streak', `${run}`],
    ['Quick check answers', answered ? `${quizzes.reduce((a, e) => a + e.quiz.right, 0)} of ${answered} right` : 'Not yet'],
    ['Questions coming back', `${state.review.length}`],
    ['Minutes practised', new Intl.NumberFormat('en-GB').format(minutes)],
    ['Guitar sessions', `${completed(log, 'guitar').size} of ${TOTAL_SESSIONS}`],
    ['Bass sessions', `${completed(log, 'bass').size} of ${TOTAL_SESSIONS}`],
    ['Chord sessions', `${completed(log, 'chords').size} of ${TOTAL_SESSIONS}`],
    ['Groove sessions', `${completed(log, 'grooves').size} of ${sessionsIn('grooves')}`],
    ['Best guitar tempo', bestBpm(log, 'guitar') ? `${bestBpm(log, 'guitar')}\u00a0BPM` : 'Not yet'],
    ['Best bass tempo', bestBpm(log, 'bass') ? `${bestBpm(log, 'bass')}\u00a0BPM` : 'Not yet'],
  ];

  const recent = [...log].reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
  const logList = recent.length
    ? h('ul', { class: 'log' }, recent.map((e, i) => h('li', {},
        h('div', {},
          h('span', { class: 'link-title' }, getSession(e.instrument, e.session).title),
          h('span', { class: 'muted' }, [formatDate(e.date, 'full'), e.instrument === 'grooves' ? 'Groove' : capital(e.instrument), `${e.minutes}\u00a0min`, e.rating && `felt ${e.rating === 'right' ? 'just right' : e.rating}`, e.bpm && `${e.bpm}\u00a0BPM`, e.quiz && `quiz ${e.quiz.right}/${e.quiz.total}`, !e.counted && 'repeat queued'].filter(Boolean).join(' · ')),
          e.note && h('q', {}, e.note)),
        confirmButton('Remove', 'Tap to remove', () => {
          state.log = state.log.filter((x) => x.id !== e.id);
          commit();
          render();
          const left = document.querySelectorAll('.log button');
          (left[Math.min(i, left.length - 1)] ?? document.getElementById('recent')).focus();
        }, { context: `${getSession(e.instrument, e.session).title}, ${formatDate(e.date, 'full')}` }))))
    : h('p', { class: 'empty' }, 'Your practice log starts with your first finished session.');

  const el = h('div', { class: 'page progress' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Progress')),
    chart(weeks),
    h('dl', { class: 'facts' }, facts.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value)))),
    h('section', {}, h('h2', { id: 'recent', tabindex: '-1' }, 'Recent practice'), logList),
    h('section', { class: 'settings' },
      h('h2', {}, 'Settings'),
      h('h3', {}, 'Practice days'),
      dayPicker(state.weekdays, (days) => {
        if (!days.length) return;
        state.weekdays = days;
        state.goalHistory = setGoal(state.goalHistory, today, days.length);
        commit();
        render();
      }),
      h('p', { class: 'muted' }, 'A new goal applies from this week. Earlier weeks keep their old goal.'),
      h('h3', {}, 'Minutes per session'),
      segmented('Minutes per session', MINUTES.map((m) => [m, `${m}`]), state.minutes, (v) => {
        state.minutes = v;
        commit();
      }, 'minutes'),
      h('h3', {}, 'Your data'),
      h('p', { class: 'muted' }, 'Your progress is saved only on this device. Export a backup now and then, and before you switch phones.'),
      h('div', { class: 'actions' },
        button('Export backup', { variant: 'ink', onclick: () => download(state, today) }),
        importBackup(() => {
          toast('Backup restored.');
          render();
        }),
        confirmButton('Erase all data', 'Tap again to erase everything', () => {
          app.replaceState(defaultState(today));
          go('#setup');
        }, { variant: 'line danger' })),
      h('h3', {}, 'Put it on your home screen'),
      h('p', { class: 'muted' }, 'iPhone: open in Safari, tap Share, then Add to Home Screen. Android: open in Chrome, tap the menu, then Install app or Add to Home screen. After that it works offline.')));

  return { el, title: 'Progress' };
}
