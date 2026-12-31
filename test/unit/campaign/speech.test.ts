// Notices, what characters say, and their talk among themselves.
import { describe, expect, test } from 'vitest';
import { BANTER } from '../../../src/campaign/banter.ts';
import { CAST } from '../../../src/campaign/cast.ts';
import { announce, chat, quote, speak, speakOnce } from '../../../src/campaign/speech.ts';
import { DAY } from '../../../src/campaign/time.ts';
import { saidIn, smallMission } from './small-mission.ts';

test('quote drops the "The" of a name', () => {
  expect(quote('bees', 'Shh.')).toBe('Beekeeper: “Shh.”');
});

test("announce has the foe's colour unless told otherwise", () => {
  const s = smallMission();

  announce(s, 'Dusk.');
  announce(s, 'The top is yours', 0, true);

  expect(s.ev).toEqual([
    { k: 'say', text: 'Dusk.', o: 1, big: false },
    { k: 'say', text: 'The top is yours', o: 0, big: true },
  ]);
});

describe('speak', () => {
  test('is said from the seat of whoever says it, calmly unless told otherwise', () => {
    const s = smallMission(['duchess', 'magpie']);

    speak(s, 'magpie', 'Mine now.');

    expect(s.ev).toEqual([{ k: 'say', text: 'Magpie: “Mine now.”', who: 'magpie', o: 2, mood: 'calm' }]);
  });

  test('somebody who is not on the map can speak too', () => {
    const s = smallMission(['duchess']);

    speak(s, 'post', 'A letter.', 'glad');

    expect(s.ev).toMatchObject([{ who: 'post', o: -1, mood: 'glad' }]);
  });
});

test('speakOnce says a line once', () => {
  const s = smallMission();

  for (let i = 0; i < 3; i++) speakOnce(s, 'first', 'magpie', 'Finders keepers.', 'glad');

  expect(saidIn(s)).toEqual(['Magpie: “Finders keepers.”']);
  expect(s.mission.said).toEqual(['first']);
});

describe('chat', () => {
  const EVENING = DAY * 1.55;

  test('nobody talks before the second evening', () => {
    const s = smallMission(['magpie', 'mason']);
    s.t = EVENING - 0.1;

    chat(s);

    expect(s.ev).toEqual([]);
    expect(s.mission.chat).toBeUndefined();
  });

  test('two who are there say one of their exchanges, the answer three seconds later', () => {
    const s = smallMission(['mason', 'magpie']);
    s.t = EVENING;

    chat(s);
    s.t += 2.9;
    chat(s);
    const before = saidIn(s);
    s.t += 0.2;
    chat(s);
    s.t += 100;
    chat(s);

    const exchanges = BANTER['magpie+mason'].map((lines) => lines.map(([who, line]) => quote(who, line)));
    expect(before).toHaveLength(1);
    expect(exchanges).toContainEqual(saidIn(s));
    expect(s.mission.reply).toBeNull();
  });

  test('the same seed picks the same exchange, and others pick others', () => {
    const remarkWith = (rng: number) => {
      const s = smallMission(['mason', 'magpie', 'duchess']);
      s.rng = rng;
      s.t = EVENING;
      chat(s);
      return saidIn(s)[0];
    };
    const remarks = Array.from({ length: 60 }, (_, i) => remarkWith(i * 7919));

    expect(remarkWith(7919)).toBe(remarks[1]);
    expect(new Set(remarks).size).toBe(9); // three pairs with three exchanges each
  });

  test('whoever is alone, or has nobody left to talk to, stays quiet for good', () => {
    const s = smallMission(['magpie', 'mason']);
    s.players[2].alive = false;
    s.t = EVENING;

    chat(s);
    s.players[2].alive = true;
    chat(s);

    expect(s.ev).toEqual([]);
    expect(s.mission.chat).toBe(1);
  });
});

test('any two characters have something to say to each other, and only they say it', () => {
  const everyone = Object.keys(CAST).sort();
  const pairs = everyone.flatMap((one, i) => everyone.slice(i + 1).map((other) => `${one}+${other}`));

  expect(Object.keys(BANTER).sort()).toEqual(pairs.sort());
  for (const [pair, exchanges] of Object.entries(BANTER)) {
    for (const [[one], [other]] of exchanges) expect([one, other].sort().join('+')).toBe(pair);
  }
});
