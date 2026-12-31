// Does good play beat bigger numbers on open ground? Staged battles, each fought many times over.
// Terrain battles (hills, forests, rivers, ambushes) are in terrain-battles.test.ts.
// N=1000 fights each of them that many times.
import './other-rules.ts';
import { describe, test } from 'vitest';
import { attack, defence, expectWins, POST, WEST, type Battle } from './battlefield.ts';

describe('on open ground', () => {
  test.each<Battle>([
    {
      name: '20 walk up to 20, no run-up',
      armies: [attack(20, [610, 550]), defence(20)],
      wins: [8, 45],
    },
    { name: '20 charge 20', armies: [attack(20, [450, 550]), defence(20)], wins: [55, 80] },
    { name: '20 charge 20 from behind', armies: [attack(20, [950, 550]), defence(20)], wins: [85, 100] },
    {
      name: '20 charge 26 from two sides',
      armies: [attack(10, [450, 550]), attack(10, [950, 550]), defence(26)],
      wins: [60, 92],
    },
    {
      name: '24 charge 30 from two sides',
      armies: [attack(12, [700, 300]), attack(12, [700, 800]), defence(30)],
      wins: [30, 70],
    },
    { name: '20 charge 30 head on', armies: [attack(20, [450, 550]), defence(30)], wins: [3, 30] },
    {
      name: 'two charges meet, 20 against 20',
      armies: [attack(20, [450, 550]), { ...defence(20, [950, 550]), goal: POST }],
      wins: [40, 60],
    },
    {
      name: '20 stand against 40 charging',
      armies: [
        { owner: 0, count: 20, at: POST, facing: WEST },
        { ...attack(40, [450, 550]), owner: 1 },
      ],
      wins: [0, 6],
    },
    { name: '20 walk at 20', armies: [attack(20, [625, 550]), defence(20)], wins: [5, 40] },
  ])('$name', expectWins);
});

describe('double time turns a short dash into a charge', () => {
  const armies = [attack(20, [550, 550]), defence(20)];

  test.each<Battle>([
    { name: '20 dash at 20 close by', armies, wins: [15, 50] },
    { name: '20 dash at 20 close by, in double time', armies, wins: [55, 85], isInDoubleTime: true },
  ])('$name', expectWins);
});
