// The real Room of worker/relay.ts, run inside the test, behind phone networks that can be made to fail on purpose.
// As on a real connection, messages arrive late but in order, and are never lost without the connection being lost too.
import { registerHooks } from 'node:module';
import path from 'node:path';

globalThis.WebSocketRequestResponsePair ||= class {
  constructor(a, b) {
    Object.assign(this, { a, b });
  }
};
registerHooks({
  resolve: (name, ctx, next) =>
    name === 'cloudflare:workers'
      ? {
          url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
          shortCircuit: true,
        }
      : next(name, ctx),
});
export default async ({ min = 40, max = 160, root = path.join(import.meta.dirname, '..') } = {}) => {
  const { Room } = await import(path.join(root, 'worker/relay.ts')),
    rooms = new Map();
  const open = (code) => {
    let r = rooms.get(code);
    if (r) return r;
    const socks = new Set(),
      ctx = {
        getWebSockets: () => [...socks],
        setWebSocketAutoResponse() {},
        getWebSocketAutoResponseTimestamp: (ws) => ws.pinged,
      };
    r = { socks, room: new Room(ctx, {}) };
    rooms.set(code, r);
    return r;
  };
  return {
    rooms,
    restart() {
      for (const [code, r] of rooms) {
        rooms.delete(code);
        clearTimeout(r.room.timer);
        for (const ws of [...r.socks]) ws.cut();
      }
    }, // the server forgets everything, as when a new version goes live
    // Puts this page behind a network of its own. freeze: nothing gets through for so many seconds, then all of it at once.
    // die: connections open now never carry anything again, and nobody is told, as when a phone changes from Wi-Fi to mobile data.
    async link(page) {
      const net = {
        until: 0,
        wires: new Set(),
        sent: 0,
        max: 0,
        freeze(s) {
          net.until = Date.now() + s * 1000;
        },
        die() {
          for (const w of net.wires) w.dead = true;
        },
      };
      await page.route('**/relay', (r) => r.fulfill({ json: { relay: 1 } }));
      await page.routeWebSocket('**/relay/*', (far) => {
        const wire = { dead: false },
          r = open(new URL(far.url()).pathname.slice(-4));
        net.wires.add(wire);
        let state = 1,
          note = null,
          last = [0, 0];
        const pass = (way, f) => {
            const t = (last[way] = Math.max(last[way], Date.now() + min + Math.random() * (max - min)));
            line[way] = line[way].then(
              () =>
                new Promise((ok) => {
                  const go = () => {
                    if (wire.dead) return ok();
                    const wait = Math.max(t, net.until) - Date.now();
                    if (wait > 0) return setTimeout(go, wait);
                    f();
                    ok();
                  };
                  go();
                }),
            );
          },
          line = [Promise.resolve(), Promise.resolve()];
        const ws = {
          get readyState() {
            return state;
          },
          pinged: null,
          serializeAttachment(v) {
            note = structuredClone(v);
          },
          deserializeAttachment: () => structuredClone(note),
          send(t) {
            if (state !== 1) throw new Error('closed');
            pass(0, () => far.send(t));
          },
          close(code = 1000, reason = '') {
            if (state !== 1) return;
            state = 3;
            r.socks.delete(ws);
            pass(0, () => far.close({ code, reason }));
          },
          cut() {
            state = 3;
            r.socks.delete(ws);
            far.close({ code: 1012 });
          },
        };
        r.socks.add(ws);
        ws.serializeAttachment({ born: Date.now() });
        far.onMessage((t) => {
          net.sent++;
          net.max = Math.max(net.max, Buffer.byteLength(t));
          pass(1, () => {
            if (state !== 1) return;
            if (t === 'ping') {
              ws.pinged = new Date();
              return ws.send('pong');
            }
            r.room.webSocketMessage(ws, t);
          });
        });
        far.onClose(() =>
          pass(1, () => {
            if (state !== 1) return;
            r.room.webSocketClose(ws);
            state = 3;
            r.socks.delete(ws);
          }),
        );
      });
      return net;
    },
  };
};
