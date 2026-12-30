import test from 'node:test';
import assert from 'node:assert/strict';
import * as st from '../js/store.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m };
};
const today = '2026-12-24';

test('a fresh device gets a default state that still needs setup', () => {
  const { state, recovered } = st.load(memory(), today);
  assert.equal(state.setup, false);
  assert.equal(state.v, st.VERSION);
  assert.equal(recovered, false);
});

test('save then load round-trips', () => {
  const storage = memory();
  const state = st.defaultState(today);
  state.setup = true;
  state.instrument = 'bass';
  assert.equal(st.save(storage, state), true);
  assert.deepEqual(st.load(storage, today).state, state);
});

test('corrupt data is kept as a backup and replaced, not lost', () => {
  const storage = memory({ [st.KEY]: '{not json' });
  const { state, recovered } = st.load(storage, today);
  assert.equal(recovered, true);
  assert.equal(state.setup, false);
  assert.equal(storage.getItem(st.BACKUP_KEY), '{not json');
});

test('save reports failure when storage is full or blocked', () => {
  const storage = { setItem() { throw new Error('quota'); } };
  assert.equal(st.save(storage, st.defaultState(today)), false);
});

test('bad fields are repaired and bad log rows dropped', () => {
  const state = st.sanitize({
    v: 1, setup: true, instrument: 'drums', weekdays: [4, 0, 0, 9, 'x'], minutes: 7,
    log: [
      { id: 'a', date: '2026-12-21', instrument: 'guitar', session: 1, minutes: 30, counted: true },
      { id: 'b', date: 'yesterday', instrument: 'guitar', session: 2 },
      { id: 'c', date: '2026-12-21', instrument: 'guitar', session: 99 },
      null,
    ],
    customLinks: [{ id: 'l', title: 'x', url: 'javascript:alert(1)', instrument: 'guitar' }],
  }, today);
  assert.equal(state.instrument, 'guitar');
  assert.deepEqual(state.weekdays, [0, 4]);
  assert.equal(state.minutes, 30);
  assert.equal(state.log.length, 1);
  assert.equal(state.log[0].rating, null);
  assert.deepEqual(state.customLinks, []);
  assert.ok(state.goalHistory.length >= 1);
});

test('export then import gives the same data', () => {
  const state = st.defaultState(today);
  state.setup = true;
  state.log.push({ id: 'a', date: today, instrument: 'bass', session: 2, minutes: 45, rating: 'easy', counted: true, bpm: 100, note: 'ok', quiz: { right: 2, total: 3 } });
  assert.deepEqual(st.importJSON(st.exportJSON(state), today), state);
});

test('import rejects files that are not SLINKEY backups', () => {
  assert.throws(() => st.importJSON('hello', today), /isn’t a SLINKEY backup/);
  assert.throws(() => st.importJSON('{"a":1}', today), /isn’t a SLINKEY backup/);
  assert.throws(() => st.importJSON(JSON.stringify({ app: 'slinkey', data: { v: 99 } }), today), /newer version/);
});

