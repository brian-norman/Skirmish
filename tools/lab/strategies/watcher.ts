// What somebody really did. Seen from outside, so it also shows whether a script does what its words say, and which two plans are really one.
import type { GameEvent, Player, State, Struct, Troop } from '../../../src/sim/types.ts';
import { DAY, STEP, type Deeds, type Trait } from '../metrics/records.ts';
import type { GameModules } from '../versions.ts';

/** What each trait counts, in words. */
export const TRAITS: Record<Trait, string> = {
  first: 'min to 1st attack',
  abroad: '% away from home',
  barracks: 'barracks/day',
  castles: 'castles/day',
  walls: 'walls/day',
  strikes: 'strikes/day',
  crates: 'crates and wagons/day',
  wagons: 'wagons brought home/day',
  robbed: 'wagons robbed/day',
  greys: 'greys in 2 days',
  outposts: 'outposts/day',
  bases: 'bases taken',
  crowned: "rewards per day of a rival's crown",
  woods: '% in woods',
  sieges: 'siege crates per endgame',
  fronts: 'attacks at once',
};
/** All traits, in the order in which they are shown. */
export const TRAIT_NAMES = Object.keys(TRAITS) as Trait[];

/** Further than this from every building of theirs, a troop is away from home. */
const HOME_WITHIN = 220;
/** So many troops so near a rival's base are an attack on it. */
const ATTACK_WITHIN = 200;
const ATTACKERS = 6;
/** So many troops on their way to a building are a front. */
const FRONT_WITHIN = 60;
const FRONT_TROOPS = 3;
/** What counts as having attacked for whoever never did: this many minutes, or the whole war if it was longer. */
const NEVER_ATTACKED = 6;
/** With fewer looks at a rival's crown than this, nobody had a chance to hit whoever wore it. */
const FEWEST_CROWNED_LOOKS = 3;

/** What is counted of a player as the war goes on. */
interface Count extends Record<Exclude<Trait, 'first'>, number> {
  /** Minutes to the first attack, null before it. */
  first: number | null;
  /** How often we looked at them while they were in the war, and how often of those a rival wore the crown. */
  looks: number;
  rivalKing: number;
}
/** The counts of a player at the start. */
const nothingYet = (): Count => ({
  first: null,
  abroad: 0,
  woods: 0,
  looks: 0,
  barracks: 0,
  castles: 0,
  walls: 0,
  strikes: 0,
  crates: 0,
  wagons: 0,
  robbed: 0,
  greys: 0,
  outposts: 0,
  bases: 0,
  crowned: 0,
  sieges: 0,
  rivalKing: 0,
  fronts: 0,
});

/** How far apart two things are. */
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
/** To three decimals, to keep records short. */
const rounded = (value: number) => Math.round(value * 1000) / 1000;

/** Watches everyone in a war. Tell it of every event, and have it look every `STEP` seconds. */
export class Watcher {
  readonly #Sim: GameModules['sim'];
  readonly #s: State;
  readonly #counts: Count[];
  /** Walls from this id on are new since the last look. */
  #nextWall: number;

  constructor(Sim: GameModules['sim'], s: State) {
    this.#Sim = Sim;
    this.#s = s;
    this.#counts = s.players.map(nothingYet);
    this.#nextWall = s.next;
  }

  /** Something has happened. To be called before the list of events is emptied. */
  event(event: GameEvent) {
    const s = this.#s;
    if (event.k === 'aim') this.#counts[event.o].strikes++;
    else if (event.k === 'open') {
      const count = this.#counts[event.o];
      count[event.kind === 'siege' ? 'sieges' : 'crates']++;
      if (event.kind === 'wagon') count.wagons++;
    } else if (event.k === 'haul') {
      if (event.was >= 0 && !this.#Sim.ally(s, event.was, event.o)) this.#counts[event.o].robbed++;
    } else if (event.k === 'build') {
      const built = s.structs.find((struct) => struct.x === event.x && struct.y === event.y);
      if (built) this.#counts[event.o][built.k === 'castle' ? 'castles' : 'barracks']++;
    } else if (event.k === 'take') this.#take(event);
  }

  /** A building has changed hands. */
  #take(event: Extract<GameEvent, { k: 'take' }>) {
    const count = this.#counts[event.o];
    if (event.b === 'base') count.bases++;
    else if (event.was >= 0) count.outposts++;
    else if (this.#s.t < 2 * DAY) count.greys++;
    if (event.prize) count.crowned++;
  }

  /** Takes a look at everyone. To be called every `STEP` seconds. */
  look() {
    const s = this.#s;
    for (const wall of s.walls) {
      if (wall.id >= this.#nextWall && this.#counts[wall.o]) this.#counts[wall.o].walls++;
    }
    this.#nextWall = s.next;
    for (const player of s.players) if (player.alive) this.#lookAt(player);
  }

  #lookAt({ id }: Player) {
    const s = this.#s;
    const count = this.#counts[id];
    const isRival = (owner: number) => owner >= 0 && !this.#Sim.ally(s, owner, id);
    count.looks++;
    if (isRival(s.crown)) count.rivalKing++;

    const troops = s.troops.filter((troop) => troop.o === id);
    if (!troops.length) return;
    const buildings = s.structs.filter((struct) => struct.o === id);
    const rivalBuildings = s.structs.filter((struct) => isRival(struct.o));
    const shareOf = (test: (troop: Troop) => boolean) => troops.filter(test).length / troops.length;
    const isGoingTo = (struct: Struct) => (troop: Troop) =>
      troop.moving &&
      Math.abs(troop.tx - struct.x) < FRONT_WITHIN &&
      Math.abs(troop.ty - struct.y) < FRONT_WITHIN;

    count.woods += shareOf((troop) => troop.land === this.#Sim.WOOD);
    count.fronts += rivalBuildings.filter(
      (struct) => troops.filter(isGoingTo(struct)).length >= FRONT_TROOPS,
    ).length;
    count.abroad += shareOf((troop) => buildings.every((struct) => distance(struct, troop) > HOME_WITHIN));
    const isAttacked = (base: Struct) =>
      troops.filter((troop) => distance(troop, base) < ATTACK_WITHIN).length >= ATTACKERS;
    if (count.first === null && rivalBuildings.some((struct) => struct.k === 'base' && isAttacked(struct))) {
      count.first = s.t / 60;
    }
  }

  /** What everyone did, in the order of their seats. To be called when the war is over. */
  deeds(): Deeds[] {
    const { t, final } = this.#s;
    return this.#counts.map((count): Deeds => {
      const days = Math.max(1, (count.looks * STEP) / DAY);
      const aDay = (total: number) => rounded(total / days);
      const onAverage = (total: number) => rounded(total / Math.max(1, count.looks));
      return {
        first: rounded(count.first ?? Math.max(NEVER_ATTACKED, t / 60)),
        abroad: onAverage(100 * count.abroad),
        barracks: aDay(count.barracks),
        castles: aDay(count.castles),
        walls: aDay(count.walls),
        strikes: aDay(count.strikes),
        crates: aDay(count.crates),
        wagons: aDay(count.wagons),
        robbed: aDay(count.robbed),
        greys: count.greys,
        outposts: aDay(count.outposts),
        bases: count.bases,
        crowned:
          count.rivalKing < FEWEST_CROWNED_LOOKS
            ? null
            : rounded((count.crowned * (DAY / STEP)) / count.rivalKing),
        woods: onAverage(100 * count.woods),
        sieges: final === null ? null : count.sieges,
        fronts: onAverage(count.fronts),
      };
    });
  }
}
