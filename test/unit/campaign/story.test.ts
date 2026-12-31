// The order of the missions, and what the player knows by when.
import { describe, expect, test } from 'vitest';
import {
  chapter,
  find,
  hue,
  index,
  isMissionWar,
  MISSIONS,
  next,
  open,
  people,
} from '../../../src/campaign.ts';
import type { CharacterId, MissionId } from '../../../src/campaign.ts';
import { CAST } from '../../../src/campaign/cast.ts';
import * as Sim from '../../../src/sim.ts';
import { smallMission } from './small-mission.ts';

const wins = (...ids: MissionId[]) => Object.fromEntries(ids.map((id) => [id, 1]));
/** Every mission won before this one. */
const wonBefore = (id: MissionId) => wins(...MISSIONS.slice(0, index(id)).map((mission) => mission.id));

describe('missions', () => {
  test('are found by their id, at their place', () => {
    for (const [place, mission] of MISSIONS.entries()) {
      expect(find(mission.id)).toBe(mission);
      expect(index(mission.id)).toBe(place);
    }
  });

  test('one that is no more is not found', () => {
    expect(find('regatta')).toBeUndefined();
    expect(index('regatta')).toBe(-1);
  });

  test('follow each other, and nothing follows the last', () => {
    expect(next('crates')?.id).toBe('posts');
    expect(next('friday')).toBeUndefined();
  });

  test('a war is one when it has the notes of one', () => {
    expect(isMissionWar(smallMission())).toBe(true);
    expect(isMissionWar(Sim.create({ players: 2 }))).toBe(false);
  });
});

describe('open', () => {
  test.each<{ id: MissionId; done: MissionId[]; expected: boolean }>([
    { id: 'crates', done: [], expected: true },
    { id: 'posts', done: [], expected: false },
    { id: 'posts', done: ['crates'], expected: true },
    { id: 'tea', done: ['crates'], expected: false },
    { id: 'tea', done: ['tea'], expected: true },
    { id: 'hill', done: ['tea'], expected: true },
  ])('$id with $done won: $expected', ({ id, done, expected }) => {
    expect(open(id, wins(...done))).toBe(expected);
  });

  test('a day of 0 is no win', () => {
    expect(open('posts', { crates: 0 })).toBe(false);
  });
});

describe('chapter', () => {
  test.each([
    ['crates', 'Small favours'],
    ['stones', 'Small favours'],
    ['honey', 'Good neighbours'],
    ['bridge', 'Good neighbours'],
    ['siege', 'Notice to quit'],
    ['mail', 'Old letters'],
    ['masterpiece', 'At home'],
    ['friday', 'At home'],
  ])('%s is in "%s"', (id, name) => {
    expect(chapter(id)).toBe(name);
  });
});

describe('people', () => {
  const idsAfter = (done: Record<string, unknown>) => people(done).map((person) => person.id);
  const known = (done: Record<string, unknown>, who: CharacterId) =>
    people(done).find((person) => person.id === who);

  test('at first only the two of the first mission are known, whoever asks before the foe', () => {
    expect(idsAfter({})).toEqual(['duchess', 'magpie']);
  });

  test('more come along with the missions, each once, in the order they are met', () => {
    expect(idsAfter(wonBefore('hill'))).toEqual(['duchess', 'magpie', 'mason']);
    expect(new Set(idsAfter(wonBefore('friday')))).toEqual(new Set(Object.keys(CAST)));
    expect(idsAfter(wonBefore('friday'))).toHaveLength(6);
  });

  test('what is said of somebody is the last that applies', () => {
    expect(known({}, 'duchess')?.text).toMatch(/^Lent you a house/);
    expect(known(wins('crates', 'posts', 'tea'), 'duchess')?.text).toMatch(/^Keeps a chair/);
  });

  test.each<{ who: CharacterId; before: MissionId; side: string }>([
    { who: 'duchess', before: 'bridge', side: 'friend' },
    { who: 'duchess', before: 'siege', side: 'foe' },
    { who: 'magpie', before: 'siege', side: 'foe' },
    { who: 'magpie', before: 'pantry', side: 'friend' },
  ])('before $before the $who is a $side', ({ who, before, side }) => {
    expect(known(wonBefore(before), who)?.side).toBe(side);
  });
});

describe('hue', () => {
  test('a character wears their own colour unless the player has it', () => {
    expect(hue('magpie', 0)).toBe(CAST.magpie.color);
    expect(hue('magpie', CAST.magpie.color)).toBe(7);
  });
});
