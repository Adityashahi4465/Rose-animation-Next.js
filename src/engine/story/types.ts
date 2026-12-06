export const SHAPE_KINDS = {
  rose: 0,
  hearts: 1,
  broken: 2,
  butterfly: 3,
  heart: 4,
  love: 5,
  handsNear: 6,
  handsFar: 7,
  handsAway: 8,
  almost: 9,
  dust: 10,
} as const;

export type ShapeKey = keyof typeof SHAPE_KINDS;

export type StoryScene = readonly [
  shape: ShapeKey,
  chapterLabel: string,
  mainLine: string,
  subLine: string,
];

export interface StoryDefinition {
  title: string;
  scenes: readonly StoryScene[];
  handAssetUrl?: string;
}

export interface ParticleTarget {
  p: Float32Array;
  n: Float32Array;
  c: Float32Array;
}

export interface TargetCollection {
  get(key: ShapeKey): ParticleTarget;
}

export const CHAPTER_SECONDS = 6;
export const TOTAL_SECONDS = 30;
export const MAX_PARTICLES = 70000;

export const STORY_QUALITY = [
  { name: 'High', count: 70000, dpr: 1.8 },
  { name: 'Balanced', count: 45000, dpr: 1.25 },
  { name: 'Low', count: 24000, dpr: 0.85 },
] as const;
