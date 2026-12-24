import test from 'node:test';
import assert from 'node:assert/strict';
import { shuffledOrder, recordAnswer, dueReviews, expected, soundGroups, fretNote } from '../js/quiz.js';

test('shuffled order keeps every option exactly once and depends on the random source', () => {
  assert.deepEqual([...shuffledOrder(4, () => 0.3)].sort(), [0, 1, 2, 3]);
  assert.notDeepEqual(shuffledOrder(4, () => 0), shuffledOrder(4, () => 0.99));
});

test('a wrong answer joins the comeback list once, a right one leaves it', () => {
  let list = recordAnswer([], 'guitar', 3, 1, false);
  list = recordAnswer(list, 'guitar', 3, 1, false);
  assert.deepEqual(list, [{ instrument: 'guitar', session: 3, q: 1 }]);
  assert.deepEqual(recordAnswer(list, 'guitar', 3, 1, true), []);
});

test('a question missed again moves to the back of the queue', () => {
  let list = recordAnswer([], 'bass', 1, 0, false);
  list = recordAnswer(list, 'bass', 2, 0, false);
  list = recordAnswer(list, 'bass', 1, 0, false);
  assert.deepEqual(list.map((r) => r.session), [2, 1]);
});

test('comebacks come from other sessions of the same instrument, two at most, oldest first', () => {
  const list = [
    { instrument: 'guitar', session: 1, q: 0 },
    { instrument: 'bass', session: 1, q: 0 },
    { instrument: 'guitar', session: 2, q: 0 },
    { instrument: 'guitar', session: 3, q: 2 },
    { instrument: 'guitar', session: 4, q: 1 },
  ];
  assert.deepEqual(dueReviews(list, 'guitar', 2).map((r) => r.session), [1, 3]);
  assert.deepEqual(dueReviews(list, 'bass', 1), []);
});

test('fretboard notes are counted from the lowest string', () => {
  assert.equal(fretNote('guitar', 0, 0), 'E');
  assert.equal(fretNote('guitar', 1, 3), 'C');
  assert.equal(fretNote('guitar', 5, 1), 'F');
  assert.equal(fretNote('bass', 0, 5), 'A');
  assert.equal(fretNote('bass', 3, 7), 'D');
});

test('sound questions work out their own answer', () => {
  assert.equal(expected({ kind: 'quality', chord: 'G7' }), 'Dominant 7th');
  assert.equal(expected({ kind: 'quality', chord: 'Am' }), 'Minor');
  assert.equal(expected({ kind: 'interval', root: 45, semitones: 7 }), 'Fifth');
  assert.equal(expected({ kind: 'progression', chords: ['G', 'C', 'D', 'Em'] }), 'I IV V vi');
  assert.equal(expected({ kind: 'mode', root: 45, mode: 'dorian' }), 'Dorian');
  assert.equal(expected({ kind: 'key', chords: ['C', 'F', 'G', 'C'] }), 'C');
});

test('sounds are groups of notes played one after another', () => {
  assert.equal(soundGroups({ kind: 'quality', chord: 'C' }).length, 1);
  assert.deepEqual(soundGroups({ kind: 'interval', root: 45, semitones: 12 }), [[45], [57]]);
  assert.equal(soundGroups({ kind: 'progression', chords: ['C', 'F'] }).length, 2);
  assert.equal(soundGroups({ kind: 'mode', root: 45, mode: 'mixolydian' }).length, 8);
});
