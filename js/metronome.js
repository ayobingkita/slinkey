// Web Audio metronome. Beats are scheduled slightly ahead on the audio clock so UI work cannot make them drift.
export const clampBpm = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(240, Math.max(40, n)) : 80;
};

/** beat is 0-3 within a bar of four. */
export const isAudible = (beat, mode) => mode !== 'backbeat' || beat % 2 === 1;

export function createMetronome({ onBeat } = {}) {
  let ctx = null;
  let timer = null;
  let nextTime = 0;
  let beat = 0;
  let bpm = 80;
  let mode = 'all';
  const pending = new Set();

  const click = (time, accent) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accent ? 1568 : 1046;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.7 : 0.45, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.07);
  };

  const schedule = () => {
    // A throttled background tab can fall far behind: skip ahead instead of firing a burst of clicks.
    if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.12) {
      const current = beat;
      if (isAudible(current, mode)) click(nextTime, mode === 'all' && current === 0);
      const delay = Math.max(0, (nextTime - ctx.currentTime) * 1000);
      const id = setTimeout(() => {
        pending.delete(id);
        onBeat?.(current);
      }, delay);
      pending.add(id);
      nextTime += 60 / bpm;
      beat = (beat + 1) % 4;
    }
  };

  return {
    get running() {
      return timer !== null;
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
    async start() {
      if (timer !== null) return true;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      ctx ??= new Audio();
      await ctx.resume();
      beat = 0;
      nextTime = ctx.currentTime + 0.05;
      schedule();
      timer = setInterval(schedule, 25);
      return true;
    },
    stop() {
      clearInterval(timer);
      timer = null;
      pending.forEach(clearTimeout);
      pending.clear();
    },
    close() {
      this.stop();
      ctx?.close();
      ctx = null;
    },
  };
}
