// Groove mode: 48 grooves and licks from many traditions, one a day. All lines are original, written in each style.
// Videos and recordings belong to their creators.
import { parseTab, noteMidi, meterOf } from './groove.js';
import { grooveStyle } from './jam.js';
import { SOUL, ROCK } from './grooves/soul-rock.js';
import { JAZZ, CARIBBEAN } from './grooves/jazz-caribbean.js';
import { LATIN, AFRICA } from './grooves/latin-africa.js';
import { ARAB, EURASIA } from './grooves/arab-eurasia.js';

export const GROOVE_BLOCKS = [
  { name: 'Soul and funk', aim: 'The pocket: where you stop a note matters as much as where you start it.' },
  { name: 'Rock and blues', aim: 'Drive the song with even, stubborn time.' },
  { name: 'Jazz and its cousins', aim: 'Walk, swing and lean back.' },
  { name: 'Caribbean', aim: 'Leave holes, and let the holes dance.' },
  { name: 'Latin America', aim: 'Play ahead of the bar and against the drum.' },
  { name: 'Africa', aim: 'Repeat a small shape until it becomes the floor.' },
  { name: 'Arab world and Maghreb', aim: 'Follow the drum: low stroke, high stroke, space.' },
  { name: 'Europe and Asia', aim: 'Odd bars, hand claps and new places to put the weight.' },
];

const ROWS = [SOUL, ROCK, JAZZ, CARIBBEAN, LATIN, AFRICA, ARAB, EURASIA].flat();

export const GROOVE_COURSE = ROWS.map((row, i) => {
  const meter = meterOf(row.meter);
  const [id, channel, minutes, title] = row.video;
  const [from, to] = row.bpm;
  const tab = (text) => parseTab(text, meter.steps);
  return {
    n: i + 1,
    block: Math.floor(i / 6),
    checkpoint: (i + 1) % 12 === 0,
    title: row.title,
    region: row.region,
    goal: row.goal,
    video: { id, channel, minutes, title },
    warm: row.count,
    idea: row.idea,
    learn: row.learn,
    notes: row.notes,
    noteText: row.noteText,
    meter,
    drums: row.drums,
    simple: tab(row.simple),
    full: tab(row.full),
    drill: { name: 'The full groove', how: row.how, from, to },
    lick: { name: row.lick[0], bars: tab(row.lick[1]) },
    play: row.yours,
    tips: row.tips,
    avoid: row.avoid,
    listen: row.listen,
    source: row.source, // 'drum': the lesson is a drum lesson. 'starter': no written bass pattern was found.
  };
});

/** Four bars for the band: the groove goes round, so a one-bar idea repeats. */
export const fourBars = (bars) => [0, 1, 2, 3].map((i) => bars[i % bars.length]);

export const bandBars = (bars) => fourBars(bars).map((bar) => bar.map((n) => ({ step: n.step, midi: noteMidi(n), len: n.len, accent: n.flags.includes('>') })));

export const styleFor = (session) => grooveStyle({ ...session.meter, drums: session.drums.parts, comp: session.drums.comp });

export const GROOVE_PRACTICE = ROWS.map((row, i) => {
  const session = GROOVE_COURSE[i];
  return {
    scene: row.scene,
    jam: {
      style: styleFor(session),
      name: `${row.title} · ${session.meter.name}`,
      bpm: session.drill.from,
      bars: fourBars(row.chords.split(' ')),
      voicings: bandBars(session.full),
      mark: [],
      simple: 'The band leaves you room. Play the simple version.',
      skill: 'Now play the full version.',
      stageNames: ['Listen', 'Simple', 'Full groove', 'On your own'],
    },
    quiz: row.quiz,
  };
});
