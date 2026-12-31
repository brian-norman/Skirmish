// What page tests need again and again inside the page, where nothing can be imported. game-page.ts and online/table.ts put it there
// before the game starts, and a test calls it as `self.tools.…` in what it evaluates.
import type { Mission, MissionId } from '../../src/campaign/state.ts';
import type { PlayerId, Point, Struct, Troop } from '../../src/sim/types.ts';

export interface PageTools {
  /** The first base of a player who has one. */
  baseOf(seat: PlayerId): Struct;
  /** Has a troop stand somewhere at once, with nowhere to go. */
  put(troop: Troop, x: number, y: number): void;
  /** Has troops stand in rows from a place on, `apart` from each other, and none of them on the way anywhere. */
  lineUp(troops: Troop[], x: number, y: number, perRow: number, apart: number): void;
  /** Where on the screen a place on the map is. */
  toScreen(x: number, y: number): Point;
  /** Where on the map a place on the screen is. */
  toMap(x: number, y: number): Point;
  /** What the mission on the screen keeps, which must be the one with this id. */
  mission<Id extends MissionId>(id: Id): Mission<Id>;
  /** Presses a button, also one that a person could not reach now. */
  press(selector: string): void;
  /** What an element says. */
  textOf(selector: string): string;
}

// In the page, before anything of the game's.
export function installPageTools() {
  const element = (selector: string) => document.querySelector<HTMLElement>(selector)!;
  const put: PageTools['put'] = (troop, x, y) => {
    troop.x = x;
    troop.px = x;
    troop.tx = x;
    troop.y = y;
    troop.py = y;
    troop.ty = y;
  };
  self.tools = {
    baseOf: (seat) => __game.s.structs.find((struct) => struct.k === 'base' && struct.o === seat)!,
    put,
    lineUp(troops, x, y, perRow, apart) {
      for (const [i, troop] of troops.entries()) {
        put(troop, x + (i % perRow) * apart, y + Math.floor(i / perRow) * apart);
        troop.moving = false;
      }
    },
    toScreen(x, y) {
      const { cam } = __game;
      return [(x - cam.x) * cam.z + innerWidth / 2, (y - cam.y) * cam.z + innerHeight / 2];
    },
    toMap(x, y) {
      const { cam } = __game;
      return [(x - innerWidth / 2) / cam.z + cam.x, (y - innerHeight / 2) / cam.z + cam.y];
    },
    mission: <Id extends MissionId>(id: Id) => {
      const { mission } = __game.s;
      if (mission?.id !== id) throw new Error(`the mission is ${mission?.id} and not ${id}`);
      // `as`: TypeScript does not learn from comparing the ids which of the missions it is.
      return mission as Mission<Id>;
    },
    press: (selector) => element(selector).click(),
    textOf: (selector) => element(selector).textContent,
  };
}
