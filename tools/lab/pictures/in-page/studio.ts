// Draws scenes in a page of the game, with nothing but what the game itself has put there (src/debug.ts). It is served to the page as it is,
// without its types, and what it imports as well (pages.ts). That must be other modules of tools/lab/pictures/.
import type { Picture, PieceName } from '../../../../src/render/types.ts';
import type { State } from '../../../../src/sim/types.ts';
import type { SceneInPage, SmallPicture, Sums } from '../kinds.ts';
import { cameras } from './cameras.ts';
import { extras } from './extras.ts';
import type { Held } from './hold-still.ts';
import { focusOf, type Stage } from './stage.ts';

declare global {
  interface Window {
    /** Set by hold-still.ts. */
    held: Held;
  }
}

/** Seconds of the war in one step of it. */
const STEP = 1 / 30;
/** For how long the page keeps a place that was tapped, in seconds. */
const PING_SECONDS = 0.7;

const PIECES: PieceName[] = [
  ...(['base', 'barracks', 'castle', 'wall', 'strike', 'post', 'hive', 'quarry', 'tent'] as const),
  ...(['palace', 'tower', 'manor', 'gate', 'coach', 'crown', 'wagon', 'trolley', 'jar', 'cart'] as const),
];
const CONTENTS: Picture[] = ['wagon', 'siege', 'reinforce', 'strike', 'rush', 'turncoat', 'aim'];

const canvas = document.createElement('canvas');
const g = canvas.getContext('2d', { willReadFrequently: true })!; // it has no other kind of context
let stage: Stage;

/** A sum of some bytes: the same for the same ones, and for no others. */
async function sumOf(bytes: BufferSource) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Lets time go by until the next frame. */
function advance() {
  const { scene, s, view, index } = stage;
  const last = view.now;
  view.now += scene.dt;
  self.held.clock.now += scene.dt * 1000;
  view.lerp = (index * 0.37) % 1;
  for (let i = 0; i < scene.steps; i++) {
    Sim.step(s, STEP);
    AI.step(s, STEP, 'normal');
    if (Campaign.isMissionWar(s)) Campaign.step(s, STEP);
  }
  view.pings = view.pings.filter((ping) => last - ping.t < PING_SECONDS);
}

/** Puts up a scene. */
export function begin(scene: SceneInPage, war: string) {
  self.held.again();
  self.held.clock.perLook = scene.slow ?? 0;
  const s: State = Sim.fit(JSON.parse(war));
  s.ev.length = 0;
  canvas.width = scene.width * scene.dpr;
  canvas.height = scene.height * scene.dpr;
  const view = {
    ...{ cam: { x: 0, y: 0, z: 1 }, me: 0, now: 100, lerp: 0, night: false, calm: false },
    ...{ sel: new Set<number>(), pings: [], gather: null, ghost: null },
    ...scene.view,
  };
  stage = { scene, s, view, index: 0, focus: focusOf(s) };
  Render.clear();
}

/** Draws the next picture. */
export async function frame(): Promise<Sums> {
  const { scene, s, view, index } = stage;
  if (index) advance();
  const share = scene.frames > 1 ? index / (scene.frames - 1) : 0;
  Object.assign(view.cam, cameras[scene.camera](stage, share));
  for (const name of scene.show ?? []) extras[name](stage);
  const war = JSON.stringify(s);
  Render.draw(g, s, { ...view, W: scene.width, H: scene.height, dpr: scene.dpr });
  if (JSON.stringify(s) !== war) throw new Error('Drawing has changed the war');
  s.ev.length = 0;
  stage.index++;
  const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
  return { picture: await sumOf(data), war: await sumOf(new TextEncoder().encode(war)) };
}

/** The last picture, as an address that holds all of it. */
export const picture = () => canvas.toDataURL();

/** The small pictures of the menus. */
export const smallPictures = (): SmallPicture[] => [
  ...PIECES.map((name): SmallPicture => [`icon ${name}`, Render.icon(name)]),
  ...CONTENTS.map((name): SmallPicture => [`contents ${name}`, Render.contents(name).toDataURL()]),
  ['LINES', JSON.stringify(Render.LINES)],
];
