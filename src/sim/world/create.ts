// A new war: chooses a country, seats the players round it and fills it in, all by chance.
// It is one long chain of random draws: one more or fewer at any stage below, or in another order, and every seed gives another map.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { quickest } from '../ground/ways.ts';
import { blockedAt } from '../placement.ts';
import { teamOf } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import { addStruct, addTroop, addWall } from '../things.ts';
import type {
  Circle,
  Climate,
  ClimateName,
  CreateOptions,
  Land,
  Point,
  Shape,
  ShapeName,
  State,
  Struct,
  TeamId,
} from '../types.ts';
import { blank } from './blank.ts';
import { CLIMATES, SHAPES } from './countries.ts';
import { pointTowards } from './fields.ts';
import { hillGrowth, lakeGrowth, placeForm, pondGrowth, woodGrowth } from './forms.ts';
import { growForEveryone, growInRegion } from './growth.ts';
import { LANDS } from './lands.ts';
import { mould } from './mould.ts';
import { lakeOutline, makeCoast } from './shores.ts';
import { makeBridges, makeMoat, makeRiver } from './waterways.ts';

/** The height of a map as a share of its width, for a shape that does not say. */
const USUAL_RATIO = 0.74;
/** The width of a map of the usual shape, without players and for each of them. */
const BASIC_WIDTH = 1250;
const WIDTH_PER_PLAYER = 160;
/** How far the middle of a base is at least from the edge of the map. */
const BASE_TO_EDGE = 205;
/** How many ways to turn the ring of bases are tried. */
const RING_TRIES = 6;
/** How far from the middle of the base its first troops stand. */
const TROOPS_ROUND_BASE = 58;

/** How often a grey building looks for a place, and how far it stays from the shore and from the middle of other buildings. */
const NEUTRAL_TRIES = 90;
const NEUTRAL_TO_SHORE = 62;
const BUILDINGS_APART = 165;
/** How far from where it was meant to be a grey building may stand, and a castle that is not in the middle of the map. */
const NEUTRAL_REACH = 260;
const CASTLE_REACH = 200;
/** How far a grey castle that is not in the middle is meant to be from the great lake, or from any shore of a land built of parts, and from the next. */
const CASTLE_TO_MERE = 64;
const CASTLE_TO_SHORE = 105;
const CASTLES_APART = 330;
/** How far out from the middle the grey barracks stand, as a share of the width and height of the map. */
const BARRACKS_FAR = 0.26;

/** The cost of a way, as `quickest` gives it, from which on there is none. */
const NO_WAY = 1e9;
/** What is added to the seed for the map that replaces one on which somebody is cut off. */
const OTHER_SEED = 7919;

/** How much bigger the room is that a lake was given than the lake itself, whose shore wobbles, and how much it does. */
const LAKE_ROOM = 1.12;
const LAKE_WOBBLE = 0.06;

/** What has been decided about a country, for the stages that fill it in. */
interface Plan {
  shape: Shape;
  /** What grows everywhere. On a mixed map that is a meadow, and `regions` has the rest. */
  climate: Climate;
  /** The angle from the middle of the map at which the first seat is. The others follow clockwise, at the same distances. */
  ringTurn: number;
  /** How a land built of parts is laid out. Null for any other. */
  land: Land | null;
}

/** One region of a mixed map: what it is like, and where its middle is, in seats round the ring. */
interface Region {
  climate: ClimateName;
  middle: number;
}

// ---- choosing a country ------------------------------------------------------

/** Draws a shape or a climate: one of the names in a table, each as often as its `odds` say, 1 if they are missing. One random draw. */
function drawByOdds<Name extends string>(s: State, table: Record<Name, { odds?: number }>): Name {
  const names = Object.keys(table) as Name[]; // the tables have no other keys
  const oddsOf = (name: Name) => table[name].odds || 1;
  let left = rnd(s) * names.reduce((sum, name) => sum + oddsOf(name), 0);
  for (const name of names) {
    left -= oddsOf(name);
    if (left < 0) return name;
  }
  return names[0];
}

