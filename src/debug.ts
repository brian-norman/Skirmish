// Puts the game's modules on globalThis, for the tests and the console, and for nothing else: a module's names cannot be
// reached from outside it. The game itself must import what it needs, and never read these.
import * as AI from './ai.ts';
import * as Campaign from './campaign.ts';
import * as Coach from './coach.ts';
import * as Faces from './faces.ts';
import * as Guide from './guide.ts';
import { Music } from './music.ts';
import { Net } from './net.ts';
import { Relay } from './relay-client.ts';
import type { Level } from './protocol.ts';
import * as Render from './render.ts';
import type { Camera, View } from './render/types.ts';
import * as Sim from './sim.ts';
import * as Songs from './songs.ts';
import type { State, PlayerId, SavedState } from './sim/types.ts';
import { Stats } from './stats.ts';
import * as Lesson from './tutorial.ts';

const modules = {
  AI,
  Campaign,
  Coach,
  Faces,
  Guide,
  Lesson,
  Music,
  Net,
  Relay,
  Render,
  Sim,
  Songs,
  Stats,
};

/** The war on the screen, and what the tests need of the page around it. main.ts makes it. */
export interface GameOnScreen {
  readonly s: State;
  /** The seat of whoever looks at it. */
  readonly me: PlayerId;
  /** Still flying in from the whole map. */
  readonly opening: boolean;
  readonly cam: Camera;
  readonly view: View;
  /** Puts another war on the screen and plays it, at the usual speed unless told. */
  begin(state: SavedState, level: Level, speed?: number): void;
  /** Shows the morning cards. */
  dawn(): void;
}

/** Makes the modules, and the game as `__game`, reachable by name. */
export function expose(game: GameOnScreen) {
  Object.assign(globalThis, modules, { __game: game });
}
