import { mountStory, type StoryInstance } from '../../engine/story/storyRunner';
import { createLoveTargets } from './shapes/index';
import { LOVE_NEVER_REACHED_STORY } from './story';

export type { StoryInstance };

/**
 * Story 1: "A Love That Never Reached You"
 * Only this story's unique shapes and chapters live in this folder.
 */
export function createLoveNeverReachedStory(
  container: HTMLElement
): StoryInstance {
  return mountStory(container, LOVE_NEVER_REACHED_STORY, createLoveTargets);
}
