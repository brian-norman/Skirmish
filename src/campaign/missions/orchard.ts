// The orchard wall: take the Major's camps before a twin falls.
import * as Sim from '../../sim.ts';
import type { Point, Troop } from '../../sim/types.ts';
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { hyp } from '../geometry.ts';
import { home, ours } from '../holdings.ts';
import { arc, base, crowd, posts, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { APIARY, grove2, HIVE, LODGE, oldWall } from '../maps/twins-orchard.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { tell } from '../speech.ts';
import { DAY, hour } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

const CAMPS: [x: number, y: number, facing: number][] = [
  [560, 620, 135],
  [1120, 830, 150],
  [1500, 330, 120],
];

export const orchardMission: MissionDefinition<'orchard'> = {
  id: 'orchard',
  push: 1.75,
  star: 'bees',
  from: 'mason',
  foe: 'major',
  pals: ['mason', 'bees'],
  name: 'The orchard wall',
  task: "Take the Major's 3 camps before a twin falls",
  piece: 'tent',
  look: looks(['tent', CAMPS], ['hive', [HIVE[0], HIVE[3]]]),
  quote: "The Major is at my twin's door, and at mine. We are not speaking. Please hurry.",
  how: 'The camps attack the twins at noon, harder every day. A camp you take sends nobody.',
  tip: 'Go early: the camps grow every day. Walk round the wall and hit one with everyone.',
  build(color, seed, push) {
    const s = start(orchardMission, 1700, 1200, color, seed, push);
    const [MASON, BEES] = [PAL, PAL + 1];
    grove2(s);
    wall(s, MASON, oldWall());
    base(s, ME, ...LODGE, 24);
    base(s, MASON, 380, 330, 26);
    base(s, BEES, ...APIARY, 26);
    posts(s, MASON, [[190, 130]], 4);
    posts(s, BEES, [HIVE[0], HIVE[3]], 4);
    for (const [x, y, a] of CAMPS) {
      Sim.addStruct(s, 'barracks', FOE, x, y);
      Sim.addStruct(s, 'castle', FOE, x + 56, y + 40);
      crowd(s, FOE, 26 * push, x, y);
      wall(s, FOE, arc(x + 20, y + 15, 100, a - 80, a + 80));
    }
    posts(s, -1, [
      [640, 1090],
      [130, 640],
    ]);
    Object.assign(s.players[ME].inv, { barracks: 2, strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const held = CAMPS.filter((p) => !ours(s, p));
    const n = CAMPS.length - held.length;
    const h = hour(s);
    const twin = [PAL, PAL + 1];
    tell(s, 'hello', 'bees', 'The bees say hello to my twin.');
    if (s.t > 6) tell(s, 'back', 'mason', 'Tell the bees I am busy.');
    if (n) tell(s, 'one', 'mason', 'Tidy work.');
    if (n > 1) tell(s, 'two', 'bees', 'The bees heard my twin say thank you.', 'glad');
    if (s.day === 2) tell(s, 'lost', 'major', 'Which twin is which?');
    if (s.t > DAY * 0.6) tell(s, 'wall', 'mason', 'She ordered that wall. I only built it.');
    if (s.t > DAY * 0.6 + 5) tell(s, 'wall2', 'bees', 'You could have said no.', 'cross');
    // Every camp gets fresh troops at nine, who set off at noon
    if (h >= 9 && M.muster !== s.day) {
      M.muster = s.day;
      const from = s.next;
      for (const [x, y] of held) crowd(s, FOE, (5 + s.day * 4 + s.day * s.day) * push, x, y - 30);
      M.band = s.troops.filter((t) => t.id >= from).map((t) => t.id);
    }
    if (h >= 12 && M.band?.length) {
      const band = s.troops.filter((t) => M.band!.includes(t.id) && t.o === FOE);
      const near = (t: Troop) => hyp(t.x - 380, t.y - 330) < hyp(t.x - APIARY[0], t.y - APIARY[1]);
      M.band = [];
      for (const o of twin) {
        const b = home(s, o);
        if (b) {
          Sim.order(
            s,
            FOE,
            band.filter((t) => near(t) === (o === PAL)).map((t) => t.id),
            b.x,
            b.y,
          );
        }
      }
    }
    const down = twin.find((o) => !s.players[o].alive);
    if (n === CAMPS.length) end(s, true);
    else if (down) end(s, false, `${s.players[down].name} has lost their home.`);
  },
  goal: (s) => {
    const n = CAMPS.filter((p) => ours(s, p)).length;
    const [a, b] = [PAL, PAL + 1].map((o) => s.troops.reduce((n, t) => n + +(t.o === o), 0));
    return {
      text: `Take the camps: ${n} of ${CAMPS.length}`,
      k: n / CAMPS.length,
      foe: 1 - Math.min(a, b, 40) / 40,
      foeText: `Holding out: Mason ${a}, Bees ${b}`,
    };
  },
  marks: (s) => [
    ...CAMPS.filter((p) => !ours(s, p)).map(([x, y]) => ({ at: [x, y] satisfies Point, r: 46 })),
    ...named(s, CAMPS, 'Camp', 41),
  ],
  won: ['mason', 'The wall can come down.” The Beekeeper nods. “Leave the bit with bees in.', 'glad'],
  prize: 'The Beekeeper joins you. Your troops now train faster.',
};
