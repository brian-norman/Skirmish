// What a plan can see and do: only what a person could.
import type {
  Bomb,
  Drop,
  Piece,
  Player,
  PlayerId,
  State,
  Struct,
  StructKind,
  Troop,
  Wall,
} from '../../../src/sim/types.ts';
import type { GameModules } from '../versions.ts';

/** A place on the map, or anything that stands at one. */
export interface Spot {
  x: number;
  y: number;
}

/** How far around a building its defenders stand. */
const GUARDS_WITHIN = 170;
/** How near a base rivals are a threat to it. */
const THREAT_WITHIN = 190;
/** The usual radius of a ring of walls round an outpost, and how far off the middle of a piece may be and still belong to it. */
const RING_RADIUS = 58;
const RING_SLACK = 14;
/** How many pieces of wall a full circle of one radius takes is worked out with these two, close enough to a full turn. */
const FULL_TURN = 6.2832;
const NOWHERE = 1e9;

/** How far apart two things are. */
const distance = (a: Spot, b: Spot) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

/** The eyes and hands of one player. A plan calls it `k`. */
export class Kit {
  readonly Sim: GameModules['sim'];
  readonly rules: GameModules['sim']['RULES'];
  readonly s: State;
  readonly me: Player;
  /** How long the walk is from our base to a building, by its id. */
  readonly #walks = new Map<number, number>();

  constructor(Sim: GameModules['sim'], s: State, me: Player) {
    this.Sim = Sim;
    this.rules = Sim.RULES;
    this.s = s;
    this.me = me;
  }

  // ---- buildings -------------------------------------------------------------

  /** Is this player a rival? */
  foe(who: PlayerId) {
    return !this.Sim.ally(this.s, who, this.me.id);
  }
  /** Our buildings, all of them or those of one kind. */
  mine(kind?: StructKind) {
    return this.s.structs.filter((struct) => struct.o === this.me.id && (!kind || struct.k === kind));
  }
  /** The bases of rivals. */
  bases() {
    return this.s.structs.filter((struct) => struct.k === 'base' && struct.o >= 0 && this.foe(struct.o));
  }
  /** Buildings that nobody owns. */
  greys() {
    return this.s.structs.filter((struct) => struct.o < 0);
  }
  /** What rivals have besides their bases, and grey buildings unless told otherwise. */
  outposts(withGreys = true) {
    return this.s.structs.filter(
      (struct) => struct.k !== 'base' && (struct.o >= 0 ? this.foe(struct.o) : withGreys),
    );
  }
  /** Our building nearest to a place. */
  home(spot: Spot): Struct | undefined {
    return this.mine().sort((a, b) => distance(a, spot) - distance(b, spot))[0];
  }
  /** The base that is easiest to take: badly guarded, and near. */
  weakest(): Struct | undefined {
    const effort = (struct: Struct) => this.guards(struct) * 25 + this.far(struct);
    return this.bases().sort((a, b) => effort(a) - effort(b))[0];
  }

  // ---- distances -------------------------------------------------------------

  /** As the crow flies. */
  dist(a: Spot, b: Spot) {
    return distance(a, b);
  }
  /** From our nearest building, as the crow flies. */
  far(spot: Spot) {
    let nearest = NOWHERE;
    for (const struct of this.s.structs) {
      if (struct.o === this.me.id) nearest = Math.min(nearest, distance(struct, spot));
    }
    return nearest;
  }
  /** From our base, round the water. */
  walk(goal: Struct) {
    let cost = this.#walks.get(goal.id);
    if (cost === undefined) {
      const base = this.mine('base')[0] || goal;
      cost = this.Sim.quickest(this.s, base.x, base.y, goal.x, goal.y).cost;
      this.#walks.set(goal.id, cost);
    }
    return cost;
  }
  /** From the nearest base of a rival. */
  threat(spot: Spot) {
    return Math.min(NOWHERE, ...this.bases().map((base) => distance(base, spot)));
  }

  // ---- troops ----------------------------------------------------------------

