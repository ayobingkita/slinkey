import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSE, blocksFor } from '../js/course.js';
import { PRACTICE, getPractice } from '../js/practice.js';
import { tabProblems, meterOf, countLabels } from '../js/groove.js';
import { barEvents } from '../js/jam.js';
import { bandBars } from '../js/grooves.js';

const sessions = COURSE.grooves;
const steps = (text) => (text ? text.split(' ').map(Number) : []);

test('count labels match the meter', () => {
  assert.deepEqual(countLabels(meterOf('4/4')).slice(0, 5), ['1', 'e', '&', 'a', '2']);
  assert.deepEqual(countLabels(meterOf('swing')).slice(0, 4), ['1', '&', 'a', '2']);
  assert.deepEqual(countLabels(meterOf('9/8')), ['1', '2', '1', '2', '1', '2', '1', '2', '3']);
});

test('48 complete grooves in eight blocks', () => {
  assert.equal(sessions.length, 48);
  assert.equal(PRACTICE.grooves.length, 48);
  assert.equal(blocksFor('grooves').length, 8);
  assert.equal(new Set(sessions.map((s) => s.title)).size, 48);
  sessions.forEach((s, i) => {
    const at = `groove ${i + 1} ${s.title}`;
    assert.equal(s.n, i + 1);
    assert.equal(s.block, Math.floor(i / 6));
    for (const field of ['region', 'goal', 'warm', 'learn', 'play', 'avoid', 'noteText']) assert.ok(s[field]?.length > (field === 'region' ? 3 : 15), `${at} ${field}`);
    assert.ok(s.idea.join(' ').length > 180, `${at} idea`);
    assert.ok(s.tips.length >= 2, `${at} tips`);
    assert.equal(s.listen.length, 3, `${at} listen`);
    assert.ok(s.drill.how.length > 20 && s.drill.from >= 40 && s.drill.from < s.drill.to && s.drill.to <= 240, `${at} tempo`);
    assert.ok(s.video.channel && s.video.minutes > 0 && s.video.title, at);
    assert.match(s.video.id, /^[\w-]{11}$/, at);
    assert.ok([undefined, 'drum', 'starter'].includes(s.source), at);
  });
});

test('every tab is playable, in the stated notes, and the full groove adds something', () => {
  for (const s of sessions) {
    for (const [name, bars] of [['simple', s.simple], ['full', s.full], ['lick', s.lick.bars]]) {
      assert.ok(bars.length <= 4, `${s.n} ${name}`);
      assert.deepEqual(tabProblems(bars, s.notes), [], `groove ${s.n} ${s.title} ${name}`);
    }
    assert.notDeepEqual(s.simple, s.full, `${s.n}`);
    assert.ok(s.full.flat().length >= s.simple.flat().length, `${s.n} full is not thinner than simple`);
  }
});

test('the band plays exactly the tab shown', () => {
  sessions.forEach((s, i) => {
    const { jam } = PRACTICE.grooves[i];
    assert.equal(jam.bars.length, 4);
    jam.voicings.forEach((voicing, bar) => {
      const shown = s.full[bar % s.full.length];
      const events = barEvents(jam.style, jam.bars[bar], 'bass', voicing);
      assert.deepEqual(events.filter((e) => e.voice === 'pluck' || e.voice === 'dead').map((e) => e.step), shown.map((n) => n.step), `${s.n}`);
      assert.ok(events.every((e) => e.step >= 0 && e.step < s.meter.steps), `${s.n} drum step past the bar`);
    });
    assert.deepEqual(jam.voicings, bandBars(s.full));
  });
});

test('charted rhythms put the drum where the source does, and the bass on the low strokes', () => {
  const charts = {
    Maqsum: ['0 8', '2 6 12'],
    Saidi: ['0 6 8', '2 12'],
    Malfuf: ['0 8', '3 6 11 14'],
    Khaliji: ['0 3 8 11', '6 14'],
    'Karsilama 9/8': ['0 4', '2 6 7 8'],
  };
  for (const [title, [low, high]] of Object.entries(charts)) {
    const s = sessions.find((x) => x.title === title);
    assert.ok(s, title);
    assert.equal(s.drums.parts.low, low, title);
    assert.equal(s.drums.parts.high, high, title);
    for (const bars of [s.simple, s.full]) {
      for (const bar of bars) for (const step of steps(low)) assert.ok(bar.some((n) => n.step === step), `${title}: no bass on dum at ${step}`);
    }
  }
});

test('quiz questions are complete', () => {
  PRACTICE.grooves.forEach((p, i) => {
    assert.ok(p.scene.length > 40, `${i + 1} scene`);
    assert.equal(p.quiz.length, 3, `${i + 1}`);
    for (const q of p.quiz) {
      assert.equal(new Set(q.options).size, 3, q.q);
      assert.ok(q.why.length > 8 && q.q.length > 10, q.q);
    }
  });
  assert.equal(getPractice('grooves', 49), null);
});

test('no lesson video is used twice anywhere', () => {
  const others = [...COURSE.guitar, ...COURSE.bass, ...COURSE.chords].map((s) => s.video.id)
    .concat([...PRACTICE.guitar, ...PRACTICE.bass].map((p) => p.track.id));
  const ids = sessions.map((s) => s.video.id);
  assert.equal(new Set([...ids, ...others]).size, new Set(others).size + 48);
});