/** How likely every region is to have a climate of its own, if nobody asks for one. Never for fewer than four players, but on the continents. */
function chanceOfMixed(shape: ShapeName, players: number): number {
  if (shape === 'continents') return 0.85;
  if (players > 4) return 0.75;
  return players > 3 ? 0.4 : 0;
}

/** Is a rule switched off without which this shape makes no sense? */
const isSwitchedOff = (shape: Shape) =>
  (!RULES.water.coast && (shape.coast || shape.land)) ||
  (!RULES.river.on && shape.heart === 'moat') ||
  (!RULES.water.lakes && shape.mere);

/**
 * Chooses the shape and the climate, or takes those that were asked for. Draws three random numbers either way, so that asking for a kind of
 * country leaves the rest to the same chance.
 */
function chooseCountry(
  s: State,
  askedShape: ShapeName | null,
  askedClimate: ClimateName | 'mixed' | null,
): [shape: ShapeName, climate: ClimateName | 'mixed'] {
  const players = s.players.length;
  const drawnShape = drawByOdds(s, SHAPES);
  const drawnClimate = drawByOdds(s, CLIMATES);
  const luck = rnd(s);
  let shape = askedShape || drawnShape;
  const isMixed = luck < chanceOfMixed(shape, players);
  const climate = askedClimate || (isMixed ? 'mixed' : drawnClimate);
  if (players < 3 && shape === 'headlands') shape = 'narrows'; // two bays either way
  if (isSwitchedOff(SHAPES[shape])) shape = 'plains';
  return [shape, climate];
}

/** Gives the map its size: more room for more players, and as much of it whatever its proportions are. */
function setSize(s: State, shape: Shape) {
  const ratio = shape.ratio || USUAL_RATIO;
  const usualWidth = BASIC_WIDTH + s.players.length * WIDTH_PER_PLAYER;
  const width = usualWidth * (shape.size || 1) * Math.sqrt(USUAL_RATIO / ratio);
  s.w = Math.round(width);
  s.h = Math.round(width * ratio);
}

// ---- bases -------------------------------------------------------------------

/** Puts everyone on their side. teams: a number for each player. */
function setTeams(s: State, teams: TeamId[]) {
  s.teams = true;
  for (const player of s.players) player.team = teams[player.id];
}

/** Where on the ring each player sits, by player: next to their teammates, and otherwise in order. */
function seatsByPlayer(s: State): number[] {
  const inSeatOrder = s.players
    .map((player) => player.id)
    .sort((a, b) => teamOf(s, a) - teamOf(s, b) || a - b);
  const seats: number[] = [];
  inSeatOrder.forEach((id, seat) => {
    seats[id] = seat;
  });
  return seats;
}

/** Where the base of a seat goes when the ring of bases is turned like this. */
function placeOfSeat(s: State, ringTurn: number, seat: number): Point {
  const angle = ringTurn + (seat * TAU) / s.players.length;
  return [s.w / 2 + cos(angle) * (s.w / 2 - BASE_TO_EDGE), s.h / 2 + sin(angle) * (s.h / 2 - BASE_TO_EDGE)];
}

/** How far apart two places are. */
const distanceBetween = (a: Point, b: Point) => lengthOf(a[0] - b[0], a[1] - b[1]);

/**
 * How even a ring of bases is: how much rivals bear down on the seat with the most peace, as a share of how much they do on the one with the
 * least. In a duel both have the same, so there it is how far apart they are.
 */
function evennessOf(s: State, seats: Point[]): number {
  if (seats.length < 3) return distanceBetween(seats[0], seats[1]) / s.w;
  const pressures = seats.map((seat) =>
    seats.reduce((sum, other) => {
      if (other === seat) return sum;
      return sum + 1 / (distanceBetween(seat, other) * distanceBetween(seat, other));
    }, 0),
  );
  return Math.min(...pressures) / Math.max(...pressures);
}

