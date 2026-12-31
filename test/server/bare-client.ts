// @ts-nocheck
// Talks to the real relay without a page.
export const nap = (ms) => new Promise((r) => setTimeout(r, ms));
export const secret = (c) => c.repeat(20);
// A bare client that keeps everything it hears
export function dial(site, code, hello, origin = site) {
  const ws = new WebSocket(`${site.replace('http', 'ws')}/relay/${code}`, { headers: { origin } });
  const c = {
    ws,
    got: [],
    shut: null,
    send: (v) => ws.readyState === 1 && ws.send(typeof v === 'string' ? v : JSON.stringify(v)),
  };
  ws.onmessage = (e) => c.got.push(e.data === 'pong' ? 'pong' : JSON.parse(e.data));
  ws.onerror = () => {};
  ws.onclose = (e) => {
    c.shut = e.code;
  };
  return new Promise((r) => {
    ws.onopen = () => {
      if (hello) c.send({ hello });
      const opened = Date.now();
      // Whoever says hello gets an answer, which takes longer when the computer is busy.
      const look = setInterval(() => {
        const waited = Date.now() - opened;
        if (waited < 250 || (hello && !c.got.length && waited < 5000)) return;
        clearInterval(look);
        r(c);
      }, 50);
    };
    ws.addEventListener('close', () => r(c));
  });
}
