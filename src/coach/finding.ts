// Who is who in the first war, and how to find things on its map.
import type { CoachedWar, PlayerId, Point, State, Struct } from '../sim/types.ts';
import type { LearnerView } from './types.ts';

const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);
const ME = 0;
const FOE = 1;

const near = ([x, y]: Point, r: number): Point[] => [
  [x - r, y - r],
  [x + r, y + r],
];
/** Whatever stands somewhere. */
type Place = { x: number; y: number };
const at = (b: Place): Point => [b.x, b.y];
// Theirs stands until the war is over and yours until you lose, so only `next` and `step` have to look whether it is there.
const home = (s: State, o: PlayerId) => s.structs.find((b) => b.k === 'base' && b.o === o) as Struct;
const mine = (s: State) => s.troops.filter((t) => t.o === ME);
const foes = (s: State) => s.troops.filter((t) => t.o === FOE);
const heading = (s: State, [x, y]: Point, r: number, n = 1) =>
  mine(s).filter((t) => hyp(t.tx - x, t.ty - y) < r).length >= n;
// It can change hands, but it always stands
const post = (s: CoachedWar) =>
  s.structs.find((b) => b.k === 'barracks' && b.x === s.coach.post[0] && b.y === s.coach.post[1])!;
const dist = (a: Place, b: Place) => hyp(a.x - b.x, a.y - b.y);
const closest = <T extends Place>(list: T[], to: Place) =>
  list.reduce<T | null>((m, b) => (!m || dist(b, to) < dist(m, to) ? b : m), null);
const pick = (e: LearnerView) => (e.sel ? 'Tap' : 'Select all your troops, then tap');
const name = (b: Struct) => (b.k === 'base' ? 'base' : b.k);

export { hyp, ME, FOE, near, at, home, mine, foes, heading, post, dist, closest, pick, name };
