// Which reports about a war are sent, when, and what is in them (src/stats.ts). .claude/rules/stats.md says what players are promised.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as AI from '../../../src/ai.ts';
import type { StatEnd } from '../../../src/protocol.ts';
import * as Sim from '../../../src/sim.ts';
import type { WarFacts } from '../../../src/stats.ts';
import { readReport } from '../../../worker/stat-report.ts';
import { emptyWar } from '../sim/small-war.ts';
import { pretendPage } from './pretend-page.ts';

const ME = 0;
const solo: WarFacts = { mode: 'solo', people: 1, rivals: 1, level: 'normal', mission: null };
const lost: StatEnd = { won: false, days: 3, kills: 12, taken: 2, gave: false };

/** The module as a page that was just opened has it, which has not looked up its number yet. */
async function freshStats() {
  vi.resetModules();
  const { Stats } = await import('../../../src/stats.ts');
  return Stats;
}
let Stats: Awaited<ReturnType<typeof freshStats>>;
beforeEach(async () => {
  Stats = await freshStats();
});
afterEach(() => vi.unstubAllGlobals());

describe('when a report is sent', () => {
  test('one at the start, one at the end, and none twice', () => {
    const { sent } = pretendPage();
    const s = emptyWar();

    const war = Stats.start(solo);
    Stats.watch(war, s, ME, 1);
    Stats.end(war, lost, s);
    Stats.end(war, lost, s);
    Stats.away(war, s, 'hidden');
    Stats.away(war, s, 'menu');
    Stats.away(war, s, 'new');

    expect(
      sent.map(({ report }) => Object.keys(report).filter((key) => key === 'so' || key === 'end')),
    ).toEqual([[], ['end', 'so']]);
  });

  test('at most one a day while somebody looks away, from the first day on', () => {
    const { sent } = pretendPage();
    const s = emptyWar();
    const war = Stats.start(solo);
    Stats.watch(war, s, ME, 1);

    const reportsAfter = [0, 0, 1, 1, 2].map((day) => {
      s.day = day;
      Stats.away(war, s, 'hidden');
      return sent.length - 1;
    });

    expect(reportsAfter).toEqual([1, 1, 2, 2, 3]);
  });

  test.each(['menu', 'new'] as const)('one every time somebody leaves by "%s"', (quit) => {
    const { sent } = pretendPage();
    const s = emptyWar();
    const war = Stats.start(solo);
    Stats.watch(war, s, ME, 1);

    Stats.away(war, s, 'hidden');
    Stats.away(war, s, quit);
    Stats.away(war, s, quit);
    Stats.away(war, s, 'hidden');

    expect(sent.map(({ report }) => report.quit)).toEqual([undefined, 'hidden', quit, quit]);
  });

  test('none on the way before the war was ever seen', () => {
    const { sent } = pretendPage();
    const s = emptyWar();
    const war = Stats.start(solo);
    s.day = 2;

    Stats.act(war);
    Stats.away(war, s, 'menu');

    expect(sent).toHaveLength(1);
  });

  test('none about a war that is not counted', () => {
    const { sent } = pretendPage();
    const s = emptyWar();

    Stats.watch(null, s, ME, 1);
    Stats.pick(null, 'wall', 'castle');
    Stats.act(null);
    Stats.away(null, s, 'hidden');
    Stats.end(null, lost, s);

    expect(sent).toEqual([]);
  });

  test.each([
    { what: 'a file on disk', page: { protocol: 'file:' } },
    { what: 'a browser driven by a script', page: { webdriver: true } },
  ])('none from $what', ({ page }) => {
    const { sent } = pretendPage(page);

    Stats.start(solo);

    expect(sent).toEqual([]);
  });

  test('and one that fails is forgotten', () => {
    const { sent } = pretendPage({ offline: true });

    expect(() => Stats.start(solo)).not.toThrow();
    expect(sent).toHaveLength(1);
  });
});

