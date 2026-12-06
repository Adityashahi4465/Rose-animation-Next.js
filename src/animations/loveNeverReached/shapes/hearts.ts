import {
  PALETTE,
  type ShapePrimitives,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createTwoHeartsTarget(
  p: ShapePrimitives,
  heartSampler: ReturnType<ShapePrimitives['createHeartSampler']>
): ParticleTarget {
  const { N, target } = p;
  const scale = 0.78;

  return target((i) => {
    const [pt, n] = heartSampler.point();
    const side = i < N / 2 ? -1 : 1;
    const x = pt[0] * scale + side * 1.0;
    const y = pt[1] * scale + (side === 1 ? 0.1 : -0.06);
    const z = pt[2] * scale;

    return [[x, y, z], n, side < 0 ? PALETTE.PINK : PALETTE.BLUE];
  });
}
