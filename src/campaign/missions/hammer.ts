// The big hammer: break into the three gatehouses with the siege crate, and free the Mason.
import * as Sim from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { hyp } from '../geometry.ts';
import { count, home, ours } from '../holdings.ts';
import { grove } from '../maps/landscape.ts';
import { arc, base, crowd, posts, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { pounce, raid } from '../scripts/marches.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const LOCKS: Point[] = [
  [1180, 575],
  [1180, 245],
  [1180, 905],
];

const RUST = 7;

export const hammerMission: MissionDefinition<'hammer'> = {
  id: 'hammer',
  push: 2.2,
  star: 'mason',
  from: 'bees',
  foe: 'duchess',
  pals: ['bees', 'major'],
  name: 'The big hammer',
  task: 'Take all 3 gatehouses before Monday',
  piece: 'gate',
  look: looks(['gate', LOCKS]),
  quote: 'She has locked my twin up, behind three gates. We had only just started speaking.',
  how: "The Mason's hammer falls at every dawn. Hold its ring, and for a day walls break four times as fast. Hers mend overnight.",
  tip: 'Be in the ring at dawn with everyone, then go straight for a gatehouse while the hammer lasts. Leave a guard in each.',
  build(color, seed, push) {
    const s = start(hammerMission, 1700, 1150, color, seed, push);
    s.scripted = false;
    s.final = 0;
    s.siegeAt = DAY;
    s.hills = [
      [760, 860, 95],
      [820, 240, 90],
    ];
    s.woods = [...grove(560, 420, 50), ...grove(930, 1050, 45), ...grove(1440, 170, 45)];
    base(s, ME, 240, 640, 26);
    base(s, PAL, 300, 230, 16);
    base(s, PAL + 1, 420, 990, 14);
    base(s, FOE, 1480, 575, 28 * push);
    posts(s, FOE, LOCKS, 14 * push);
    for (const q of LOCKS) for (const r of [78, 116, 154]) wall(s, FOE, arc(...q, r, 0, 360));
    Sim.addStruct(s, 'castle', FOE, 1290, 410);
    posts(
      s,
      FOE,
      [
        [950, 575],
        [1500, 950],
      ],
      6 * push,
    );
    posts(s, -1, [
      [560, 640],
      [560, 200],
      [700, 1060],
    ]);
    Object.assign(s.players[ME].inv, { castle: 1, barracks: 2 });
    return s;
  },
  step(s, dt, push) {
    for (const o of [PAL, PAL + 1]) {
      if (Sim.sieging(s, o)) s.players[ME].siege = Math.max(s.players[ME].siege || 0, s.players[o].siege!);
    } // whichever of you is there first, it is for you
    const M = s.mission;
    const d = s.drops.find((d) => d.k === 'siege');
    const mine = Sim.sieging(s, ME);
    const hers = Sim.sieging(s, FOE);
    const h = home(s, ME);
    tell(s, 'hello', 'mason', 'I built these locks. I am quite proud of them.');
    if (s.t > 7) tell(s, 'twin', 'bees', 'Of course you are.', 'glad');
    if (d) tell(s, 'post', 'post', 'One hammer. Express. Stand back.');
    if (mine) tell(s, 'mine', 'mason', 'Use both hands!', 'glad');
    if (hers) tell(s, 'hers', 'duchess', 'How does one hold it?', 'glad');
    if (s.day === 2) tell(s, 'draught', 'mason', 'There is a draught in here. I am fixing it.');
    if (s.day === RUST - 1) {
      once(s, 'last', () => say(s, 'Sunday. They are throwing away the key', FOE, true));
    }
    if (d && M.fetch !== d.id && s.t > d.at - 7) {
      M.fetch = d.id;
      pounce(s, FOE, (14 + s.day * 5) * push, d.x, d.y, 14);
      pounce(s, PAL, 6 + s.day * 3, d.x, d.y, 8);
      pounce(s, PAL + 1, 6 + s.day * 3, d.x, d.y, 8);
    }
    if (hers && M.swing !== s.players[FOE].siege && h) {
      M.swing = s.players[FOE].siege;
      const from = s.next;
      crowd(s, FOE, (6 + s.day * 5) * push, 1330, 700);
      Sim.order(
        s,
        FOE,
        s.troops
          .filter((t) => t.o === FOE && (t.id >= from || (!t.moving && d === undefined && t.x < 1000)))
          .map((t) => t.id),
        h.x,
        h.y,
      );
      say(s, 'The Duchess is coming with the hammer', FOE, true);
    }
    for (const o of [PAL, PAL + 1]) {
      raid(
        s,
        () => {
          const [b] = s.structs
            .filter(
              (b) =>
                b.o === FOE &&
                b.k === 'barracks' &&
                (b.x !== LOCKS[0][0] || (mine && count(s, ME, b.x, b.y, 230) > 8)),
            )
            .sort(
              (a, b) =>
                hyp(a.x - (o === PAL ? 300 : 420), a.y - (o === PAL ? 230 : 990)) -
                hyp(b.x - (o === PAL ? 300 : 420), b.y - (o === PAL ? 230 : 990)),
            );
          return b && { n: 6 + s.day * 4, x: b.x, y: b.y, meet: o === PAL ? [700, 330] : [760, 960] };
        },
        { o },
      );
    }
    const n = LOCKS.filter((p) => ours(s, p)).length;
    if (n) tell(s, 'one', 'mason', 'That is one door. I can hear you swearing.', 'glad');
    if (n === 3) end(s, true);
    else if (s.day >= RUST) end(s, false, 'Monday. The Mason has put up shelves, and may stay.');
  },
  goal: (s) => {
    const d = RUST - s.t / DAY;
    const n = LOCKS.filter((p) => ours(s, p)).length;
    return {
      text: Sim.sieging(s, ME)
        ? `Break in, now! ${n} of 3 gatehouses`
        : `Free the Mason: ${n} of 3 gatehouses`,
      k: n / 3,
      foe: 1 - d / RUST,
      foeText: `The key goes in ${left(d)}`,
    };
  },
  marks: (s) => [
    ...LOCKS.filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 50 })),
    ...named(s, LOCKS, 'Gatehouse', 48),
  ],
  won: ['mason', 'You took your time. I put up a shelf.', 'glad'],
};
