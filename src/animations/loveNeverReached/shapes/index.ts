import { createShapePrimitives } from '../../../engine/story/shapePrimitives';
import type {
  ParticleTarget,
  ShapeKey,
  TargetCollection,
} from '../../../engine/story/types';
import { createBrokenHeartTarget } from './brokenHeart';
import { createButterflyTarget } from './butterfly';
import { createTwoHeartsTarget } from './hearts';
import { createLoveTextTarget } from './loveText';
import { createRoseTarget } from './rose';

export function createLoveTargets(): TargetCollection {
  const primitives = createShapePrimitives();
  const heartSampler = primitives.createHeartSampler();

  const factories: Partial<Record<ShapeKey, () => ParticleTarget>> = {
    rose: () => createRoseTarget(primitives),
    hearts: () => createTwoHeartsTarget(primitives, heartSampler),
    broken: () => createBrokenHeartTarget(primitives, heartSampler),
    butterfly: () => createButterflyTarget(primitives),
    love: () => createLoveTextTarget(primitives),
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
          throw new Error(`Unknown target in loveNeverReached: ${key}`);
        }
        primitives.setSeed(93821 + keys.indexOf(key) * 7919);
        cache[key] = factory();
      }
      return cache[key]!;
    },
  };
}
