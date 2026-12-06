import {
  PALETTE,
  type ShapePrimitives,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createHeartTarget(
  p: ShapePrimitives,
  heartSampler: ReturnType<ShapePrimitives['createHeartSampler']>
): ParticleTarget {
  const { rnd, color, target } = p;
  const scale = 1.28;

  return target(() => {
    const [pt, n] = heartSampler.point();
    return [
      [pt[0] * scale, pt[1] * scale, pt[2] * scale],
      n,
      color(PALETTE.RED, PALETTE.GOLD, rnd() * 0.35),
    ];
  });
}
