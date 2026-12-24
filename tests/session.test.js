import test from 'node:test';
import assert from 'node:assert/strict';
import { checkedMinutes, suggestAdvance, splitMinutes } from '../js/schedule.js';
import { clampBpm, isAudible } from '../js/metronome.js';

const all = { warm: true, learn: true, drill: true, play: true };

test('logged minutes are only the phases ticked off', () => {
  const parts = splitMinutes(30);
  assert.equal(checkedMinutes(all, parts), 30);
  assert.equal(checkedMinutes({ warm: true }, parts), parts.warm);
  assert.equal(checkedMinutes({}, parts), 0);
});

test('the course moves on only for a complete session that was not hard', () => {
  assert.equal(suggestAdvance(all, 'right'), true);
  assert.equal(suggestAdvance(all, 'easy'), true);
  assert.equal(suggestAdvance(all, null), true);
  assert.equal(suggestAdvance(all, 'hard'), false);
  assert.equal(suggestAdvance({ ...all, play: false }, 'easy'), false);
});

test('tempo stays in a playable range', () => {
  assert.equal(clampBpm(10), 40);
  assert.equal(clampBpm(999), 240);
  assert.equal(clampBpm('92.6'), 93);
  assert.equal(clampBpm('abc'), 80);
});

test('2 and 4 mode only sounds the backbeat', () => {
  assert.deepEqual([0, 1, 2, 3].map((b) => isAudible(b, 'all')), [true, true, true, true]);
  assert.deepEqual([0, 1, 2, 3].map((b) => isAudible(b, 'backbeat')), [false, true, false, true]);
});
