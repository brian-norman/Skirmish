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
import * as Render from './render.ts';
import * as Sim from './sim.ts';
import * as Songs from './songs.ts';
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

// game: the war on the screen, as main.ts sees it: its state, the camera and the view.
export function expose(game: object) {
  Object.assign(globalThis, modules, { __game: game });
}
