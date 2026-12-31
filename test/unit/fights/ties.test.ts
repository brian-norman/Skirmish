// However many reasons there are for an extra die, it is one. A second reason wins ties.
import './other-rules.ts';
import { expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { PlayerId, Point } from '../../../src/sim.ts';
import { addCopies, levelWar, ofKind, STEP } from '../../support/staged-war.ts';

const TIMES = 300;
const TOP: Point = [700, 550];
const [TOP_X, TOP_Y] = TOP;
const HOLDER = 1;

/** One charges another who stands on a hill, with a castle beside it for some. Returns their first clash, if there is one. */
function firstClash(round: number, castles: PlayerId[]) {
  const s = levelWar({ players: 2, seed: round * 7 + 1 });
  const [model] = s.troops;
  Object.assign(s, { walls: [], structs: [], troops: [], hills: [[TOP_X, TOP_Y, 95]] });
  for (const owner of castles) {
    Sim.addStruct(s, 'castle', owner, TOP_X, TOP_Y + (owner === HOLDER ? 60 : -60));
  }
  // They are one ring of the hill apart.
  addCopies(s, model, 0, [[TOP_X - 48, TOP_Y]], { a: 0, run: 100, moving: true, tx: TOP_X });
  addCopies(s, model, HOLDER, [[TOP_X - 30, TOP_Y]], { a: Math.PI, run: 0, moving: false });
  while (ofKind(s.ev, 'duel').length === 0 && s.t < 3) Sim.step(s, STEP);
  return ofKind(s.ev, 'duel').at(0);
}

test.each<{ scene: string; castles: PlayerId[]; share: number }>([
  { scene: 'a castle on a hill wins every tie', castles: [HOLDER], share: 1 },
  { scene: 'a hill alone wins none', castles: [], share: 0 },
  { scene: 'two reasons against two are even', castles: [0, HOLDER], share: 0 },
])('$scene', ({ castles, share }) => {
  let ties = 0;
  let wonByHolder = 0;
  for (let round = 0; round < TIMES; round++) {
    const clash = firstClash(round, castles);
    if (!clash || clash.a[1] !== clash.b[1]) continue;
    ties++;
    const winner = clash.w === 1 ? clash.b : clash.a;
    if (clash.trump && clash.w >= 0 && winner[0] === HOLDER) wonByHolder++;
  }

  expect(ties).toBeGreaterThan(20);
  expect(wonByHolder).toBe(ties * share);
});
