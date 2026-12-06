import { mountUnspokenStory, type StoryInstance } from '../unspoken/storyRunner';

/**
 * Story 2: "Almost Yours"
 * Completely separate from other animations and preserves the original zip implementation untouched.
 */
export function createAlmostYoursStory(container: HTMLElement): StoryInstance {
  return mountUnspokenStory(container, 'almost');
}
