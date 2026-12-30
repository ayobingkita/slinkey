import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTab, noteMidi, spokenTab, beatStarts, tabProblems } from '../js/groove.js';
import { track, played, sessionsIn, nextSession, replays } from '../js/schedule.js';
import * as st from '../js/store.js';

test('tab reads steps, strings, frets, flags and lengths', () => {
  const [bar] = parseTab('0:E0*3 3:Ax 4:A2> 7:D5/', 8);
  assert.deepEqual(bar.map((n) => [n.step, n.string, n.fret, n.len, n.flags]), [
    [0, 0, 0, 3, ''], [3, 1, null, 1, ''], [4, 1, 2, 3, '>'], [7, 2, 5, 1, '/'],
  ]);
  assert.equal(noteMidi(bar[0]), 28);
  assert.equal(noteMidi(bar[1]), null);
  assert.equal(noteMidi(bar[3]), 43);
});

test('bars are split by a bar line and may be any length', () => {
  assert.equal(parseTab('0:E0 | 2:A2', 7).length, 2);
  assert.equal(parseTab('0:E0 6:A2', 7)[0][1].len, 1);
});

test('bad tab is refused', () => {
  for (const bad of ['', '0:B3', '8:E0', '0:E0 0:A2', '4:E0 2:A2', '0:E16', '0:E0*9', '0:E0*4 2:A2', 'E0']) {
    assert.throws(() => parseTab(bad, 8), `${bad} should fail`);
  }
});

test('notes outside the stated set are reported unless marked as passing', () => {
  assert.deepEqual(tabProblems(parseTab('0:E0 2:E3 4:E4~', 8), 'E G A'), []);
  assert.equal(tabProblems(parseTab('0:E0 2:E4', 8), 'E G A').length, 1);
  assert.equal(tabProblems(parseTab('0:E1 1:E12', 8), 'F E').length, 1, 'too big a jump');
});

test('a tab can be read aloud and beats follow the grouping', () => {
  assert.match(spokenTab(parseTab('0:E0 3:Ax', 8)), /step 1: open E string.*step 4: muted A string/i);
  assert.deepEqual(beatStarts([2, 2, 3]), [0, 2, 4]);
});

test('groove mode is a fourth course, played on bass, with 48 sessions', () => {
  assert.equal(track({ instrument: 'bass', groove: true }), 'grooves');
  assert.equal(track({ instrument: 'bass', groove: false }), 'bass');
  assert.equal(track({ instrument: 'guitar', groove: true }), 'guitar');
  assert.equal(played('grooves'), 'bass');
  assert.equal(sessionsIn('grooves'), 48);
  assert.equal(sessionsIn('bass'), 24);
  const log = Array.from({ length: 24 }, (_, i) => ({ instrument: 'grooves', session: i + 1, counted: true }));
  assert.equal(nextSession(log, 'grooves'), 25);
});

test('the warm up brings back the last groove and one from a week ago', () => {
  const row = (session, date) => ({ instrument: 'grooves', session, date, counted: true });
  const log = [row(1, '2026-12-20'), row(2, '2026-12-24'), row(8, '2026-12-30'), row(9, '2026-12-31')];
  assert.deepEqual(replays(log, '2026-12-31', 9), [8, 2]);
  assert.deepEqual(replays([], '2026-12-31', 1), []);
  assert.deepEqual(replays([row(1, '2026-12-30')], '2026-12-31', 2), [1]);
});

test('old data loads unchanged and groove progress is kept up to 48', () => {
  const today = '2026-12-31';
  assert.equal(st.sanitize({ instrument: 'bass' }, today).groove, false);
  const state = st.sanitize({
    instrument: 'bass',
    groove: true,
    log: [{ date: today, instrument: 'grooves', session: 48 }, { date: today, instrument: 'grooves', session: 49 }, { date: today, instrument: 'bass', session: 25 }],
    review: [{ instrument: 'grooves', session: 40, q: 1 }],
    swaps: { 'grooves:41': 'https://youtu.be/abcdefghijk' },
    draft: { instrument: 'grooves', session: 30, date: today, checks: {} },
  }, today);
  assert.equal(state.groove, true);
  assert.deepEqual(state.log.map((e) => e.session), [48]);
  assert.equal(state.review.length, 1);
  assert.equal(Object.keys(state.swaps).length, 1);
  assert.equal(state.draft.session, 30);
});

test('stated notes may be spelled with sharps or flats', () => {
  assert.deepEqual(tabProblems(parseTab('0:E4 4:A1', 16), 'G♯ B♭'), []);
  assert.deepEqual(tabProblems(parseTab('0:E4', 16), 'A♭'), []);
});
