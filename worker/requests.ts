// What the Worker reads from the address and the headers of a request, before anything else is done with it.

/** The path of a room. The game's codes leave out I and O. */
const ROOM_PATH = /^\/relay\/([a-hj-np-z]{4})$/;

/** The code of the room that a path leads to, or undefined if it leads to none. */
export const roomCodeIn = (path: string): string | undefined => path.match(ROOM_PATH)?.[1];

/** Does a request come from a page of this copy of the game, and not from another site? */
export const isFromOwnPage = (headers: Headers, url: URL): boolean => headers.get('origin') === url.origin;

/** The address somebody calls from. It only counts how often they do, and is not kept. */
const callerIn = (headers: Headers): string => headers.get('cf-connecting-ip') || 'local';

/** What connections to rooms are counted by. */
export const connectionLimitKey = (headers: Headers): string => callerIn(headers);

/** What reports about wars are counted by, apart from the connections. */
export const reportLimitKey = (headers: Headers): string => 'stat ' + callerIn(headers);
