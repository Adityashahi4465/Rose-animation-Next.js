import type { ShapeKey } from './stories';
export interface ParticleTarget { p: Float32Array; n: Float32Array; c: Float32Array }
export function createTargets(hand?: Int16Array): {get(key: ShapeKey): ParticleTarget};
