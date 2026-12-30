import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE, blocksFor } from '../js/course.js';
import { PRACTICE, getPractice } from '../js/practice.js';
import { TUNINGS, shapeProblems, shapeNotes } from '../js/voicing.js';
import { STYLES, parseChord } from '../js/jam.js';
import { expected, soundGroups } from '../js/quiz.js';
import { shapeKey } from '../js/chords.js';

const sessions = COURSE.chords;

test('24 complete chord sessions in six blocks', () => {
  assert.equal(sessions.length, 24);
  assert.equal(PRACTICE.chords.length, 24);
  assert.equal(blocksFor('chords').length, 6);
  assert.notDeepEqual(blocksFor('chords'), blocksFor('guitar'));
  sessions.forEach((s, i) => {
    const at = `chords ${i + 1}`;
    assert.equal(s.n, i + 1);
    assert.equal(s.block, Math.floor(i / 4));
    assert.equal(s.checkpoint, s.n === 12 || s.n === 24);
    for (const field of ['title', 'goal', 'warm', 'learn', 'play']) assert.ok(s[field]?.length > 10 || (field === 'title' && s[field].length > 3), `${at} ${field}`);
    assert.ok(s.idea.join(' ').length > 200, `${at} idea`);
    assert.ok(s.tips.length >= 2, `${at} tips`);
    assert.ok(s.video.channel && s.video.minutes > 0 && s.video.title, at);
    assert.match(s.video.id, /^[\w-]{11}$/, at);
    assert.ok(s.drill.name && s.drill.how.length > 20 && s.drill.from >= 40 && s.drill.from < s.drill.to && s.drill.to <= 240, `${at} drill`);
  });
});

test('every shape sounds the chord it is named after', () => {
  for (const s of sessions) {
    assert.ok(Object.hasOwn(TUNINGS, s.tuning), `chords ${s.n}`);
    assert.ok(s.shapes.length >= 3, `chords ${s.n}`);
    assert.deepEqual(s.shapes.flatMap((shape) => shapeProblems(shape, s.tuning)), [], `chords ${s.n}`);
    assert.equal(new Set(s.shapes.map(shapeKey)).size, s.shapes.length, `chords ${s.n} shape names`);
  }
});

test('the four tuning sessions really are retuned', () => {
  assert.deepEqual(sessions.slice(16, 20).map((s) => s.tuning), ['dropD', 'dadgad', 'openD', 'openC']);
});

test('the band strums the shape shown for each bar', () => {
  PRACTICE.chords.forEach((p, i) => {
    const at = `chords ${i + 1}`;
    const session = sessions[i];
    assert.ok(p.scene.length > 40, at);
    assert.ok(STYLES[p.jam.style], at);
    assert.ok(p.jam.bpm >= 60 && p.jam.bpm <= 140, at);
    assert.ok(p.jam.bars.length >= 4 && p.jam.bars.length <= 8, at);
    assert.equal(p.jam.voicings.length, p.jam.bars.length, at);
    p.jam.bars.forEach((name, bar) => {
      assert.ok(parseChord(name), at);
      assert.ok(session.shapes.some((s) => s.name === name && String(shapeNotes(s.frets, session.tuning, s.capo)) === String(p.jam.voicings[bar])), `${at} bar ${bar} ${name}`);
    });
    assert.ok(p.jam.mark.length && p.jam.mark.every((b) => b >= 0 && b < p.jam.bars.length), at);
    assert.ok(p.jam.simple.length > 10 && p.jam.skill.length > 10, at);
    assert.equal(p.track, undefined);
  });
  assert.equal(getPractice('chords', 25), null);
});

test('questions are complete and the ear answers match the music', () => {
  let ears = 0;
  PRACTICE.chords.forEach((p, i) => {
    assert.equal(p.quiz.length, 3, `chords ${i + 1}`);
    for (const q of p.quiz) {
      assert.equal(q.options.length, 3, q.q);
      assert.equal(new Set(q.options).size, 3, q.q);
      assert.ok(q.why.length > 8 && q.q.length > 10, q.q);
      if (q.type !== 'ear') continue;
      assert.equal(q.options[0], expected(q.sound), `chords ${i + 1} ${q.q}`);
      assert.ok(soundGroups(q.sound).flat().every((m) => m >= 45 && m <= 84), q.q);
      ears += 1;
    }
  });
  assert.ok(ears >= 10, `only ${ears} ear questions`);
});

test('chord lesson videos are not used anywhere else', () => {
  const others = [...COURSE.guitar, ...COURSE.bass].map((s) => s.video.id).concat([...PRACTICE.guitar, ...PRACTICE.bass].map((p) => p.track.id));
  const ids = sessions.map((s) => s.video.id);
  assert.equal(new Set([...ids, ...others]).size, others.length + 24);
});
