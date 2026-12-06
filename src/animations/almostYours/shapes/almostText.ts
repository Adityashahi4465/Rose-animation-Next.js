import type { ShapePrimitives } from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createAlmostTextTarget(p: ShapePrimitives): ParticleTarget {
  return p.textTarget(['Almost yours', 'Almost together. Almost everything.']);
}
