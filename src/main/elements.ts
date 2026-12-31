// The elements of the page that have an id, for `$`, so that a misspelt id does not compile and each element has its own type.
// Only the types matter to the game, so the list itself is left out when it is built. test/unit/elements.test.ts compares `ELEMENTS` with index.html.
import type { Piece } from '../sim/types.ts';

/** Every id in index.html, in its order, and the tag that has it. */
export const ELEMENTS = {
  map: 'canvas',
  hud: 'div',
  powers: 'div',
  goal: 'div',
  goalPic: 'small',
  goalText: 'span',
  goalBar: 'u',
  goalFoe: 'span',
  goalFoeBar: 'u',
  dayName: 'b',
  dayNo: 'span',
  dusk: 'path',
  ticks: 'g',
  hand: 'line',
  moreBtn: 'button',
  pace: 'span',
  more: 'div',
  speed: 'div',
  menuBtn: 'button',
  rulesBtn: 'button',
  concede: 'button',
  news: 'div',
  lesson: 'div',
  lessonText: 'p',
  route: 'span',
  lessonSkip: 'button',
  netNote: 'div',
  hint: 'div',
  hintText: 'span',
  hintX: 'button',
  selChip: 'button',
  allBtn: 'button',
  tray: 'div',
  finger: 'div',
  dawn: 'div',
  dawnTitle: 'h2',
  gift: 'p',
  cards: 'div',
  morrow: 'p',
  dawnWait: 'p',
  paused: 'div',
  pausedTitle: 'h2',
  pausedText: 'p',
  unpause: 'button',
  pausedMenu: 'button',
  away: 'div',
  awayTitle: 'h2',
  awayMenu: 'button',
  end: 'div',
  endFace: 'div',
  endTitle: 'h2',
  endText: 'p',
  endPrize: 'p',
  endNote: 'p',
  rank: 'p',
  again: 'button',
  watch: 'button',
  toMenu: 'button',
  menu: 'form',
  home: 'div',
  choices: 'div',
  rejoin: 'button',
  resume: 'button',
  firstBtn: 'button',
  learn: 'button',
  campaignBtn: 'button',
  soloBtn: 'button',
  friendsBtn: 'button',
  inkName: 'small',
  inks: 'div',
  links: 'div',
  relearn: 'button',
  guideBtn: 'button',
  setup: 'div',
  setupBack: 'button',
  setupSay: 'p',
  howLong: 'small',
  rivals: 'div',
  levels: 'div',
  play: 'button',
  campaign: 'section',
  cpBack: 'button',
  cpList: 'ol',
  cpNo: 'p',
  cpTitle: 'h2',
  cpFace: 'div',
  cpQuote: 'q',
  cpWho: 'p',
  cpBrief: 'div',
  cpCast: 'div',
  cpLore: 'p',
  cpGo: 'button',
  cpOver: 'button',
  rules: 'section',
  rulesTitle: 'h2',
  rulesBack: 'button',
  guide: 'div',
  friends: 'section',
  frBack: 'button',
  frTitle: 'h2',
  frSay: 'p',
  frDoor: 'div',
  frName: 'input',
  frHost: 'button',
  frJoin: 'form',
  frCode: 'input',
  frGo: 'button',
  frRoom: 'div',
  frShown: 'b',
  frCopy: 'button',
  frSeats: 'ul',
  frSides: 'div',
  frSide0: 'div',
  frSide1: 'div',
  frStart: 'button',
  frInks: 'div',
  frOpts: 'div',
  frModes: 'div',
  frBots: 'div',
  frLevels: 'div',
  freshness: 'script',
} as const;

type Tags = typeof ELEMENTS;
type Named = {
  -readonly [Id in keyof Tags]: Tags[Id] extends keyof HTMLElementTagNameMap
    ? HTMLElementTagNameMap[Tags[Id]]
    : Tags[Id] extends keyof SVGElementTagNameMap
      ? SVGElementTagNameMap[Tags[Id]]
      : never;
};

// ---- what is known of some of them besides their tag -------------------------------

/** A box that holds nothing but elements of one kind. */
interface BoxOf<Child extends Element> extends HTMLDivElement {
  readonly children: HTMLCollectionOf<Child>;
}

/** A button for a piece. `data-k` says which. */
export interface PieceButton extends HTMLButtonElement {
  readonly dataset: DOMStringMap & { k: Piece };
}

/** The buttons and fields of the menu that have a name. */
interface MenuControls extends HTMLFormControlsCollection {
  color: RadioNodeList;
  rivals: RadioNodeList;
  level: RadioNodeList;
}
interface MenuForm extends HTMLFormElement {
  readonly elements: MenuControls;
}

/** Those whose contents the game makes itself, or always finds there. */
interface Known {
  menu: MenuForm;
  /** One button for each speed. */
  speed: BoxOf<HTMLButtonElement>;
  /** One button for each player. */
  powers: BoxOf<HTMLButtonElement>;
  tray: BoxOf<PieceButton>;
  /** One for each colour. */
  frInks: BoxOf<HTMLInputElement>;
}

/** Those that the game makes, by the ids that it gives them. */
type Made = { [Id in `t-${Piece}`]: PieceButton } & {
  /** The colours in a room, and the numbers of computers there. */
  [Id in `frC${number}` | `frBot-${number}`]: HTMLInputElement;
};

/** Every element that can be looked up, by its id. */
export type Elements = Omit<Named, keyof Known> & Known & Made;

/** An element of the page by its id. `as`: all of these are there, as `ELEMENTS` says, and a test looks whether it is right. */
export const $ = <Id extends keyof Elements>(id: Id) =>
  document.getElementById(id) as unknown as Elements[Id];
