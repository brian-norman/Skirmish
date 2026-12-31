// The ways to play that rivals in an ordinary war are dealt.
import { loot } from './crates.ts';
import { advance, camp, ring } from './temper-buildings.ts';
import { muster, prowl } from './temper-orders.ts';
import type { Temper, TemperName } from './types.ts';

// Who the rivals in an ordinary war are. Everyone at a table is somebody else, so no two wars have the same cast. test/wars/cast.test.ts checks that
// each really plays the way it says, and wins its share.
const TEMPERS: Record<TemperName, Temper> & Record<string, Temper | undefined> = {
  raider: {
    is: 'a raider',
    way: 'Steals land with small squads, several at once, and never stays to defend it',
    early: 0.4,
    guard: 0.3,
    share: 0,
    nerve: 0.95,
    sly: 2.5,
    likes: { grey: 0.4, barracks: 2, castle: 2, base: 0.5 },
    want: { barracks: 0.4 },
    shy: true,
    raids: 2,
    haul: 0,
    rob: 1.6,
  },
  warlord: {
    is: 'a warlord',
    way: 'Gathers its army in a camp near your door and comes for your base early',
    early: 0.4,
    guard: 0.2,
    share: 1.3,
    likes: { base: 3.5, barracks: 1.5 },
    want: { barracks: 3, wall: -1 },
    saves: ['barracks'],
    near: 340,
    haul: 0,
    rob: 0,
    lay: camp,
    act: muster,
  },
  builder: {
    is: 'a builder',
    way: 'Grabs land first and marches late, with a big army',
    from: 1.4,
    guard: 1.2,
    share: 1.2,
    mass: 0.6,
    likes: { grey: 2.5 },
    want: { barracks: 1.5 },
    haul: 1.6,
    rob: 0,
  },
  warden: {
    is: 'a warden',
    way: 'Walls in what it holds, and digs in with castles',
    guard: 0.4,
    share: 1.2,
    nerve: 0.9,
    want: { castle: 0.4, wall: 0.8 },
    saves: ['wall'],
    haul: 0,
    rob: 0,
    lay: ring,
  },
  prowler: {
    is: 'a prowler',
    way: 'Hides its army in forests and strikes from there',
    sly: 2,
    guard: 0.6,
    lurk: 0,
    haul: 0,
    rob: 1.6,
    act: prowl,
  },
  engineer: {
    is: 'an engineer',
    way: 'Pushes castles forward, on hills if it can, and fights beside them',
    guard: 0.4,
    share: 1.2,
    nerve: 0.9,
    want: { castle: 0.75, barracks: 0.3 },
    saves: ['castle'],
    haul: 0,
    rob: 0,
    lay: advance,
  },
  looter: {
    is: 'a looter',
    way: 'Drops everything to be first at a crate, and in force',
    guard: 0.4,
    loot: 0,
    first: loot,
  },
};

export { TEMPERS };
