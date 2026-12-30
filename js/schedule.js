// Pure date, week, streak and course-position logic. No DOM, no storage.
// Dates are 'YYYY-MM-DD' strings in the user's local calendar; arithmetic is done in UTC so DST cannot drift.
export const TOTAL_SESSIONS = 24;
// The groove course is longer: one groove a day.
export const sessionsIn = (course) => (course === 'grooves' ? 48 : TOTAL_SESSIONS);

const pad = (n) => String(n).padStart(2, '0');

export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const toUTC = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

export const addDays = (key, n) => {
  const d = toUTC(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 0 = Monday … 6 = Sunday */
export const weekdayIndex = (key) => (toUTC(key).getUTCDay() + 6) % 7;

export const weekStart = (key) => addDays(key, -weekdayIndex(key));

export const weekDays = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

export function goalFor(history, week) {
  let goal = history[0]?.goal ?? 3;
  for (const h of history) if (h.from <= week) goal = h.goal;
  return goal;
}

export function setGoal(history, todayKey, goal) {
  const from = weekStart(todayKey);
  return [...history.filter((h) => h.from < from), { from, goal }];
}

export function daysPracticed(log, start) {
  const end = addDays(start, 6);
  return [...new Set(log.filter((e) => e.date >= start && e.date <= end).map((e) => e.date))].sort();
}

export function weekSummary({ log, goalHistory, weekdays }, start, todayKey) {
  const done = new Set(daysPracticed(log, start));
  const goal = goalFor(goalHistory, start);
  return {
    weekStart: start,
    goal,
    practiced: done.size,
    met: done.size >= goal,
    days: weekDays(start).map((key, i) => ({
      key,
      planned: weekdays.includes(i),
      done: done.has(key),
      today: key === todayKey,
      past: key < todayKey,
    })),
  };
}

/** Consecutive weeks that met their goal. The running week only ever adds to it. */
export function streak(log, goalHistory, todayKey) {
  const current = weekStart(todayKey);
  const met = (w) => daysPracticed(log, w).length >= goalFor(goalHistory, w);
  let count = met(current) ? 1 : 0;
  for (let w = addDays(current, -7); met(w); w = addDays(w, -7)) count += 1;
  return count;
}

export const completed = (log, instrument) =>
  new Set(log.filter((e) => e.instrument === instrument && e.counted).map((e) => e.session));

export function nextSession(log, instrument, total = sessionsIn(instrument)) {
  const done = completed(log, instrument);
  for (let n = 1; n <= total; n += 1) if (!done.has(n)) return n;
  return null;
}

export function splitMinutes(total) {
  const warm = Math.max(3, Math.round(total * 0.1));
  const drill = Math.round(total * 0.25);
  const play = Math.round(total * 0.3);
  return { warm, learn: total - warm - drill - play, drill, play };
}

export function nextPlannedDay(weekdays, todayKey, practicedToday) {
  for (let i = practicedToday ? 1 : 0; i <= 7; i += 1) {
    const key = addDays(todayKey, i);
    if (weekdays.includes(weekdayIndex(key))) return key;
  }
  return null;
}

export function history(log, goalHistory, todayKey, weeks = 12) {
  const current = weekStart(todayKey);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i));
    const end = addDays(start, 6);
    const rows = log.filter((e) => e.date >= start && e.date <= end);
    const practiced = new Set(rows.map((e) => e.date)).size;
    const goal = goalFor(goalHistory, start);
    return { weekStart: start, goal, practiced, met: practiced >= goal, minutes: rows.reduce((a, e) => a + e.minutes, 0) };
  });
}

export function bestBpm(log, instrument) {
  const values = log.filter((e) => e.instrument === instrument && e.bpm).map((e) => e.bpm);
  return values.length ? Math.max(...values) : null;
}

/** Which course is showing: each mode switch swaps an instrument's course for another. */
export const track = ({ instrument, songwriter, groove }) => {
  if (instrument === 'guitar' && songwriter) return 'chords';
  if (instrument === 'bass' && groove) return 'grooves';
  return instrument;
};

/** The instrument you hold for a course. */
export const played = (course) => ({ chords: 'guitar', grooves: 'bass' }[course] ?? course);

/** Grooves to play again before a new one: the latest, and the latest from a week or more ago. */
export function replays(log, todayKey, current) {
  const past = log.filter((e) => e.instrument === 'grooves' && e.session !== current && e.date <= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = past.at(-1);
  if (!latest) return [];
  const weekAgo = addDays(todayKey, -7);
  const older = past.filter((e) => e.date <= weekAgo && e.session !== latest.session).at(-1);
  return older ? [latest.session, older.session] : [latest.session];
}

export const PHASES = ['warm', 'learn', 'drill', 'play'];

export const checkedMinutes = (checks, parts) => PHASES.reduce((sum, p) => sum + (checks[p] ? parts[p] : 0), 0);

/** Default for "move on?" when a session is finished. The player can override it. */
export const suggestAdvance = (checks, rating) => rating !== 'hard' && PHASES.every((p) => checks[p]);
