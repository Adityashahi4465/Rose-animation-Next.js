import type { ShapePrimitives } from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createLoveTextTarget(p: ShapePrimitives): ParticleTarget {
  return p.textTarget(['I love you', 'Even if you do not love me back.']);
}
