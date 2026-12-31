// The real Room of worker/relay.ts, run inside the test, behind phone networks that can be made to fail on purpose.
// As on a real connection, messages arrive late but in order, and are never lost without the connection being lost too.
import { registerHooks } from 'node:module';
import type { Page, WebSocketRoute } from '@playwright/test';

// One way, in ms.
const QUICKEST = 40;
const SLOWEST = 160;
const LOST_ITS_SERVER = 1012;

// What Cloudflare gives the Worker, as far as the Room uses it.
const WORKERS_MODULE =
  'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
registerHooks({
  resolve: (name, context, next) =>
    name === 'cloudflare:workers' ? { url: WORKERS_MODULE, shortCircuit: true } : next(name, context),
});
Object.assign(globalThis, {
  WebSocketRequestResponsePair: class {
    request: string;
    response: string;
    constructor(request: string, response: string) {
      this.request = request;
      this.response = response;
    }
  },
});

// The server's end of a connection, as the Room sees it.
interface Socket {
  readonly readyState: number;
  pinged: Date | null;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
  send(text: string): void;
  close(code?: number, reason?: string): void;
  // As when the server goes: at once, and without a word to the Room.
  cut(): void;
}

export interface Room {
  timer: NodeJS.Timeout | null;
  war: { turn: number } | null;
  webSocketMessage(socket: Socket, text: string): void;
  webSocketClose(socket: Socket): void;
}

interface OpenRoom {
  sockets: Set<Socket>;
  room: Room;
}

interface Wire {
  dead: boolean;
}

// The network of one page.
export interface PhoneNetwork {
  wires: Set<Wire>;
  // Nothing gets through for so many seconds, then all of it at once.
  freeze(seconds: number): void;
  // Connections open now never carry anything again, and nobody is told, as when a phone changes from Wi-Fi to mobile data.
  die(): void;
}

export interface Rooms {
  rooms: Map<string, OpenRoom>;
  // The server forgets everything, as when a new version goes live.
  restart(): void;
  // Puts a page behind a network of its own.
  link(page: Page): Promise<PhoneNetwork>;
}

const OPEN = 1;
const CLOSED = 3;

// One direction of a connection: what goes in comes out late, but in order, once the network lets it.
function lane(wire: Wire, heldUntil: () => number) {
  let queue = Promise.resolve();
  let latest = 0;
  return (deliver: () => void) => {
    const travel = QUICKEST + Math.random() * (SLOWEST - QUICKEST);
    const due = Math.max(latest, Date.now() + travel);
    latest = due;
    queue = queue.then(
      () =>
        new Promise((resolve) => {
          const tryNow = () => {
            if (wire.dead) return resolve();
            const wait = Math.max(due, heldUntil()) - Date.now();
            if (wait > 0) return void setTimeout(tryNow, wait);
            deliver();
            resolve();
          };
          tryNow();
        }),
    );
  };
}

function connect(page: WebSocketRoute, { room, sockets }: OpenRoom, wire: Wire, heldUntil: () => number) {
  const toPage = lane(wire, heldUntil);
  const toRoom = lane(wire, heldUntil);
  let state = OPEN;
  let note: unknown = { born: Date.now() };
  const gone = () => {
    state = CLOSED;
    sockets.delete(socket);
  };
  const socket: Socket = {
    get readyState() {
      return state;
    },
    pinged: null,
    serializeAttachment(value) {
      note = structuredClone(value);
    },
    deserializeAttachment: () => structuredClone(note),
    send(text) {
      if (state !== OPEN) throw new Error('closed');
      toPage(() => page.send(text));
    },
    close(code = 1000, reason = '') {
      if (state !== OPEN) return;
      gone();
      toPage(() => void page.close({ code, reason }));
    },
    cut() {
      gone();
      void page.close({ code: LOST_ITS_SERVER });
    },
  };
  sockets.add(socket);

  page.onMessage((message) => {
    toRoom(() => {
      if (state !== OPEN) return;
      const text = String(message);
      // Cloudflare answers these by itself.
      if (text === 'ping') {
        socket.pinged = new Date();
        socket.send('pong');
      } else room.webSocketMessage(socket, text);
    });
  });
  page.onClose(() =>
    toRoom(() => {
      if (state !== OPEN) return;
      room.webSocketClose(socket);
      gone();
    }),
  );
}

export async function openRooms(): Promise<Rooms> {
  // By a variable, as this must wait for the hook above.
  const relay = '../../../worker/relay.ts';
  const { Room: RealRoom } = await import(relay);
  const rooms = new Map<string, OpenRoom>();

  const find = (code: string) => {
    const known = rooms.get(code);
    if (known) return known;
    const sockets = new Set<Socket>();
    const context = {
      getWebSockets: () => [...sockets],
      setWebSocketAutoResponse() {},
      getWebSocketAutoResponseTimestamp: (socket: Socket) => socket.pinged,
    };
    const opened = { sockets, room: new RealRoom(context, {}) as Room };
    rooms.set(code, opened);
    return opened;
  };

  return {
    rooms,
    restart() {
      for (const [code, { room, sockets }] of rooms) {
        rooms.delete(code);
        clearTimeout(room.timer ?? undefined);
        for (const socket of [...sockets]) socket.cut();
      }
    },
    async link(page) {
      let frozenUntil = 0;
      const network: PhoneNetwork = {
        wires: new Set(),
        freeze(seconds) {
          frozenUntil = Date.now() + seconds * 1000;
        },
        die() {
          for (const wire of network.wires) wire.dead = true;
        },
      };
      await page.route('**/relay', (route) => route.fulfill({ json: { relay: 1 } }));
      await page.routeWebSocket('**/relay/*', (socket) => {
        const wire: Wire = { dead: false };
        network.wires.add(wire);
        const code = new URL(socket.url()).pathname.slice(-4);
        connect(socket, find(code), wire, () => frozenUntil);
      });
      return network;
    },
  };
}
