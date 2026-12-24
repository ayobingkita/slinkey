import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, chordNotes, STYLES, barEvents, STAGES, barsPerStage, nextBar } from '../js/jam.js';

test('chord names become pitch classes', () => {
  assert.deepEqual(parseChord('C'), { root: 0, tones: [0, 4, 7] });
  assert.deepEqual(parseChord('Am'), { root: 9, tones: [0, 3, 7] });
  assert.deepEqual(parseChord('B♭7'), { root: 10, tones: [0, 4, 7, 10] });
  assert.deepEqual(parseChord('F#m7'), { root: 6, tones: [0, 3, 7, 10] });
  assert.deepEqual(parseChord('Cmaj7'), { root: 0, tones: [0, 4, 7, 11] });
  assert.throws(() => parseChord('H'));
});

test('chords sit in one register', () => {
  for (const name of ['C', 'B', 'E', 'F']) {
    const notes = chordNotes(name, 52);
    assert.ok(notes[0] >= 52 && notes[0] < 64, name);
  }
});

test('the band leaves out the instrument you are playing', () => {
  for (const style of Object.keys(STYLES)) {
    const forGuitar = new Set(barEvents(style, 'C', 'guitar').map((e) => e.voice));
    const forBass = new Set(barEvents(style, 'C', 'bass').map((e) => e.voice));
    assert.ok(forGuitar.has('bass') && !forGuitar.has('chord'), style);
    assert.ok(forBass.has('chord') && !forBass.has('bass'), style);
    for (const e of barEvents(style, 'C', 'guitar')) assert.ok(e.step >= 0 && e.step < 4 * STYLES[style].perBeat, style);
  }
});

test('four stages run in order and stop at the end', () => {
  assert.deepEqual(STAGES.map((s) => s.key), ['listen', 'simple', 'skill', 'own']);
  assert.equal(barsPerStage(4), 8);
  assert.equal(barsPerStage(12), 12);
  assert.deepEqual(nextBar({ stage: 0, bar: 0 }, 4), { stage: 0, bar: 1 });
  assert.deepEqual(nextBar({ stage: 0, bar: 7 }, 4), { stage: 1, bar: 0 });
  assert.equal(nextBar({ stage: 3, bar: 7 }, 4), null);
  assert.deepEqual(nextBar({ stage: 2, bar: 7 }, 4, true), { stage: 2, bar: 0 });
});
