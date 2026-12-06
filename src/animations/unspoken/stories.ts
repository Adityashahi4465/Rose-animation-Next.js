export const kinds = {rose:0,hearts:1,broken:2,butterfly:3,heart:4,love:5,handsNear:6,handsFar:7,handsAway:8,almost:9,dust:10} as const;
export type ShapeKey = keyof typeof kinds;
export type StoryId = 'love' | 'almost';
export type StoryScene = readonly [ShapeKey,string,string,string];
export const stories: Record<StoryId,{title:string; scenes:readonly StoryScene[]}> = {
love:{title:'A Love That Never Reached You',scenes:[['rose','The beginning','It all started with you…','A thousand sparks, one feeling.'],['hearts','The distance','Not every heart beats for the same person.',''],['broken','The realization','You were never mine, but my feelings were real.',''],['butterfly','Letting go','Perhaps loving you means letting you go.',''],['love','The unspoken words','Some feelings never find their way home.','']]},
almost:{title:'Almost Yours',scenes:[['handsFar','The beginning','In another life, perhaps…',''],['handsNear','Almost touching','We were so close, yet so far.',''],['handsAway','The distance','Some people are meant to be felt, not held.',''],['heart','What remains','I could only love you, not make you mine.',''],['almost','The ending','Almost together. Almost everything. Almost yours.','']]}
};
export const CHAPTER_SECONDS=6;
export const TOTAL_SECONDS=30;
export const MAX_PARTICLES=70000;
export const QUALITY=[{name:'High',count:70000,dpr:1.8},{name:'Balanced',count:45000,dpr:1.25},{name:'Low',count:24000,dpr:.85}] as const;
