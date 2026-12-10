import {
  PORTRAIT_PHASES,
  PORTRAIT_TIMELINE_DURATION,
  type TimelineState,
} from './types';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export interface AnimationTimelineController {
  readonly duration: number;
  readonly isPlaying: boolean;
  readonly currentTime: number;
  play(): void;
  pause(): void;
  togglePlay(): void;
  replay(): void;
  seek(seconds: number): void;
  step(deltaSeconds: number): TimelineState;
  getState(): TimelineState;
}

export function createAnimationTimeline(): AnimationTimelineController {
  let time = 0;
  let continuousTime = 0;
  let playing = true;

  function computeState(): TimelineState {
    let phaseIndex = PORTRAIT_PHASES.length - 1;
    for (let i = 0; i < PORTRAIT_PHASES.length; i++) {
      if (time < PORTRAIT_PHASES[i].end || i === PORTRAIT_PHASES.length - 1) {
        phaseIndex = i;
        break;
      }
    }

    return {
      time,
      continuousTime,
      phaseIndex,
      // Phase 1: Empty universe (0-4s) — pure cosmic mystery
      p1Universe: smoothstep(0.0, 3.8, time),
      // Phase 2: Hair construction (4-9s) — pure particles & strands
      p2Hair: smoothstep(4.0, 8.9, time),
      // Phase 3: Facial outline (9-15s) — pure particles & contours
      p3FaceStructure: smoothstep(9.0, 14.8, time),
      // Phase 4: Facial features (15-20.5s) — pure particles & glowing strokes
      p4Eyes: smoothstep(15.0, 16.6, time),
      p4Nose: smoothstep(16.4, 18.0, time),
      p4Lips: smoothstep(17.8, 19.4, time),
      p4Bindi: smoothstep(19.2, 20.5, time),
      // Phase 5: Full particle filling (20.5-23.5s) -> Shockwave blast reveal (23.5-26.2s)
      p5Fill: smoothstep(20.5, 23.4, time),
      p5Constellations: smoothstep(21.5, 23.6, time),
      p5Blast: smoothstep(23.5, 26.2, time),
      // Phase 6: Final cinematic composition (26-30s)
      p6Composition: smoothstep(26.0, 29.8, time),
    };
  }

  return {
    duration: PORTRAIT_TIMELINE_DURATION,
    get isPlaying() {
      return playing;
    },
    get currentTime() {
      return time;
    },
    play() {
      if (time >= PORTRAIT_TIMELINE_DURATION) {
        time = 0;
      }
      playing = true;
    },
    pause() {
      playing = false;
    },
    togglePlay() {
      if (playing) {
        playing = false;
      } else {
        if (time >= PORTRAIT_TIMELINE_DURATION) {
          time = 0;
        }
        playing = true;
      }
    },
    replay() {
      time = 0;
      continuousTime = 0;
      playing = true;
    },
    seek(seconds: number) {
      time = Math.max(0, Math.min(PORTRAIT_TIMELINE_DURATION, seconds));
    },
    step(deltaSeconds: number): TimelineState {
      // Continuous time keeps ambient breath, twinkle & Phase 6 orbit alive even when 30s completes
      continuousTime += deltaSeconds;
      if (playing) {
        time = Math.min(PORTRAIT_TIMELINE_DURATION, time + deltaSeconds);
        if (time >= PORTRAIT_TIMELINE_DURATION) {
          playing = false;
        }
      }
      return computeState();
    },
    getState: computeState,
  };
}
