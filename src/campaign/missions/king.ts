// King of the fair: wear the paper crown the longest.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, Point, State } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { grove, pond } from '../maps/landscape.ts';
import { addBase, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import type { Speech } from '../state.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** Whoever has worn the paper crown for this many days in all has won. */
const DAYS_TO_REIGN = 2;
/** Everyone is told when somebody has worn it for this share of that. */
const NEARLY_KING = 0.75;

/** Who sits where besides the player and the Magpie, who is the foe: in the order of the mission's `rivals`. */
const MASON = 2;
const BEEKEEPER = 3;
const POSTMASTER = 4;

/** Everyone's base round the pond, the player's in the south, in the order in which they are put down. */
const BASES: [owner: PlayerId, x: number, y: number][] = [
  [ME, 900, 1100],
  [FOE, 1540, 830],
  [POSTMASTER, 1330, 260],
  [MASON, 470, 260],
  [BEEKEEPER, 260, 830],
];
/** The grey posts between them. */
const FREE_BARRACKS: Point[] = [
  [1200, 960],
  [1420, 560],
  [900, 330],
  [380, 560],
  [600, 960],
];
/** When the first crate comes, in seconds. */
const FIRST_CRATE_AT = 12;

/** What the others say when they first get the crown, by player. */
const FIRST_WORDS_AS_KING: Record<number, Speech> = {
  [FOE]: ['magpie', 'It is not even real gold!'],
  [MASON]: ['mason', 'It is not level.'],
  [BEEKEEPER]: ['bees', 'The bees think it is a flower.'],
  [POSTMASTER]: ['post', 'Nobody signed for this.'],
};

export const kingMission: MissionDefinition<'king'> = {
  id: 'king',
  push: 0.5,
  star: 'duchess',
  real: true,
  tune: 'duchess',
  from: 'duchess',
  foe: 'magpie',
  rivals: ['mason', 'bees', 'post'],
  name: 'King of the fair',
  task: `Wear the paper crown for ${DAYS_TO_REIGN} days in all`,
  piece: 'crown',
  quote:
    'A summer fair, dear! They never come for tea, but they will come for a crown. I do hope you win it.',
  how: 'Everyone for themselves. Take a building from whoever wears the crown, and troops join you at once.',
  tip: 'Take the grey posts early. Rob the crown when it is close, and guard your posts once it is yours.',
  build(color, seed, push) {
    const s = blankMission(kingMission, 1800, 1300, color, seed, push);
    s.scripted = false; // crowns, last stands and the endgame come as in any war
    s.nextDrop = FIRST_CRATE_AT;
    layFairground(s);
    for (const [owner, x, y] of BASES) addBase(s, owner, x, y, owner === ME ? 16 : 13 * push);
    addBarracks(s, Sim.NOBODY, FREE_BARRACKS);
    s.mission.worn = s.players.map(() => 0);
    return s;
  },
  step(s, dt) {
    const { worn } = s.mission;
    greetEveryone(s);
    if (s.crown >= 0) {
      worn[s.crown] += dt / DAY;
      hailTheKing(s);
    }
    const leader = worn.indexOf(Math.max(...worn));
    if (worn[leader] > DAYS_TO_REIGN * NEARLY_KING) {
      once(s, 'close' + leader, () => announce(s, nearlyKing(s, leader), leader, true));
    }
    if (worn[leader] >= DAYS_TO_REIGN) {
      const why = `${s.players[leader].name} is king of the fair, and waves at you. For an hour.`;
      endMission(s, leader === ME, why);
    }
  },
  goal(s) {
    const { worn } = s.mission;
    const rival = bestRival(worn);
    return {
      text: `Wear the crown: ${Math.min(DAYS_TO_REIGN, worn[ME]).toFixed(1)} of ${DAYS_TO_REIGN} days`,
      k: worn[ME] / DAYS_TO_REIGN,
      foe: worn[rival] / DAYS_TO_REIGN,
      foeText: worn[rival]
        ? `${s.players[rival].short}: ${worn[rival].toFixed(1)} days`
        : 'Nobody else has worn it yet',
    };
  },
  marks: () => [],
  won: ['duchess', 'They came for the crown, and then they all went home. Only you stayed, dear.'],
};

/** Lays out the pond in the middle, the hills and the woods. */
function layFairground(s: State) {
  s.lakes = [pond(900, 650, 135)];
  s.hills = [
    [620, 520, 80],
    [1190, 520, 80],
    [900, 890, 80],
  ];
  s.woods = [
    ...grove(900, 130, 48),
    ...grove(160, 480, 45),
    ...grove(1640, 480, 45),
    ...grove(560, 1150, 48),
    ...grove(1240, 1150, 48),
  ];
}

/** What people say as they arrive. Times are in seconds. */
function greetEveryone(s: MissionWar<'king'>) {
  if (s.t > 4) speakOnce(s, 'hello', 'duchess', 'Do play nicely!', 'glad');
  if (s.t > 11) speakOnce(s, 'round', 'post', 'Your letters came back again, Your Grace.');
  if (s.t > 15) speakOnce(s, 'round2', 'duchess', 'All of them? They must be so busy.');
  if (s.t > 27) speakOnce(s, 'twin', 'bees', 'Tell my twin: boots, behind the palace.', 'cross');
  if (s.t > 31) speakOnce(s, 'twin2', 'mason', 'Boots? Then what did I build?', 'cross');
}

/** What is said the first time somebody has the crown: by the Duchess to the player, and by anybody else for themselves. */
function hailTheKing(s: MissionWar<'king'>) {
  if (s.crown === ME) speakOnce(s, 'mine', 'duchess', 'It suits you, dear. Mine will be gold.', 'glad');
  else speakOnce(s, 'theirs' + s.crown, ...FIRST_WORDS_AS_KING[s.crown]);
}

/** The notice that somebody has nearly won. */
const nearlyKing = (s: MissionWar<'king'>, leader: PlayerId) =>
  leader === ME
    ? 'Half a day more, and the fair is yours'
    : `${s.players[leader].name} is nearly king of the fair`;

/** Who of the others has worn the crown the longest, the first of them if some are level. */
function bestRival(worn: number[]): PlayerId {
  let best: PlayerId = FOE;
  for (let seat = FOE + 1; seat < worn.length; seat++) {
    if (worn[seat] > worn[best]) best = seat;
  }
  return best;
}
