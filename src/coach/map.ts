// The map of the first war.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Circle, CoachedWar, PlayerId, Point, State } from '../sim/types.ts';
import { BASICS } from './basics.ts';
import { FOE } from './finding.ts';
import type { FirstWarOptions } from './types.ts';

// Its size lying down. Standing up, for a phone, it is turned so that you start at the bottom.
const LENGTH = 1400;
const BREADTH = 1000;

const HILL_RADIUS = 82;
/** How far from the middle of their base the troops stand at the start. */
const RING_OF_TROOPS = 58;
/** No crate comes by itself: `step` sets the time of the first one once the war begins. */
const OUT_OF_REACH = 1e9;

/** A new first war, on its own map. */
export function build({
  portrait = false,
  colors = [0, 1],
  seed = 1,
  again = false,
}: FirstWarOptions = {}): CoachedWar {
  // Turns a place on the map lying down into one on the map that is asked for.
  const on = (x: number, y: number): Point => (portrait ? [y, LENGTH - x] : [x, y]);
  const width = portrait ? BREADTH : LENGTH;
  const height = portrait ? LENGTH : BREADTH;
  const s = Sim.blank({ players: 2, w: width, h: height, seed, colors });
  const post = on(540, 700);

  // The same ground for both, turned half way round
  s.hills = [on(440, 370), on(960, 630)].map(([x, y]): Circle => [x, y, HILL_RADIUS]);
  s.woods = [...forest(700, 810, on), ...forest(700, 190, on)];
  addBase(s, 0, on(240, 600));
  addBase(s, 1, on(1160, 400));
  Sim.addStruct(s, 'barracks', Sim.NOBODY, ...post);
  Sim.addStruct(s, 'barracks', Sim.NOBODY, ...on(860, 300));
  Sim.addStruct(s, 'castle', Sim.NOBODY, ...on(700, 500));
  s.nextDrop = OUT_OF_REACH;
  // Asleep until the basics are done
  Object.assign(s.players[FOE], { ai: false, mind: 'novice', sharp: 0.7, pace: 0.7 });
  const coach = {
    i: again ? BASICS.length : 0,
    post,
    spot: on(250, 850),
    well: false,
    told: {},
    now: null,
    from: 0,
    rest: 0,
  };
  return Object.assign(s, { coach });
}

/** A forest of three circles, round this place on the map lying down. */
const forest = (x: number, y: number, on: (x: number, y: number) => Point): Circle[] =>
  [
    [0, 0, 52],
    [44, 12, 38],
    [-42, 14, 36],
  ].map(([dx, dy, radius]): Circle => [...on(x + dx, y + dy), radius]);

/** Puts up a base with its walls, and the troops round it. */
function addBase(s: State, owner: PlayerId, [x, y]: Point) {
  const { radius, segments } = RULES.gate;
  const turn = (Math.PI * 2) / segments;
  Sim.addStruct(s, 'base', owner, x, y);
  for (let i = 0; i < segments; i++) {
    Sim.addWall(
      s,
      owner,
      x + Sim.cos(i * turn) * radius,
      y + Sim.sin(i * turn) * radius,
      x + Sim.cos((i + 1) * turn) * radius,
      y + Sim.sin((i + 1) * turn) * radius,
    );
  }
  for (let i = 0; i < RULES.startTroops; i++) {
    const angle = (i * Math.PI * 2) / RULES.startTroops;
    Sim.addTroop(s, owner, x + Sim.cos(angle) * RING_OF_TROOPS, y + Sim.sin(angle) * RING_OF_TROOPS);
  }
}