/** Puts the bases on the ring. Their ids are in the order of the players. */
function addBases(s: State, ringTurn: number) {
  seatsByPlayer(s).forEach((seat, player) => {
    addStruct(s, 'base', player, ...placeOfSeat(s, ringTurn, seat));
  });
}

/**
 * Turns the ring of bases so that nobody is hemmed in more than anyone else. The best of a few is even enough, and still varied. Returns the angle
 * of the first seat. One random draw for each try.
 */
function drawRingTurn(s: State): number {
  let bestTurn = 0;
  let bestEvenness = -1;
  for (let tries = 0; tries < RING_TRIES; tries++) {
    const ringTurn = rnd(s) * TAU;
    const seats = s.players.map((_, seat) => placeOfSeat(s, ringTurn, seat));
    const evenness = evennessOf(s, seats);
    if (evenness > bestEvenness) {
      bestEvenness = evenness;
      bestTurn = ringTurn;
    }
  }
  return bestTurn;
}

/** Puts up the gate round a base, and its first troops within. */
function furnishBase(s: State, base: Struct) {
  const { x, y, o: owner } = base;
  const { segments, radius } = RULES.gate;
  for (let i = 0; i < segments; i++) {
    const from = (i * TAU) / segments;
    const to = ((i + 1) * TAU) / segments;
    addWall(
      s,
      owner,
      x + cos(from) * radius,
      y + sin(from) * radius,
      x + cos(to) * radius,
      y + sin(to) * radius,
    );
  }
  for (let i = 0; i < RULES.startTroops; i++) {
    const angle = (i * TAU) / RULES.startTroops;
    addTroop(s, owner, x + cos(angle) * TROOPS_ROUND_BASE, y + sin(angle) * TROOPS_ROUND_BASE);
  }
}

// ---- water -------------------------------------------------------------------

/** Gives the country its shores: a land built of parts, a coast, or a great lake in the middle. Returns how a land built of parts is laid out. */
function makeShores(s: State, shape: Shape, ringTurn: number): Land | null {
  let land: Land | null = null;
  if (shape.land) {
    land = LANDS[shape.land](s, ringTurn);
    mould(s, land.field);
  } else if (shape.coast) {
    makeCoast(s, ringTurn, shape);
  }
  if (shape.mere) {
    const size = 0.8 + rnd(s) * 0.25;
    s.lakes.push(lakeOutline(s, s.w / 2, s.h / 2, Math.min(s.w * 0.17, s.h * 0.24) * size, 0.05));
  }
  return land;
}

/** Lets a river flow, if the country has one. */
function makeWaterway(s: State, { shape, climate, ringTurn }: Plan) {
  if (shape.heart === 'moat') {
    makeMoat(s);
    return;
  }
  if (!RULES.river.on) return;
  const wantsRiver = rnd(s) < climate.river; // drawn also for a country that can have none
  if (wantsRiver && !shape.land && !shape.dry) makeRiver(s, ringTurn);
}

/** Fills the room that lakes have been given with water. */
function flood(s: State, rooms: Circle[]) {
  for (const [x, y, radius] of rooms) s.lakes.push(lakeOutline(s, x, y, radius / LAKE_ROOM, LAKE_WOBBLE));
}

// ---- grey buildings ----------------------------------------------------------

/**
 * Puts up a grey building as near to a place as it can stand, within `reach`, and well apart from the others. None if there is no room. One random
 * draw for each try.
 */
