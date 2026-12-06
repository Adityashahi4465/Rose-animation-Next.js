import type { SceneAnimation } from '../engine';
import type { StoryInstance } from '../engine/story/storyRunner';

export type LoadedAnimation =
  | { kind: 'scene'; create: () => SceneAnimation }
  | { kind: 'story'; mount: (container: HTMLElement) => StoryInstance };

/**
 * Lazy-loaded animation registry.
 * Vite code-splits each animation into its own chunk so only the active
 * animation in src/constants.ts is downloaded and initialized.
 */
export const ANIMATION_REGISTRY = {
  rose: async (): Promise<LoadedAnimation> => {
    const { createRoseAnimation } = await import('./rose');
    return { kind: 'scene', create: () => createRoseAnimation() };
  },
  'rose-morph': async (): Promise<LoadedAnimation> => {
    const { createRoseMorphAnimation } = await import('./roseMorph');
    return { kind: 'scene', create: () => createRoseMorphAnimation() };
  },
  'a-love-that-never-reached-you': async (): Promise<LoadedAnimation> => {
    const { createLoveNeverReachedStory } = await import('./loveNeverReached');
    return {
      kind: 'story',
      mount: (container) => createLoveNeverReachedStory(container),
    };
  },
  'almost-yours': async (): Promise<LoadedAnimation> => {
    const { createAlmostYoursStory } = await import('./almostYours');
    return {
      kind: 'story',
      mount: (container) => createAlmostYoursStory(container),
    };
  },
} satisfies Record<string, () => Promise<LoadedAnimation>>;

export type AnimationId = keyof typeof ANIMATION_REGISTRY;
