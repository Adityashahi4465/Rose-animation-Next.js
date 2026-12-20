import type { SmileConfig } from './config';

export const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Mutated in place; seeking and replay produce exactly the same state. */
export function createTimeline(config: SmileConfig) {
  const s = config.scenes;
  const starts = [s.eyes, s.hands, s.lips, s.returnToEyes, s.end];
  const durations = [config.assemblyDuration, config.morphDuration.hands,
    config.morphDuration.lips, config.morphDuration.returnToEyes];
  const state = { from: 0, to: 0, morph: 0, phase: 0, assembly: 0, blink: 0,
    smile: 0, tears: 0, opacity: 0, chapter: 0, time: 0 };
  return {
    state,
    update(time: number, checkpoint = false) {
      const t = checkpoint ? config.assemblyDuration + 0.7 : time;
      state.time = t;
      state.chapter = t < s.hands ? 0 : t < s.lips ? 1 : t < s.returnToEyes ? 2 : 3;
      state.from = state.chapter === 3 ? 2 : Math.max(0, state.chapter - 1);
      state.to = state.chapter === 3 ? 0 : state.chapter;
      const start = starts[state.chapter];
      const duration = Math.min(durations[state.chapter], starts[state.chapter + 1] - start);
      // Camera easing and particle easing run in parallel, never in series.
      state.phase = Math.max(0, Math.min(1, (t - start) / Math.max(.001, duration)));
      state.morph = smooth(0, 1, state.phase);
      state.assembly = smooth(0.3, config.assemblyDuration, t);
      state.opacity = smooth(0, 1.6, t) * (1 - smooth(s.end - config.fadeDuration, s.end, t));
      state.blink = 0;
      for (const b of config.blinkTimes) {
        const x = (t - b) / config.blinkDuration;
        if (x >= 0 && x < 1) state.blink = Math.pow(Math.sin(x * Math.PI), 2);
      }
      state.smile = smooth(config.smileStart, config.smileStart + config.smileDuration, t);
      state.tears = state.chapter === 0 ? 0.25 * smooth(config.assemblyDuration, config.scenes.hands, t)
        : smooth(config.tearAccumulation, config.tearRelease, t);
      return state;
    },
  };
}