function addNeutralNear(s: State, kind: 'barracks' | 'castle', [x, y]: Point, reach: number) {
  for (let tries = 0; tries < NEUTRAL_TRIES; tries++) {
    const angle = rnd(s) * TAU;
    const far = (reach * tries) / NEUTRAL_TRIES;
    const placeX = x + cos(angle) * far;
    const placeY = y + sin(angle) * far;
    if (
      !blockedAt(s, NOBODY, kind, placeX, placeY) &&
      (!shoresOf(s).length || shoreDist(s, placeX, placeY) > NEUTRAL_TO_SHORE) &&
      s.structs.every((building) => lengthOf(building.x - placeX, building.y - placeY) > BUILDINGS_APART)
    ) {
      addStruct(s, kind, NOBODY, placeX, placeY);
      return;
    }
  }
}

/** The place at `angle` from the middle of the map, `far` of the whole width and height away: 0.5 is at the edge. */
const placeOnMap = (s: State, angle: number, far: number): Point => [
  s.w / 2 + cos(angle) * s.w * far,
  s.h / 2 + sin(angle) * s.h * far,
];

/** Is this in deep water, or less than `room` from it? */
const isNearDeepWater = (s: State, [x, y]: Point, room: number) => deep(s, x, y) || shoreDist(s, x, y) < room;

/** The angle halfway between the base of this seat and the next. */
const angleOfGap = (s: State, ringTurn: number, seat: number) =>
  ringTurn + ((seat + 0.5) * TAU) / s.players.length;

/** Grey castles by a great lake: one on either shore, each halfway between two bases, or the only one would be somebody's gift. */
function addCastlesByMere(s: State, ringTurn: number) {
  for (const seat of [0, Math.floor(s.players.length / 2)]) {
    const angle = angleOfGap(s, ringTurn, seat);
    let far = 0;
    while (far < 0.4 && isNearDeepWater(s, placeOnMap(s, angle, far), CASTLE_TO_MERE)) far += 0.01;
    addNeutralNear(s, 'castle', placeOnMap(s, angle, far), CASTLE_REACH);
  }
}

/** Grey castles in these directions from the middle: inland from there, as far as a castle needs, and well apart. */
function addCastlesTowards(s: State, angles: number[]) {
  const towards = pointTowards(s);
  const isNearCastle = (place: Point) =>
    s.structs.some(({ k, x, y }) => k === 'castle' && distanceBetween([x, y], place) < CASTLES_APART);
  for (const angle of angles) {
    let far = 0.3;
    let place: Point;
    do {
      far += 0.01;
      place = towards(angle, far);
    } while (far < 0.7 && (isNearDeepWater(s, place, CASTLE_TO_SHORE) || isNearCastle(place)));
    addNeutralNear(s, 'castle', place, CASTLE_REACH);
  }
}

/** Puts up the grey buildings: castles in the middle, or where the land says, and barracks between each two bases. */
function addNeutrals(s: State, { shape, ringTurn, land }: Plan) {
  if (shape.mere) addCastlesByMere(s, ringTurn);
  else if (land?.castles) addCastlesTowards(s, land.castles);
  else addNeutralNear(s, 'castle', [s.w / 2, s.h / 2], NEUTRAL_REACH);
  for (let seat = 0; seat < s.players.length; seat++) {
    const place = land?.posts?.[seat] || placeOnMap(s, angleOfGap(s, ringTurn, seat), BARRACKS_FAR);
    addNeutralNear(s, 'barracks', place, NEUTRAL_REACH);
  }
}

// ---- landmarks ---------------------------------------------------------------

/** Raises one great mountain in the middle, with three shoulders. Four random draws. */
function raisePeak(s: State) {
  const midX = s.w / 2;
  const midY = s.h / 2;
  const radius = 150 + s.players.length * 7;
  const turn = rnd(s) * TAU;
  s.hills.push([Math.round(midX), Math.round(midY), radius]);
  for (let i = 0; i < 3; i++) {
    const shoulder: Circle = [radius * 0.78, 0, radius * (0.5 + rnd(s) * 0.12)];
    const angle = turn + (i * TAU) / 3;
    s.hills.push(...placeForm([shoulder], midX, midY, cos(angle), sin(angle)));
  }
}

