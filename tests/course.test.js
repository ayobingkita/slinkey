import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE, BLOCKS, SITES, getSession } from '../js/course.js';
import { INSTRUMENTS, safeUrl } from '../js/store.js';

test('each instrument has 24 complete, numbered sessions', () => {
  for (const instrument of INSTRUMENTS) {
    assert.equal(COURSE[instrument].length, 24);
    COURSE[instrument].forEach((s, i) => {
      assert.equal(s.n, i + 1);
      for (const field of ['title', 'goal', 'warm', 'learn', 'play']) assert.ok(s[field]?.length > 10 || field === 'title' && s[field].length > 3, `${instrument} ${s.n} ${field}`);
      assert.match(s.video.id, /^[\w-]{11}$/);
      assert.ok(s.video.channel && s.video.minutes > 0);
      assert.ok(s.drill.name && s.drill.how.length > 20);
      assert.ok(s.drill.from >= 40 && s.drill.from < s.drill.to && s.drill.to <= 240, `${instrument} ${s.n} tempo`);
      assert.equal(s.checkpoint, s.n === 12 || s.n === 24);
    });
  }
});

test('no lesson video is used twice', () => {
  const ids = INSTRUMENTS.flatMap((i) => COURSE[i].map((s) => s.video.id));
  assert.equal(new Set(ids).size, 48);
});

test('six blocks of four sessions', () => {
  assert.equal(BLOCKS.length, 6);
  assert.equal(getSession('bass', 9).block, 2);
  assert.equal(getSession('guitar', 24).block, 5);
  assert.equal(getSession('guitar', 25), null);
});

test('extra sites are safe web links', () => {
  assert.ok(SITES.length >= 5);
  for (const s of SITES) assert.equal(safeUrl(s.url), s.url);
});
