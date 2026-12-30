// Steady timing on the Web Audio clock, shared by the metronome and the jam band.
// Steps are booked slightly ahead on the audio clock so UI work cannot make them drift.
const defaultAudio = () => {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  return Audio ? new Audio() : null;
};

export function createClock({ stepSeconds, onStep, makeAudio = defaultAudio }) {
  let audio = null;
  let timer = null;
  let nextTime = 0;
  let step = 0;
  const pending = new Set();

  const schedule = () => {
    // A throttled background tab can fall far behind: skip ahead instead of firing a burst of clicks.
    if (nextTime < audio.currentTime - 0.2) nextTime = audio.currentTime + 0.05;
    while (timer !== null && nextTime < audio.currentTime + 0.12) {
      const time = nextTime;
      nextTime += stepSeconds();
      onStep(time, step++);
    }
  };

  const clock = {
    get running() {
      return timer !== null;
    },
    get audio() {
      return audio;
    },
    /** Run fn when the given audio time is heard, unless stopped first. */
    later(time, fn) {
      const id = setTimeout(() => {
        pending.delete(id);
        fn();
      }, Math.max(0, (time - audio.currentTime) * 1000));
      pending.add(id);
    },
    async start() {
      if (timer !== null) return true;
      audio ??= makeAudio();
      if (!audio) return false;
      const waking = audio;
      await waking.resume();
      // While we waited, a second tap may have started it, or leaving the page closed it.
      if (audio !== waking) return true;
      if (timer !== null) return true;
      step = 0;
      nextTime = audio.currentTime + 0.05;
      timer = setInterval(schedule, 25);
      schedule();
      return true;
    },
    stop() {
      clearInterval(timer);
      timer = null;
      pending.forEach(clearTimeout);
      pending.clear();
    },
    close() {
      clock.stop();
      audio?.close();
      audio = null;
    },
  };
  return clock;
}
