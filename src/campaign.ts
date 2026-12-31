// The campaign: one story in twenty missions, played in order, with six characters who turn out to be friends or enemies. This is all that
// the rest of the game, the tests and the tools see of it.
// A mission is an ordinary solo war on a hand-made map with s.mission set. Its progress lives there as plain data, so
// saving works; the functions here are found again by its id. Players: you, the foe, then any friends (`pals`) on your team, or others out for themselves (`rivals`).
//
// Where things are, in campaign/. Each file uses only what stands above it or in its own folder, and none go round in a circle:
//   types.ts, state.ts  what characters and missions are made of, and what a mission keeps in the war
//   seats.ts, time.ts, geometry.ts, wording.ts    who sits where, the hour, distances, and numbers in words
//   cast.ts, banter.ts  the characters: their history, colours and tricks, and what they say to each other
//   difficulty.ts       how the player's wins and losses make missions harder or easier
//   notes.ts, speech.ts, holdings.ts, ending.ts, costumes.ts    what scripts write down, say, ask, decide and dress up
//   maps/               laying out a map, and the four maps that two missions share
//   scripts/            how characters move by the script, a file for each way
//   missions/           one file for each mission, named after its id
//   story.ts            every mission in its order, the chapters, and how far the player has come
//   play.ts, view.ts    building and playing a mission, and what the drawing, the music and the page ask about it
export type * from './campaign/state.ts';
export type * from './campaign/types.ts';
export { CAST, hue } from './campaign/cast.ts';
export { BANTER } from './campaign/banter.ts';
export { form } from './campaign/difficulty.ts';
export { quote } from './campaign/speech.ts';
export { chapter, MISSIONS, find, isMissionWar, of, open, next, people, index } from './campaign/story.ts';
export { build, step } from './campaign/play.ts';
export { tune, goal, look, site, marks } from './campaign/view.ts';
