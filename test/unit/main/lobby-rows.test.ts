// What the page of a room shows, from what net.ts says of the lobby.
import { describe, expect, test } from 'vitest';
import {
  canHaveComputers,
  coloursOfOthers,
  computerRivals,
  lineForGuest,
  lineForHost,
  ownColour,
  personRows,
  sideBox,
} from '../../../src/main/lobby-rows.ts';
import type { LobbyView } from '../../../src/net.ts';
import type { SeatRow } from '../../../src/protocol.ts';

const ANA: SeatRow = ['ana', 3, 'Ana', 0];
const BEN: SeatRow = ['ben', 1, 'Ben', 1];
const CY: SeatRow = ['cy', 6, 'Cy', 0];
const MOST = 8;

const lobby = (changes: Partial<LobbyView> = {}): LobbyView => ({
  seats: [ANA, BEN, CY],
  bots: 0,
  level: 'normal',
  mode: 'free',
  ...changes,
});

describe('the list of people', () => {
  test('marks the host and us', () => {
    expect(personRows([ANA, BEN, CY], 'ben')).toEqual([
      { colour: 3, name: 'Ana (host)' },
      { colour: 1, name: 'Ben (you)' },
      { colour: 6, name: 'Cy' },
    ]);
  });

  test('a host sees only that it is them', () => {
    expect(personRows([ANA, BEN], 'ana')[0].name).toBe('Ana (you)');
  });

  test('gives names as they are, long or empty', () => {
    const rows = personRows([ANA, ['x', 0, 'Bartholomew the', 0], ['y', 2, '', 0]], undefined);

    expect(rows.map(({ name }) => name)).toEqual(['Ana (host)', 'Bartholomew the', '']);
  });

  test.each([
    { bots: 0, say: '' },
    { bots: 1, say: 'and 1 computer rival' },
    { bots: 3, say: 'and 3 computer rivals' },
  ])('$bots computers: "$say"', ({ bots, say }) => {
    expect(computerRivals(bots)).toBe(say);
  });
});

describe('two teams', () => {
  test('each has its people and computers, and we may change to the other', () => {
    const view = lobby({ mode: 'sides', bots: 2 });
    const teams = [0, 1, 0, 1, 1];

    expect(sideBox(view, teams, 0, 'ben')).toEqual({
      title: 'Team 1',
      isOurs: false,
      isJoinable: true,
      people: [
        { colour: 3, name: 'Ana (host)' },
        { colour: 6, name: 'Cy' },
      ],
      computers: '',
    });
    expect(sideBox(view, teams, 1, 'ben')).toEqual({
      title: 'Team 2',
      isOurs: true,
      isJoinable: false,
      people: [{ colour: 1, name: 'Ben (you)' }],
      computers: '2 computers',
    });
  });

  test('an empty one can be joined', () => {
    const view = lobby({ mode: 'sides', seats: [ANA] });

    expect(sideBox(view, [0], 1, 'ana')).toMatchObject({ people: [], computers: '', isJoinable: true });
  });

  test('people against computers: nobody changes', () => {
    const view = lobby({ mode: 'coop', bots: 1 });
    const teams = [0, 0, 0, 1];

    const [ours, rivals] = ([0, 1] as const).map((side) => sideBox(view, teams, side, 'cy'));

    expect(ours).toMatchObject({ title: 'Your team', isOurs: true, isJoinable: false });
    expect(rivals).toMatchObject({ title: 'Rivals', isJoinable: false, people: [], computers: '1 computer' });
  });

  test('without a seat of our own neither is ours', () => {
    const view = lobby({ mode: 'sides' });

    for (const side of [0, 1] as const) {
      expect(sideBox(view, [0, 1, 0], side, 'somebody').isOurs).toBe(false);
    }
  });
});

describe('what can be chosen', () => {
  test('the colours of others cannot', () => {
    expect(ownColour(lobby(), 'ben')).toBe(1);
    expect(coloursOfOthers(lobby(), 'ben')).toEqual([3, 6]);
  });

  test('without a seat we have no colour', () => {
    expect(ownColour(lobby(), 'somebody')).toBeUndefined();
    expect(coloursOfOthers(lobby(), 'somebody')).toEqual([3, 1, 6]);
  });

  test.each([
    { people: 1, bots: 0, can: false },
    { people: 1, bots: 7, can: true },
    { people: 2, bots: 0, can: true },
    { people: 3, bots: 5, can: true },
    { people: 3, bots: 6, can: false },
  ])('$people people and $bots computers: $can', ({ people, bots, can }) => {
    const seats = Array.from({ length: people }, (_, i): SeatRow => [`p${i}`, i, `P${i}`, 0]);

    expect(canHaveComputers(lobby({ seats }), bots, MOST)).toBe(can);
  });
});

describe('the line at the top', () => {
  const ready = { isFair: true, isRematch: false };
  test.each([
    { name: 'everything is ready', view: {}, about: ready, say: /^Start when/ },
    { name: 'alone', view: { seats: [ANA] }, about: ready, say: /^Send this code/ },
    {
      name: 'alone, before a rematch',
      view: { seats: [ANA] },
      about: { isFair: true, isRematch: true },
      say: /end screen/,
    },
    { name: 'all on one side', view: {}, about: { isFair: false, isRematch: false }, say: /same team/ },
    {
      name: 'no seat for a rival',
      view: { mode: 'coop' as const },
      about: { isFair: false, isRematch: false },
      say: /room is full/,
    },
    {
      name: 'somebody with an old copy, before anything else',
      view: { stale: 'Zed' },
      about: { isFair: false, isRematch: true },
      say: /^Zed has an old copy/,
    },
  ])('for a host: $name', ({ view, about, say }) => {
    expect(lineForHost(lobby(view), about)).toMatch(say);
  });

  test.each([
    { name: 'the host is here', view: {}, isAway: false, say: 'Waiting for Ana to start.' },
    { name: 'the host is away', view: {}, isAway: true, say: 'Waiting for Ana to come back.' },
    {
      name: 'the host has no name',
      view: { seats: [['ana', 0, '', 0] satisfies SeatRow] },
      isAway: false,
      say: 'Waiting for the host to start.',
    },
    { name: 'nobody has a seat', view: { seats: [] }, isAway: false, say: 'Waiting for the host to start.' },
  ])('for a guest: $name', ({ view, isAway, say }) => {
    expect(lineForGuest(lobby(view), isAway)).toBe(say);
  });
});
