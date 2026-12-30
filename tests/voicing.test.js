import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChord, chordNotes, barEvents } from '../js/jam.js';
import { TUNINGS, parseFrets, shapeNotes, degree, shapeProblems } from '../js/voicing.js';
import { expected } from '../js/quiz.js';

test('chord names cover the songwriter qualities and slash bass', () => {
  assert.deepEqual(parseChord('Cadd9').tones, [0, 4, 7, 14]);
  assert.deepEqual(parseChord('F♯m11'), { root: 6, tones: [0, 3, 7, 10, 14, 17] });
  assert.deepEqual(parseChord('C6/9').tones, [0, 4, 7, 9, 14]);
  assert.deepEqual(parseChord('Cmaj7♯11').tones, [0, 4, 7, 11, 18]);
  assert.deepEqual(parseChord('D/F♯'), { root: 2, tones: [0, 4, 7], bass: 6 });
  assert.equal(parseChord('AmMaj7/G♯').bass, 8);
  assert.throws(() => parseChord('Cwhat'));
  assert.throws(() => parseChord('toString'));
});

test('the band plays the slash bass note under the chord', () => {
  const [first] = barEvents('ballad', 'D/F♯', 'guitar').filter((e) => e.voice === 'bass');
  assert.equal(first.notes[0] % 12, 6);
});

test('a shape becomes the notes its strings sound', () => {
  assert.deepEqual(parseFrets('x32010'), [null, 3, 2, 0, 1, 0]);
  assert.deepEqual(parseFrets('x-7-10-x-8-x'), [null, 7, 10, null, 8, null]);
  for (const bad of ['x3201', 'x32010x', 'abcdef', 'x-7-10', '', 'x-99-0-0-0-0']) assert.equal(parseFrets(bad), null, bad);
  assert.deepEqual(shapeNotes('x32010', 'std'), [48, 52, 55, 60, 64]);
  assert.deepEqual(shapeNotes('x32010', 'std', 3), [51, 55, 58, 63, 67]);
  assert.deepEqual(shapeNotes('000000', 'dadgad'), TUNINGS.dadgad.strings);
});

test('each note is named by its job in the chord', () => {
  assert.equal(degree('C', 48), 'R');
  assert.equal(degree('Am', 60), '♭3');
  assert.equal(degree('Cadd9', 62), '9');
  assert.equal(degree('Dsus2', 64), '2');
  assert.equal(degree('A7sus4', 62), '4');
  assert.equal(degree('G13', 64), '13');
  assert.equal(degree('C6/9', 57), '6');
  assert.equal(degree('Fmaj7♯11', 59), '♯11');
});

test('a shape that does not match its name is reported', () => {
  assert.deepEqual(shapeProblems({ name: 'Cadd9', frets: 'x32030' }, 'std'), []);
  assert.deepEqual(shapeProblems({ name: 'G13', frets: '3x345x' }, 'std'), []);
  assert.match(shapeProblems({ name: 'C', frets: 'x32030' }, 'std').join(), /does not belong/);
  assert.match(shapeProblems({ name: 'B7', frets: 'x6x40x' }, 'std').join(), /missing/);
  assert.match(shapeProblems({ name: 'C', frets: '032010' }, 'std').join(), /lowest note/);
  assert.match(shapeProblems({ name: 'C', frets: 'x3x0-1' }, 'std').join(), /frets/);
  assert.match(shapeProblems({ name: 'E', frets: '0-2-9-1-0-0' }, 'std').join(), /stretch/);
});

test('ear questions can name the new colours and borrowed numerals', () => {
  assert.equal(expected({ kind: 'quality', chord: 'Csus2' }), 'Sus2');
  assert.equal(expected({ kind: 'quality', chord: 'Cadd9' }), 'Add 9');
  assert.equal(expected({ kind: 'progression', chords: ['C', 'A♭', 'B♭', 'C'] }), 'I ♭VI ♭VII I');
  assert.ok(chordNotes('G13', 52).every((m) => m <= 84));
});
