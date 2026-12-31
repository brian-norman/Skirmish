// The lands built of parts: the continents, the archipelago and the broken coast.
import { rnd } from '../chance.ts';
import { lengthOf, TAU } from '../exact-math.ts';
import type { Field, Land, LandName, Point, State } from '../types.ts';
import { cutField, islandField, joinFields, landStrip, noiseField, pointTowards } from './fields.ts';

/** A round or long piece of land: `radius` round the line between two points, a circle when both are the same. */
interface LandPiece {
  from: Point;
  to: Point;
  radius: number;
}

/** How round the island is from which continents and the broken coast are cut: `square` of `islandField`. */
const ISLAND_SQUARENESS = 0.55;

/** The middle of the map. */
const middleOf = (s: State): Point => [s.w / 2, s.h / 2];

// ---- continents --------------------------------------------------------------

/** How far the ocean reaches in from the shore of the island that the continents are cut from, in map units. */
const OCEAN_REACH = 24;
/** How far out from the middle the castle of a continent is joined to it by land for certain. */
const HEARTLAND = 0.3;
/** How much further than the sound is wide a land bridge reaches on either side. */
const BRIDGE_OVERLAP = 80;

/** How many continents there are. A random draw for six players, and for eight or more, and none for others. */
function drawContinentCount(s: State, players: number): number {
  if (players < 4) return players;
  if (players < 6) return 2;
  if (players < 7) return rnd(s) < 0.5 ? 2 : 3;
  if (players < 8) return 3;
  return rnd(s) < 0.5 ? 2 : 4;
}

/** The water between two continents, from the middle of the map outwards in the direction (dx, dy), which is one unit long. */
interface Sound {
  dx: number;
  dy: number;
}

/**
 * The field of the continents: an island with a wild shore, cut by the sounds and joined again by the pieces of land. halfWidth: half the width of
 * a sound where it begins. widening: how fast it widens towards the ocean.
 */
function continentsField(
  s: State,
  roughness: Field,
  sounds: Sound[],
  land: LandPiece[],
  halfWidth: number,
  widening: number,
): Field {
  const [midX, midY] = middleOf(s);
  return (x, y) => {
    const rough = roughness(x, y);
    const dx = x - midX;
    const dy = y - midY;
    let field = islandField(s, x, y, ISLAND_SQUARENESS) - OCEAN_REACH + rough;
    for (const sound of sounds) {
      const along = dx * sound.dx + dy * sound.dy;
      const off = along > 0 ? Math.abs(dx * sound.dy - dy * sound.dx) - along * widening : lengthOf(dx, dy);
      field = cutField(field, off - halfWidth + rough);
    }
    for (const { from, to, radius } of land) {
      field = joinFields(field, landStrip(x, y, from, to, radius + rough * 0.3), 80);
    }
    return field;
  };
}

/**
 * Two to four of them, each with a castle at its heart, and a land bridge with a post on it between neighbours. Teams of the same size get one each.
 * They also meet in the middle, or there would be no place as far from everyone for the siege crate.
 */
function continents(s: State, ringTurn: number): Land {
  const players = s.players.length;
  const count = drawContinentCount(s, players);
  const firstSeat = (continent: number) => Math.ceil((continent * players) / count);
  const continentOf = (seat: number) => {
    let continent = 0;
    while (continent < count - 1 && seat >= firstSeat(continent + 1)) continent++;
    return continent;
  };
  const towards = pointTowards(s);
  const mid = middleOf(s);
  const broad = noiseField(s, 230);
  const fine = noiseField(s, 95);
  const halfWidth = 92 + rnd(s) * 26;
  const widening = Math.min(0.42, 1.5 / players);
  const land: LandPiece[] = [{ from: mid, to: mid, radius: 150 }];
  const sounds: Sound[] = [];
  const posts: Point[] = [];
  const castles: number[] = [];
  for (let continent = 0; continent < count; continent++) {
    // The sound before its first seat, and the land bridge across that
    const gap = (firstSeat(continent) + players - 1) % players;
    const soundAngle = ringTurn + ((gap + 0.5) * TAU) / players;
    const end = towards(soundAngle, 1);
    const post = towards(soundAngle, 0.53 + rnd(s) * 0.07);
    const dx = end[0] - mid[0];
    const dy = end[1] - mid[1];
    const length = lengthOf(dx, dy);
    const postFar = lengthOf(post[0] - mid[0], post[1] - mid[1]);
    const bridgeReach = (halfWidth + postFar * widening + BRIDGE_OVERLAP) / length;
    const sideX = -dy * bridgeReach;
    const sideY = dx * bridgeReach;
    sounds.push({ dx: dx / length, dy: dy / length });
    land.push({
      from: [post[0] - sideX, post[1] - sideY],
      to: [post[0] + sideX, post[1] + sideY],
      radius: 86,
    });
    posts[gap] = post;
    // Its castle, halfway between its first seat and its last
    const heart = ringTurn + (((firstSeat(continent) + firstSeat(continent + 1) - 1) / 2) * TAU) / players;
    castles.push(heart);
    land.push({ from: mid, to: towards(heart, HEARTLAND), radius: 80 });
  }
  const roughness: Field = (x, y) => 46 * broad(x, y) + 20 * fine(x, y);
  const field = continentsField(s, roughness, sounds, land, halfWidth, widening);
  return { group: continentOf, posts, castles, field };
}

