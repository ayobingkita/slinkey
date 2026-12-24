import test from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE, getPractice } from '../js/practice.js';
import { COURSE } from '../js/course.js';
import { expected, soundGroups, fretNote } from '../js/quiz.js';
import { STYLES, parseChord } from '../js/jam.js';
import { INSTRUMENTS } from '../js/store.js';

const each = (fn) => INSTRUMENTS.forEach((i) => PRACTICE[i].forEach((p, n) => fn(p, i, `${i} ${n + 1}`)));

test('every session has a situation, a jam chart, a track and three questions', () => {
  for (const i of INSTRUMENTS) assert.equal(PRACTICE[i].length, 24);
  each((p, instrument, at) => {
    assert.ok(p.scene.length > 40, at);
    assert.ok(STYLES[p.jam.style], at);
    assert.ok(p.jam.bpm >= 60 && p.jam.bpm <= 140, at);
    for (const chord of p.jam.bars) assert.ok(parseChord(chord).tones, `${at} ${chord}`);
    assert.ok(p.jam.mark.length && p.jam.mark.every((b) => b >= 0 && b < p.jam.bars.length), at);
    assert.ok(p.jam.simple.length > 10 && p.jam.skill.length > 10, at);
    assert.match(p.track.id, /^[\w-]{11}$/, at);
    assert.equal(p.quiz.length, 3, at);
  });
  assert.equal(getPractice('bass', 25), null);
});

test('questions have three different options and a reason', () => {
  each((p, instrument, at) => {
    for (const q of p.quiz) {
      assert.equal(q.options.length, 3, `${at} ${q.q}`);
      assert.equal(new Set(q.options).size, 3, `${at} ${q.q}`);
      assert.ok(q.why.length > 8 && q.q.length > 10, `${at} ${q.q}`);
    }
  });
});

test('fretboard and sound answers match the music', () => {
  let checked = 0;
  each((p, instrument, at) => {
    for (const q of p.quiz) {
      if (q.type === 'fret') assert.equal(q.options[0], fretNote(instrument, q.fret.string, q.fret.fret), at);
      else if (q.type === 'ear') {
        assert.equal(q.options[0], expected(q.sound), `${at} ${q.q}`);
        assert.ok(soundGroups(q.sound).flat().every((m) => m >= 45 && m <= 84), `${at} too low or high for a phone speaker`);
      } else continue;
      checked += 1;
    }
  });
  assert.ok(checked >= 20, `only ${checked} computed questions`);
});

test('no video is used twice across lessons and play-alongs', () => {
  const ids = INSTRUMENTS.flatMap((i) => [...PRACTICE[i].map((p) => p.track.id), ...COURSE[i].map((s) => s.video.id)]);
  assert.equal(new Set(ids).size, 96);
});
