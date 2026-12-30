// The clock of an online war (worker/war.mjs) by itself, with made-up time. node test/clock.js
const ok = (n, v) => {
  console.log(v ? 'ok  ' : 'FAIL', 'clock:', n);
  if (!v) process.exitCode = 1;
};
import('../worker/war.mjs').then(({ War, AWAY, KEEP }) => {
  const go = { seed: 1 },
    make = (o = {}, now = 0) => new War({ w: 'x', go, seats: ['a', 'b', 'c'], ...o }, 'a', now),
    cmds = (l) =>
      l
        .flatMap((m) => m.l || [])
        .map(([i, c]) => i + c[0])
        .join();
  {
    const w = make(),
      out = [];
    for (let t = 25; t <= 5000; t += 25) {
      if (t % 1000 === 0) w.heard.fill(t);
      out.push(...w.due(t));
    }
    ok('fifty turns in five seconds, each once', out.length === 50 && out.every((m, i) => m.t === i + 1));
  }
  {
    const w = make();
    w.command(1, 1, ['go']);
    w.command(1, 1, ['go']);
    w.command(1, 3, ['late']);
    w.command(1, 2, ['put']);
    w.command(2, 1, ['ai']);
    w.command(2, 1, ['me']);
    w.command(2, 1, 'x');
    ok(
      'commands count once and in order, and nobody can hand over a seat by hand',
      cmds(w.due(200)) === '1go,1put',
    );
  }
  {
    const w = make(),
      all = [];
    let t = 0;
    const until = (end, who) => {
      for (; t < end; t += 100) {
        for (const i of who) w.heard[i] = t;
        all.push(...(w.due(t) || []));
      }
    };
    until(AWAY - 500, [0, 1]);
    ok('a short silence changes nothing', cmds(all) === '');
    until(AWAY + 1000, [0, 1]);
    ok(
      'after a long one the computer plays, and the clock never stopped',
      cmds(all) === '2ai' && all.length >= (AWAY + 900) / 100 - 1,
    );
    w.command(2, 1, ['go']);
    w.back(2);
    w.back(2);
    w.command(2, 1, ['put']);
    until(AWAY + 1500, [0, 1, 2]);
    ok('until they are back', cmds(all) === '2ai,2me,2put');
    const n = w.turn;
    until(t + AWAY + 200, []);
    ok(
      'with nobody there it waits, and hands no more seats to the computer',
      w.due(t) === null && w.gone.size === 0,
    );
    w.wake(t);
    w.heard[0] = t;
    ok('and goes on from there', w.due(t + 100)[0].t === w.turn && w.turn > n);
  }
  {
    const w = make();
    w.due(100);
    const l = w.due(9000);
    ok('after a hold-up of its own it does not rush', l.length === 1);
  }
  {
    const w = make({
        turn: 100,
        low: 40,
        eras: [['one', 0]],
        log: [
          [50, 0, ['go']],
          [90, 1, ['put']],
        ],
      }),
      e = w.eras.at(-1)[0];
    w.due(1);
    for (let t = 100; t <= 3000; t += 100) w.due(t);
    ok(
      'a war that was opened again knows who can go on from where',
      w.fits('one', 95) &&
        w.fits('one', 100) &&
        !w.fits('one', 101) &&
        w.fits(e, 110) &&
        !w.fits(e, w.turn + 1) &&
        !w.fits('one', 39) &&
        !w.fits('other', 95),
    );
    ok('and sends just what was missed', w.since(60).log.length === 1);
  }
  {
    const w = make();
    let t = 0;
    for (let i = 1; i < 2500; i++) {
      t += 100;
      w.heard.fill(t);
      w.command(0, i, ['go', 'y'.repeat(2500)]);
      w.due(t);
    }
    ok(
      `the past is forgotten when it gets long (${(w.size / 1e6).toFixed(1)} MB kept)`,
      w.size <= KEEP &&
        w.low > 0 &&
        w.log[0][0] > w.low &&
        !w.fits(w.eras[0][0], w.low - 1) &&
        w.fits(w.eras[0][0], w.low),
    );
  }
  {
    const w = make({ turn: 500 });
    ok(
      'equal fingerprints are fine',
      !w.mark(0, 440, 7, 3) && !w.mark(1, 440, 7, 3) && !w.mark(2, 440, 7, 3),
    );
    w.mark(0, 480, 1, 3);
    w.mark(1, 480, 2, 3);
    const bad = w.mark(2, 480, 2, 3);
    ok('most votes decide who is out of step', bad.off.join() === '0' && bad.good === 1);
    w.mark(1, 440, 2, 2);
    const two = w.mark(0, 440, 1, 2);
    ok('between two, the first seat is right', two.off.join() === '1' && two.good === 0);
  }
  {
    const o = { w: 'x', go, seats: ['a', 'b'] },
      bad = [
        { seats: ['b'] },
        { turn: -1 },
        { done: [1] },
        { gone: [2] },
        { log: [[1, 0, ['go']]] },
        {
          turn: 5,
          log: [
            [3, 0, ['go']],
            [2, 0, ['go']],
          ],
        },
        { turn: 5, log: [[3, 7, ['go']]] },
        { turn: 5, eras: [['e', 9]] },
        { go: 0 },
      ];
    ok(
      'a broken war is not opened',
      War.good(o, 'a') &&
        War.good({ ...o, turn: 5, done: [1, 0], gone: [1], log: [[3, 0, ['go']]], eras: [['e', 2]] }, 'a') &&
        bad.every((b) => !War.good({ ...o, ...b }, 'a')) &&
        !War.good(null, 'a'),
    );
  }
});
