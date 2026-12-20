import { AnimationId } from './animations/registry';
import type { DisplayMode, QualityLevel } from './engine/types';
import { BEHIND_THE_SMILE_CONFIG } from './animations/behindTheSmile/config';

export { AnimationId };
export type { DisplayMode, QualityLevel };

// ========================================
// CENTRAL ENGINE & ANIMATION CONFIGURATION
// Edit values here to switch animations or tune visuals without UI changes.
// ========================================

export const ENGINE_CONSTANTS = {
  // Active animation to trigger on load (defined in src/animations/registry.ts)
  activeAnimation: AnimationId.BehindTheSmile,
  behindTheSmile: BEHIND_THE_SMILE_CONFIG,

  // Timing & transition speeds (higher seconds = slower, smoother)
  formationSpeed: 0.6, // Assemble / Disassemble speed (default was 0.46)
  morphHoldSeconds: 6.0, // How long rose-morph holds each shape
  morphTransitionSeconds: 7.0, // How long rose-morph takes to disperse & morph
  storyChapterSeconds: 9, // Seconds per chapter for story animations (5 chapters = 45s)
  storyFirstMorphSeconds: 4.5, // Chapter 1 morph duration (seconds)
  storyMorphSeconds: 3.8, // Chapters 2-5 morph duration (seconds)

  // Display & formation
  mode: 'particles' as DisplayMode,
  maxParticles: 100000,

  // Particle appearance (matches reference settings)
  particleDensity: 70000,
  particleSize: 1.60,
  particleBrightness: 2.2,
  cinematicGlow: 0.55,
  bloomRadius: 0.35,
  bloomThreshold: 0.15,

  // Magical energy
  greenEnergySpiral: true,
  floatingParticles: true,
  animationDuration: 8.0,
  spiralRotations: 3.3,
  trailLength: 0.84,
  energyBrightness: 4.0,
  energyParticleSize: 3.9,
  spiralParticleCount: 1500,
  sparkParticleCount: 700,

  // Interaction & camera
  cursorRepulsion: true,
  autoRotate: true,
  autoRotateSpeed: 0.65,
  cameraFov: 40,
  cameraPosition: [3.6, 2.0, 5.8] as const,
  cameraTarget: [0, -0.62, 0] as const,

  // Background music (place file at public/raabta.mp3)
  musicPath: '/raabta.mp3',
  musicVolume: 0.45,
  musicLoop: true,
  musicStartTime: 5,

  // Quality & 120 FPS performance target
  quality: 'high' as QualityLevel,
  targetFps: 120,
  fpsDropThreshold: 110,
  maxPixelRatio: {
    low: 0.85,
    medium: 1.25,
    high: 2.0,
  } as Record<QualityLevel, number>,
  minAdaptivePixelRatio: 1.0,
  pixelRatioStep: 0.15,
} as const;
