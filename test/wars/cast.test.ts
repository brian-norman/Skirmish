// Is every temper (TEMPERS in ai.ts) a real somebody? Each must win its share, and play so differently that a person could tell. To
// try other numbers, or see more:  node tools/lab/cast.ts
import { beforeAll, expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import { judgeCast } from '../../tools/lab/cast.ts';

let cast: Awaited<ReturnType<typeof judgeCast>>;

beforeAll(async () => {
  cast = await judgeCast();
});

test.each(Object.keys(AI.TEMPERS))('%s wins its share, and is recognisable', (temper) => {
  const judged = cast.find(({ who }) => who === temper);
  expect(judged, 'it plays in some war').toBeDefined();
  expect(judged!.good, judged!.line).toBe(true);
});