  /** Rivals we see within a radius. */
  rivals(spot: Spot, radius: number) {
    return this.s.troops.filter(
      (troop) =>
        this.foe(troop.o) && distance(troop, spot) < radius && !this.Sim.hidden(this.s, troop, this.me.id),
    ).length;
  }
  /** Rivals who defend a building. */
  guards(struct: Spot) {
    return this.rivals(struct, GUARDS_WITHIN);
  }
  /** How many troops to take a building with. `nerve`: how many for each defender. */
  need(struct: Struct, nerve: number) {
    const underCastle = this.s.structs.some(
      (castle) =>
        castle.k === 'castle' &&
        castle.o >= 0 &&
        this.foe(castle.o) &&
        distance(castle, struct) < this.rules.castle.aura,
    );
    const againstGate = struct.k === 'base' && struct.o >= 0 && !this.sieging();
    return Math.ceil(this.guards(struct) * nerve * (underCastle ? 1.4 : 1)) + 4 + (againstGate ? 4 : 0);
  }
  /** Our side's troops who stand within a radius. */
  friends(spot: Spot, radius: number) {
    return this.s.troops.filter(
      (troop) => !this.foe(troop.o) && !troop.moving && distance(troop, spot) < radius,
    ).length;
  }
  /** We have siege power. */
  sieging() {
    return this.Sim.sieging(this.s, this.me.id);
  }
  /** Our houses are nearly full. */
  full() {
    return this.Sim.troopCount(this.s, this.me.id) >= this.Sim.housing(this.s, this.me.id) * 0.9;
  }
  /**
   * Troops with nothing to do, less a guard of `guard` for each base of ours, or more when rivals are near it. Whoever is capturing, opening a
   * crate or, unless `withHidden`, lying in the woods, is busy. `send` eats this list up.
   */
  hands(guard: number, withHidden = true): Troop[] {
    let free = this.s.troops.filter(
      (troop) =>
        troop.o === this.me.id &&
        !troop.moving &&
        (withHidden || troop.land !== this.Sim.WOOD) &&
        !this.#isBusy(troop),
    );
    for (const base of this.mine('base')) {
      const rivals = this.rivals(base, THREAT_WITHIN);
      const staying = new Set(
        free
          .toSorted((a, b) => distance(a, base) - distance(b, base))
          .slice(0, Math.max(guard, rivals ? rivals + 3 : 0)),
      );
      free = free.filter((troop) => !staying.has(troop));
    }
    return free;
  }
  /** Is it taking a building or opening a crate? */
  #isBusy(troop: Troop) {
    return (
      this.s.structs.some(
        (struct) =>
          struct.capBy === this.me.id && distance(struct, troop) < this.rules[struct.k].attackRadius,
      ) || this.s.drops.some((drop) => distance(drop, troop) < this.Sim.ringOf(drop))
    );
  }
  /** Are so many of us on the way to a place, or taking it already? */
  going(goal: Spot & { id?: number }, radius = 70, count = 1) {
    const coming = this.s.troops.filter(
      (troop) =>
        troop.o === this.me.id && troop.moving && distance({ x: troop.tx, y: troop.ty }, goal) < radius,
    ).length;
    return (
      coming >= count || this.s.structs.some((struct) => struct.id === goal.id && struct.capBy === this.me.id)
    );
  }
  /** The `count` nearest of these go there, and leave the list. `whole`: all of them or nobody. `least`: not worth it for fewer. */
  send(troops: Troop[], goal: Spot, count: number, whole = false, least = 1): void {
    if ((whole && troops.length < count) || troops.length < least) return;
    troops.sort((a, b) => distance(a, goal) - distance(b, goal));
    const squad = troops.splice(0, count).map((troop) => troop.id);
    if (squad.length) this.Sim.order(this.s, this.me.id, squad, goal.x, goal.y);
  }

  // ---- crates, wagons and airstrikes -------------------------------------------

  /** Every wagon on the map. */
  wagons() {
    return this.s.drops.filter((drop) => drop.k === 'wagon');
  }
  /** Where a wagon will be by the time we get there. */
  meet(wagon: Drop): Spot {
    let spot: Spot = wagon;
    if (wagon.capBy >= 0 && this.s.t >= wagon.at) {
      for (let i = 0; i < 3; i++) {
        spot = this.Sim.whither(wagon, this.far(spot) / this.rules.troop.speed);
      }
    }
    return { x: spot.x, y: spot.y };
  }
  /** The best place near a spot for an airstrike, or null if none is worth it. One of ours counts as two rivals fewer. */
  crowd(spot: Spot, radius: number): Spot | null {
    const blast = this.rules.strike.r;
    const seen = this.s.troops.filter(
      (troop) => distance(troop, spot) < radius + blast && !this.Sim.hidden(this.s, troop, this.me.id),
    );
    let best: Spot | null = null;
    let most = 3;
    for (const middle of seen) {
      if (!this.foe(middle.o) || distance(middle, spot) >= radius) continue;
      let hit = 0;
      for (const troop of seen) if (distance(troop, middle) < blast) hit += this.foe(troop.o) ? 1 : -2;
      if (hit > most) {
        most = hit;
        best = { x: middle.x, y: middle.y };
      }
    }
    return best;
  }
  /** Calls an airstrike. */
  drop(spot: Spot): Struct | Bomb | null {
    return this.Sim.place(this.s, this.me.id, 'strike', spot.x, spot.y);
  }

  // ---- building ----------------------------------------------------------------

  /** Builds as near to a place as it can, up to `reach` away. Says whether it could. */
  build(piece: Piece, spot: Spot, reach: number) {
    const TRIES = 12;
    for (let i = 0; i < TRIES && this.me.inv[piece] > 0; i++) {
      const angle = this.rnd() * 6.283;
      const away = (reach * i) / TRIES;
      const x = spot.x + this.Sim.cos(angle) * away;
      const y = spot.y + this.Sim.sin(angle) * away;
      if (this.Sim.place(this.s, this.me.id, piece, x, y)) return true;
    }
    return false;
  }
  /** How many pieces of a ring of walls stand round one of our buildings. */
  ringed(struct: Struct) {
    const isInRing = ({ x1, y1, x2, y2 }: Wall) =>
      Math.abs(distance({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, struct) - RING_RADIUS) < RING_SLACK;
    return this.s.walls.filter((wall) => wall.o === this.me.id && isInRing(wall)).length;
  }
  /** Builds a ring of walls. */
  ring(struct: Struct | undefined, radius: number) {
    if (!struct) return;
    const pieces = Math.ceil((FULL_TURN * radius) / this.rules.wall.length);
    const corner = (i: number) => {
      const angle = (i * 6.28318) / pieces;
      return [struct.x + this.Sim.cos(angle) * radius, struct.y + this.Sim.sin(angle) * radius];
    };
    for (let i = 0; i < pieces; i++) {
      const [x1, y1] = corner(i);
      const [x2, y2] = corner(i + 1);
      this.Sim.placeWall(this.s, this.me.id, { x1, y1, x2, y2 });
    }
  }
  /** Chance, from 0 to 1, from the war itself, so that it goes alike every time. */
  rnd() {
    return this.Sim.rnd(this.s);
  }
}