// ---- isles -------------------------------------------------------------------

/** Pieces of land wider than this are islands, with a shore as rough as can be. The others are the strips between them, and smoother. */
const WIDEST_STRIP = 100;

/** Where the base of each seat is, by seat: the one nearest to where that seat looks from the middle. */
function basesBySeat(s: State, ringTurn: number): Point[] {
  const players = s.players.length;
  const towards = pointTowards(s);
  const bases = s.structs.map((base): Point => [base.x, base.y]);
  return Array.from({ length: players }, (_, seat) => {
    const [x, y] = towards(ringTurn + (seat * TAU) / players, 0.7);
    return bases.reduce((a, b) => (lengthOf(b[0] - x, b[1] - y) < lengthOf(a[0] - x, a[1] - y) ? b : a));
  });
}

/**
 * An island for everyone, a small one between each two neighbours with a post on it, and one in the middle with the castle, all joined by strips
 * of land.
 */
function isles(s: State, ringTurn: number): Land {
  const players = s.players.length;
  const towards = pointTowards(s);
  const mid = middleOf(s);
  const broad = noiseField(s, 150);
  const fine = noiseField(s, 70);
  const bases = basesBySeat(s, ringTurn);
  const land: LandPiece[] = [{ from: mid, to: mid, radius: 170 + players * 8 }];
  const posts: Point[] = [];
  for (let seat = 0; seat < players; seat++) {
    const base = bases[seat];
    const neighbour = bases[(seat + 1) % players];
    const post = towards(ringTurn + ((seat + 0.5) * TAU) / players, 0.62 + rnd(s) * 0.12);
    const inland: Point = [base[0] + (mid[0] - base[0]) * 0.18, base[1] + (mid[1] - base[1]) * 0.18];
    posts.push(post);
    land.push(
      { from: base, to: inland, radius: players < 6 ? 262 : 230 },
      { from: post, to: post, radius: 122 },
      { from: base, to: post, radius: 62 },
      { from: post, to: neighbour, radius: 62 },
      { from: base, to: mid, radius: 66 },
    );
  }
  const field: Field = (x, y) => {
    const rough = 20 * broad(x, y) + 8 * fine(x, y);
    let value = -1e9; // nothing but sea
    for (const { from, to, radius } of land) {
      const roughRadius = radius > WIDEST_STRIP ? radius + rough : radius + rough * 0.4;
      value = joinFields(value, landStrip(x, y, from, to, roughRadius), 50);
    }
    return value;
  };
  return { posts, field };
}

// ---- ragged ------------------------------------------------------------------

/** From this far inside the land on, being further inside makes no difference, so that chance can put a lake there. */
const DEEPEST_INLAND = 170;

/** Inlets and lakes wherever chance puts them, and a strip of land from every base to the middle. */
function ragged(s: State): Land {
  const mid = middleOf(s);
  const broad = noiseField(s, 330);
  const medium = noiseField(s, 150);
  const fine = noiseField(s, 75);
  const flooding = 40 + rnd(s) * 40;
  const field: Field = (x, y) => {
    const inland = Math.min(DEEPEST_INLAND, islandField(s, x, y, ISLAND_SQUARENESS));
    let value = inland * 0.9 - flooding + 150 * broad(x, y) + 75 * medium(x, y) + 22 * fine(x, y);
    for (const base of s.structs) {
      value = joinFields(value, landStrip(x, y, [base.x, base.y], mid, 92));
    }
    return value;
  };
  return { field };
}

/**
 * Makes each of them, for a map on which there are only the bases yet, the first seat at the angle `ringTurn` from the middle. Each gives the
 * field, and where the grey castles and posts go: see `Land`.
 */
export const LANDS: Record<LandName, (s: State, ringTurn: number) => Land> = { continents, isles, ragged };
