// The practice click: four beats to the bar, on the shared audio clock.
import { createClock } from './clock.js';

export const clampBpm = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(240, Math.max(40, n)) : 80;
};

/** beat is 0-3 within a bar of four. */
export const isAudible = (beat, mode) => mode !== 'backbeat' || beat % 2 === 1;

export function createMetronome({ onBeat } = {}) {
  let bpm = 80;
  let mode = 'all';

  const click = (audio, time, accent) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accent ? 1568 : 1046;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.7 : 0.45, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(gain).connect(audio.destination);
    osc.start(time);
    osc.stop(time + 0.07);
  };

  const clock = createClock({
    stepSeconds: () => 60 / bpm,
    onStep: (time, step) => {
      const beat = step % 4;
      if (isAudible(beat, mode)) click(clock.audio, time, mode === 'all' && beat === 0);
      clock.later(time, () => onBeat?.(beat));
    },
  });

  return {
    get running() {
      return clock.running;
    },
    get bpm() {
      return bpm;
    },
    setBpm(v) {
      bpm = clampBpm(v);
    },
    setMode(v) {
      mode = v === 'backbeat' ? 'backbeat' : 'all';
    },
    start: () => clock.start(),
    stop: () => clock.stop(),
    close: () => clock.close(),
  };
}