/** Grows an old forest round the middle, in two rings, with a clearing for the castle. */
function growWildwood(s: State) {
  const rings = [
    { far: 122, radius: 76, count: 7 },
    { far: 222, radius: 66, count: 8 + s.players.length },
  ];
  for (const { far, radius, count } of rings) {
    const turn = rnd(s) * TAU;
    for (let i = 0; i < count; i++) {
      const angle = turn + ((i + (rnd(s) - 0.5) * 0.4) * TAU) / count;
      s.woods.push([
        Math.round(s.w / 2 + cos(angle) * far),
        Math.round(s.h / 2 + sin(angle) * far),
        Math.round(radius * (0.85 + rnd(s) * 0.25)),
      ]);
    }
  }
}

// ---- what grows --------------------------------------------------------------

/** All climates but the meadow, which every mixed map begins with, in an order left to chance. */
function shuffledClimates(s: State): ClimateName[] {
  const climates = (Object.keys(CLIMATES) as ClimateName[]).slice(1); // the table has no other keys
  for (let i = climates.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(s) * (i + 1));
    [climates[i], climates[j]] = [climates[j], climates[i]];
  }
  return climates;
}

/** How many kinds of region take turns round the map. A random draw when the number of players is odd and three does not divide it. */
function drawKindsInTurn(s: State, players: number): number {
  if (players % 3 === 0) return 3;
  return players % 2 && rnd(s) < 0.5 ? 3 : 2;
}

/** The regions of a mixed map: one between each two bases, of two to four kinds in turn. On the continents, one to each. */
function drawRegions(s: State, group: Land['group']): Region[] {
  const players = s.players.length;
  const climates = shuffledClimates(s);
  const kindsInTurn = drawKindsInTurn(s, players);
  if (group) return s.players.map((_, seat) => ({ climate: climates[group(seat)], middle: seat }));
  const regions = s.players.map((_, seat) => ({
    climate: climates[seat % kindsInTurn],
    middle: seat + 0.5,
  }));
  // The first and the last are neighbours too, and must not be alike
  if (players % kindsInTurn === 1) regions[players - 1].climate = climates[2];
  return regions;
}

/** Does something for every region of one climate, `times` times for each before the next. */
function forRegions(regions: Region[], climate: ClimateName, times: number, grow: (middle: number) => void) {
  for (const region of regions) {
    if (region.climate !== climate) continue;
    for (let i = 0; i < times; i++) grow(region.middle);
  }
}

/** Fills in as many lakes for each seat as the climate says, but one fewer of many small ones on a crowded map. */
function addLakesForEveryone(s: State, { climate, ringTurn }: Plan) {
  const fewer = climate.ponds && s.players.length > 5 ? 1 : 0;
  for (let left = climate.lakes - fewer; left > 0; left--) {
    flood(s, growForEveryone(s, ringTurn, 'lake', climate.ponds ? pondGrowth : lakeGrowth(s, 150)));
  }
}

/** Fills in the lakes of the regions. */
function addLakesInRegions(s: State, { ringTurn }: Plan, regions: Region[]) {
  forRegions(regions, 'lakes', 1, (middle) =>
    flood(s, growInRegion(s, ringTurn, middle, 'lake', lakeGrowth(s, 230))),
  );
  forRegions(regions, 'fens', 4, (middle) => flood(s, growInRegion(s, ringTurn, middle, 'lake', pondGrowth)));
}

/** Raises the hills: those of the regions, and then as many for each seat as the climate says, but one fewer of more than usual on a crowded map. */
function addHills(s: State, { climate, ringTurn }: Plan, regions: Region[]) {
  forRegions(regions, 'highland', 3, (middle) =>
    s.hills.push(...growInRegion(s, ringTurn, middle, 'hill', hillGrowth(84))),
  );
  forRegions(regions, 'ranges', 2, (middle) =>
    s.hills.push(...growInRegion(s, ringTurn, middle, 'hill', hillGrowth(72, 'range'))),
  );
  const fewer = s.players.length > 5 && climate.hills > 0 ? 1 : 0;
  for (let left = 1 + climate.hills - fewer; left > 0; left--) {
    const growth = hillGrowth(climate.hills ? 82 : 74, climate.form);
    s.hills.push(...growForEveryone(s, ringTurn, 'hill', growth));
  }
}

