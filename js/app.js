// Holds the state, routes on the URL hash, and draws one view at a time.
import { dateKey, played } from './schedule.js';
import { load, save, KEY, TRACKS } from './store.js';
import { h, icon, toast, reducedMotion } from './ui.js';
import { setupView } from './views/setup.js';
import { todayView } from './views/today.js';
import { neckView } from './views/neck.js';
import { sessionView } from './views/session.js';
import { libraryView } from './views/library.js';
import { progressView } from './views/progress.js';
import { sketchView } from './views/sketch.js';

// Touching localStorage itself throws when storage is blocked.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => { throw new Error('blocked'); } };
  }
})();

const boot = load(storage);
let warnedAboutStorage = false;

export const app = {
  state: boot.state,
  replaceState(next) {
    this.state = next;
    commit();
  },
};

function commit() {
  if (!save(storage, app.state) && !warnedAboutStorage) {
    warnedAboutStorage = true;
    toast('This browser is blocking storage, so your progress will be lost when you close it. Leave private browsing or allow storage to keep it.');
  }
}

const NAV = [['today', 'Today'], ['course', 'Course'], ['library', 'Library'], ['progress', 'Progress']];
const view = document.getElementById('view');
const nav = document.getElementById('nav');
let cleanup = null;
let shownRoute = null;
let shownDay = dateKey();

nav.append(
  h('a', { class: 'brand', href: '#today', translate: 'no' }, h('span', { class: 'brand-mark', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), 'Slinkey'),
  ...NAV.map(([route, label]) => h('a', { class: 'tab', href: `#${route}`, 'data-route': route }, icon(route === 'course' ? 'neck' : route), h('span', {}, label))));

const go = (hash) => {
  if (location.hash === hash) draw(true);
  else location.hash = hash;
};

// A hand-edited address can hold a broken % escape.
const decode = (part = '') => {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
};

function parseRoute() {
  const [name = 'today', a, b] = location.hash.slice(1).split('/');
  if (!app.state.setup) return { name: 'setup' };
  if (name === 'session' && TRACKS.includes(a)) return { name, instrument: a, n: Number(b) };
  if (name === 'library') return { name, filter: a, query: decode(b) };
  return { name: ['course', 'progress', 'setup', 'sketch'].includes(name) ? name : 'today' };
}

function build(route) {
  const today = dateKey();
  shownDay = today;
  const ctx = { state: app.state, today, route, now: dateKey, commit, go, render: () => draw(false) };
  if (route.name === 'session') {
    // Opening a session picks its instrument, and which of its two courses is showing.
    // A groove opened from the daily card leaves the groove switch as it was.
    const instrument = played(route.instrument);
    const songwriter = instrument === 'guitar' ? route.instrument === 'chords' : app.state.songwriter;
    const groove = route.instrument === 'bass' ? false : app.state.groove;
    if (app.state.instrument !== instrument || app.state.songwriter !== songwriter || app.state.groove !== groove) {
      Object.assign(app.state, { instrument, songwriter, groove });
      commit();
    }
    return sessionView(ctx, route.instrument, route.n) ?? todayView(ctx);
  }
  return { setup: setupView, today: todayView, course: neckView, library: libraryView, progress: progressView, sketch: sketchView }[route.name](ctx);
}

function paint(route, isNewPage) {
  const focusKey = document.activeElement?.dataset?.key;
  const scroll = window.scrollY;
  cleanup?.();
  const page = build(route);
  cleanup = page.cleanup ?? null;

  document.documentElement.dataset.instrument = app.state.instrument;
  document.documentElement.dataset.route = route.name;
  // The browser bar matches the page behind it: ink in a session, paper elsewhere.
  document.querySelector('meta[name="theme-color"]').content = route.name === 'session' ? '#0e0e0e' : '#f2f1ec';
  document.title = `${page.title} · SLINKEY`;
  for (const tab of nav.querySelectorAll('.tab')) {
    if (tab.dataset.route === route.name) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  page.el.classList.toggle('enter', isNewPage);
  view.replaceChildren(page.el);

  if (isNewPage) {
    window.scrollTo(0, 0);
    if (shownRoute !== null) view.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, scroll);
    if (focusKey) view.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  }
}

function draw(forceNew) {
  const route = parseRoute();
  const id = `${route.name}/${route.instrument ?? ''}/${route.n ?? ''}`;
  const isNewPage = forceNew || id !== shownRoute;
  if (isNewPage && shownRoute !== null && document.startViewTransition && !reducedMotion()) {
    // A second tap mid-animation skips the first transition; the page still paints, so ignore that rejection.
    document.startViewTransition(() => paint(route, true)).ready.catch(() => {});
  } else {
    paint(route, isNewPage);
  }
  shownRoute = id;
}

document.querySelector('.skip').addEventListener('click', (event) => {
  event.preventDefault(); // keep the hash, which is the route
  view.focus();
});
window.addEventListener('hashchange', () => draw(false));
document.addEventListener('visibilitychange', () => {
  // Left open overnight: refresh the week, but never wipe a session in progress.
  if (document.visibilityState === 'visible' && dateKey() !== shownDay && !location.hash.startsWith('#session')) draw(false);
});
window.addEventListener('storage', (event) => {
  if (event.key !== KEY) return;
  app.state = load(storage).state; // another tab saved
  draw(false);
});

// The old /woodshed/ address shares this origin: drop its offline copy so two versions never run side by side.
async function removeOldApp() {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.filter((r) => r.scope.endsWith('/woodshed/')).map((r) => r.unregister()));
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith('woodshed-')).map((k) => caches.delete(k)));
}

// Browsers without View Transitions fade new pages in with CSS instead.
document.documentElement.classList.toggle('no-vt', !document.startViewTransition);
draw(false);
if (boot.recovered) toast('SLINKEY couldn’t read your saved data, so it started fresh. It kept a copy on this device.');

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  removeOldApp().catch(() => {});
}
