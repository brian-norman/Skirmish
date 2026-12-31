// Tips and notes: what they say, and which note is due when. Knows nothing of the page.
import * as Coach from '../coach.ts';
import type { NoteId } from '../coach/types.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { PlayerId, State, Troop } from '../sim/types.ts';

/** Tips move on when you do the thing. */
export const TIPS = [
  'Press and hold near your troops to gather them',
  'Now tap anywhere on the map to send them',
  'Drag a barracks from the tray onto open ground',
  'Grey posts belong to no one. Keep troops beside one until its dial fills',
  'Take a rival base the same way. Break their gate first',
  'A run-up or a hit from behind rolls an extra die. Attack from two sides',
];

/** The places in `TIPS` that are done by gathering troops, by sending them, by putting down a barracks and by taking a building. */
export const TIP_GATHER = 0;
export const TIP_SEND = 1;
export const TIP_BARRACKS = 2;
export const TIP_TAKE = 3;
/** The first that goes by itself, as nothing the player does moves it on. All after it do too. The basics of the first war show what those before it say. */
export const FIRST_TIMED_TIP = 4;

/** Notes explain a thing the first time you meet it, in whatever order that happens. Each is shown once ever. */
export const NOTES: Record<NoteId, string> = {
  wood: 'Forest: rivals cannot see your troops in here until they are close',
  hill: 'Hill: whoever stands on a higher ring rolls an extra die, and climbing is slow',
  river: 'River: slow to wade, and no extra die in the water. Troops use a bridge when that is quicker',
  lake: 'Deep water: nobody can cross a lake or the sea. Troops walk round by themselves, so narrow ground between shores is worth holding',
  wagon:
    'Too heavy to open here. Stand by the wagon and your troops walk it home, unless rivals rob them on the way',
  bar: "A wall holds your wagon up until its troops break through. It works on rivals' wagons too",
  crate: 'A supply crate is falling. Keep troops inside its ring, and rivals out, until it opens',
  crown: 'The crown marks the strongest player. Take one of their buildings and fresh troops join you',
  behind: 'You are behind, so your buildings train a little faster until you catch up',
  final:
    'The endgame has begun. Takeovers are twice as fast, and even walls round a base crumble. You can concede from the menu under the clock',
  siege: `Whoever holds the siege crate's ring gets ${RULES.final.troops} troops and a day of siege power: walls fall much faster`,
  dice: 'Every fight is a roll of the dice, and the higher number lives. An extra die means the best of two rolls counts',
  twice:
    'A golden die: your troops had two reasons for an extra die, like a castle and a hill, so they win ties too',
  walls: 'Your troops are breaking a rival wall. The more of them, the faster it falls',
  team: "Teammates share castles and what they see, walk through each other's walls and help each other's troops nearby. Those edged in your colour are on your team",
  full: `No room for more troops. Each barracks makes room for ${RULES.barracks.houses} more`,
};

/** A crate does not wait, nor does a golden die, so these go next. */
const URGENT = new Set<NoteId>(['crate', 'siege', 'wagon', 'bar', 'twice']);

/** Troops this near to a shore have met deep water. */
const AT_THE_SHORE = 34;

/** The notes that wait, with one more in its place. The first of them is on the screen, so nothing goes before that. */
export const withNote = (waiting: readonly NoteId[], note: NoteId): NoteId[] => {
  const place = URGENT.has(note) ? 1 : waiting.length;
  return [...waiting.slice(0, place), note, ...waiting.slice(place)];
};

/** In the first war: whether the coach will come to this by itself. During the basics it leaves out everything else. */
export const isLeftToCoach = (s: State, note: NoteId): boolean => {
  const { coach } = s;
  if (!coach) return false;
  return Coach.learning(s) || Coach.CUES.some((cue) => cue.note === note && coach.told[cue.id] === undefined);
};

/** What the line above the tray says: the first of the notes, else the next tip, else nothing. In the first war there are no tips. */
export const hintFor = (
  note: NoteId | undefined,
  nextTip: number,
  isFirstWar: boolean,
): string | undefined => {
  if (note) return NOTES[note];
  return isFirstWar ? undefined : TIPS[nextTip];
};

/** The notes on what a troop is standing on. */
function notesUnder(s: State, { land, high, x, y }: Troop): NoteId[] {
  const notes: NoteId[] = [];
  if (land === Sim.WOOD) notes.push('wood');
  if (high) notes.push('hill');
  if (Sim.inWater(s, x, y) || Sim.onBridge(s, x, y)) notes.push('river');
  const hasDeepWater = s.lakes.length > 0 || s.coast.length > 0;
  if (hasDeepWater && Sim.shoreDist(s, x, y) < AT_THE_SHORE) notes.push('lake');
  return notes;
}

/** Which notes the war calls for as it stands for this player, in order: what their troops are standing on, and how they are doing. */
export function notesOnSurroundings(s: State, seat: PlayerId): Set<NoteId> {
  const due = new Set<NoteId>();
  for (const troop of s.troops) {
    if (troop.o === seat) notesUnder(s, troop).forEach((note) => due.add(note));
  }
  if (s.drops.some((drop) => drop.bar && drop.capBy === seat)) due.add('bar');
  if (Sim.troopCount(s, seat) >= Sim.housing(s, seat)) due.add('full');
  if (s.players[seat].spur >= RULES.behind.most) due.add('behind');
  return due;
}
