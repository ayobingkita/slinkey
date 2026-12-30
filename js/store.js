// Versioned localStorage with strict sanitising: whatever comes back out is safe to render.
import { dateKey, weekStart, sessionsIn } from './schedule.js';
import { parseChord, STYLES } from './jam.js';
import { TUNINGS, parseFrets } from './voicing.js';

export const VERSION = 1;
export const KEY = 'slinkey:v1';
export const BACKUP_KEY = 'slinkey:corrupt';
// The app was called Woodshed. Its data is copied once and never deleted.
const OLD_KEY = 'woodshed:v1';
const BACKUP_NAMES = ['slinkey', 'woodshed'];
export const INSTRUMENTS = ['guitar', 'bass'];
// Courses: one per instrument, plus the songwriter (guitar) and groove (bass) courses.
export const TRACKS = [...INSTRUMENTS, 'chords', 'grooves'];
export const MAX_BARS = 16;
export const MINUTES = [20, 30, 45, 60];
const RATINGS = ['easy', 'right', 'hard'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function defaultState(today = dateKey()) {
  return {
    v: VERSION,
    setup: false,
    since: today,
    instrument: 'guitar',
    songwriter: false,
    groove: false,
    weekdays: [0, 2, 4],
    minutes: 30,
    goalHistory: [{ from: weekStart(today), goal: 3 }],
    log: [],
    customLinks: [],
    swaps: {},
    bpm: {},
    review: [],
    draft: null,
    sketches: [],
    sketch: null,
  };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
const validSession = (n, course) => Number.isInteger(n) && n >= 1 && n <= sessionsIn(course);
const validBpm = (n) => (Number.isFinite(n) && n >= 30 && n <= 300 ? Math.round(n) : null);

export function safeUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw || /\s/.test(raw)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function youtubeId(input) {
  const href = safeUrl(input);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
  }
  return /^[\w-]{11}$/.test(id ?? '') ? id : null;
}

const validScore = (q) => isObj(q) && Number.isInteger(q.total) && q.total >= 1 && q.total <= 3 && Number.isInteger(q.right) && q.right >= 0 && q.right <= q.total;
const validQuestion = (q) => Number.isInteger(q) && q >= 0 && q <= 2;

/** Questions waiting to come back, without duplicates. */
function reviewList(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : [])
    .filter((r) => isObj(r) && TRACKS.includes(r.instrument) && validSession(r.session, r.instrument) && validQuestion(r.q))
    .map(({ instrument, session, q }) => ({ instrument, session, q }))
    .filter((r) => {
      const key = `${r.instrument}:${r.session}:${r.q}`;
      return !seen.has(key) && seen.add(key);
    });
}

// Quick check choices in an unfinished session: question number -> chosen option (0 is the right one).
const answerMap = (raw) => Object.fromEntries(
  Object.entries(isObj(raw) ? raw : {}).filter(([q, a]) => validQuestion(Number(q)) && Number.isInteger(a) && a >= 0 && a <= 3));

function logRow(r) {
  if (!isObj(r) || !DATE.test(r.date) || !TRACKS.includes(r.instrument) || !validSession(r.session, r.instrument)) return null;
  return {
    id: text(r.id, 40) || `${r.date}-${r.instrument}-${r.session}`,
    date: r.date,
    instrument: r.instrument,
    session: r.session,
    minutes: Number.isFinite(r.minutes) && r.minutes >= 0 && r.minutes <= 600 ? Math.round(r.minutes) : 0,
    rating: RATINGS.includes(r.rating) ? r.rating : null,
    counted: r.counted !== false,
    bpm: validBpm(r.bpm),
    note: text(r.note, 500),
    quiz: validScore(r.quiz) ? { right: r.quiz.right, total: r.quiz.total } : null,
  };
}

function linkRow(r) {
  if (!isObj(r)) return null;
  const url = safeUrl(r.url);
  if (!url) return null;
  return {
    id: text(r.id, 40) || url,
    title: text(r.title, 120) || new URL(url).hostname,
    url,
    instrument: [...INSTRUMENTS, 'both'].includes(r.instrument) ? r.instrument : 'both',
  };
}

const isChord = (name) => {
  try {
    return Boolean(parseChord(name));
  } catch {
    return false;
  }
};

const barRow = (b) => (isObj(b) && typeof b.name === 'string' && b.name.length <= 20 && isChord(b.name) && typeof b.frets === 'string' && parseFrets(b.frets)
  ? { name: b.name, frets: b.frets, capo: Number.isInteger(b.capo) && b.capo >= 0 && b.capo <= 9 ? b.capo : 0 }
  : null);

