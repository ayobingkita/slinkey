import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, chordNotes, STYLES, barEvents, STAGES, barsPerStage, nextBar, stringSamples, grooveStyle } from '../js/jam.js';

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

test('a voicing is strummed where the chord stab would be', () => {
  const strums = barEvents('rock', 'Cadd9', 'guitar', [48, 52, 55, 62, 64]).filter((e) => e.voice === 'strum');
  assert.deepEqual(strums.map((e) => e.step), STYLES.rock.chord);
  assert.deepEqual(strums[0].notes, [48, 52, 55, 62, 64]);
  assert.equal(barEvents('rock', 'C', 'guitar').filter((e) => e.voice === 'strum').length, 0);
});

test('a plucked string starts loud, dies away and repeats at its pitch', () => {
  let n = 0;
  const random = () => ((n = (n * 75 + 74) % 65537) / 65537);
  const { samples, rate } = stringSamples(220, 22050, 1, random);
  assert.equal(samples.length, 22050);
  const loud = (from) => Math.max(...samples.slice(from, from + 500).map(Math.abs));
  assert.ok(loud(0) > 0.5 && loud(21000) < loud(0) / 3, `${loud(0)} then ${loud(21000)}`);
  assert.ok(samples.every((s) => Math.abs(s) <= 1));
  assert.ok(Math.abs(rate - 220) / 220 < 0.02, `buffer pitch ${rate}`);
});

test('a groove brings its own meter and drums, and plays exactly the tab given', () => {
  const style = grooveStyle({ steps: 9, perBeat: 2, groups: [2, 2, 2, 3], drums: { low: '0', high: '2 4', shaker: '0 2 4 6 8' } });
  const notes = [{ step: 0, midi: 28, len: 2, accent: true }, { step: 6, midi: null, len: 3 }];
  const events = barEvents(style, 'Em', 'bass', notes);
  const at = (voice) => events.filter((e) => e.voice === voice).map((e) => e.step);
  assert.deepEqual(at('low'), [0]);
  assert.deepEqual(at('high'), [2, 4]);
  assert.deepEqual(at('pluck'), [0]);
  assert.deepEqual(at('dead'), [6]);
  assert.deepEqual(events.find((e) => e.voice === 'pluck').notes, [28]);
  assert.ok(events.every((e) => e.step < 9));
  assert.deepEqual(barEvents(style, 'Em', 'bass').filter((e) => e.voice === 'pluck' || e.voice === 'dead'), [], 'your part is left out');
  assert.deepEqual(events.filter((e) => e.voice === 'kick'), []);
});
