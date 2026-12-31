// An open field to draw walls on, with the war standing still. walls.test.ts draws, and this lays out the field and looks at what was built.
import type { Page } from '@playwright/test';
import type { PlayerId, Point, Rubble, WallId } from '../../../src/sim/types.ts';

// A wall that stands already, from the middle of the field, and whose it is if it is not the player's.
export type Standing = [...Rubble, owner?: PlayerId];

// What came of a line that was drawn.
export interface Built {
  // How many pieces.
  pieces: number;
  // They are the ones that were shown before the hand was lifted.
  asShown: boolean;
  // Nobody gets through at the places that were asked about.
  closed: boolean;
  // To how many walls or ends the line was joined while it was drawn.
  joins: number | undefined;
  // How many pieces are left in the tray.
  left: number;
}

// What the page is asked about the field.
export interface WallField {
  middle: Point;
  // The walls that stood before anything was drawn.
  before: Set<WallId>;
  // The pieces of the line that is being drawn, but for those that cannot be built, as text.
  shown(): string[];
  joins(): number | undefined;
  result(shown: string[], joins: number | undefined, mustBeClosed: Point[]): Built;
}

// In the page. Only once the game is there.
function layField(zoom: number) {
  type Wall = (typeof __game.s.walls)[number];
  type Ends = Pick<Wall, 'x1' | 'y1' | 'x2' | 'y2'>;
  __game.begin(Sim.create({ players: 2, seed: 7 }), 'easy', 0);
  const { s, cam, view } = __game;
  const middle: Point = [s.w / 2, s.h / 2];
  s.troops = s.troops.filter((troop) => troop.o);
  s.walls = [];
  for (const ground of ['woods', 'hills', 'river', 'bridges', 'coast', 'lakes', 'drops'] as const) {
    s[ground] = [];
  }
  s.structs = s.structs.filter(({ x, y }) => Math.hypot(x - middle[0], y - middle[1]) > 260);
  [cam.x, cam.y] = middle;
  cam.z = zoom;

  const asText = ({ x1, y1, x2, y2 }: Ends) => [x1, y1, x2, y2].join();
  const plan = () => (view.ghost?.k === 'wall' ? view.ghost : null);
  const distance = (x: number, y: number, wall: Ends) =>
    Sim.segDist(x, y, wall.x1, wall.y1, wall.x2, wall.y2);
  const fromItsEnds = (a: Ends, b: Ends) => Math.min(distance(a.x1, a.y1, b), distance(a.x2, a.y2, b));
  const gapBetween = (a: Ends, b: Ends) => Math.min(fromItsEnds(a, b), fromItsEnds(b, a));
  // Nobody gets through between two walls nearer than twice their thickness.
  const narrow = Sim.RULES.wall.thick * 2 - 4;

  self.field = {
    middle,
    before: new Set(),
    shown: () => (plan()?.plan ?? []).filter((piece) => !piece.why).map(asText),
    joins: () => plan()?.joins.length,
    result(shown, joins, mustBeClosed) {
      const { walls, players } = __game.s;
      const built = walls.filter(({ id }) => !this.before.has(id));
      // At each place, some new wall and some other one must come that close.
      const isClosed = ([x, y]: Point) => {
        const near = walls.filter((wall) => distance(middle[0] + x, middle[1] + y, wall) < 20);
        return near.some((a) => built.includes(a) && near.some((b) => b !== a && gapBetween(a, b) < narrow));
      };
      return {
        pieces: built.length,
        asShown: built.map(asText).join(';') === shown.join(';'),
        closed: mustBeClosed.every(isClosed),
        joins,
        left: players[0].inv.wall,
      };
    },
  };
}

export async function openField(page: Page, zoom: number) {
  await page.evaluate(layField, zoom);
  await page.waitForTimeout(150);
}

// Puts up these walls and no others, and fills the tray.
export const prepare = (page: Page, walls: Standing[], inTray: number) =>
  page.evaluate(
    ([standing, pieces]) => {
      const { s } = __game;
      const [x, y] = self.field.middle;
      s.walls = [];
      for (const [x1, y1, x2, y2, owner = 0] of standing) {
        Sim.addWall(s, owner, x + x1, y + y1, x + x2, y + y2);
      }
      self.field.before = new Set(s.walls.map(({ id }) => id));
      s.players[0].inv.wall = pieces;
    },
    [walls, inTray] as const,
  );
