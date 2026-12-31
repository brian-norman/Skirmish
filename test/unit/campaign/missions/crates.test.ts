// Finders keepers: open more crates than the Magpie.
import { expect, test } from 'vitest';
import { cratesMission } from '../../../../src/campaign/missions/crates.ts';
import { FOE, ME, NOBODY, begin, linesOf, placesOf, runScript, troopCount } from './staging.ts';

test('the player and the Magpie start alike, with four grey barracks between them', () => {
  const s = begin(cratesMission);

  expect(placesOf(s, 'base', ME)).toHaveLength(1);
  expect(placesOf(s, 'base', FOE)).toHaveLength(1);
  expect(troopCount(s, ME)).toBe(troopCount(s, FOE));
  expect(placesOf(s, 'barracks', NOBODY)).toHaveLength(4);
});

test('the panel counts the crates of both', () => {
  const s = begin(cratesMission);
  expect(cratesMission.goal(s)).toMatchObject({ text: 'Open 7 crates: 0 of 7', k: 0, foe: 0 });

  s.players[ME].opened = 3;
  s.players[FOE].opened = 2;

  expect(cratesMission.goal(s)).toMatchObject({ text: 'Open 7 crates: 3 of 7', foeText: 'Magpie: 2 of 7' });
});

test('the first crates fall one by one where they are meant to', () => {
  const s = begin(cratesMission);

  runScript(cratesMission, s);
  expect(s.drops, 'none before its time').toEqual([]);
  s.t = s.mission.at;
  runScript(cratesMission, s);
  runScript(cratesMission, s);

  expect(s.drops).toMatchObject([{ k: 'reinforce', x: 620, y: 420 }]);
});

test('never more than two crates at a time', () => {
  const s = begin(cratesMission);
  for (let i = 0; i < 5; i++) {
    s.t = s.mission.at;
    runScript(cratesMission, s);
  }
  expect(s.drops).toHaveLength(2);
});

test('a later crate falls away from the others, and never twice in the same place', () => {
  const s = begin(cratesMission);
  s.mission.n = 3;
  for (let i = 0; i < 30; i++) {
    const last = s.mission.last;
    s.drops = [];
    s.t = s.mission.at;
    runScript(cratesMission, s);
    expect(s.mission.last).not.toEqual(last);
  }
});

test('the Magpie is pleased with her first crate, once', () => {
  const s = begin(cratesMission);
  s.players[FOE].opened = 1;

  runScript(cratesMission, s);
  expect(linesOf(s)).toEqual(['Magpie: “Finders keepers.”']);
  runScript(cratesMission, s);
  expect(linesOf(s)).toEqual([]);
});

test.each([
  { who: 'the player', seat: ME },
  { who: 'the Magpie', seat: FOE },
])('it is over when $who has opened seven', ({ seat }) => {
  const s = begin(cratesMission);
  s.players[seat].opened = 6;
  runScript(cratesMission, s);
  expect(s.over).toBeNull();

  s.players[seat].opened = 7;
  runScript(cratesMission, s);

  expect(s.over).toBe(seat);
});
