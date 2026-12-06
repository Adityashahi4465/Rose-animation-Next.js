import { mountUnspokenStory, type StoryInstance } from '../unspoken/storyRunner';

/**
 * Story 1: "A Love That Never Reached You"
 * Completely separate from other animations and preserves the original zip implementation untouched.
 */
export function createLoveNeverReachedStory(
  container: HTMLElement
): StoryInstance {
  return mountUnspokenStory(container, 'love');
}
