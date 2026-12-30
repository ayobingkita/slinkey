import { h, icon, extLink, segmented, confirmButton, toast, capital, newId } from '../ui.js';
import { COURSE, SITES } from '../course.js';
import { PRACTICE } from '../practice.js';
import { safeUrl, youtubeId } from '../store.js';

// Remembered while the app is open, so leaving and returning keeps your place.
let filter = null;
let query = '';

export function libraryView({ state, commit }) {
  filter ??= state.instrument;
  let editing = null;

  const list = h('ul', { class: 'links' });
  const count = h('p', { class: 'muted', 'aria-live': 'polite' });

  const row = ({ url, title, meta, iconName }, actions) =>
    h('li', {},
      extLink(url, { class: 'link-main' }, h('span', { class: 'link-icon' }, icon(iconName)), h('span', {}, h('span', { class: 'link-title' }, title), h('span', { class: 'muted' }, meta)), icon('external')),
      actions);

  const title = h('input', { id: 'link-title', maxlength: '120', autocomplete: 'off' });
  const url = h('input', { id: 'link-url', type: 'text', required: true, autocapitalize: 'none', spellcheck: 'false', autocomplete: 'off', inputmode: 'url', placeholder: 'https://' });
  const forSelect = h('select', { id: 'link-for' }, ['both', 'guitar', 'bass'].map((v) => h('option', { value: v }, capital(v))));
  const submitText = h('span', {}, 'Add link');
  const summaryText = h('span', {}, 'Add your own link');

  const resetForm = () => {
    editing = null;
    title.value = '';
    url.value = '';
    forSelect.value = 'both';
    submitText.textContent = 'Add link';
    summaryText.textContent = 'Add your own link';
  };

  const form = h('form', {
    class: 'link-form',
    onsubmit: (event) => {
      event.preventDefault();
      const safe = safeUrl(url.value);
      if (!safe) return toast('That doesn’t look like a web link. Paste one that starts with https://');
      const entry = { id: editing ?? newId(), title: title.value.trim() || new URL(safe).hostname.replace('www.', ''), url: safe, instrument: forSelect.value };
      const at = state.customLinks.findIndex((l) => l.id === entry.id);
      if (at >= 0) state.customLinks[at] = entry;
      else state.customLinks.unshift(entry);
      commit();
      toast(editing ? 'Link updated.' : 'Link added.');
      resetForm();
      adder.open = false;
      draw();
    },
  },
    h('label', { for: 'link-url' }, 'Link'), url,
    h('label', { for: 'link-title' }, 'Name (optional)'), title,
    h('label', { for: 'link-for' }, 'For'), forSelect,
    h('button', { type: 'submit', class: 'btn btn-accent' }, submitText, icon('plus')));

  const adder = h('details', { class: 'adder' }, h('summary', {}, icon('plus'), summaryText), form);

  const matches = (instrument, ...texts) =>
    (filter === 'mine' || filter === 'all' || instrument === filter || instrument === 'both') &&
    (!query || texts.join(' ').toLowerCase().includes(query.toLowerCase()));

  function draw() {
    const mine = state.customLinks.filter((l) => matches(l.instrument, l.title, l.url)).map((l) =>
      row({ url: l.url, title: l.title, meta: `Your link · ${capital(l.instrument)}`, iconName: youtubeId(l.url) ? 'play' : 'link' },
        h('div', { class: 'row-actions' },
          h('button', {
            type: 'button',
            class: 'btn btn-line',
            onclick: () => {
              editing = l.id;
              title.value = l.title;
              url.value = l.url;
              forSelect.value = l.instrument;
              submitText.textContent = 'Save changes';
              summaryText.textContent = 'Edit link';
              adder.open = true;
              url.focus();
            },
          }, 'Edit'),
          confirmButton('Remove', 'Tap to remove', () => {
            state.customLinks = state.customLinks.filter((x) => x.id !== l.id);
            if (editing === l.id) resetForm();
            commit();
            draw();
          }))));

    const lessons = filter === 'mine' ? [] : ['guitar', 'bass'].flatMap((instrument) =>
      COURSE[instrument]
        .filter((s) => matches(instrument, s.title, s.video.title, s.video.channel))
        .map((s) => row({
          url: `https://www.youtube.com/watch?v=${s.video.id}`,
          title: s.video.title,
          meta: `${s.video.channel} · ${s.video.minutes} min · ${capital(instrument)} session ${s.n}`,
          iconName: 'play',
        })));

    const tracks = filter === 'mine' ? [] : ['guitar', 'bass'].flatMap((instrument) =>
      PRACTICE[instrument].flatMap(({ track }, i) => (matches(instrument, track.title, track.channel)
        ? [row({
          url: `https://www.youtube.com/watch?v=${track.id}`,
          title: track.title,
          meta: `${track.channel} · ${capital(instrument)} session ${i + 1}`,
          iconName: 'play',
        })]
        : [])));

    const sites = filter === 'mine' ? [] : SITES.filter((s) => matches(s.instrument, s.title, s.note)).map((s) =>
      row({ url: s.url, title: s.title, meta: s.note, iconName: 'link' }));

    const total = mine.length + lessons.length + tracks.length + sites.length;
    count.textContent = `${total} ${total === 1 ? 'link' : 'links'}`;
    const group = (name, rows) => (rows.length ? [h('li', { class: 'group' }, h('h2', {}, name)), ...rows] : []);
    list.replaceChildren(...group('Yours', mine), ...group('Sites', sites), ...group('Course videos', lessons), ...group('Play-along', tracks));
    if (!total) {
      list.replaceChildren(h('li', { class: 'empty' }, filter === 'mine' && !query
        ? 'Nothing saved yet. Add a song tutorial, a tab page or any lesson you like.'
        : 'No links match. Try another word or filter.'));
    }
  }

  const el = h('div', { class: 'page library' },
    h('header', { class: 'page-head' }, h('h1', {}, 'Library')),
    adder,
    segmented('Filter links', [['all', 'All'], ['guitar', 'Guitar'], ['bass', 'Bass'], ['mine', 'Yours']], filter, (value) => {
      filter = value;
      draw();
    }, 'filter'),
    h('input', {
      type: 'search',
      class: 'search',
      'aria-label': 'Search links',
      placeholder: 'Search lessons and sites',
      value: query,
      oninput: (e) => {
        query = e.target.value;
        draw();
      },
    }),
    count,
    list);

  draw();
  return { el, title: 'Library' };
}
