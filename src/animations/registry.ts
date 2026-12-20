import type { SceneAnimation } from '../engine';
import type { StoryInstance } from '../engine/story/storyRunner';

export type LoadedAnimation =
  | { kind: 'scene'; create: () => SceneAnimation }
  | { kind: 'story'; mount: (container: HTMLElement) => StoryInstance };

export enum AnimationId {
  Rose = 'rose',
  RoseMorph = 'rose-morph',
  LoveNeverReached = 'a-love-that-never-reached-you',
  AlmostYours = 'almost-yours',
  ParticlePortrait = 'particle-portrait',
  BehindTheSmile = 'behind-the-smile',
}

/**
 * Lazy-loaded animation registry.
 * Vite code-splits each animation into its own chunk so only the active
 * animation in src/constants.ts is downloaded and initialized.
 */
export const ANIMATION_REGISTRY = {
  [AnimationId.BehindTheSmile]: async (): Promise<LoadedAnimation> => {
    const { createBehindTheSmile } = await import('./behindTheSmile');
    return { kind: 'story', mount: createBehindTheSmile };
  },
  [AnimationId.Rose]: async (): Promise<LoadedAnimation> => {
    const { createRoseAnimation } = await import('./rose');
    return { kind: 'scene', create: () => createRoseAnimation() };
  },
  [AnimationId.RoseMorph]: async (): Promise<LoadedAnimation> => {
    const { createRoseMorphAnimation } = await import('./roseMorph');
    return { kind: 'scene', create: () => createRoseMorphAnimation() };
  },
  [AnimationId.LoveNeverReached]: async (): Promise<LoadedAnimation> => {
    const { createLoveNeverReachedStory } = await import('./loveNeverReached');
    return {
      kind: 'story',
      mount: (container) => createLoveNeverReachedStory(container),
    };
  },
  [AnimationId.AlmostYours]: async (): Promise<LoadedAnimation> => {
    const { createAlmostYoursStory } = await import('./almostYours');
    return {
      kind: 'story',
      mount: (container) => createAlmostYoursStory(container),
    };
  },
  [AnimationId.ParticlePortrait]: async (): Promise<LoadedAnimation> => {
    const { createPortraitExperience } = await import('./portrait');
    return {
      kind: 'story',
      mount: (container) => createPortraitExperience(container),
    };
  },
} satisfies Record<AnimationId, () => Promise<LoadedAnimation>>;
