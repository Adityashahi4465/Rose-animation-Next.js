import { mountStory, type StoryInstance } from '../../engine/story/storyRunner';
import { createAlmostTargets } from './shapes/index';
import { ALMOST_YOURS_STORY } from './story';

export type { StoryInstance };

/**
 * Story 2: "Almost Yours"
 * Only this story's unique shapes and chapters live in this folder.
 */
export function createAlmostYoursStory(container: HTMLElement): StoryInstance {
  return mountStory(container, ALMOST_YOURS_STORY, createAlmostTargets);
}
