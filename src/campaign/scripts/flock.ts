// How the Magpie moves: in small bands, each after one crate or one building.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type {
  Drop,
  MissionWar,
  PlayerId,
  Point,
  ScriptJob,
  Struct,
  Troop,
  TroopId,
} from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { notesOf } from '../notes.ts';
import { FOE } from '../seats.ts';
import { speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { FlockOptions } from '../types.ts';

/** Steps between two looks round, with a `push` of 1. Half as much push again, and they look more than twice as often. */
const STEPS_BETWEEN_LOOKS = 45;
/** Rivals this near to a place are watching it. */
const WATCHING = 150;
/** Rivals who have been sent this near to a place are coming to it. */
const BOUND_FOR = 70;
/** How far right of and below the middle of the nest a band comes home to. */
const BESIDE_NEST = 50;

/** A band is scared by more than this many rivals to each of its own, and one on top. */
const NERVE = 1.25;
/** Members this near to the middle of a band count when it is met on the way. */
const TOGETHER = 150;
/** A band stays at a building it has taken until no rival is this near, */
const QUIET_WITHIN = 400;
/** and for this many seconds at least since it set out. */
const SHORTEST_VISIT = 40;
/** A band has reached the trees when its middle is this near. */
const IN_THE_TREES = 60;

/** Troops this near to a crate of their own hoard are guarding it. */
const GUARDING = 100;
/** Friends who have been sent this near to a crate are fetching it. */
const FETCHING = 60;
/** Buildings this near to a base are too well watched. */
const SHELTERED_BY_BASE = 230;
/** Trees to wait in have at least this radius, */
const SMALLEST_WOOD = 40;
/** and are this near to the building. */
const FURTHEST_WOOD = 260;

/** The fewest who go for a crate, and for a building. */
const FEWEST_FOR_CRATE = 5;
const FEWEST_FOR_BUILDING = 6;
/** How many times the rivals they expect at a crate they want to be. For a building, `edge` says it. */
const EDGE_AT_CRATE = 1.4;

type Place = Pick<Troop, 'x' | 'y'>;
/** What the flock knows when it looks round. */
interface View {
  s: MissionWar;
  owner: PlayerId;
  /** Its base. */
  nest: Struct;
  /** All its troops. */
  troops: Map<TroopId, Troop>;
  /** The rivals it can see. */
  rivals: Troop[];
}
/** What it has to send out. */
interface Muster extends View {
  /** The bands that are out. New ones are added. */
  jobs: ScriptJob[];
  /** Whoever is free to go. Those who are sent off are taken out. */
  idle: Troop[];
  biggestBand: number;
}

/**
 * The Magpie works in small bands. Each has one job: a crate, or a building nobody is watching. They only come when they would outnumber
 * whoever they can see there, wait in the trees first if there are any, and scatter once outnumbered. Troops hidden in a forest fool them.
 * Bands grow by the day, but it is never an army.
 */
export function flock(
  s: MissionWar,
  push: number,
  {
    o: owner = FOE,
    from = 0,
    most = 1,
    keep = 6,
    bold = false,
    cap = 11 + s.day * 4,
    edge = 1.5,
  }: FlockOptions = {},
) {
  const nest = baseOf(s, owner);
  const notes = notesOf(s, owner);
  if (!nest || s.n % Math.round(STEPS_BETWEEN_LOOKS / push / push)) return;
  const view: View = {
    s,
    owner,
    nest,
    troops: new Map(s.troops.filter((troop) => troop.o === owner).map((troop) => [troop.id, troop])),
    rivals: s.troops.filter((troop) => !ally(s, troop.o, owner) && !Sim.hidden(s, troop, owner)),
  };
  notes.jobs ||= [];
  const jobs = notes.jobs.filter((job) => followUp(view, job));
  notes.jobs = jobs;
  const muster: Muster = {
    ...view,
    jobs,
    idle: idleTroops(view, jobs, Math.round(keep * push)),
    biggestBand: Math.round(cap * push),
  };
  // On easy they only set out for a crate once it has landed
  goForCrates(muster, push >= 1);
  if (s.t >= from * DAY) goForBuildings(muster, most, bold, edge);
}

// ---- looking round -----------------------------------------------------------

const distance = (a: Place, b: Place) => lengthOf(a.x - b.x, a.y - b.y);

/** How many rivals the flock can see near a place. */
const rivalsNear = ({ rivals }: View, place: Place, radius = WATCHING) =>
  rivals.filter((troop) => distance(troop, place) < radius).length;

/** How many rivals it can see near a place or on their way there. */
const rivalsExpected = ({ rivals }: View, { x, y }: Place) =>
  rivals.filter(
    (troop) =>
      lengthOf(troop.x - x, troop.y - y) < WATCHING || lengthOf(troop.tx - x, troop.ty - y) < BOUND_FOR,
  ).length;

/** Whoever has nothing to do, the nearest to the nest first, without the first `keep` of them, who stay at home. */
function idleTroops({ s, owner, nest, troops }: View, jobs: ScriptJob[], keep: number): Troop[] {
  const busy = new Set(jobs.flatMap((job) => job.ids));
  const isGuarding = (troop: Troop) =>
    s.drops.some((drop) => drop.own === owner && distance(troop, drop) < GUARDING);
  return [...troops.values()]
    .filter((troop) => !troop.moving && !busy.has(troop.id) && !isGuarding(troop))
    .sort((a, b) => distance(a, nest) - distance(b, nest) || a.id - b.id)
    .slice(keep);
}

// ---- the bands that are out --------------------------------------------------

/** Looks after one band, and says whether it goes on. It flies home once its job is done, or when it is scared. */
function followUp(view: View, job: ScriptJob): boolean {
  const { s, owner, nest, troops } = view;
  job.ids = job.ids.filter((id) => troops.has(id));
  if (!job.ids.length) return false;
  const band = job.ids.flatMap((id) => troops.get(id) ?? []);
  const middle = middleOf(band);
  const scared = isScared(view, job, band, middle);
  if (scared || isDone(view, job)) {
    Sim.order(s, owner, job.ids, nest.x + BESIDE_NEST, nest.y + BESIDE_NEST);
    if (scared && s.players[owner].mind === 'magpie') {
      speakOnce(s, 'fled', 'magpie', 'I was just leaving.');
    }
    return false;
  }
  if (job.via && lengthOf(middle.x - job.via[0], middle.y - job.via[1]) < IN_THE_TREES) {
    job.via = null;
    Sim.order(s, owner, job.ids, job.x, job.y);
  }
  return true;
}

/** The middle of a band. */
const middleOf = (band: Troop[]): Place => ({
  x: band.reduce((sum, troop) => sum + troop.x, 0) / band.length,
  y: band.reduce((sum, troop) => sum + troop.y, 0) / band.length,
});

/** Whether there is nothing left to do: the crate is gone, or the building is theirs and all has been quiet for a while. */
function isDone(view: View, job: ScriptJob): boolean {
  const { s, owner } = view;
  if (job.k === 'crate') return !s.drops.some((drop) => drop.id === job.id);
  return (
    !s.structs.some((struct) => struct.id === job.id && !ally(s, struct.o, owner)) &&
    !rivalsNear(view, job, QUIET_WITHIN) &&
    s.t > job.at + SHORTEST_VISIT
  );
}

/** Whether a band is outnumbered, where it is or where it is going. */
function isScared(view: View, job: ScriptJob, band: Troop[], middle: Place): boolean {
  const together = band.filter((troop) => distance(troop, middle) < TOGETHER).length;
  return rivalsNear(view, middle) > together * NERVE + 1 || rivalsNear(view, job) > band.length * NERVE + 1;
}

// ---- sending out new ones ----------------------------------------------------

/** Sends a band after every crate that nobody has in their hoard and no friend is fetching. `early`: also after those still in the air. */
function goForCrates(muster: Muster, early: boolean) {
  const { s, owner, jobs } = muster;
  const friendIsFetching = (drop: Drop) =>
    s.troops.some(
      (troop) =>
        troop.o !== owner &&
        ally(s, troop.o, owner) &&
        lengthOf(troop.tx - drop.x, troop.ty - drop.y) < FETCHING,
    );
  for (const drop of s.drops) {
    if ((drop.own ?? Sim.NOBODY) >= 0) continue;
    if (!early && s.t < drop.at) continue;
    if (jobs.some((job) => job.id === drop.id) || friendIsFetching(drop)) continue;
    const wanted = Math.ceil(rivalsExpected(muster, drop) * EDGE_AT_CRATE) + 1;
    sendBand(muster, 'crate', drop, Math.max(FEWEST_FOR_CRATE, wanted));
  }
}

/** Sends bands after the buildings with the fewest rivals about, as long as fewer than `most` bands are after one. */
function goForBuildings(muster: Muster, most: number, bold: boolean, edge: number) {
  const { nest, jobs } = muster;
  const targets = buildingsToTake(muster, bold)
    .map((struct) => ({ struct, rivals: rivalsExpected(muster, struct) }))
    .sort((a, b) => a.rivals - b.rivals || distance(a.struct, nest) - distance(b.struct, nest));
  for (const { struct, rivals } of targets) {
    if (jobs.filter((job) => job.k === 'post').length >= most) return;
    const size = Math.max(FEWEST_FOR_BUILDING, Math.ceil(rivals * edge) + 2);
    sendBand(muster, 'post', struct, size, treesNear(muster.s, struct));
  }
}

/** The rivals' buildings that no band is after yet: those away from any base, and the bases too if the flock is `bold`. */
function buildingsToTake({ s, owner, jobs }: Muster, bold: boolean): Struct[] {
  const isRivals = (struct: Struct) => struct.o >= 0 && !ally(s, struct.o, owner);
  const bases = s.structs.filter((struct) => struct.k === 'base' && isRivals(struct));
  const isWithinReach = (struct: Struct) =>
    struct.k === 'base' ? bold : !bases.some((base) => distance(base, struct) < SHELTERED_BY_BASE);
  return s.structs.filter(
    (struct) => isRivals(struct) && isWithinReach(struct) && !jobs.some((job) => job.id === struct.id),
  );
}

/** The middle of the nearest trees in which a band can wait before it goes for a building, if there are any. */
function treesNear(s: MissionWar, struct: Struct): Point | undefined {
  const [nearest] = s.woods
    .filter(
      ([x, y, radius]) => radius > SMALLEST_WOOD && lengthOf(x - struct.x, y - struct.y) < FURTHEST_WOOD,
    )
    .sort((a, b) => lengthOf(a[0] - struct.x, a[1] - struct.y) - lengthOf(b[0] - struct.x, b[1] - struct.y));
  return nearest && [nearest[0], nearest[1]];
}

/** Sends the `size` idle troops nearest to a crate or building there, by way of the trees at `via`. Nobody goes if they are too few, or it takes too many. */
function sendBand(
  { s, owner, jobs, idle, biggestBand }: Muster,
  kind: ScriptJob['k'],
  target: Drop | Struct,
  size: number,
  via?: Point,
) {
  if (idle.length < size || size > biggestBand) return;
  idle.sort((a, b) => distance(a, target) - distance(b, target) || a.id - b.id);
  const ids = idle.splice(0, size).map((troop) => troop.id);
  const { id, x, y } = target;
  jobs.push({ k: kind, id, x, y, ids, via, at: s.t });
  Sim.order(s, owner, ids, ...(via || [x, y]));
}
