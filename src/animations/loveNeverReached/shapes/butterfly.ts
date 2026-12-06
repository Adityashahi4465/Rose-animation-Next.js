import {
  PALETTE,
  type ShapePrimitives,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createButterflyTarget(p: ShapePrimitives): ParticleTarget {
  const { PI, mix, color, sampler, target } = p;
  const s = sampler();

  for (const side of [-1, 1]) {
    for (const wing of [0, 1]) {
      s.surf(
        (u, v) => {
          const t = (v + 1) / 2;
          const a = wing === 0 ? mix(0.18, 1.57, t) : mix(-1.42, 0.2, t);
          const r =
            (wing === 0 ? 1.62 : 1.18) *
            Math.sin(PI * t) ** 0.48 *
            (0.9 + 0.1 * Math.cos(t * 12));
          const x = side * (0.08 + Math.cos(a) * r * u);
          const y = Math.sin(a) * r * u + (wing === 0 ? 0.06 : -0.06);
          const z =
            0.18 * Math.sin(u * PI) * Math.sin(t * PI) +
            0.14 * u * u * Math.cos(a);
          return [x, y, z];
        },
        (u, v) => {
          const vein = Math.abs(Math.sin(v * 24 + u * 6)) > 0.91;
          return color(
            wing === 0 ? PALETTE.VIOLET : PALETTE.RED,
            vein ? PALETTE.GOLD : PALETTE.PINK,
            vein ? 0.85 : Math.pow(u, 3)
          );
        },
        55,
        46
      );
    }
  }

  s.surf(
    (u, v) => [
      0.045 * Math.cos(PI * v) * Math.sin(PI * u),
      -1 + 1.85 * u,
      0.05 * Math.sin(PI * v),
    ],
    () => PALETTE.GOLD,
    40,
    15
  );

  return target(() => s.point());
}
