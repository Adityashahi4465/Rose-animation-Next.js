import { createShapePrimitives } from '../../../engine/story/shapePrimitives';
import type {
  ParticleTarget,
  ShapeKey,
  TargetCollection,
} from '../../../engine/story/types';
import { createAlmostTextTarget } from './almostText';
import { createHandsTarget } from './hands';
import { createHeartTarget } from './heart';

export function createAlmostTargets(hand?: Int16Array): TargetCollection {
  const primitives = createShapePrimitives();
  const heartSampler = primitives.createHeartSampler();

  const factories: Partial<Record<ShapeKey, () => ParticleTarget>> = {
    handsFar: () => createHandsTarget(primitives, hand, 0.36),
    handsNear: () => createHandsTarget(primitives, hand, 0.065),
    handsAway: () => createHandsTarget(primitives, hand, 0.62, 1.0),
    heart: () => createHeartTarget(primitives, heartSampler),
    almost: () => createAlmostTextTarget(primitives),
  };

  const cache: Partial<Record<ShapeKey, ParticleTarget>> = {
    dust: primitives.dustTarget(),
  };

  const keys = Object.keys(factories) as ShapeKey[];

  return {
    get(key: ShapeKey): ParticleTarget {
      if (!cache[key]) {
        const factory = factories[key];
        if (!factory) {
          throw new Error(`Unknown target in almostYours: ${key}`);
        }
        primitives.setSeed(93821 + keys.indexOf(key) * 7919);
        cache[key] = factory();
      }
      return cache[key]!;
    },
  };
}
