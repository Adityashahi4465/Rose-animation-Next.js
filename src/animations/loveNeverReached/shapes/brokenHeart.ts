import {
  PALETTE,
  type ShapePrimitives,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createBrokenHeartTarget(
  p: ShapePrimitives,
  heartSampler: ReturnType<ShapePrimitives['createHeartSampler']>
): ParticleTarget {
  const { rnd, color, target } = p;
  const scale = 1.28;

  return target(() => {
    const [pt, n] = heartSampler.point();
    let x = pt[0] * scale;
    let y = pt[1] * scale;
    let z = pt[2] * scale;

    const s = x < 0 ? -1 : 1;
    x += s * (0.14 + 0.045 * Math.sin(y * 21));
    y += s * 0.06;

    if (rnd() < 0.07) {
      x += (rnd() - 0.5) * 0.9;
      y += (rnd() - 0.5) * 0.95;
      z += (rnd() - 0.5) * 0.85;
    }

    return [[x, y, z], n, color(PALETTE.RED, PALETTE.GOLD, rnd() * 0.35)];
  });
}
