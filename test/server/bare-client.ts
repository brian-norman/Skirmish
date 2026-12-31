// Talks to the real relay without a page.
import type { RelayMessage } from '../../src/protocol.ts';

/** How long to listen before taking it that nothing more comes, in milliseconds. */
const LISTEN_FOR = 250;
/** How long whoever says hello waits for the answer, which takes longer when the computer is busy. */
const LONGEST_ANSWER = 5000;
const LOOK_EVERY = 50;

/** A connection that keeps everything it hears. */
export interface BareClient {
  socket: WebSocket;
  got: RelayMessage[];
  /** How many of its pings were answered. */
  pongs: number;
  /** The code the connection was closed with, or null while it is open. */
  closedWith: number | null;
  /** Sends text as it is, and anything else as JSON. Once the connection is closed it does nothing. */
  send: (message: unknown) => void;
}

interface DialOptions {
  /** Says hello with it as soon as the connection is open. */
  hello?: string;
  /** The site that the page claims to come from. */
  origin?: string;
}

export const nap = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What a person's browser keeps to be known by, made from one letter. */
export const secret = (letter: string) => letter.repeat(20);

/** Who the relay says they are. */
export const idOf = (client: BareClient) => client.got[0].you!;

/** Connects to a room. Resolves when the relay has answered, or closed the connection. */
export function dial(site: string, room: string, { hello, origin = site }: DialOptions = {}) {
  // `as`: a browser's WebSocket takes no headers, and Node's does.
  const headers = { headers: { origin } } as unknown as string[];
  const socket = new WebSocket(`${site.replace('http', 'ws')}/relay/${room}`, headers);
  const client: BareClient = {
    socket,
    got: [],
    pongs: 0,
    closedWith: null,
    send(message) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(typeof message === 'string' ? message : JSON.stringify(message));
    },
  };
  socket.onmessage = ({ data }) => {
    if (data === 'pong') client.pongs++;
    else client.got.push(JSON.parse(data));
  };
  // A refused connection is closed too, and that is what counts.
  socket.onerror = () => {};
  socket.onclose = ({ code }) => {
    client.closedWith = code;
  };

  return new Promise<BareClient>((resolve) => {
    socket.addEventListener('close', () => resolve(client));
    socket.onopen = () => {
      if (hello) client.send({ hello });
      const openedAt = Date.now();
      const looking = setInterval(() => {
        const waited = Date.now() - openedAt;
        const isAnswerDue = Boolean(hello) && client.got.length === 0;
        if (waited < LISTEN_FOR || (isAnswerDue && waited < LONGEST_ANSWER)) return;
        clearInterval(looking);
        resolve(client);
      }, LOOK_EVERY);
    };
  });
}
