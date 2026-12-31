// What the rules page says. guide.ts puts it on the screen.
//
// The first war and the practice map teach; this only reminds, so keep a line to what somebody would look up. Each is said in a sentence or two. A
// rule that needs a third is too hard to play by, so make the rule simpler instead. Numbers come from RULES.
import type { PieceName, Picture } from '../render/types.ts';
import * as Sim from '../sim.ts';

/** One thing to look up. `Shown` is what the picture beside it can be. */
export type Line<Shown> = [
  name: string,
  /** What it does, in a sentence or two. */
  text: string,
  picture?: Shown | null,
  /** A class for style.css, for a line that not everyone needs. */
  className?: string,
];
/** A part of the page. */
interface Part<Shown> {
  title: string;
  /** What goes for all of it, before the lines. */
  intro?: string;
  lines?: Line<Shown>[];
}
/** One whose pictures are pieces, as in the tray. */
interface PartWithPieces extends Part<PieceName> {
  shows: 'pieces';
}
/** One whose pictures are what a crate shows on the map. */
interface PartWithCrates extends Part<Picture> {
  shows?: undefined;
}
/** One part of the rules, under a title of its own. */
export type Page = PartWithPieces | PartWithCrates;

const { RULES } = Sim;
const { final, crown, supply } = RULES;

const TIMES: Record<number, string | undefined> = { 2: 'twice', 3: 'three times', 4: 'four times' };
/** A number of times, in words if it has some. */
const times = (n: number) => TIMES[n] ?? `${n} times`;
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** The most words that all of it may have. */
export const WORDS = 450;
/** All of the rules, part by part. */
export const PAGES: Page[] = [
  {
    title: 'Goal',
    intro: 'Take every rival base. Lose your last one and you are out.',
    lines: [
      [
        'Move',
        'Hold beside troops or tap a bunch to pick them up, then tap where to go. They fight and capture by themselves.',
      ],
      ['Build', 'Drag a piece from the tray onto open ground. Draw walls as a line.'],
      [
        'Dawn',
        `A day lasts ${RULES.daySeconds} seconds. Each morning you get ${RULES.dailyWalls} walls and pick one of two cards.`,
      ],
      [
        'Keys',
        'WASD or arrows move the map. Q selects all, Esc lets go. Alone: space pauses, 0, 1 and 2 set the speed.',
        null,
        'keys',
      ],
    ],
  },
  {
    title: 'Buildings',
    shows: 'pieces',
    lines: [
      ['Base', `Trains troops, with room for ${RULES.base.houses}.`, 'base'],
      ['Barracks', `Trains troops, with room for ${RULES.barracks.houses} more.`, 'barracks'],
      ['Castle', 'Your troops in its circle roll an extra die.', 'castle'],
      ['Walls', 'Only your side can pass. In the open they last three days.', 'wall'],
      ['Airstrike', 'Breaks walls and kills about half the troops in its ring, yours too.', 'strike'],
    ],
  },
  {
    title: 'Capturing',
    intro: `Stand beside a building until its dial is full: ${RULES.barracks.captureHours} hours, or ${RULES.base.captureHours} for a base. It trains nobody meanwhile. Drive everyone off to save it. Grey ones belong to nobody.`,
  },
  {
    title: 'Fighting',
    intro:
      'Two troops that meet each roll a die, and the lower one falls. A tie usually favours whoever stands still.',
    lines: [
      [
        'Extra die',
        "You roll two and keep the better in your castle's circle, from higher up a hill, after a long run-up, from behind, or in a last stand.",
      ],
      [
        'Two reasons',
        'Say, a castle on a hill. Never a third die, but you win ties against anyone with fewer reasons.',
      ],
    ],
  },
  {
    title: 'Ground',
    lines: [
      ['Hill', 'Slow to climb, but good to fight from.'],
      ['Forest', 'Hides your troops until rivals are close.'],
      ['River', 'Slow to wade, and nobody in the water rolls an extra die. Bridges are dry.'],
    ],
  },
  {
    title: 'Crates',
    intro: `Keep troops in the ring, and rivals out, for ${supply.open} seconds.`,
    lines: [
      [
        'Reinforcements',
        `${supply.reinforce[0]} to ${supply.reinforce[1]} troops, most if you are behind.`,
        'reinforce',
      ],
      ['Airstrike', 'One for your tray.', 'strike'],
      [
        'Double time',
        `Your troops are ${percent(supply.rushSpeed - 1)} faster for ${supply.rush} seconds, and need a shorter run-up to charge.`,
        'rush',
      ],
      ['Turncoats', `Up to ${supply.turncoat} troops of your strongest rival join you.`, 'turncoat'],
      [
        'Wagon',
        `Stand by it and it rolls to your base with ${RULES.wagon.troops} troops, unless rivals rob you. Their walls hold it up. For ${RULES.wagon.from} players or more.`,
        'wagon',
      ],
    ],
  },
  {
    title: 'Strong and weak',
    lines: [
      [
        'The crown',
        `Marks the strongest player. Take a building from them and ${crown.barracks} troops join you, or ${crown.base} for a base.`,
      ],
      ['Last stand', 'Far behind and down to one base, your troops near it roll an extra die for a day.'],
    ],
  },
  {
    title: 'The endgame',
    intro: `With two sides left after Day ${final.from}, or on Day ${final.late + 1} at the latest. Captures are ${times(final.capture)} as fast and all walls crumble.`,
    lines: [
      [
        'Siege crate',
        `Hold its ring for ${final.open} seconds: ${final.troops} troops, and for a day walls fall much faster.`,
        'siege',
      ],
    ],
  },
  {
    title: 'Who you play',
    lines: [
      ['Computers', 'Each has a way of its own. Tap its colour at the top to see it.'],
      ['Teams', 'You share castles, walls and what you see. Troops and buildings stay your own.'],
    ],
  },
];
