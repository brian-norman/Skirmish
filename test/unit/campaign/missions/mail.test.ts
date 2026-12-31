// Return to sender: the player and the Postmaster rob the Duchess's mail coaches.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import { mailMission } from '../../../../src/campaign/missions/mail.ts';
import { FOE, heard, ME, NOBODY, setClock, STEP, troopsAt } from './by-hand.ts';

const POSTMASTER = 2;

const begin = () => mailMission.build(0, 1, 1);

/** The first coach has just set out. */
function firstCoach() {
  const s = begin();
  setClock(s, 0, 12);
  mailMission.step(s, STEP, 1);
  return s;
}

test('the player starts in the south west with an airstrike, and no coach is on its way yet', () => {
  const s = begin();

  expect(Sim.troopCount(s, ME)).toBe(26);
  expect(s.players[ME].inv.strike).toBe(1);
  expect(s.drops).toEqual([]);
  expect(mailMission.goal(s)).toMatchObject({ text: 'Rob the mail coaches: 0 of 5', k: 0, foe: 0 });
});

describe('coaches', () => {
  test('the first sets out from the west at noon, on the move and guarded', () => {
    const s = firstCoach();

    expect(s.drops).toMatchObject([{ k: 'wagon', x: 80, y: 330, capBy: FOE, cap: 1 }]);
    expect(s.drops[0]).not.toHaveProperty('own');
    expect(troopsAt(s, FOE, [80, 330])).toHaveLength(8);
    expect(heard(s)).toContain('A coach sets out from the west');
    expect(mailMission.marks(s)).toEqual([{ at: [80, 330], r: 66 }]);
  });

  test('the next come from the south and from the north, with bigger guards', () => {
    const s = firstCoach();
    setClock(s, 1, 10);

    mailMission.step(s, STEP, 1);
    mailMission.step(s, STEP, 1);

    expect(s.drops.slice(1)).toMatchObject([
      { x: 1240, y: 1210 },
      { x: 700, y: 80 },
    ]);
    expect(troopsAt(s, FOE, [1240, 1210])).toHaveLength(12);
    expect(troopsAt(s, FOE, [700, 80])).toHaveLength(16);
  });

  test('one that is left alone does not rot', () => {
    const s = firstCoach();
    s.drops[0].capBy = NOBODY;
    setClock(s, 0, 20);

    mailMission.step(s, STEP, 1);

    expect(s.drops[0].left).toBe(s.t);
  });
});

test('from the third day she marches on whatever stands furthest to the east', () => {
  const s = begin();
  setClock(s, 2, 9);

  mailMission.step(s, STEP, 1);

  // The Postmaster's base
  expect(s.mission.off).toEqual([860, 1090, 860, 1090]);
});

describe('the end', () => {
  test('what the Postmaster robs counts as well', () => {
    const s = begin();
    s.players[ME].opened = 3;
    s.players[POSTMASTER].opened = 1;

    mailMission.step(s, STEP, 1);

    expect(mailMission.goal(s).text).toBe('Rob the mail coaches: 4 of 5');
    expect(heard(s)).toContain('Duchess: “Not that bag, dear. Please.”');
    expect(s.over).toBeNull();
  });

  test('five are enough', () => {
    const s = begin();
    s.players[ME].opened = 5;

    mailMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });

  test('it is lost with the fourth that reaches the Duchess, after a warning at the third', () => {
    const s = begin();
    s.players[FOE].opened = 3;
    mailMission.step(s, STEP, 1);
    expect(heard(s)).toContain('One more coach, and the Duchess has them all');
    expect(s.over).toBeNull();

    s.players[FOE].opened = 4;
    mailMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
  });
});
