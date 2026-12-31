// Everyone's steps: what they stand on, whom they see, where that makes them go, and what stops them.
import { cacheOf, GROUND_SQUARE, NO_ITEMS } from '../cache.ts';
import { lengthOf, roughAngle, TAU } from '../exact-math.ts';
import { inAnyCircle, nearestPointOn } from '../geometry.ts';
import { ashore, deep, dryWay, seaChartOf } from '../ground/deep-water.ts';
import { groundGridOf, height, steepness, WOOD } from '../ground/hills-and-woods.ts';
import { inWater, RIVER_SQUARE, riverGridOf } from '../ground/river.ts';
import { setRoute } from '../ground/ways.ts';
import { RULES } from '../rules.ts';
import { fillCloseSquares, nearestRival } from '../troop-grid.ts';
import type {
  Circle,
  GroundGrid,
  RiverGrid,
  SeaChart,
  State,
  Troop,
  TroopGrid,
  Wall,
  WallGrid,
} from '../types.ts';
import { WALL_SQUARE, wallGridOf } from '../wall-grid.ts';
import { jostle, PUSH } from './crowding.ts';
import { findGap, wallInWay } from './walls-in-the-way.ts';

/** Steps between two thoughts of those who have nothing to do, and between two looks at the takeovers. */
export const STEPS_BETWEEN_LOOKS = 3;

/** Steps between two looks further afield, for those with nothing to do who have not seen a rival yet. */
const STEPS_BETWEEN_FAR_LOOKS = 6;

/** Steps after which whoever goes straight for their goal asks for the way again. */
const STEPS_BETWEEN_ROUTES = 45;

/** Which ways to try, in turn, for whoever would step into deep water: how much of the step to keep, and how much of it to turn sideways. */
const SHORE_SLIDES = [
  [0.7, 0.7],
  [0.7, -0.7],
  [0, 1],
  [0, -1],
];

// Distances, in map units.
/** How near the edge of the map a troop can go. */
const EDGE = 6;
/** An order is done this near its goal. */
const ARRIVED = 4;
/** A turn on the way counts as taken this near, unless it says otherwise. */
const AT_TURN = 5;
/** Whoever is idle walks back when further than this from their post. */
const OFF_POST = 14;
/** Whoever is idle and pulls down a wall goes to within this of it. */
const AT_WALL = 13;
/** Nearer the goal than ever by this much is getting on. */
const HEADWAY = 0.5;
/** Whoever gets no further this near the goal has as good as arrived. */
const AS_GOOD_AS_THERE = 70;

// Speeds.
/** How fast the push of a crowd moves a troop at most, in map units a second. */
const PUSH_SPEED = 34;
/** A push weaker than this moves nobody. The strongest counts as 1. */
const WEAKEST_PUSH = 0.12;
/** How fast troops with an order turn, in radians a second. The others turn at `RULES.troop.turn`. */
const TURN_ON_MARCH = 9;

// Times, in seconds.
/** After so long without getting on, whoever is `AS_GOOD_AS_THERE` stays where they are. */
const GIVE_UP_AFTER = 1.2;
/** After so long without getting on, whoever goes from turn to turn forgets about those, and goes straight for the goal. */
const FORGET_ROUTE_AFTER = 3;
/** Between two looks for a gap in a wall. */
const GAP_PAUSE = 1.6;

/** What `Troop.best` is at the start of a stretch: further than anywhere. */
const FAR_AWAY = 1e9;

/** What is asked about the map for everyone in every step, looked up once for all of them. */
interface Lookups {
  troops: TroopGrid;
  ground: GroundGrid;
  /** Null without a river. */
  river: RiverGrid | null;
  /** Null without lakes and sea. */
  sea: SeaChart | null;
  walls: WallGrid;
  /** How far the lowest step of a hill reaches, as a share of its radius. */
  widestRing: number;
  /** Somebody was put back ashore, which is further than a step, so whoever looks for their neighbours must look wider from then on. */
  jumped: boolean;
}

// What the stages of a troop's step hand on to each other. Filled anew for every troop, so that nothing has to be made for each.
/** Where the troop is going just now, set by `chooseGoal`. */
const GOAL = { x: 0, y: 0 };
/** How far it moves in this step: its own walking, and the push of the crowd. */
const STRIDE = { x: 0, y: 0 };
/** Where it can go along the shore, set by `slideAlongShore`. */
const FOOTING = { x: 0, y: 0 };

