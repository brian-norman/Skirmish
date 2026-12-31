// @ts-nocheck
// Several real pages in one room, with the real Room in this process, behind the bad phone networks of room.ts. The cases are in cases.ts.
// RELAY=https://… plays them on a running copy of the relay instead, which can also be the live site.
import { cases, FAULTS } from './cases.ts';
import { openRooms } from './room.ts';
import { test } from './table.ts';

const { RELAY } = process.env;

for (const [name, play] of Object.entries(cases)) {
  test(name, async ({ site, tableAt }) => {
    test.skip(RELAY && FAULTS.includes(name), 'the network of a real relay cannot be made to fail');
    await play(RELAY ? tableAt(`${RELAY}/`, null) : tableAt(site, await openRooms()));
  });
}
