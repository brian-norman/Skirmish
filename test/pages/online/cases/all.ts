// Several real pages in one room, each case a part of what can happen to them. net.test.ts plays them all against the real Room behind
// bad phone networks, and relay.test.ts those that matter most against the real Worker. The table they sit at is in table.ts.
import type { Table } from '../table.ts';
import { asleep, blip, drift, dropout, faults, glance, restart } from './connection.ts';
import { hostBack } from './host-back.ts';
import { alone, hostLeaves, reload } from './leaving.ts';
import { rematch } from './rematch.ts';
import { codes, door } from './rooms.ts';
import { coop, teams } from './teams.ts';
import { concede, eight, morning, war } from './war.ts';

// By the name of its test, in the order in which they are played: the longest are not left for last.
export const cases = {
  codes,
  door,
  hostBack,
  morning,
  hostLeaves,
  faults,
  restart,
  drift,
  blip,
  dropout,
  asleep,
  glance,
  reload,
  alone,
  eight,
  teams,
  concede,
  rematch,
  coop,
  war,
} satisfies Record<string, (table: Table) => Promise<void>>;

export type CaseName = keyof typeof cases;

// These make the server or a phone network fail, which only room.ts can do.
export const NEED_ROOMS: CaseName[] = ['faults', 'restart', 'drift'];