/**
 * Moves everyone by `dt` seconds: takes in the ground they stand on and the nearest rival, turns and walks them, keeps them apart, and stops them
 * at deep water and rival walls. Whoever has nothing to do is only looked at now and then. `step` has just filled the grid of troops, and here it
 * is kept up with where they are. The stages stand in the loop itself, as one more call for every troop would make this measurably slower.
 */
export function move(s: State, dt: number) {
  const troops = s.troops;
  const count = troops.length;
  const lookups = lookUp(s);
  fillCloseSquares(lookups.troops);
  lookups.troops.reach = reachAfterStep(s, dt);
  // Asked for everyone in every step, and nearly always answered by the square they stand in, so look there before calling anything.
  const ground = lookups.ground;
  for (let place = 0; place < count; place++) {
    const troop = troops[place];
    const square = groundSquareAt(ground, troop.x, troop.y);
    // Standing about on plain ground in peace: a look round ten times a second is plenty.
    if (isAtPeace(s, troop) && square >= 0 && !ground.cells[square]) continue;
    if (mayHaveLostWay(s, lookups, troop)) setRoute(s, troop);
    troop.px = troop.x;
    troop.py = troop.y;
    troop.wall = 0;
    if (troop.wait > 0) troop.wait -= dt;

    const slopes = takeInGround(s, lookups, troop, square);
    const rival = nearestRival(s, troop, sightOf(s, troop));
    if (!troop.moving) troop.alert = rival ? 1 : 0;
    const staysOnBank = !troop.moving && (troop.aid ? troop.aid[2] > 0 : !!rival); // stay out of the river, even if pushed

    STRIDE.x = 0;
    STRIDE.y = 0;
    let isGoing = false;
    if (rival && lengthOf(rival.x - troop.x, rival.y - troop.y) < RULES.troop.contact) {
      turnTowards(troop, rival.x - troop.x, rival.y - troop.y, RULES.troop.turn * dt); // to face them takes a moment
    } else {
      isGoing = chooseGoal(s, lookups, troop, rival);
      if (isGoing) walk(s, lookups, troop, slopes, dt);
      else troop.run = 0;
    }
    if (jostle(lookups.troops, place, troop, lookups.jumped)) giveWay(dt);
    if (STRIDE.x || STRIDE.y) takeStep(s, lookups, place, troop, isGoing, staysOnBank);
  }
}

/** Gathers what `move` asks about the map. */
const lookUp = (s: State): Lookups => ({
  troops: cacheOf(s).troops!, // `step` has just filled it
  ground: groundGridOf(s),
  river: s.river.length > 0 ? riverGridOf(s) : null,
  sea: s.coast.length || s.lakes.length ? seaChartOf(s) : null,
  walls: wallGridOf(s),
  widestRing: Math.max(...RULES.hill.rings),
  jumped: false,
});

/**
 * How far apart two can have been when the squares were filled and still push each other now, within 12: nobody goes further in a step than this.
 * Whatever makes troops faster belongs in here, or now and then one is overlooked, too rarely for tools/lab/same.js to notice.
 */
const reachAfterStep = (s: State, dt: number) =>
  12.1 +
  (RULES.troop.speed *
    Math.max(1, RULES.troop.wade, s.wade || 0) *
    Math.max(1, RULES.supply.rushSpeed) *
    Math.max(1, RULES.hill.up, RULES.hill.down) +
    PUSH_SPEED) *
    dt *
    1.01;

/** The number of the square of forests and hills that a place is in, or -1 off the map. */
function groundSquareAt(ground: GroundGrid, x: number, y: number) {
  const i = Math.floor(x / GROUND_SQUARE);
  const j = Math.floor(y / GROUND_SQUARE);
  return i < 0 || j < 0 || i >= ground.cols || j >= ground.rows ? -1 : i * ground.rows + j;
}

/** Has this troop nothing to do, and is it not its turn to look round? */
const isAtPeace = (s: State, troop: Troop) =>
  !troop.moving &&
  (s.n + troop.id) % STEPS_BETWEEN_LOOKS !== 0 &&
  troop.x === troop.px &&
  troop.y === troop.py &&
  !troop.alert &&
  !troop.aid &&
  !troop.raze &&
  !(troop.wait > 0);