function sketchRow(r) {
  if (!isObj(r) || !Object.hasOwn(TUNINGS, r.tuning)) return null;
  return {
    id: text(r.id, 40),
    name: text(r.name, 60),
    note: text(r.note, 500),
    tuning: r.tuning,
    style: Object.hasOwn(STYLES, r.style) ? r.style : 'ballad',
    bpm: validBpm(r.bpm) ?? 80,
    bars: (Array.isArray(r.bars) ? r.bars : []).map(barRow).filter(Boolean).slice(0, MAX_BARS),
  };
}

export function sanitize(raw, today = dateKey()) {
  const base = defaultState(today);
  if (!isObj(raw)) return base;
  const weekdays = Array.isArray(raw.weekdays)
    ? [...new Set(raw.weekdays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : [];
  const goalHistory = Array.isArray(raw.goalHistory)
    ? raw.goalHistory
        .filter((h) => isObj(h) && DATE.test(h.from) && Number.isInteger(h.goal) && h.goal >= 1 && h.goal <= 7)
        .map((h) => ({ from: h.from, goal: h.goal }))
        .sort((a, b) => a.from.localeCompare(b.from))
    : [];

  const swaps = {};
  for (const [key, url] of Object.entries(isObj(raw.swaps) ? raw.swaps : {})) {
    if (/^(guitar|bass|chords|grooves):\d{1,2}$/.test(key) && safeUrl(url)) swaps[key] = safeUrl(url);
  }
  const bpm = {};
  for (const i of TRACKS) if (validBpm(raw.bpm?.[i])) bpm[i] = validBpm(raw.bpm[i]);

  const d = raw.draft;
  const draft =
    isObj(d) && TRACKS.includes(d.instrument) && validSession(d.session, d.instrument) && DATE.test(d.date)
      ? {
          instrument: d.instrument,
          session: d.session,
          date: d.date,
          checks: Object.fromEntries(['warm', 'learn', 'drill', 'play'].map((k) => [k, d.checks?.[k] === true])),
          answers: answerMap(d.answers),
          note: text(d.note, 500),
          tempo: /^\d{1,3}$/.test(d.tempo) ? d.tempo : '',
          rating: RATINGS.includes(d.rating) ? d.rating : null,
          advance: typeof d.advance === 'boolean' ? d.advance : null,
        }
      : null;

  const log = (Array.isArray(raw.log) ? raw.log : []).map(logRow).filter(Boolean);
  const since = DATE.test(raw.since) ? raw.since : log.map((e) => e.date).sort()[0] ?? today;

  const working = sketchRow(raw.sketch);

  return {
    v: VERSION,
    setup: raw.setup === true,
    since,
    instrument: INSTRUMENTS.includes(raw.instrument) ? raw.instrument : base.instrument,
    songwriter: raw.songwriter === true,
    groove: raw.groove === true,
    weekdays: weekdays.length ? weekdays : base.weekdays,
    minutes: MINUTES.includes(raw.minutes) ? raw.minutes : base.minutes,
    goalHistory: goalHistory.length ? goalHistory : base.goalHistory,
    log,
    customLinks: (Array.isArray(raw.customLinks) ? raw.customLinks : []).map(linkRow).filter(Boolean),
    swaps,
    bpm,
    review: reviewList(raw.review),
    draft,
    sketches: (Array.isArray(raw.sketches) ? raw.sketches : []).map(sketchRow).filter((s) => s?.id),
    sketch: working && { ...working, dirty: raw.sketch.dirty === true },
  };
}

export function load(storage, today = dateKey()) {
  let stored = null;
  try {
    stored = storage.getItem(KEY);
    const old = stored === null ? storage.getItem(OLD_KEY) : null;
    stored ??= old;
    if (stored === null) return { state: defaultState(today), recovered: false };
    const raw = JSON.parse(stored);
    if (!isObj(raw) || raw.v !== VERSION) throw new Error('unknown format');
    const state = sanitize(raw, today);
    if (old !== null) save(storage, state);
    return { state, recovered: false };
  } catch {
    try {
      if (stored !== null) storage.setItem(BACKUP_KEY, stored);
    } catch { /* storage blocked: nothing more we can do */ }
    return { state: defaultState(today), recovered: stored !== null };
  }
}

export function save(storage, state) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export const exportJSON = (state) => JSON.stringify({ app: 'slinkey', data: state }, null, 2);

export function importJSON(json, today = dateKey()) {
  let file;
  try {
    file = JSON.parse(json);
  } catch {
    throw new Error('That file isn’t a SLINKEY backup. Pick the .json file you exported.');
  }
  if (!BACKUP_NAMES.includes(file?.app) || !isObj(file.data)) throw new Error('That file isn’t a SLINKEY backup. Pick the .json file you exported.');
  if (file.data.v > VERSION) throw new Error('That backup was made by a newer version of SLINKEY. Reload the app, then import again.');
  return sanitize(file.data, today);
}
