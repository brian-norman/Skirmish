// Several real pages in one room, with the real Room in this process, behind the bad phone networks of room.ts. The cases are in cases/.
// RELAY=https://… plays them on a running copy of the relay instead, which can also be the live site.
import { cases, NEED_ROOMS, type CaseName } from './cases/all.ts';
import { openRooms } from './room.ts';
import { test } from './table.ts';

const { RELAY } = process.env;

for (const name of Object.keys(cases) as CaseName[]) {
  test(name, async ({ site, tableAt }) => {
    test.skip(
      Boolean(RELAY) && NEED_ROOMS.includes(name),
      'the network of a real relay cannot be made to fail',
    );
    await cases[name](RELAY ? tableAt(`${RELAY}/`, null) : tableAt(site, await openRooms()));
  });
}
