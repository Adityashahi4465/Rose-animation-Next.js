import {
  PALETTE,
  type ShapePrimitives,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createRoseTarget(p: ShapePrimitives): ParticleTarget {
  const { TAU, PI, color, sampler, target } = p;
  const s = sampler();

  const layers = [
    [8, 0.79, 0.55, 0.64],
    [7, 0.63, 0.72, 0.69],
    [6, 0.46, 0.86, 0.76],
    [5, 0.31, 0.94, 0.92],
    [3, 0.16, 0.98, 1.34],
  ];
  const off = 0.67;
  const sc = 1.04;

  for (let i = 0; i < layers.length; i++) {
    const [count, rad, ht, span] = layers[i];
    for (let j = 0; j < count; j++) {
      const a = (TAU * j) / count + i * 2.399;
      const variation = Math.sin(j * 2.17 + i) * 0.05;
      const radius = rad * (1 + variation);
      const height = ht * (1 - variation);

      s.surf(
        (u, v) => {
          const width = Math.pow(Math.sin(PI * (0.04 + 0.77 * u)), 0.82);
          const an = a + v * span * width + 0.15 * u * u;
          const lip = u ** 7;
          const r =
            0.028 +
            radius * u ** 1.45 * (1 - 0.2 * v * v) +
            0.07 * lip * (1 - v * v);
          const y =
            -0.018 +
            height * Math.sin((u * PI) / 2) -
            radius * 0.28 * lip -
            0.14 * v * v * u * u +
            0.027 * lip * Math.sin(8 * v + j + i);
          return [
            sc * r * Math.cos(an),
            sc * (y + off),
            sc * r * Math.sin(an),
          ];
        },
        (u, v) =>
          color(
            color([0.48, 0.008, 0.045], PALETTE.RED, u ** 0.7),
            PALETTE.PINK,
            u ** 8 * 0.55 * (1 - v * v)
          )
      );
    }
  }

  const stem = (t: number) => [
    0.09 * Math.sin(t * 5) * t,
    -2.35 * t + off,
    0.055 * Math.sin(t * 4) * t,
  ];

  s.surf(
    (u, v) => {
      const pt = stem(u);
      return [
        sc * (pt[0] + 0.042 * Math.cos(PI * v)),
        sc * pt[1],
        sc * (pt[2] + 0.042 * Math.sin(PI * v)),
      ];
    },
    () => [0.06, 0.52, 0.1],
    70,
    16
  );

  for (const [t, a, len] of [
    [0.39, 0.5, 0.73],
    [0.65, 3.6, 0.85],
    [0.77, 1.6, 0.46],
  ]) {
    const pt = stem(t);
    const dx = Math.cos(a);
    const dz = Math.sin(a);

    s.surf(
      (u, v) => {
        const width =
          0.2 *
          Math.sin(PI * u) ** 0.85 *
          (1 + 0.05 * Math.cos(32 * PI * u));
        return [
          sc * (pt[0] + dx * (0.17 + len * u) - dz * v * width),
          sc *
            (pt[1] +
              0.065 +
              0.42 * u +
              0.09 * Math.sin(PI * u) * (1 - v * v) -
              0.12 * v * v * Math.sin(PI * u)),
          sc * (pt[2] + dz * (0.17 + len * u) + dx * v * width),
        ];
      },
      (u, v) =>
        color(
          [0.018, 0.23, 0.07],
          [0.18, 0.9, 0.22],
          0.25 + 0.38 * (1 - Math.abs(v)) + 0.15 * u
        ),
      28,
      16
    );
  }

  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    s.surf(
      (u, v) => {
        const r = 0.045 + 0.4 * u;
        const an = a + v * 0.46 * Math.sin(PI * u);
        return [
          r * Math.cos(an),
          -0.12 + 0.3 * u - 0.045 * Math.sin(PI * u) + off,
          r * Math.sin(an),
        ];
      },
      (u) => color([0.04, 0.28, 0.08], PALETTE.MINT, u * 0.55),
      20,
      12
    );
  }

  return target(() => s.point());
}
