// `ELEMENTS` tells src/main/ which element each id of the page is. It is only believed by the compiler, so index.html must agree.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ELEMENTS } from '../../src/main/elements.ts';

test('every id in index.html is listed with its tag, and no other', () => {
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const withId = page.matchAll(/<([a-z][a-z0-9]*)\b[^>]*?\sid="([^"]+)"/gi);
  const found = Array.from(withId, ([, tag, id]) => [id, tag]);
  expect(found).toEqual(Object.entries(ELEMENTS));
});