/** Is it time to ask for the way again? A wall or a fight may have put off whoever goes straight for their goal. Not while they wade. */
const mayHaveLostWay = (s: State, lookups: Lookups, troop: Troop) =>
  troop.moving &&
  !troop.wp &&
  !troop.wall &&
  !(troop.wait > 0) &&
  (s.n + troop.id) % STEPS_BETWEEN_ROUTES === 0 &&
  !(lookups.river && inWater(s, troop.x, troop.y));

/** How far a troop looks for rivals. Idle troops look further afield, but only a few times a second. */
const sightOf = (s: State, troop: Troop) =>
  troop.moving || (!troop.alert && (s.n + troop.id) % STEPS_BETWEEN_FAR_LOOKS !== 0)
    ? RULES.troop.contact
    : RULES.troop.sight;

// ---- the ground ------------------------------------------------------------

/** Sets whether a troop is in a forest and how high it stands. Returns the hills that reach into its square, for its walk. */
function takeInGround(s: State, lookups: Lookups, troop: Troop, square: number): Circle[] {
  if (square >= 0 && !lookups.ground.cells[square]) {
    troop.land = 0;
    troop.high = 0;
    return NO_ITEMS;
  }
  return takeInWoodsAndHills(s, lookups, troop, square);
}

/** `takeInGround` for whoever is not on plain ground, or off the map. */
function takeInWoodsAndHills(s: State, lookups: Lookups, troop: Troop, square: number): Circle[] {
  const ground = lookups.ground;
  const lies = square < 0 ? 3 : ground.cells[square]; // 1 for a forest plus 2 for a hill. Off the map there may be both
  const isInWood =
    lies & 1 && inAnyCircle(circlesReaching(ground, square, s.woods, 'inWoods', 1), troop.x, troop.y);
  troop.land = isInWood ? WOOD : 0;
  if (!(lies & 2)) {
    troop.high = 0;
    return NO_ITEMS;
  }
  const slopes = circlesReaching(ground, square, s.hills, 'onHills', lookups.widestRing);
  troop.high = height(s, troop.x, troop.y, slopes);
  return slopes;
}

/**
 * Which of the forests or hills in `circles` reach into a square, for those who are not on plain ground. All of them off the map, where `square` is
 * -1. Worked out once for each square. `share`: how far a circle reaches, as a share of its radius.
 */
const circlesReaching = (
  ground: GroundGrid,
  square: number,
  circles: Circle[],
  name: 'inWoods' | 'onHills',
  share: number,
) => {
  if (square < 0) return circles;
  return ground[name][square] || (ground[name][square] = findCirclesReaching(ground, square, circles, share));
};

/** What `circlesReaching` remembers. */
function findCirclesReaching(ground: GroundGrid, square: number, circles: Circle[], share: number) {
  const x = (Math.floor(square / ground.rows) + 0.5) * GROUND_SQUARE;
  const y = ((square % ground.rows) + 0.5) * GROUND_SQUARE;
  return circles.filter(
    (circle) => lengthOf(circle[0] - x, circle[1] - y) < circle[2] * share + GROUND_SQUARE,
  );
}

/** Is this in a square that has been looked at, with no water in it? `size` is the side of the grid's squares. */
const surelyDry = (grid: RiverGrid | SeaChart, size: number, x: number, y: number) => {
  const i = Math.floor(x / size);
  const j = Math.floor(y / size);
  return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && grid.cells[i * grid.rows + j] === 1;
};

// ---- where to --------------------------------------------------------------

/** Sets GOAL to where a troop goes that has no rival in contact. False when it stays where it is. `rival` is the nearest it sees, if any. */
function chooseGoal(s: State, lookups: Lookups, troop: Troop, rival: Troop | null) {
  if (!troop.moving) return chooseIdleGoal(s, lookups, troop, rival);
  if (troop.wp) passTurn(troop);
  if (troop.wp) {
    GOAL.x = troop.wp[0][0];
    GOAL.y = troop.wp[0][1];
  } else {
    GOAL.x = troop.tx;
    GOAL.y = troop.ty;
  }
  return true;
}

/** Crosses off the next turn on a troop's way once it is there. */
function passTurn(troop: Troop) {
  const turns = troop.wp!; // only asked of those with turns to take
  if (lengthOf(turns[0][0] - troop.x, turns[0][1] - troop.y) >= (turns[0][2] || AT_TURN)) return;
  if (turns.length > 1) turns.shift();
  else troop.wp = null;
  troop.best = FAR_AWAY;
  troop.stuck = 0;
}