test('safeUrl accepts web links only', () => {
  assert.equal(st.safeUrl('https://youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(st.safeUrl('youtube.com/watch?v=x'), 'https://youtube.com/watch?v=x');
  assert.equal(st.safeUrl('javascript:alert(1)'), null);
  assert.equal(st.safeUrl('data:text/html,x'), null);
  assert.equal(st.safeUrl('   '), null);
  assert.equal(st.safeUrl('not a url'), null);
});

test('youtubeId reads the usual link shapes and nothing else', () => {
  const id = 'jTCyiq5mjn8';
  for (const u of [`https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}?si=1`, `https://www.youtube.com/shorts/${id}`, `https://m.youtube.com/watch?v=${id}`, `https://www.youtube.com/embed/${id}`]) {
    assert.equal(st.youtubeId(u), id, u);
  }
  assert.equal(st.youtubeId('https://example.com/watch?v=jTCyiq5mjn8'), null);
  assert.equal(st.youtubeId('https://youtube.com/@channel'), null);
  assert.equal(st.youtubeId('nonsense'), null);
});

test('the start date survives a round trip and is repaired when bad', () => {
  assert.equal(st.defaultState(today).since, today);
  assert.equal(st.sanitize({ v: 1, since: '2026-12-01' }, today).since, '2026-12-01');
  assert.equal(st.sanitize({ v: 1, since: 'soon' }, today).since, today);
  // Older data without it: the first practice entry is the best evidence.
  const log = [{ id: 'a', date: '2026-12-10', instrument: 'bass', session: 1, minutes: 20 }];
  assert.equal(st.sanitize({ v: 1, log }, today).since, '2026-12-10');
});

test('progress saved under the old name is copied across and the old copy is left alone', () => {
  const old = { ...st.defaultState(today), setup: true, instrument: 'bass' };
  const storage = memory({ 'woodshed:v1': JSON.stringify(old) });
  const { state, recovered } = st.load(storage, today);
  assert.equal(st.KEY, 'slinkey:v1');
  assert.equal(state.instrument, 'bass');
  assert.equal(recovered, false);
  assert.equal(JSON.parse(storage.getItem('slinkey:v1')).instrument, 'bass');
  assert.equal(storage.getItem('woodshed:v1'), JSON.stringify(old));
});

test('once copied, the old name is never read again', () => {
  const storage = memory({
    'woodshed:v1': JSON.stringify({ ...st.defaultState(today), instrument: 'bass' }),
    'slinkey:v1': JSON.stringify({ ...st.defaultState(today), instrument: 'guitar' }),
  });
  assert.equal(st.load(storage, today).state.instrument, 'guitar');
});

test('backups carry the new name and old ones still import', () => {
  const state = st.defaultState(today);
  assert.equal(JSON.parse(st.exportJSON(state)).app, 'slinkey');
  assert.equal(st.importJSON(JSON.stringify({ app: 'woodshed', data: state }), today).v, st.VERSION);
});

test('comeback questions, quiz scores and half-finished answers survive, junk does not', () => {
  const state = st.sanitize({
    v: 1,
    review: [{ instrument: 'guitar', session: 2, q: 1 }, { instrument: 'guitar', session: 2, q: 1 }, { instrument: 'drums', session: 1, q: 0 }, { instrument: 'bass', session: 30, q: 0 }, { instrument: 'bass', session: 3, q: 7 }, null],
    log: [
      { date: '2026-12-21', instrument: 'guitar', session: 1, quiz: { right: 2, total: 3 } },
      { date: '2026-12-21', instrument: 'guitar', session: 2, quiz: { right: 9, total: 3 } },
    ],
    draft: { instrument: 'guitar', session: 3, date: today, checks: { warm: true }, answers: { 0: 0, 1: 2, 5: 1, 2: 'x' } },
  }, today);
  assert.deepEqual(state.review, [{ instrument: 'guitar', session: 2, q: 1 }]);
  assert.deepEqual(state.log.map((e) => e.quiz), [{ right: 2, total: 3 }, null]);
  assert.deepEqual(state.draft.answers, { 0: 0, 1: 2 });
});

test('data saved before quizzes existed gets empty ones', () => {
  const state = st.sanitize({ v: 1, log: [{ date: '2026-12-21', instrument: 'guitar', session: 1 }] }, today);
  assert.deepEqual(state.review, []);
  assert.equal(state.log[0].quiz, null);
});

test('wrap-up fields in an unfinished session survive, junk does not', () => {
  const base = { instrument: 'guitar', session: 3, date: today, checks: {} };
  const kept = st.sanitize({ v: 1, draft: { ...base, note: 'buzzing B string', tempo: '96', rating: 'hard', advance: false } }, today).draft;
  assert.equal(kept.note, 'buzzing B string');
  assert.equal(kept.tempo, '96');
  assert.equal(kept.rating, 'hard');
  assert.equal(kept.advance, false);

  const junk = st.sanitize({ v: 1, draft: { ...base, note: 'x'.repeat(900), tempo: '9<b>', rating: 'great', advance: 'yes' } }, today).draft;
  assert.equal(junk.note.length, 500);
  assert.equal(junk.tempo, '');
  assert.equal(junk.rating, null);
  assert.equal(junk.advance, null);

  const old = st.sanitize({ v: 1, draft: base }, today).draft;
  assert.deepEqual([old.note, old.tempo, old.rating, old.advance], ['', '', null, null]);
});

test('data saved before songwriter mode loads with it switched off', () => {
  const old = st.defaultState(today);
  delete old.songwriter;
  delete old.sketches;
  delete old.sketch;
  const state = st.sanitize(old, today);
  assert.equal(state.songwriter, false);
  assert.deepEqual(state.sketches, []);
  assert.equal(state.sketch, null);
});

test('the chord course is saved like the other courses', () => {
  const state = st.sanitize({
    songwriter: true,
    log: [{ date: today, instrument: 'chords', session: 3, minutes: 20 }],
    review: [{ instrument: 'chords', session: 1, q: 0 }],
    swaps: { 'chords:2': 'https://youtu.be/abcdefghijk' },
    bpm: { chords: 88 },
    draft: { instrument: 'chords', session: 4, date: today, checks: { warm: true } },
  }, today);
  assert.equal(state.songwriter, true);
  assert.equal(state.log[0].instrument, 'chords');
  assert.equal(state.review.length, 1);
  assert.ok(state.swaps['chords:2']);
  assert.equal(state.bpm.chords, 88);
  assert.equal(state.draft.instrument, 'chords');
  // 'chords' is a course, not something you can pick as your instrument or file a link under.
  assert.equal(st.sanitize({ instrument: 'chords' }, today).instrument, 'guitar');
});

test('sketches survive a backup, and junk in them is dropped', () => {
  const sketch = { id: 's1', name: 'Verse', note: 'slow', tuning: 'dadgad', style: 'ballad', bpm: 72, bars: [{ name: 'D', frets: '004200', capo: 2 }] };
  const state = st.sanitize({
    sketches: [sketch, { ...sketch, id: 's2', tuning: 'banjo' }, null, 'x',
      { ...sketch, id: 's3', style: 'polka', bpm: 9000, name: 7, bars: [{ name: 'Hmm', frets: '004200' }, { name: 'D', frets: '1' }, { name: 'D', frets: '004200', capo: 40 }, ...Array(30).fill({ name: 'D', frets: '004200' })] }],
    sketch: { ...sketch, dirty: true },
  }, today);
  assert.deepEqual(state.sketches.map((s) => s.id), ['s1', 's3']);
  assert.deepEqual(state.sketches[0], sketch);
  const [, odd] = state.sketches;
  assert.deepEqual([odd.style, odd.bpm, odd.name], ['ballad', 80, '']);
  assert.equal(odd.bars.length, 16);
  assert.equal(odd.bars[0].capo, 0);
  assert.equal(state.sketch.dirty, true);
  assert.deepEqual(st.importJSON(st.exportJSON(state), today), state);
});
