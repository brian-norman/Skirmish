// What people say they have of a war that the relay forgot. Whoever has the most of it opens it again, so nobody loses a moment.
import type { PersonId, SyncRequest, Turn, Unchecked, WarId } from '../src/protocol.ts';
import { isInteger } from './checks.ts';

/** What one person says they have: their request, unchecked but for the turn `at`. */
export type Claim = Omit<Unchecked<SyncRequest>, 'at'> & { id: PersonId; at: Turn };

/** Who is to open the war again. */
export interface Opener<Connection> {
  connection: Connection;
  /** The turn that everyone who asked has got to. The war is needed from there on. */
  neededFrom: Turn;
}

/** The claims of everyone who asked for a forgotten war, by their connection. */
export class Claims<Connection> {
  private readonly byConnection = new Map<Connection, Claim>();

  /** Notes what somebody has. A turn that is no whole number counts as none. */
  add(connection: Connection, id: PersonId, request: Unchecked<SyncRequest>): void {
    const at = isInteger(request.at) ? request.at : 0;
    this.byConnection.set(connection, { ...request, id, at });
  }

  /** Forgets what somebody has, as they are gone. */
  delete(connection: Connection): void {
    this.byConnection.delete(connection);
  }

  /** Have as many people asked as should be around? `expected` is what a request says about that. */
  areAtLeast(expected: unknown): boolean {
    // `as`: nobody looks at it. A wrong one only makes the wait shorter or longer, and it ends after a moment anyway.
    return this.byConnection.size >= (expected as number);
  }

  /** Has anybody asked for this war? */
  includeWar(id: WarId): boolean {
    return [...this.byConnection.values()].some((claim) => claim.w === id);
  }

  /**
   * Picks whoever has the most, among those still connected, and forgets their claim: should they not answer, somebody else is picked next time.
   * Null if nobody is left.
   */
  takeOpener(isConnected: (connection: Connection) => boolean): Opener<Connection> | null {
    const mostFirst = [...this.byConnection]
      .filter(([connection]) => isConnected(connection))
      .sort(([, a], [, b]) => b.at - a.at);
    if (mostFirst.length === 0) return null;
    const [connection] = mostFirst[0];
    const [, leastClaim] = mostFirst[mostFirst.length - 1];
    this.byConnection.delete(connection);
    return { connection, neededFrom: leastClaim.at };
  }

  /** All claims, in the order in which people first asked. None are left. */
  takeAll(): [Connection, Claim][] {
    const all = [...this.byConnection];
    this.byConnection.clear();
    return all;
  }
}