/**
 * Sets GOAL for a troop without an order: a rival it sees near its post, or else trouble it helps with, or else a rival wall it pulls down, or
 * else its post. False when it is near enough to that already.
 */
function chooseIdleGoal(s: State, lookups: Lookups, troop: Troop, rival: Troop | null) {
  if (
    rival &&
    lengthOf(rival.x - troop.tx, rival.y - troop.ty) < (troop.aid ? RULES.troop.help : RULES.troop.leash) &&
    dryWay(s, troop.x, troop.y, rival.x, rival.y)
  ) {
    GOAL.x = rival.x;
    GOAL.y = rival.y;
    return true;
  }
  if (troop.aid) {
    GOAL.x = troop.aid[0];
    GOAL.y = troop.aid[1];
    return true;
  }
  const wall = troop.raze ? lookups.walls.byId.get(troop.raze) : undefined;
  if (wall) {
    const nearest = nearestPointOn(wall, troop.x, troop.y);
    GOAL.x = nearest[0];
    GOAL.y = nearest[1];
    return lengthOf(GOAL.x - troop.x, GOAL.y - troop.y) > AT_WALL;
  }
  GOAL.x = troop.tx;
  GOAL.y = troop.ty;
  return lengthOf(GOAL.x - troop.x, GOAL.y - troop.y) > OFF_POST;
}

// ---- on the way ------------------------------------------------------------

/** Walks a troop towards GOAL for `dt` seconds, into STRIDE. Its order ends when it is there, or as near as it will get. */
function walk(s: State, lookups: Lookups, troop: Troop, slopes: Circle[], dt: number) {
  const dx = GOAL.x - troop.x;
  const dy = GOAL.y - troop.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (troop.moving && !troop.wp && distance < ARRIVED) {
    troop.moving = false;
    return;
  }
  if (distance > 0.01) {
    const climb = troop.high ? steepness(s, troop.x, troop.y, dx / distance, dy / distance, slopes) : 0;
    const speed =
      RULES.troop.speed *
      paceOnSlope(climb) *
      (isWading(s, lookups.river, troop) ? s.wade || RULES.troop.wade : 1) *
      (s.players[troop.o].rush! > s.t ? RULES.supply.rushSpeed : 1); // missing in the oldest saves: comparing with undefined is false, as it should be
    const length = Math.min(speed * dt, distance);
    troop.run = Math.min(RULES.charge.run * RULES.charge.clashes, (troop.run || 0) + length);
    STRIDE.x = (dx / distance) * length;
    STRIDE.y = (dy / distance) * length;
    turnTowards(troop, STRIDE.x, STRIDE.y, (troop.moving ? TURN_ON_MARCH : RULES.troop.turn) * dt);
  }
  if (troop.moving) checkHeadway(troop, distance, dt);
}

/** How many times as fast as on the flat one walks on a slope that climbs like this: from 1 straight up to -1 straight down, as `steepness` says. */
const paceOnSlope = (climb: number) =>
  climb > 0 ? 1 + climb * (RULES.hill.up - 1) : 1 - climb * (RULES.hill.down - 1);

/** Does this troop have to wade? */
const isWading = (s: State, river: RiverGrid | null, troop: Troop) =>
  river !== null && !surelyDry(river, RIVER_SQUARE, troop.x, troop.y) && inWater(s, troop.x, troop.y);

/** Notices when a troop with an order is not getting any nearer, `distance` from where it is going, and after a while ends its order or its detour. */
function checkHeadway(troop: Troop, distance: number, dt: number) {
  if (distance < troop.best - HEADWAY) {
    troop.best = distance;
    troop.stuck = 0;
  } else {
    troop.stuck += dt;
  }
  if (troop.stuck > GIVE_UP_AFTER && !troop.wp && distance < AS_GOOD_AS_THERE) {
    troop.moving = false;
    troop.tx = troop.x;
    troop.ty = troop.y;
  }
  if (troop.stuck > FORGET_ROUTE_AFTER && troop.wp) {
    troop.wp = null;
    troop.stuck = 0;
    troop.best = FAR_AWAY;
  }
}

/** Turns a troop towards the direction (x, y), by `most` radians at most. */
function turnTowards(troop: Troop, x: number, y: number, most: number) {
  let turn = roughAngle(y, x) - troop.a;
  turn -= TAU * Math.round(turn / TAU);
  troop.a += Math.max(-most, Math.min(most, turn));
}

