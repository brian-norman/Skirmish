// Every mission as it begins, the steps they all share, and what the page asks about them.
import { describe, expect, test } from 'vitest';
import { build, find, goal, look, marks, MISSIONS, site, step, tune } from '../../../src/campaign.ts';
import type { MissionId } from '../../../src/campaign.ts';
import * as Sim from '../../../src/sim.ts';
import { GIFTS } from '../../../src/campaign/cast.ts';
import { eventsOf } from './small-mission.ts';

const STEP = 1 / 30;
const COLOURS = [0, 1, 2, 3, 4, 5, 6, 7];
const ids = MISSIONS.map((mission) => mission.id);

describe('build', () => {
  test.each(ids)('%s has everyone in their seats, in a colour nobody else has', (id) => {
    const mission = find(id)!;
    const cast = [mission.foe, ...(mission.pals ?? mission.rivals ?? [])];
    for (const color of COLOURS) {
      const { players } = build(id, { color });

      expect(players.slice(1).map((player) => player.mind)).toEqual(cast);
      expect(players[0].color).toBe(color);
      expect(new Set(players.map((player) => player.color)).size).toBe(players.length);
    }
  });

  test.each(ids)('%s can begin: a base for the player, everything on the map, and its notes', (id) => {
    const s = build(id, { seed: 3 });

    expect(s.mission).toMatchObject({ id, said: [], push: find(id)!.push });
    expect(s.over).toBeNull();
    expect(s.structs.some((struct) => struct.k === 'base' && struct.o === 0)).toBe(true);
    for (const { x, y } of [...s.structs, ...s.troops, ...s.drops]) expect(Sim.offMap(s, x, y)).toBe(false);
    const everything = [...s.structs, ...s.troops, ...s.drops, ...s.walls].map((thing) => thing.id);
    expect(new Set(everything).size).toBe(everything.length);
    expect(Math.max(...everything)).toBeLessThan(s.next);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  test('friends are on the side of the player and never made harder, the foe is', () => {
    const s = build('pantry', { push: 1.5 });

    expect(s.teams).toBe(true);
    expect(s.players.map((player) => player.team)).toEqual([0, 1, 0]);
    expect(s.players.slice(1).map((player) => player.sharp)).toEqual([1.5, 1]);
  });

  test('rivals are out for themselves, and as hard as the foe', () => {
    const mission = MISSIONS.find((each) => each.rivals)!;

    const { players } = build(mission.id, { push: 1.5 });

    expect(players.map((player) => player.team)).toEqual(players.map((player) => player.id));
    expect(players.slice(1).every((player) => player.sharp === 1.5)).toBe(true);
  });

  test('in a real mission characters have their temper', () => {
    expect(build('friday').mission.real).toBe(true);
    expect(
      build('friday')
        .players.slice(1)
        .every((player) => player.temper),
    ).toBe(true);
    expect(build('crates').players[1].temper).toBeUndefined();
  });

  test('what friends have taught is there from the next mission on, if theirs is won', () => {
    const everything = Object.fromEntries(ids.map((id) => [id, 1]));
    const learned = (id: MissionId, done = everything) => {
      const { quick, mends, pace, hauls, drill } = build(id, { done }).players[0];
      return { quick, mends, pace, hauls, drill };
    };

    expect(learned('siege')).toEqual({});
    expect(learned('pantry')).toEqual({ quick: true });
    expect(learned('friday')).toEqual(Object.assign({}, ...Object.values(GIFTS)));
    expect(learned('friday', {})).toEqual({});
  });
});

describe('step', () => {
  test('friends are welcomed once', () => {
    const s = build('pantry');

    step(s, STEP);
    step(s, STEP);

    expect(eventsOf(s, 'join')).toEqual([{ k: 'join', o: 2 }]);
  });

  test('it is lost when the player is out, whoever else still stands', () => {
    const s = build('pantry');
    s.players[0].alive = false;

    step(s, STEP);

    expect(s.over).toBe(1);
  });

  test('but a bridge once taken is won', () => {
    const s = build('bridge');
    s.players[0].alive = false;
    s.mission.turned = 100;

    step(s, STEP);

    expect(s.over).toBe(0);
  });

  test('nothing happens after the end', () => {
    const s = build('crates');
    s.over = 0;

    step(s, STEP);

    expect(s.ev).toEqual([]);
    expect(s.mission.said).toEqual([]);
  });
});

describe('what the page asks', () => {
  test.each(ids)('%s says how it is going, and points at places on the map', (id) => {
    const s = build(id);

    const { text, foeText, k, foe } = goal(s);

    expect(text).not.toBe('');
    expect(typeof foeText).toBe('string');
    expect(Number.isFinite(k)).toBe(true);
    expect(Number.isFinite(foe)).toBe(true);
    for (const mark of marks(s)) {
      if (mark.at) expect(Sim.offMap(s, mark.at[0], mark.at[1])).toBe(false);
    }
  });

  test.each<{ id: MissionId; whose: string }>([
    { id: 'crates', whose: 'magpie' }, // the foe's
    { id: 'parcels', whose: 'post' }, // the mission's own
  ])('$id plays the music of $whose', ({ id, whose }) => {
    expect(tune(build(id))).toBe(whose);
  });

  test('the music follows whoever has taken the stage', () => {
    const s = build('siege');
    s.mission.tune = 'magpie';

    expect(tune(s)).toBe('magpie');
  });

  test('a hive looks like one, and a base like itself', () => {
    const s = build('honey');
    const looks = s.structs.map((struct) => [struct.k, look(s, struct)]);

    expect(looks.filter(([, costume]) => costume === 'hive')).toHaveLength(5);
    expect(looks.filter(([kind]) => kind === 'base').every(([, costume]) => !costume)).toBe(true);
  });

  test('the tower goes up on the hill, until it stands', () => {
    const s = build('hill');

    expect(site(s)).toMatchObject({ at: [800, 550], o: 1, k: 0.25 });
    Sim.addStruct(s, 'castle', 1, 800, 550);
    expect(site(s)).toBe(false);
    expect(site(build('crates'))).toBeUndefined();
  });
});
