// What a player has in hand, and what the game points at for them.
import type { Ghost, PlannedWall, Refusal } from '../../../../src/render/types.ts';
import type { ShowDuel } from '../../../../src/sim/types.ts';
import { endsOf, type Stage } from './stage.ts';

/** Picking up troops, from the first touch to the order. */
export function hands({ s, view, index }: Stage) {
  const { x, y, z } = view.cam;
  const mine = s.troops.filter((troop) => troop.o === 0);
  if (index === 1) Render.hop(mine, view.now);
  view.sel = new Set(index === 0 ? [] : mine.filter((_, i) => i % 3).map((troop) => troop.id));
  view.touch = index < 3 ? { x: 200, y: 300, t: view.now - index * 0.07 } : null;
  view.gather = index > 1 && index < 6 ? { sx: 210, sy: 240, r: 30 + index * 20, t: view.now - 0.05 } : null;
  if (index === 1) view.trail = { x: x + 100, y: y + 70, x0: x - 120, y0: y - 60, t: view.now };
  view.goal = index > 1 ? { x: x + 100, y: y + 70, r: 50, t: 0, ids: new Set() } : null;
  if (index % 4 === 1) view.pings.push({ x: x + (index * 40) / z, y, t: view.now });
}

/** Everything that can be built or bombed, where it can be and where it cannot. */
export function ghosts({ scene, s, view, index }: Stage) {
  const { x, y, z } = view.cam;
  const [sx, sy] = [scene.width / 2 + 40, scene.height / 2 + 60];
  const at = { x: x + 40 / z, y: y + 60 / z, sx, sy };
  const line = (i: number): PlannedWall => ({ x1: x - 90 + i * 30, y1: y, x2: x - 60 + i * 30, y2: y + 6 });
  const refused = (i: number, why: Refusal): PlannedWall => ({ ...line(i), why });
  const wall: Ghost = {
    k: 'wall',
    plan: [line(0), refused(1, ''), refused(2, 'Water')],
    joins: [[x - 90, y]],
  };
  const all: Ghost[] = [
    { k: 'barracks', ...at, why: '' },
    { k: 'barracks', ...at, why: 'Troops are here' },
    { k: 'castle', ...at, why: '' },
    { k: 'castle', ...at, sx: 5, why: 'Trees are in the way' },
    { k: 'strike', ...at, why: '' },
    { k: 'strike', ...at, why: 'Off the map' },
    { ...wall, sx, sy, why: 'Out of walls' },
    wall,
  ];
  view.ghost = all[index % all.length];
  view.ends = view.ghost.k === 'wall' ? s.walls.flatMap(endsOf) : null;
}

/** Every kind of mark, one of them out of sight. */
export function marks({ view }: Stage) {
  const { x, y } = view.cam;
  view.marks = [
    { at: [x - 80, y], r: 40 },
    { at: [x + 90, y + 60], r: 60, tag: 'Tap here' },
    { at: [x, y - 120], tag: 'The name of a roof', roof: 30 },
    {
      line: [
        [x - 150, y + 90],
        [x + 20, y + 130],
      ],
    },
    { at: [x + 1e4, y], tag: 'Far away', roof: 30 },
  ];
  view.top = 40;
}

/** Everyone but one is a person with a name. */
export function names({ s, view }: Stage) {
  view.names = s.players.map((player) => (player.id === 2 ? null : `Somebody ${player.id}`));
}

/** What a mission points at. A place that has to be held is held now and then. */
export function mission({ s, view, index }: Stage) {
  if (!Campaign.isMissionWar(s)) return;
  view.marks = Campaign.marks(s);
  if ('zone' in s.mission && s.mission.zone) {
    Object.assign(s.mission.zone, { who: index % 2 ? 0 : -1, k: index / 6 });
  }
}

/** Whoever holds the hill builds there. */
export function tower({ s, index }: Stage) {
  Object.assign(s.mission!, { held: index * 0.4, built: index * 0.2 }); // only shown in that mission
}

/** The slow duel of the practice map, at its moments: the dice roll, land, are compared, and roll again. */
export function duel({ s, view, index }: Stage) {
  const MOMENTS = [0.2, 1, 2, 5, 8.3, 8.7, 9.15, 9.4, 10];
  const { x, y } = view.cam;
  const shown: ShowDuel = {
    x,
    y,
    rounds: [
      [[5], [3]],
      [
        [2, 4],
        [6, 1],
      ],
    ],
    n: index >= MOMENTS.length ? 1 : 0,
    t: MOMENTS[index % MOMENTS.length],
    last: 0,
    over: false,
  };
  if (index % 2) shown.up = [0, 1];
  s.duel = shown;
  view.duel = shown;
}
