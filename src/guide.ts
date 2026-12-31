// The rules on one page, to look something up: opened from the menu and from the menu under the clock during a war.
// The first war and the practice map teach; this only reminds, so keep a line to what somebody would look up. Numbers come from RULES.
import * as Render from './render.ts';
import * as Sim from './sim.ts';
import type { DropKind, Piece, StructKind } from './sim/types.ts';

/** A piece that has a card in the tray, or a base: `Render.icon` draws it. */
type BuildingPicture = StructKind | Piece;
/** What is in a crate, or a wagon: `Render.contents` draws it. */
type CratePicture = DropKind;
/** One thing to look up. */
type Line = [
  name: string,
  /** What it does, in a sentence or two. */
  text: string,
  /** The picture beside it, a building on the page of buildings and a crate on any other. */
  picture?: BuildingPicture | CratePicture | null,
  /** A class for style.css, for a line that not everyone needs. */
  cls?: string,
];
/** A part of the page. */
interface Page {
  title: string;
  /** What goes for all of it, before the lines. */
  intro?: string;
  lines?: Line[];
}

const R = Sim.RULES;
const F = R.final;
const C = R.crown;
const S = R.supply;
const times = (n: number) =>
  (({ 2: 'twice', 3: 'three times', 4: 'four times' }) as Record<number, string | undefined>)[n] ||
  `${n} times`;
const share = (k: number) => `${Math.round(k * 100)}%`;
// A picture is a piece from the tray, or what a crate shows on the map. Each line is [name, what it does, picture], in a sentence or two. A rule that needs a third
// is too hard to play by, so make the rule simpler instead. test/play.js fails when the page has more than WORDS.
const WORDS = 450;
const PAGES: Page[] = [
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
        `A day lasts ${R.daySeconds} seconds. Each morning you get ${R.dailyWalls} walls and pick one of two cards.`,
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
    lines: [
      ['Base', `Trains troops, with room for ${R.base.houses}.`, 'base'],
      ['Barracks', `Trains troops, with room for ${R.barracks.houses} more.`, 'barracks'],
      ['Castle', 'Your troops in its circle roll an extra die.', 'castle'],
      ['Walls', 'Only your side can pass. In the open they last three days.', 'wall'],
      ['Airstrike', 'Breaks walls and kills about half the troops in its ring, yours too.', 'strike'],
    ],
  },
  {
    title: 'Capturing',
    intro: `Stand beside a building until its dial is full: ${R.barracks.captureHours} hours, or ${R.base.captureHours} for a base. It trains nobody meanwhile. Drive everyone off to save it. Grey ones belong to nobody.`,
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
    intro: `Keep troops in the ring, and rivals out, for ${S.open} seconds.`,
    lines: [
      [
        'Reinforcements',
        `${S.reinforce[0]} to ${S.reinforce[1]} troops, most if you are behind.`,
        'reinforce',
      ],
      ['Airstrike', 'One for your tray.', 'strike'],
      [
        'Double time',
        `Your troops are ${share(S.rushSpeed - 1)} faster for ${S.rush} seconds, and need a shorter run-up to charge.`,
        'rush',
      ],
      ['Turncoats', `Up to ${S.turncoat} troops of your strongest rival join you.`, 'turncoat'],
      [
        'Wagon',
        `Stand by it and it rolls to your base with ${R.wagon.troops} troops, unless rivals rob you. Their walls hold it up. For ${R.wagon.from} players or more.`,
        'wagon',
      ],
    ],
  },
  {
    title: 'Strong and weak',
    lines: [
      [
        'The crown',
        `Marks the strongest player. Take a building from them and ${C.barracks} troops join you, or ${C.base} for a base.`,
      ],
      ['Last stand', 'Far behind and down to one base, your troops near it roll an extra die for a day.'],
    ],
  },
  {
    title: 'The endgame',
    intro: `With two sides left after Day ${F.from}, or on Day ${F.late + 1} at the latest. Captures are ${times(F.capture)} as fast and all walls crumble.`,
    lines: [
      [
        'Siege crate',
        `Hold its ring for ${F.open} seconds: ${F.troops} troops, and for a day walls fall much faster.`,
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
const el = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  text?: string,
  cls?: string,
): HTMLElementTagNameMap[Tag] => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
// Fills a box with the page. Pictures are drawn by render.ts, so they match the map and the tray.
function fill(box: Element): void {
  box.replaceChildren(
    ...PAGES.map((p) => {
      const part = el('section');
      const list = el('dl');
      part.append(el('h3', p.title));
      if (p.intro) part.append(el('p', p.intro));
      if (p.lines) part.append(list);
      for (const [name, text, pic, cls] of p.lines || []) {
        const row = el('div', '', [pic && 'pic', cls].filter(Boolean).join(' '));
        const dt = el('dt', name);
        const dd = el('dd', text);
        if (pic) {
          const i = el('i');
          i.setAttribute('aria-hidden', 'true');
          // `Line` says which kind goes with which page
          if (p.title === 'Buildings') i.innerHTML = Render.icon(pic as BuildingPicture);
          else i.append(Render.contents(pic as CratePicture));
          dt.prepend(i);
        }
        row.append(dt, dd);
        list.append(row);
      }
      return part;
    }),
  );
}
export { PAGES, WORDS, fill };
