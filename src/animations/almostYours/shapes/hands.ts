import {
  PALETTE,
  type ShapePrimitives,
  type Vec3,
} from '../../../engine/story/shapePrimitives';
import type { ParticleTarget } from '../../../engine/story/types';

export function createHandsTarget(
  p: ShapePrimitives,
  hand: Int16Array | undefined,
  gap: number,
  scatter = 0
): ParticleTarget {
  const { N, rnd, smooth, norm, color, target } = p;

  return target((i) => {
    if (!hand) throw new Error('Hand surface missing');

    const side = i < N / 2 ? -1 : 1;
    const k = ((i < N / 2 ? i : i - N / 2) % (hand.length / 6)) * 6;
    const x = hand[k] / 10000;
    const y = hand[k + 1] / 10000;
    const z = hand[k + 2] / 10000;
    const nx = hand[k + 3] / 10000;
    const ny = hand[k + 4] / 10000;
    const nz = hand[k + 5] / 10000;

    const a = side < 0 ? 0.1 : -0.11;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = (x - 2.055) * c - y * s;
    const py = (x - 2.055) * s + y * c;
    const d = scatter * (rnd() < 0.45 ? 1 : 0.05);
    const wrist = smooth((x + 0.66) / 0.55);

    const hue =
      side < 0
        ? color(PALETTE.RED, PALETTE.GOLD, 0.3 + rnd() * 0.55)
        : color(PALETTE.BLUE, PALETTE.VIOLET, rnd() * 0.42);

    const shadedColor: Vec3 = [
      hue[0] * (0.12 + 0.88 * wrist),
      hue[1] * (0.12 + 0.88 * wrist),
      hue[2] * (0.12 + 0.88 * wrist),
    ];

    return [
      [
        -side * px + side * gap + (rnd() - 0.5) * d,
        py - 0.26 + (side === 1 ? 0.02 : 0) + (rnd() - 0.5) * d,
        z + (rnd() - 0.5) * d,
      ],
      norm([-side * (nx * c - ny * s), nx * s + ny * c, nz]),
      shadedColor,
    ];
  });
}
