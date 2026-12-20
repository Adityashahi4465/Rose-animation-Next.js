/** Relative cues for the supplied male recording. Transitions start ahead
 * of the vocal so the next feature settles on its phrase. */
export const BEHIND_THE_SMILE_CONFIG = {
  maxParticles: 320_000,
  qualityCounts: [320_000, 220_000, 120_000] as const,
  musicPath: '/Aankh Hai Bhari Bhari (Male)(KoshalWorld.Com).mp3',
  musicStartTime: 43.3,
  musicVolume: 0.65,
  // Music and animation move together. 1 = normal, 0.9 = 10% slower.
  playbackSpeed: 1,
  handsAndLipsSpeed: 0.9, // Multiplies playbackSpeed in scenes 2 and 3 only.
  scenes: { eyes: 0, hands: 6.35, lips: 12, returnToEyes: 18.3, end: 32.7 },
  assemblyDuration: 4.8,
  // Seconds of music. Increase a value to slow just that transition.
  morphDuration: { hands: 4.2, lips: 2.9, returnToEyes: 3 },
  blinkTimes: [5.74, 21.4, 27.6] as readonly number[],
  blinkDuration: 0.32,
  gestureSpeed: 0.7,
  smileStart: 14.7,
  smileDuration: 3.2,
  tearAccumulation: 21.3,
  tearRelease: 23.3,
  tearFallDuration: 3.8,
  fadeDuration: 2.6,
  cameraMotion: 0.6,
  bloomIntensity: 0.42,
  bloomThreshold: 0.85,
  pointSize: 0.035,
  targetFps: 120,
  /** Simple true/false toggles for the shared .cinema controller UI */
  ui: {
    showHeader: false,
    showCaptions: false,
    showControls: false,
    showStatus: false,
    showPlay: true,
    showReplay: true,
    showTimeline: true,
    showTime: true,
    showQuality: true,
    showFullscreen: true,
  },
} as const;

export type SmileConfig = typeof BEHIND_THE_SMILE_CONFIG;


