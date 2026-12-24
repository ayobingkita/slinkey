import test from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../js/schedule.js';

const entry = (date, session, extra = {}) => ({
  id: `${date}-${session}`, date, instrument: 'guitar', session,
  minutes: 30, rating: 'right', counted: true, bpm: null, note: '', ...extra,
});
const goals = [{ from: '2026-12-07', goal: 3 }];

test('dateKey uses the local calendar day', () => {
  assert.equal(s.dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('weekStart is Monday, including for Sunday and across the year', () => {
  assert.equal(s.weekStart('2026-12-24'), '2026-12-21'); // Thursday
  assert.equal(s.weekStart('2026-12-21'), '2026-12-21'); // Monday
  assert.equal(s.weekStart('2026-12-27'), '2026-12-21'); // Sunday
  assert.equal(s.weekStart('2027-01-02'), '2026-12-28');
});

test('addDays crosses months, years and DST without drifting', () => {
  assert.equal(s.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(s.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(s.addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(s.weekDays('2026-12-28')[6], '2027-01-03');
});

test('two sessions in one day count as one practice day', () => {
  const log = [entry('2026-12-21', 1), entry('2026-12-21', 2), entry('2026-12-23', 3)];
  assert.equal(s.daysPracticed(log, '2026-12-21').length, 2);
});

test('a make-up day counts even when it was not planned', () => {
  const log = [entry('2026-12-22', 1), entry('2026-12-26', 2), entry('2026-12-27', 3)];
  const w = s.weekSummary({ log, goalHistory: goals, weekdays: [0, 2, 4] }, '2026-12-21', '2026-12-27');
  assert.equal(w.practiced, 3);
  assert.equal(w.met, true);
  assert.deepEqual(w.days.map((d) => d.planned), [true, false, true, false, true, false, false]);
  assert.deepEqual(w.days.map((d) => d.done), [false, true, false, false, false, true, true]);
  assert.equal(w.days[6].today, true);
});

test('goal history keeps old weeks on their old goal', () => {
  const history = [{ from: '2026-12-07', goal: 2 }, { from: '2026-12-21', goal: 5 }];
  assert.equal(s.goalFor(history, '2026-12-14'), 2);
  assert.equal(s.goalFor(history, '2026-12-21'), 5);
  assert.equal(s.goalFor(history, '2026-12-28'), 5);
  assert.equal(s.goalFor(history, '2026-11-30'), 2);
});

test('setGoal replaces the entry for the current week only', () => {
  const history = [{ from: '2026-12-07', goal: 2 }];
  const once = s.setGoal(history, '2026-12-24', 4);
  assert.deepEqual(once, [{ from: '2026-12-07', goal: 2 }, { from: '2026-12-21', goal: 4 }]);
  assert.deepEqual(s.setGoal(once, '2026-12-25', 3), [{ from: '2026-12-07', goal: 2 }, { from: '2026-12-21', goal: 3 }]);
});

const fullWeek = (monday) => [0, 2, 4].map((n, i) => entry(s.addDays(monday, n), i + 1));

test('streak counts met weeks and the unfinished current week does not break it', () => {
  const log = [...fullWeek('2026-12-07'), ...fullWeek('2026-12-14')];
  assert.equal(s.streak(log, goals, '2026-12-21'), 2);
  assert.equal(s.streak(log, goals, '2026-12-27'), 2);
});

test('streak includes the current week once it is met', () => {
  const log = [...fullWeek('2026-12-14'), ...fullWeek('2026-12-21')];
  assert.equal(s.streak(log, goals, '2026-12-25'), 2);
});

test('a missed week resets the streak', () => {
  const log = [...fullWeek('2026-12-07'), ...fullWeek('2026-12-21')];
  assert.equal(s.streak(log, goals, '2026-12-26'), 1);
  assert.equal(s.streak([], goals, '2026-12-26'), 0);
});

test('next session is the first unfinished one, per instrument', () => {
  const log = [entry('2026-12-21', 1), entry('2026-12-22', 3), entry('2026-12-23', 1, { instrument: 'bass' })];
  assert.equal(s.nextSession(log, 'guitar', 24), 2);
  assert.equal(s.nextSession(log, 'bass', 24), 2);
  assert.equal(s.completed(log, 'guitar').size, 2);
});

test('a repeated session counts as practice but does not advance', () => {
  const log = [entry('2026-12-21', 1, { counted: false, rating: 'hard' })];
  assert.equal(s.nextSession(log, 'guitar', 24), 1);
  assert.equal(s.daysPracticed(log, '2026-12-21').length, 1);
});

test('next session is null when the course is finished', () => {
  const log = Array.from({ length: 24 }, (_, i) => entry('2026-12-21', i + 1));
  assert.equal(s.nextSession(log, 'guitar', 24), null);
});

test('splitMinutes always adds up to the session length', () => {
  for (const total of [20, 30, 45, 60]) {
    const parts = s.splitMinutes(total);
    assert.equal(parts.warm + parts.learn + parts.drill + parts.play, total);
    assert.ok(Object.values(parts).every((m) => m >= 3));
  }
});

test('nextPlannedDay skips today once it is done', () => {
  assert.equal(s.nextPlannedDay([0, 2, 4], '2026-12-23', false), '2026-12-23');
  assert.equal(s.nextPlannedDay([0, 2, 4], '2026-12-23', true), '2026-12-25');
  assert.equal(s.nextPlannedDay([0], '2026-12-22', false), '2026-12-28');
  assert.equal(s.nextPlannedDay([], '2026-12-22', false), null);
});

test('history returns the last n weeks, oldest first, with minutes', () => {
  const log = [...fullWeek('2026-12-14'), entry('2026-12-22', 4)];
  const h = s.history(log, goals, '2026-12-24', 3);
  assert.deepEqual(h.map((w) => w.weekStart), ['2026-12-07', '2026-12-14', '2026-12-21']);
  assert.deepEqual(h.map((w) => w.practiced), [0, 3, 1]);
  assert.deepEqual(h.map((w) => w.minutes), [0, 90, 30]);
  assert.deepEqual(h.map((w) => w.met), [false, true, false]);
});

test('bestBpm is per instrument and ignores blanks', () => {
  const log = [entry('2026-12-21', 1, { bpm: 90 }), entry('2026-12-22', 2, { bpm: 120, instrument: 'bass' }), entry('2026-12-23', 3)];
  assert.equal(s.bestBpm(log, 'guitar'), 90);
  assert.equal(s.bestBpm(log, 'bass'), 120);
  assert.equal(s.bestBpm([], 'bass'), null);
});

test('the lesson and using it get the most time', () => {
  assert.deepEqual(s.splitMinutes(30), { warm: 3, learn: 10, drill: 8, play: 9 });
});
