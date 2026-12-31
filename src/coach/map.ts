// The map of the first war.
import * as Sim from '../sim.ts';
import { cos, RULES, sin } from '../sim.ts';
import { BASICS } from './basics.ts';
import { FOE } from './finding.ts';
import type { Circle, CoachedWar, Point } from '../sim/types.ts';
import type { FirstWarOptions } from './types.ts';

const MAP_LENGTH = 1400;
const MAP_BREADTH = 1000; // lying down. Standing up, for a phone, it is turned so that you start at the bottom

/** A new first war, on its own map. */
export function build({
  portrait = false,
  colors = [0, 1],
  seed = 1,
  again = false,
}: FirstWarOptions = {}): CoachedWar {
  // again: they have played this one before, so go straight to the war
  const on = (x: number, y: number): Point => (portrait ? [y, MAP_LENGTH - x] : [x, y]);
  const s = Sim.blank({
    players: 2,
    w: portrait ? MAP_BREADTH : MAP_LENGTH,
    h: portrait ? MAP_LENGTH : MAP_BREADTH,
    seed,
    colors,
  });
  const G = RULES.gate;
  const turn = (Math.PI * 2) / G.segments;
  const post = on(540, 700);
  const spot = on(250, 850);
  const hill = (x: number, y: number): Circle => [...on(x, y), 82];
  const wood = (x: number, y: number) =>
    [
      [0, 0, 52],
      [44, 12, 38],
      [-42, 14, 36],
    ].map(([u, v, r]): Circle => {
      const [X, Y] = on(x + u, y + v);
      return [X, Y, r];
    });
  s.hills = [hill(440, 370), hill(960, 630)];
  s.woods = [...wood(700, 810), ...wood(700, 190)]; // the same ground for both, turned half way round
  [on(240, 600), on(1160, 400)].forEach(([x, y], o) => {
    Sim.addStruct(s, 'base', o, x, y);
    for (let i = 0; i < G.segments; i++) {
      Sim.addWall(
        s,
        o,
        x + cos(i * turn) * G.radius,
        y + sin(i * turn) * G.radius,
        x + cos((i + 1) * turn) * G.radius,
        y + sin((i + 1) * turn) * G.radius,
      );
    }
    for (let i = 0; i < RULES.startTroops; i++) {
      const a = (i * Math.PI * 2) / RULES.startTroops;
      Sim.addTroop(s, o, x + cos(a) * 58, y + sin(a) * 58);
    }
  });
  Sim.addStruct(s, 'barracks', -1, ...post);
  Sim.addStruct(s, 'barracks', -1, ...on(860, 300));
  Sim.addStruct(s, 'castle', -1, ...on(700, 500));
  s.nextDrop = 1e9;
  Object.assign(s.players[FOE], { ai: false, mind: 'novice', sharp: 0.7, pace: 0.7 }); // asleep until the basics are done
  s.coach = {
    i: again ? BASICS.length : 0,
    post,
    spot,
    well: false,
    told: {},
    now: null,
    from: 0,
    rest: 0,
  };
  return s as CoachedWar; // it has its `coach` since just now
}
