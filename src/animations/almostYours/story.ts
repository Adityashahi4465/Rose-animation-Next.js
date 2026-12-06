import type { StoryDefinition } from '../../engine/story/types';

export const ALMOST_YOURS_STORY: StoryDefinition = {
  title: 'Almost Yours',
  handAssetUrl: '/hand-surface.bin',
  scenes: [
    ['handsFar', 'The beginning', 'In another life, perhaps…', ''],
    ['handsNear', 'Almost touching', 'We were so close, yet so far.', ''],
    [
      'handsAway',
      'The distance',
      'Some people are meant to be felt, not held.',
      '',
    ],
    [
      'heart',
      'What remains',
      'I could only love you, not make you mine.',
      '',
    ],
    [
      'almost',
      'The ending',
      'Almost together. Almost everything. Almost yours.',
      '',
    ],
  ],
};
