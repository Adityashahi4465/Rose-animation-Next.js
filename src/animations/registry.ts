import type { SceneAnimation } from '../engine';
import { createAlmostYoursStory } from './almostYours';
import { createLoveNeverReachedStory } from './loveNeverReached';
import { createRoseAnimation } from './rose';
import { createRoseMorphAnimation } from './roseMorph';
import type { StoryInstance } from './unspoken/storyRunner';

export type AnimationEntry =
  | { kind: 'scene'; create: () => SceneAnimation }
  | { kind: 'story'; mount: (container: HTMLElement) => StoryInstance };

/**
 * Central registry for all animations.
 * Each animation is isolated in its own folder under src/animations/.
 */
export const ANIMATION_REGISTRY = {
  rose: {
    kind: 'scene',
    create: () => createRoseAnimation(),
  },
  'rose-morph': {
    kind: 'scene',
    create: () => createRoseMorphAnimation(),
  },
  'a-love-that-never-reached-you': {
    kind: 'story',
    mount: (container) => createLoveNeverReachedStory(container),
  },
  'almost-yours': {
    kind: 'story',
    mount: (container) => createAlmostYoursStory(container),
  },
} satisfies Record<string, AnimationEntry>;

export type AnimationId = keyof typeof ANIMATION_REGISTRY;

export function createAnimation(
  id: 'rose' | 'rose-morph'
): SceneAnimation {
  return ANIMATION_REGISTRY[id].create();
}
