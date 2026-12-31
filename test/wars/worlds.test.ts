// Is every country still made exactly as recorded in worlds.json? A country is one long chain of random draws, so a single draw more or
// less changes all of it. The recorded wars in golden.json see only a few countries. This sees every shape in every climate, for every
// number of players. If a change is meant to alter countries, record them again, and commit worlds.json with it:
//   npx vitest run worlds.test -u
import { expect, test } from 'vitest';
import { hashAllCountries } from '../../tools/lab/worlds.ts';

test('every country is made as recorded', async () => {
  const hashes = await hashAllCountries();

  await expect(JSON.stringify(hashes, null, 2) + '\n').toMatchFileSnapshot('./worlds.json');
});