describe('what is sent', () => {
  test('goes to the server, and gets away while the page closes', () => {
    const { sent } = pretendPage();

    Stats.start(solo);

    expect(sent[0].url).toBe('/stat');
    expect(sent[0].options).toMatchObject({ method: 'POST', keepalive: true });
  });

  test('is a tiny war from its start to its end', () => {
    const { sent } = pretendPage({ savedNumber: 'browser0' });
    const s = emptyWar();
    s.players[1].temper = 'raider';
    Sim.addTroop(s, ME, 100, 100);

    const war = Stats.start({ ...solo, war: 'thiswar0' });
    s.t = 20;
    s.day = 1;
    s.ev = [
      { k: 'day', day: 1 },
      { k: 'die', x: 0, y: 0, o: ME },
    ];
    Stats.watch(war, s, ME, 0.6);
    Stats.pick(war, 'castle', 'wall');
    Stats.act(war);
    s.t = 90;
    s.ev = [{ k: 'out', x: 0, y: 0, who: ME, by: 1, gave: false }];
    Stats.watch(war, s, ME, 30);
    Stats.end(war, lost, s);

    const start = { ...solo, war: 'thiswar0', player: 'browser0', device: 'desktop' };
    expect(sent.map(({ report }) => report)).toEqual([
      start,
      {
        ...start,
        end: lost,
        so: {
          seconds: 90,
          played: 31,
          quiet: 70,
          foes: 1,
          map: null,
          picks: 'cw',
          tempers: 'raider',
          beat: 'raider',
          two: null,
          acts: 1,
          stand: '1.0',
          story: '1.0.0.0,0.0.0.0',
        },
      },
    ]);
  });

  test('is told from the seat of whoever plays, but never which seat that is', () => {
    const { sent } = pretendPage();
    const s = emptyWar();
    const seat = 1;
    Sim.addTroop(s, seat, 100, 100);
    const war = Stats.start(solo);
    Stats.watch(war, s, seat, 1);

    Stats.away(war, s, 'menu');
    Stats.end(war, lost, s);

    expect(war.me).toBe(seat);
    expect(sent.map(({ report }) => report.so?.stand)).toEqual([undefined, '1.0', '1.0']);
    for (const { report } of sent) expect(textsIn(report)).not.toContain('me');
  });

  test('is counted in the war itself, which can be saved and gone on with', () => {
    const { sent } = pretendPage();
    const s = emptyWar();
    const war = Stats.start(solo);
    Stats.watch(war, s, ME, 2);

    const resumed = structuredClone(war);
    Stats.watch(resumed, s, ME, 3);
    Stats.end(resumed, lost, s);

    expect(resumed).toEqual(JSON.parse(JSON.stringify(resumed)));
    expect(sent[1].report.so?.played).toBe(5);
  });

  test.each([
    { device: 'desktop', page: { touch: false, screen: { width: 390, height: 844 } } },
    { device: 'phone', page: { touch: true, screen: { width: 390, height: 844 } } },
    { device: 'phone', page: { touch: true, screen: { width: 844, height: 390 } } },
    { device: 'tablet', page: { touch: true, screen: { width: 820, height: 1180 } } },
  ])('$device, for $page', ({ device, page }) => {
    const { sent } = pretendPage(page);

    Stats.start(solo);

    expect(sent[0].report.device).toBe(device);
  });
});

describe('the number of a browser', () => {
  test('is the one it was given before', () => {
    const { sent } = pretendPage({ savedNumber: 'abcdef0123456789' });

    Stats.start(solo);

    expect(sent[0].report.player).toBe('abcdef0123456789');
  });

  test.each([undefined, 'Not A Number', 'short'])('is new and saved if there was %s', (savedNumber) => {
    const { sent, saves } = pretendPage({ savedNumber });

    Stats.start(solo);

    expect(sent[0].report.player).toMatch(/^[0-9a-f]{32}$/);
    expect(saves.get('skirmish.player')).toBe(sent[0].report.player);
  });

  test('stays the same for as long as the page is open where nothing can be saved', () => {
    const { sent } = pretendPage({ noStorage: true });

    Stats.start(solo);
    Stats.start(solo);

    expect(sent[0].report.player).toMatch(/^[0-9a-f]{32}$/);
    expect(sent[1].report.player).toBe(sent[0].report.player);
    expect(sent[1].report.war).not.toBe(sent[0].report.war);
  });
});

/** Every text anywhere inside a value, names of fields included. */
function textsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, inside]) => [name, ...textsIn(inside)]);
}

describe('whole wars', () => {
  const NAMES = ['Alice Example', 'Bob', 'Zoë'];
  const ROOM = 'QXWZ';
  const STEP = 1 / 30;
  const STEPS_IN_FRAME = 10;

  /** A war of three people in a room, all played by the computer, and watched and reported by each of them. */
  function playOnline() {
    const page = pretendPage({ savedNumber: 'browser0' });
    vi.stubGlobal('location', {
      protocol: 'https:',
      hash: `#${ROOM}`,
      href: `https://game.example/#${ROOM}`,
    });
    const s = Sim.create({ players: NAMES.length, seed: 9, human: false });
    NAMES.forEach((name, seat) => (s.players[seat].name = name));
    const facts: WarFacts = {
      mode: 'online',
      people: 3,
      rivals: 2,
      level: null,
      mission: null,
      war: 'thiswar0',
    };
    const wars = NAMES.map(() => Stats.start(facts));

    while (s.over === null && s.day < 40) {
      for (let i = 0; i < STEPS_IN_FRAME; i++) {
        AI.step(s, STEP, 'normal');
        Sim.step(s, STEP);
      }
      wars.forEach((war, seat) => {
        Stats.watch(war, s, seat, STEP * STEPS_IN_FRAME);
        Stats.away(war, s, 'hidden');
      });
      s.ev = [];
    }
    wars.forEach((war, seat) => Stats.end(war, { ...lost, won: s.over === seat, days: s.day + 1 }, s));
    return page.sent.map(({ report }) => report);
  }

  test('nothing in any report says who played or in which room', () => {
    const reports = playOnline();

    expect(reports.length).toBeGreaterThan(2 * NAMES.length);
    for (const text of reports.flatMap(textsIn)) {
      for (const secret of [...NAMES, ROOM]) expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
    }
  });

  test('the server stores every report as it was sent', () => {
    const now = 1_800_000_000;

    for (const report of playOnline()) {
      const row = readReport(JSON.stringify(report), now);
      expect(row).toMatchObject({
        mode: 'online',
        quit: report.quit ?? null,
        ...report.so,
        days: report.end?.days ?? null,
      });
    }
  });
});
