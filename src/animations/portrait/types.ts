export type PortraitQualityKey = 'high' | 'medium' | 'low';

export interface PortraitQualityPreset {
  key: PortraitQualityKey;
  label: string;
  /** Target main portrait particle count */
  portraitCount: number;
  /** Point size compensation so lower counts stay cohesive */
  pointSizeMultiplier: number;
  /** Curve-following hair particles */
  hairParticleCount: number;
  /** Ambient floating bokeh/dust particles */
  floatingCount: number;
  /** Maximum device pixel ratio */
  maxDpr: number;
}

export const PORTRAIT_QUALITY_PRESETS: Record<
  PortraitQualityKey,
  PortraitQualityPreset
> = {
  high: {
    key: 'high',
    label: 'High',
    portraitCount: 110000,
    pointSizeMultiplier: 1.0,
    hairParticleCount: 20000,
    floatingCount: 2600,
    maxDpr: 2.0,
  },
  medium: {
    key: 'medium',
    label: 'Medium',
    portraitCount: 65000,
    pointSizeMultiplier: 1.22,
    hairParticleCount: 12000,
    floatingCount: 1600,
    maxDpr: 1.5,
  },
  low: {
    key: 'low',
    label: 'Mobile / Low',
    portraitCount: 32000,
    pointSizeMultiplier: 1.48,
    hairParticleCount: 7000,
    floatingCount: 900,
    maxDpr: 1.0,
  },
};

export const PORTRAIT_TIMELINE_DURATION = 30;

export interface PhaseInfo {
  index: number;
  start: number;
  end: number;
  title: string;
  subtitle: string;
}

export const PORTRAIT_PHASES: readonly PhaseInfo[] = [
  {
    index: 0,
    start: 0,
    end: 4,
    title: '01 · Before the Light',
    subtitle: 'In the quiet dark, wandering stardust begins to wake…',
  },
  {
    index: 1,
    start: 4,
    end: 9,
    title: '02 · First Threads',
    subtitle: 'Strands of violet and gold weave a familiar grace…',
  },
  {
    index: 2,
    start: 9,
    end: 15,
    title: '03 · An Outline in the Stars',
    subtitle: 'A quiet silhouette takes shape, waiting to be known…',
  },
  {
    index: 3,
    start: 15,
    end: 20.5,
    title: '04 · Every Familiar Detail',
    subtitle: 'Eyes that catch the light, a smile that warms the night…',
  },
  {
    index: 4,
    start: 20.5,
    end: 26,
    title: '05 · Ignition',
    subtitle: 'Thousands of sparks gather—and ignite into radiant form…',
  },
  {
    index: 5,
    start: 26,
    end: 30,
    title: '06 · Apoorva',
    subtitle: 'Every constellation led right back to you.',
  },
];

/**
 * Semantic particle groups aligned with the 6-phase construction timeline.
 * 0 = hair volume & strands (Phase 2)
 * 1 = face outline, jaw, cheeks, forehead (Phase 3)
 * 2 = eyes & eyebrows (Phase 4a)
 * 3 = nose, nostrils & nose stud (Phase 4b)
 * 4 = lips & smile (Phase 4c)
 * 5 = bindi & radiant accents (Phase 4d)
 * 6 = dense facial fill, hair density & golden/pink highlights (Phase 5)
 */
export type ParticleGroupId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface SampledPortraitData {
  count: number;
  targetPositions: Float32Array;
  initialPositions: Float32Array;
  velocities: Float32Array;
  sizes: Float32Array;
  colors: Float32Array;
  seeds: Float32Array;
  groups: Float32Array;
  delays: Float32Array;
  depths: Float32Array;
  buildTimes: Float32Array;
  constellationNodes: Float32Array;
}

export interface TimelineState {
  /** Current timeline position in seconds [0, 30] */
  time: number;
  /** Unbounded elapsed time in seconds for continuous breathing/swirl */
  continuousTime: number;
  /** Active phase index 0..5 */
  phaseIndex: number;
  /** Normalized progress within each phase [0, 1] */
  p1Universe: number;
  p2Hair: number;
  p3FaceStructure: number;
  p4Eyes: number;
  p4Nose: number;
  p4Lips: number;
  p4Bindi: number;
  p5Fill: number;
  p5Constellations: number;
  /** 0..1 shockwave blast transition at 23.5-26.2s */
  p5Blast: number;
  p6Composition: number;
}
