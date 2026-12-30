import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../js/clock.js';

const fakeAudio = () => ({ currentTime: 0, resume: async () => {}, close() {} });

test('steps are scheduled just ahead of the audio clock and never burst after a stall', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const audio = fakeAudio();
  const times = [];
  const clock = createClock({ stepSeconds: () => 0.5, onStep: (time) => times.push(time), makeAudio: () => audio });
  assert.equal(await clock.start(), true);
  assert.equal(times.length, 1);
  audio.currentTime = 0.45;
  t.mock.timers.tick(25);
  assert.equal(times.length, 2);
  assert.ok(Math.abs(times[1] - times[0] - 0.5) < 1e-9);
  audio.currentTime = 60;
  t.mock.timers.tick(25);
  assert.equal(times.length, 3);
  clock.stop();
  assert.equal(clock.running, false);
  t.mock.timers.tick(1000);
  assert.equal(times.length, 3);
});

test('without Web Audio it reports failure', async () => {
  const clock = createClock({ stepSeconds: () => 1, onStep() {}, makeAudio: () => null });
  assert.equal(await clock.start(), false);
});

const slowAudio = () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  return { audio: { currentTime: 0, resume: () => gate, close() {} }, release: () => release() };
};

test('starting twice before audio wakes up runs one timer', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { audio, release } = slowAudio();
  const times = [];
  const clock = createClock({ stepSeconds: () => 0.5, onStep: (time) => times.push(time), makeAudio: () => audio });
  const both = Promise.all([clock.start(), clock.start()]);
  release();
  assert.deepEqual(await both, [true, true]);
  assert.equal(times.length, 1);
  clock.stop();
  audio.currentTime = 10;
  t.mock.timers.tick(1000);
  assert.equal(times.length, 1);
});

test('closing while audio is still waking up starts nothing', async () => {
  const { audio, release } = slowAudio();
  const times = [];
  const clock = createClock({ stepSeconds: () => 0.5, onStep: (time) => times.push(time), makeAudio: () => audio });
  const started = clock.start();
  clock.close();
  release();
  await started;
  assert.equal(clock.running, false);
  assert.equal(times.length, 0);
});