/** How many forests each seat gets where the climate asks for no more or fewer. */
function usualWoods(players: number): number {
  if (players < 3) return 3;
  return players < 6 ? 2 : 1;
}

/** Grows the forests: those of the regions, and then as many for each seat as the climate says, but at least one. */
function addWoods(s: State, { climate, ringTurn }: Plan, regions: Region[]) {
  forRegions(regions, 'forest', 4, (middle) =>
    s.woods.push(...growInRegion(s, ringTurn, middle, 'wood', woodGrowth(true))),
  );
  forRegions(regions, 'fens', 2, (middle) =>
    s.woods.push(...growInRegion(s, ringTurn, middle, 'wood', woodGrowth(false, 'grove'))),
  );
  for (let left = Math.max(1, usualWoods(s.players.length) + climate.woods); left > 0; left--) {
    s.woods.push(...growForEveryone(s, ringTurn, 'wood', woodGrowth(climate.big)));
  }
}

// ---- all of it ---------------------------------------------------------------

/** Is there a building to which nobody can walk from the first base? */
function isAnyoneCutOff(s: State): boolean {
  const [firstBase] = s.structs.filter((building) => building.k === 'base');
  return s.structs.some(({ x, y }) => quickest(s, firstBase.x, firstBase.y, x, y).cost >= NO_WAY);
}

/** Fills in a country round its bases. The order counts: whatever comes later has to find room between what is there. */
function fillIn(s: State, plan: Plan, isMixed: boolean) {
  const { heart } = plan.shape;
  makeWaterway(s, plan);
  if (RULES.neutrals) addNeutrals(s, plan);
  if (heart === 'peak' && RULES.hill.on) raisePeak(s);
  if (heart === 'wildwood' && RULES.wood.on) growWildwood(s);
  if (RULES.water.lakes) addLakesForEveryone(s, plan);
  const regions = isMixed ? drawRegions(s, plan.land?.group) : [];
  if (RULES.water.lakes) addLakesInRegions(s, plan, regions);
  if (RULES.bridge.on && s.river.length) makeBridges(s, heart === 'moat' ? plan.ringTurn : null);
  if (RULES.hill.on) addHills(s, plan, regions);
  if (RULES.wood.on) addWoods(s, plan, regions);
}

/** Makes a new war. teams: a number for each player, or null for everyone against everyone. Teammates get bases next to each other. */
export function create({
  players = 4,
  seed = 1,
  colors = null,
  human = true,
  shape: askedShape = null,
  climate: askedClimate = null,
  teams = null,
}: CreateOptions = {}): State {
  const s = blank({ players, w: 0, h: 0, seed, colors, human });
  if (teams) setTeams(s, teams);
  const [shapeName, climateName] = chooseCountry(s, askedShape, askedClimate);
  const shape = SHAPES[shapeName];
  setSize(s, shape);
  const ringTurn = drawRingTurn(s);
  addBases(s, ringTurn);
  const land = makeShores(s, shape, ringTurn);
  for (const base of s.structs) furnishBase(s, base); // there are no other buildings yet
  const isMixed = climateName === 'mixed';
  fillIn(s, { shape, climate: CLIMATES[isMixed ? 'meadow' : climateName], ringTurn, land }, isMixed);
  s.place = [shapeName, climateName];
  if (shapeName !== 'plains' && isAnyoneCutOff(s)) {
    // Never seen, never allowed
    const otherSeed = seed + OTHER_SEED;
    return create({ players, seed: otherSeed, colors, human, teams, shape: 'plains', climate: 'meadow' });
  }
  return s;
}