/** Personal space: adds to STRIDE how far the neighbours push in `dt` seconds, as `jostle` has left it in PUSH. */
function giveWay(dt: number) {
  let pushX = PUSH[0];
  let pushY = PUSH[1];
  const force = Math.sqrt(pushX * pushX + pushY * pushY);
  if (force > 1) {
    pushX /= force;
    pushY /= force;
  }
  if (force > WEAKEST_PUSH) {
    STRIDE.x += pushX * PUSH_SPEED * dt;
    STRIDE.y += pushY * PUSH_SPEED * dt;
  }
}

// ---- what stops them -------------------------------------------------------

/**
 * Moves a troop by STRIDE, as far as the edge of the map, deep water, the river and rival walls let it. `place` is its place in s.troops. `isGoing`: it
 * wants to go there, and is not only pushed. `staysOnBank`: it does not enter the river.
 */
function takeStep(
  s: State,
  lookups: Lookups,
  place: number,
  troop: Troop,
  isGoing: boolean,
  staysOnBank: boolean,
) {
  let x = Math.max(EDGE, Math.min(s.w - EDGE, troop.x + STRIDE.x));
  let y = Math.max(EDGE, Math.min(s.h - EDGE, troop.y + STRIDE.y));
  if (isInDeepWater(s, lookups.sea, x, y)) {
    if (!slideAlongShore(s, troop)) {
      rescue(s, lookups, place, troop);
      return;
    }
    x = FOOTING.x;
    y = FOOTING.y;
  }
  if (staysOnBank && lookups.river && inWater(s, x, y) && !inWater(s, troop.x, troop.y)) {
    troop.run = 0;
    return;
  }
  const wall = mayMeetWall(lookups.walls, x, y) ? wallInWay(s, troop, x, y) : null;
  if (wall) {
    if (isGoing) stopAtWall(s, troop, wall);
    return;
  }
  troop.x = x;
  troop.y = y;
  lookups.troops.x[place] = x;
  lookups.troops.y[place] = y;
}

/** Is this in deep water? `sea` is null when there is none. */
const isInDeepWater = (s: State, sea: SeaChart | null, x: number, y: number) =>
  sea !== null && !surelyDry(sea, GROUND_SQUARE, x, y) && deep(s, x, y);

/** Puts whoever is in deep water already back ashore at once. */
function rescue(s: State, lookups: Lookups, place: number, troop: Troop) {
  if (!deep(s, troop.x, troop.y)) return;
  [troop.x, troop.y] = ashore(s, troop.x, troop.y);
  lookups.troops.x[place] = troop.x;
  lookups.troops.y[place] = troop.y;
  lookups.jumped = true;
  lookups.troops.reach = FAR_AWAY;
}

/** Sets FOOTING to a step along the shore instead of into the water. False when there is none. */
function slideAlongShore(s: State, troop: Troop) {
  for (const [kept, sideways] of SHORE_SLIDES) {
    const x = troop.x + STRIDE.x * kept - STRIDE.y * sideways;
    const y = troop.y + STRIDE.x * sideways + STRIDE.y * kept;
    if (x > EDGE && y > EDGE && x < s.w - EDGE && y < s.h - EDGE && !deep(s, x, y)) {
      FOOTING.x = x;
      FOOTING.y = y;
      return true;
    }
  }
  return false;
}

/** May a wall be near this place? Nearly always answered no, by an empty square. */
function mayMeetWall(walls: WallGrid, x: number, y: number) {
  const i = Math.floor(x / WALL_SQUARE);
  const j = Math.floor(y / WALL_SQUARE);
  const isOnMap = i >= 0 && j >= 0 && i < walls.cols && j < walls.rows;
  return !isOnMap || walls.cells[i * walls.rows + j].length > 0;
}

/** What a troop does at a rival wall: one with an order looks for a gap now and then, and whoever has no way round breaks it (`battle`). */
function stopAtWall(s: State, troop: Troop, wall: Wall) {
  if (troop.moving && troop.wait <= 0) {
    troop.wait = GAP_PAUSE;
    troop.wp = findGap(s, troop, wall, troop.tx, troop.ty);
  }
  if (!troop.wp) {
    troop.wall = wall.id;
    troop.stuck = 0;
    troop.run = 0;
  }
}
