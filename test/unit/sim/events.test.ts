// What is told while nobody reads it, as when the page is hidden.
import { expect, test } from 'vitest';
import { emit } from '../../../src/sim/events.ts';
import { emptyWar } from './small-war.ts';

test('an event has its kind first, and then what belongs to it', () => {
  const war = emptyWar();

  emit(war, 'build', { x: 1, y: 2, o: 0 });

  expect(JSON.stringify(war.ev)).toBe('[{"k":"build","x":1,"y":2,"o":0}]');
});

test('when nobody reads them, only the great events are still added', () => {
  const war = emptyWar();
  for (let i = 0; i < 1000; i++) emit(war, 'die', { x: i, y: 0, o: 0 });

  emit(war, 'day', { day: 1 });
  emit(war, 'die', { x: 0, y: 0, o: 0 });

  expect(war.ev).toHaveLength(401);
  expect(war.ev.at(-1)).toEqual({ k: 'day', day: 1 });
});
