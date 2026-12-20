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
  scenes: { eyes: 0, hands: 10.5, lips: 20.5, returnToEyes: 31.5, end: 45 },
  assemblyDuration: 5.6,
  // Seconds of music. Increase a value to slow just that transition.
  morphDuration: { hands: 5.4, lips: 5.4, returnToEyes: 5.6 },
  blinkTimes: [7.6, 38.0, 41.5] as readonly number[],
  blinkDuration: 0.34,
  gestureSpeed: 0.7,
  smileStart: 25.4,
  smileDuration: 4.4,
  tearAccumulation: 36.8,
  tearRelease: 39.2,
  tearFallDuration: 4.0,
  fadeDuration: 3.5,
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


