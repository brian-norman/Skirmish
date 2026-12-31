// The first war, with its coach: somebody who does what the coach says should usually win, and somebody who does nothing should not.
// How it looks and feels is test/pages/first.test.ts.
import { beforeAll, describe, expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import * as Coach from '../../src/coach.ts';
import type { Card, CoachView } from '../../src/coach.ts';
import * as Sim from '../../src/sim.ts';
import type { CoachedWar, Point } from '../../src/sim.ts';
import { baseOf, savedAndLoaded, SECOND, STEP } from '../support/staged-war.ts';

const LEARNER = 0;
const RIVAL = 1;
/** The longest that a prompt may be, in letters. */
const LONGEST_PROMPT = 135;
/** How long a learner takes from one order to the next, in steps. */
const BETWEEN_ORDERS = 1.5 * SECOND;
/** The learner looks at the card so many times a second. */
const LOOKS = 5;
/** A war is saved and loaded this often, in steps. */
const BETWEEN_SAVES = 30 * SECOND;

/** One step of a first war. In the morning the learner takes the first (0) or the second (1) card. */
function goOn(s: CoachedWar, choice: 0 | 1) {
  s.ev.length = 0;
  Sim.step(s, STEP);
  AI.step(s, STEP, 'easy');
  Coach.step(s);
  if (s.players[LEARNER].offer) Sim.choose(s, LEARNER, choice);
}

/** Does the rival's base fall within a minute if everybody is sent there now, once? Tried on a copy of the war. */
function wouldBaseFall(war: CoachedWar) {
  const s = savedAndLoaded(war);
  const base = baseOf(s, RIVAL);
  const end = s.t + 60;
  Sim.apply(s, LEARNER, ['go', base.x, base.y, '*']);
  while (s.over === null && s.t < end) goOn(s, 0);
  return s.over === LEARNER;
}

/** Does what a card asks for. */
function follow(s: CoachedWar, card: Card, view: CoachView) {
  const mark = card.mark?.(view)[0];
  if (card.tray === 'wall') {
    const [[x1, y1], [x2, y2]] = mark!.line!; // where to build is always a line
    const along = (thirds: number): Point => [x1 + ((x2 - x1) * thirds) / 3, y1 + ((y2 - y1) * thirds) / 3];
    for (let i = 0; i < 3; i++) {
      const [from, to] = [along(i), along(i + 1)];
      Sim.placeWall(s, LEARNER, { x1: from[0], y1: from[1], x2: to[0], y2: to[1] });
    }
  } else if (card.tray === 'strike') {
    const base = baseOf(s, RIVAL);
    Sim.place(s, LEARNER, 'strike', base.x, base.y);
  } else if (card.tray) {
    Sim.place(s, LEARNER, card.tray, ...mark!.at!); // and where to put a building is a place
  } else if (mark?.at) {
    Sim.apply(s, LEARNER, ['go', ...mark.at, '*']);
  }
}

interface Outcome {
  winner: number | null;
  minutes: number;
  /** The ids of the prompts that came up and asked for something. */
  prompts: Set<string>;
  tooLong: string[];
  /** Each time the coach said to go for the rival's base: would it have fallen? */
  attacks: boolean[];
}

/** Plays a first war for two weeks at most, like somebody who follows the coach, or who only skips the basics and then does nothing. */
function playFirstWar(portrait: boolean, seed: number, followsCoach: boolean): Outcome {
  let s = Coach.build({ portrait, seed });
  const outcome: Outcome = { winner: null, minutes: 0, prompts: new Set(), tooLong: [], attacks: [] };
  const noteIfTooLong = (text: string) => {
    if (text.length > LONGEST_PROMPT) outcome.tooLong.push(text);
  };
  let lastOrder = 0;
  let lastCard: string | undefined;
  if (!followsCoach) Coach.skip(s);

  while (s.over === null && s.day < 14) {
    goOn(s, seed % 2 === 0 ? 0 : 1);
    if (s.n % BETWEEN_SAVES === 0) s = savedAndLoaded(s); // it has to go on alike
    if (!followsCoach || s.n % (SECOND / LOOKS) !== 0) continue;

    const view: CoachView = {
      s,
      sel: s.n > 2 * SECOND ? 1 : 0,
      busy: false,
      looked: true,
      touch: portrait,
      wait: lastCard === 'look' ? 11 : 0,
      foe: 'Yellow',
    };
    const card = Coach.next(s, view);
    if (card?.id === 'attack' && lastCard !== 'attack') outcome.attacks.push(wouldBaseFall(s));
    lastCard = card?.id;
    if (!card) continue;
    if (card.next) {
      noteIfTooLong(card.say(view));
      Coach.skip(s);
      continue;
    }
    outcome.prompts.add(card.id);
    for (const sel of [0, 1]) noteIfTooLong(card.say({ ...view, sel }));
    if (s.n - lastOrder < BETWEEN_ORDERS) continue;
    lastOrder = s.n;
    follow(s, card, view);
  }
  return Object.assign(outcome, { winner: s.over, minutes: s.t / 60 });
}

describe.each([
  { screen: 'desk', portrait: false },
  { screen: 'phone', portrait: true },
])('on a $screen', ({ portrait }) => {
  const WARS = 20;
  let followed: Outcome[];
  let ignored: Outcome[];

  beforeAll(() => {
    followed = Array.from({ length: WARS }, (_, i) => playFirstWar(portrait, 77 * i + 5, true));
    ignored = Array.from({ length: 6 }, (_, i) => playFirstWar(portrait, 31 * i + 7, false));
  });

  test('doing what the coach says usually wins', () => {
    const won = followed.filter((outcome) => outcome.winner === LEARNER);
    expect(won.length).toBeGreaterThanOrEqual(WARS * 0.6);
  });

  test('that takes less than seven minutes on average', () => {
    const minutes = followed.reduce((sum, outcome) => sum + outcome.minutes, 0);
    expect(minutes / WARS).toBeLessThan(7);
  });

  test('doing nothing never wins', () => {
    expect(ignored.map((outcome) => outcome.winner)).not.toContain(LEARNER);
  });

  test("the rival's base falls when the coach says it will", () => {
    const attacks = followed.flatMap((outcome) => outcome.attacks);
    const fell = attacks.filter(Boolean);

    expect(attacks.length).toBeGreaterThanOrEqual(WARS / 2);
    expect(fell.length).toBeGreaterThanOrEqual(attacks.length * 0.75);
  });

  test('every prompt is short', () => {
    expect(followed.flatMap((outcome) => outcome.tooLong)).toEqual([]);
  });

  test('every prompt comes up in some war', () => {
    const seen = new Set(followed.flatMap((outcome) => [...outcome.prompts]));
    const all = [...Coach.BASICS, ...Coach.CUES].map((card) => card.id);

    expect(all.filter((id) => !seen.has(id))).toEqual([]);
  });
});
