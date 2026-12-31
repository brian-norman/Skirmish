// Draws a Sim state to a canvas. Reads the state, never changes it.
import * as Campaign from './campaign.ts';
import type { Costume, Site } from './campaign/types.ts';
import * as Sim from './sim.ts';
import * as Lesson from './tutorial.ts';
import type {
  Box,
  CrateLook,
  Dot,
  Effect,
  Flash,
  Frame,
  Halo,
  InkedPiece,
  Lamp,
  Lights,
  Lunge,
  Palette,
  Picture,
  PieceLook,
  PieceName,
  PlayerColour,
  Regions,
  Relief,
  Scene,
  Shores,
  Sky,
  Terrace,
  Tiles,
  Trees,
} from './render/types.ts';
import type { Seen, SeenEvent, SeenWar } from './seen.ts';
import type {
  Bridge,
  Circle,
  Drop,
  DropKind,
  Outline,
  PlayerId,
  Point,
  Struct,
  StructId,
  StructKind,
  Troop,
  TroopId,
  WallId,
} from './sim/types.ts';

export type * from './render/types.ts';

const { RULES } = Sim;
const TAU = Math.PI * 2;

// Player colours, in the flat inks of a transit map. `on` is the text colour that reads on top.
const LINES: PlayerColour[] = [
  { name: 'Blue', c: '#0b6fc4', on: '#fff' },
  { name: 'Red', c: '#d92b26', on: '#fff' },
  { name: 'Yellow', c: '#f5b60a', on: '#1d1d1b' },
  { name: 'Green', c: '#0b8449', on: '#fff' },
  { name: 'Purple', c: '#8f3f9e', on: '#fff' },
  { name: 'Pink', c: '#f07fae', on: '#1d1d1b' },
  { name: 'Orange', c: '#f07d00', on: '#1d1d1b' },
  { name: 'Turquoise', c: '#14b0bd', on: '#1d1d1b' },
];
const DAY: Palette = {
  land: '#f7f6f1',
  off: '#e6e4dc',
  water: '#b5d9e8',
  shoal: '#dcedf3',
  foam: '#f4fafc',
  bank: '#d3c29a',
  shore: '#a48c5f',
  deck: '#ecdcb6',
  beam: '#a98c5d',
  ink: '#1d1d1b',
  paper: '#ffffff',
  none: '#aeaba2',
  no: '#d92b26',
  moss: '197,218,160',
  heath: '232,208,146',
  wood: '#d5e3c3',
  copse: '#7d9f6a',
  tree: ['#a5c48e', '#7fa56d'],
  bark: '#8a7350',
  hill: ['#efe6cc', '#e8d8b0', '#e0c992'],
  cliff: ['#cdb789', '#c0a470', '#b3925a'],
  crag: '#97794a',
  tuft: '#b0a263',
  shade: 0.1,
};
const NIGHT: Palette = {
  land: '#1c2226',
  off: '#12171a',
  water: '#28434f',
  shoal: '#365866',
  foam: '#5b8494',
  bank: '#4a4230',
  shore: '#80755a',
  deck: '#5b523e',
  beam: '#39332a',
  ink: '#f2f0e8',
  paper: '#1c2226',
  none: '#78807f',
  no: '#ff6f61',
  moss: '44,82,56',
  heath: '92,80,48',
  wood: '#22362b',
  copse: '#4d7259',
  tree: ['#456b52', '#30503d'],
  bark: '#54503c',
  hill: ['#30352f', '#3f4137', '#504d3e'],
  cliff: ['#4a4230', '#554a34', '#615338'],
  crag: '#80755a',
  tuft: '#6d6f52',
  shade: 0.3,
};

// What is fading on the map just now. The newest are at the end.
const fx: Effect[] = [];
// Takes this frame's events in, as effects, little movements and shaking.
function absorb(s: SeenWar, view: Frame) {
  const now = view.now;
  for (const e of s.ev) {
    if (!view.calm) {
      if (e.k === 'duel') {
        lunge.set(e.a[3], [now, e.ux, e.uy]);
        lunge.set(e.b[3], [now, -e.ux, -e.uy]);
      } else if (e.k === 'hit') rattle.set(e.id, now);
      else if (e.k === 'spawn') beat.set(e.id, now);
    }
    if (e.k === 'duel') {
      // one pair of dice to a patch of ground, or a melee vanishes under them. Of those rolled at once, golden ones are shown first
      const near = (q: Effect) => q.k === 'duel' && Math.abs(q.x - e.x) < 44 && Math.abs(q.y - e.y) < 40;
      if (e.trump) {
        for (let i = fx.length - 1; i >= 0; i--) {
          if (fx[i].t === now && !fx[i].trump && near(fx[i])) fx.splice(i, 1);
        }
      }
      if (fx.length < 260 && !fx.some((q) => near(q) && now - q.t < q.d * 0.8)) {
        fx.push({ ...e, t: now, d: 0.48 });
      }
    } else if (e.k === 'die') {
      if (fx.length < 360) fx.push({ ...e, t: now, d: 0.4 });
    } else if (e.k === 'hit') {
      if (fx.length < 200) fx.push({ ...e, t: now, d: 0.2 });
    } else if (e.k === 'take' || e.k === 'break' || e.k === 'build') {
      fx.push({ ...e, t: now, d: e.k === 'take' ? 0.9 : 0.5 });
    } else if (e.k === 'stand' && e.on) fx.push({ ...e, t: now, d: 1 });
    else if (e.k === 'boom' || e.k === 'open') fx.push({ ...e, t: now, d: e.k === 'boom' ? 0.8 : 1.6 });
    else if (e.k === 'turn') fx.push({ ...e, t: now, d: 0.7 });
    else if (e.k === 'out') fx.push({ ...e, o: e.by, t: now, d: 1.5 });
    // Weight: how hard the ground shakes, less when it is somebody else's trouble off screen.
    if (view.me === null || view.calm || e.x === undefined) continue;
    const seen =
      Math.abs(e.x - view.cam.x) < view.W / 2 / view.cam.z + 80 &&
      Math.abs(e.y! - view.cam.y) < view.H / 2 / view.cam.z + 80;
    const mine = e.o === view.me || e.was === view.me;
    const hit =
      e.k === 'out'
        ? 16
        : e.k === 'boom'
          ? 11
          : e.k === 'take' && e.b === 'base'
            ? 12
            : e.k === 'take' && mine
              ? 4
              : e.k === 'break'
                ? 2
                : 0;
    if (hit) motion.shake = Math.min(18, Math.max(motion.shake, hit * (seen ? 1 : 0.25)));
    if ((e.k === 'take' && e.b === 'base' && seen) || e.k === 'out') burst(e, e.k === 'out' ? 54 : 30, now);
  }
}
let was = 0; // when the last frame was
// Little movements that belong to the picture, not the war: arriving, hopping to an order, lunging in a duel.
const motion = {
  shake: 0, // how far the ground shakes, in pixels
  firstSeen: new WeakMap<object, number>(), // when each thing was first seen
  hopAt: new WeakMap<object, number>(), // when each troop hops
};
const lunge = new Map<TroopId, Lunge>();
const rattle = new Map<WallId, number>(); // when each wall was last struck
const beat = new Map<StructId, number>(); // when each building last trained a troop
const shoreside = new WeakMap<object, boolean>(); // castles whose reach ends at the shore
const back = (u: number) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2; // overshoots a little, then settles
// How long ago it was first seen. Now, if this is the first time.
const age = (o: object, now: number) => {
  let t = motion.firstSeen.get(o);
  if (t === undefined) motion.firstSeen.set(o, (t = now));
  return now - t;
};
/** Makes troops hop, one after another, because they were picked up or have an order. `now` is `View.now`. */
function hop(list: readonly Seen<Troop>[], now: number): void {
  list.forEach((t, i) => motion.hopAt.set(t, now + Math.min(0.12, i * 0.003)));
}
// `n` bits fly off where a building was taken or somebody is out
function burst(e: Extract<SeenEvent, { k: 'take' | 'out' }>, n: number, now: number) {
  for (let i = 0; i < n && fx.length < 420; i++) {
    const a = Math.random() * TAU;
    const v = 90 + Math.random() * (n > 40 ? 420 : 230);
    fx.push({
      k: 'bit',
      x: e.x,
      y: e.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: 3 + Math.random() * 6,
      o: i % 3 && e.k === 'out' ? e.who : e.k === 'out' ? e.by : e.o,
      t: now,
      d: 0.7 + Math.random() * 0.6,
    });
  }
}
// The pieces, in map units around 0, 0. The body takes its owner's colour and a thick ink line, a gap shows paper through it,
// and `line` is more ink. The map, the tray and the morning cards all draw from here. Walls on the map are plain lines.
const PIECES: Record<PieceName, PieceLook> = {
  base: {
    body: 'M29 0A29 29 0 1 1 -29 0A29 29 0 1 1 29 0Z',
    gap: 'M0 -18L5.1 -6L18.1 -4.9L8.2 3.7L11.2 16.4L0 9.6L-11.2 16.4L-8.2 3.7L-18.1 -4.9L-5.1 -6Z',
  }, // a star, like a capital on a map
  barracks: {
    body: 'M-23 15V-4L0 -17L23 -4V15Z',
    gap: 'M-17 12V4A4 4 0 0 1 -9 4V12ZM-4 12V4A4 4 0 0 1 4 4V12ZM9 12V4A4 4 0 0 1 17 4V12Z',
  }, // a long hall with three doors
  castle: {
    body: 'M-19 18V-18H-14.5V-8.5H-2.2V-18H2.2V-8.5H14.5V-18H19V18Z',
    gap: 'M-6.5 15V7A6.5 6.5 0 0 1 6.5 7V15Z',
  },
  wall: { body: 'M-22 -13H22V13H-22Z', line: 'M-22 0H22M-7 -13V0M9 -13V0M-14 0V13M1 0V13M15 0V13' },
  strike: {
    body: 'M0 -10L-10 -14V-24L0 -19L10 -24V-14ZM0 22C-6 22 -11 12 -11 4C-11 -4 -7 -11 0 -11C7 -11 11 -4 11 4C11 12 6 22 0 22Z',
    shine: 'M-5 4Q-5 -1 -2.5 -4',
    turn: 35,
  }, // a falling bomb
  // Places and things of the campaign (`look` in campaign.ts says what wears which, or shows it beside a task). `size` is how much bigger they are on the map, `label` where the contents are drawn.
  post: {
    size: 1.3,
    body: 'M-15 19V1H-22L0 -21L5 -16V-22H12V-9L22 1H15V19Z',
    gap: 'M-6.5 16V5A6.5 6.5 0 0 1 6.5 5V16Z',
    line: 'M2.5 9V10',
  }, // a cottage that is mostly door
  hive: {
    size: 1.4,
    body: 'M-16 19A4.9 4.9 0 0 1 -16 9.2H-18A4.9 4.9 0 0 1 -18 -.6H-14A4.9 4.9 0 0 1 -14 -10.4H-7A4.9 4.9 0 0 1 -7 -20.2H7A4.9 4.9 0 0 1 7 -10.4H14A4.9 4.9 0 0 1 14 -.6H18A4.9 4.9 0 0 1 18 9.2H16A4.9 4.9 0 0 1 16 19Z',
    gap: 'M-5 16V9A5 5 0 0 1 5 9V16Z',
    line: 'M-16 9.2H-9M9 9.2H16M-14 -.6H14M-7 -10.4H7',
  }, // coils of straw
  quarry: {
    size: 1.4,
    body: 'M-23 19V7H-16V-5H-8V-17H8V-5H16V7H23V19Z',
    line: 'M-16 7H16M-8 -5H8M-8 7V19M8 7V19M0 -5V7',
  }, // cut stone, stacked
  tent: {
    size: 1.35,
    body: 'M0 -13Q8 2 25 18H-25Q-8 2 0 -13ZM0 -25L14 -20L0 -15Z',
    gap: 'M0 -1Q3 9 8 15.5H-8Q-3 9 0 -1Z',
    line: 'M0 -24V-12',
  },
  palace: {
    size: 1.9,
    body: 'M-24 19V-3Q-24 -9 -18 -14Q-12 -9 -12 -3V0H-9V-9Q-9 -17 0 -24Q9 -17 9 -9V0H12V-3Q12 -9 18 -14Q24 -9 24 -3V19Z',
    gap: 'M0 -14L1.9 -8.9L7.2 -8.6L3.1 -5.2L4.5 0L0 -2.9L-4.5 0L-3.1 -5.2L-7.2 -8.6L-1.9 -8.9ZM-4.5 16.5V9.5A4.5 4.5 0 0 1 4.5 9.5V16.5ZM-19.5 11V4.5A2.5 2.5 0 0 1 -14.5 4.5V11ZM14.5 11V4.5A2.5 2.5 0 0 1 19.5 4.5V11Z',
  }, // three domes, and the star of a base
  tower: {
    size: 1.7,
    body: 'M-13 20L-9.5 -10H-14V-23H-8V-18.5H-3V-23H3V-18.5H8V-23H14V-10H9.5L13 20Z',
    gap: 'M-4 17V11A4 4 0 0 1 4 11V17ZM-2 1V-4A2 2 0 0 1 2 -4V1Z',
  },
  manor: {
    size: 1.35,
    body: 'M-25 19V0L-16.5 -11L-9.5 -2V-11L0 -22L9.5 -11V-2L16.5 -11L25 0V19Z',
    gap: 'M-4 16V9A4 4 0 0 1 4 9V16ZM-3 -3V-10H3V-3ZM-19 11V4H-14V11ZM14 11V4H19V11Z',
  },
  gate: {
    size: 1.7,
    body: 'M-25 20V-21H-20.5V-15.5H-15.5V-21H-11V-9H11V-21H15.5V-15.5H20.5V-21H25V20Z',
    gap: 'M-7.5 17V4A7.5 7.5 0 0 1 7.5 4V17Z',
    line: 'M-2.6 -2V17M2.6 -2V17M-7 4H7M-7 10.5H7',
  }, // with its portcullis down
  coach: {
    size: 1.55,
    body: 'M-19 -13Q-19 -19 -13 -19H13Q19 -19 19 -13V6H23V11H-23V6H-19ZM-18 16A5 5 0 1 1 -8 16A5 5 0 1 1 -18 16ZM8 16A5 5 0 1 1 18 16A5 5 0 1 1 8 16Z',
    gap: 'M-13 -13H13V3H-13Z',
    line: 'M-13 -13L0 -4L13 -13',
  }, // the mail
  crown: { body: 'M-19 14L-23 -11L-11 -1L0 -18L11 -1L23 -11L19 14Z', line: 'M-18 7H18' }, // these two are only shown beside a task
  wagon: {
    body: 'M-23 -14H14V7H-23ZM14 2L24 -8M-17 15A5.5 5.5 0 1 1 -6 15A5.5 5.5 0 1 1 -17 15ZM0 15A5.5 5.5 0 1 1 11 15A5.5 5.5 0 1 1 0 15Z',
    line: 'M-23 -3.5H14M-4.5 -14V7',
  },
  trolley: {
    size: 1.5,
    body: 'M-22 4H22V10H-22ZM-17 16A4.5 4.5 0 1 1 -8 16A4.5 4.5 0 1 1 -17 16ZM8 16A4.5 4.5 0 1 1 17 16A4.5 4.5 0 1 1 8 16ZM-7 2C-15 -4 -11 -15 0 -15C5 -15 8 -12.5 9.5 -8.5L15 -15L18.5 -13L11 -1L7 2ZM-3 -18A3 3 0 1 1 3 -18A3 3 0 1 1 -3 -18Z',
    line: 'M-10 -10C-20 -14 -20 0 -11 -2M22 4L26 -7',
  }, // tea for everybody
  jar: {
    size: 1.4,
    body: 'M-14 -21H14V-13H-14ZM-12 -13H12Q19 -10 19 -3V13Q19 19 13 19H-13Q-19 19 -19 13V-3Q-19 -10 -12 -13Z',
    gap: 'M-13 -6H13V13H-13Z',
    label: [0, 3.5, 7.5],
  }, // out of the pantry, with what is in it on the label
  cart: {
    size: 1.7,
    body: 'M-10 -24H10V-18H-10ZM-9 -18H9Q14 -16 14 -10V5H-14V-10Q-14 -16 -9 -18ZM-23 5H23V11H-23ZM-18 16A5 5 0 1 1 -8 16A5 5 0 1 1 -18 16ZM8 16A5 5 0 1 1 18 16A5 5 0 1 1 8 16Z',
    gap: 'M-9.5 -13H9.5V2H-9.5Z',
    label: [0, -5.5, 5.8],
  }, // the same, on its way out
};
const INKED: Record<string, InkedPiece> = Object.fromEntries(
  Object.entries(PIECES).map(([k, p]) => [
    k,
    { body: new Path2D(p.body), gap: new Path2D(p.gap || ''), line: new Path2D(p.line || '') },
  ]),
);
/** A piece as an SVG picture, for the menus. */
const icon = (k: PieceName): string => {
  const p = PIECES[k];
  const part = (c: 'body' | 'gap' | 'line' | 'shine') => (p[c] ? `<path class="${c}" d="${p[c]}"/>` : ''); // coloured in style.css
  return `<svg class="piece${p.size ? ' fine' : ''}" viewBox="-26 -26 52 52" aria-hidden="true"><g transform="rotate(${p.turn || 0})">${(['body', 'gap', 'line', 'shine'] as const).map(part).join('')}</g></svg>`;
};
// What is in a crate, as a small picture. `aim` marks where an airstrike will land.
function prize(g: CanvasRenderingContext2D, k: Picture, x: number, y: number, r: number, c: string) {
  g.save();
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.fillStyle = g.strokeStyle = c;
  g.lineWidth = 2.6;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (k === 'reinforce') {
    for (const [i, j] of [
      [0, -5],
      [-5.5, 4],
      [5.5, 4],
    ]) {
      g.moveTo(i + 3.7, j);
      g.arc(i, j, 3.7, 0, TAU);
    }
    g.fill();
  } else if (k === 'strike') {
    g.rotate((PIECES.strike.turn! * Math.PI) / 180);
    g.scale(0.4, 0.4);
    g.lineWidth = 3;
    g.fill(INKED.strike.body);
    g.stroke(INKED.strike.body);
  } else if (k === 'aim') {
    g.arc(0, 0, 5, 0, TAU);
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      g.moveTo(i * 3, j * 3);
      g.lineTo(i * 9, j * 9);
    }
    g.stroke();
  } else if (k === 'rush') {
    for (const i of [-6, 1]) {
      g.moveTo(i, -6);
      g.lineTo(i + 6, 0);
      g.lineTo(i, 6);
    }
    g.stroke();
  } else if (k === 'siege') {
    g.lineWidth = 3.4;
    g.moveTo(-8, 8);
    g.lineTo(3, -3);
    g.stroke();
    g.beginPath();
    g.moveTo(-2, -6);
    g.lineTo(3, -10);
    g.lineTo(10, -3);
    g.lineTo(6, 2);
    g.closePath();
    g.fill();
    g.stroke();
  } // a sledgehammer
  else if (k === 'wagon') {
    g.lineWidth = 2.8;
    g.rect(-9, -6, 15, 8);
    g.moveTo(6, 0);
    g.lineTo(10, -4);
    g.stroke();
    g.beginPath();
    for (const i of [-5.5, 2.5]) {
      g.moveTo(i + 3, 5);
      g.arc(i, 5, 3, 0, TAU);
    }
    g.fill();
  } else {
    g.moveTo(-8, -3.5);
    g.lineTo(7, -3.5);
    g.moveTo(3, -7.5);
    g.lineTo(7, -3.5);
    g.lineTo(3, 0.5);
    g.moveTo(8, 4);
    g.lineTo(-7, 4);
    g.moveTo(-3, 0);
    g.lineTo(-7, 4);
    g.lineTo(-3, 8);
    g.stroke();
  }
  g.restore();
}
const GOLD = '#ffd34d';
/** The same picture by itself, for the rules page. */
const contents = (k: Picture): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  c.width = c.height = 96;
  prize(g, k, 48, 48, 30, '#1d1d1b');
  return c;
};
function crown(g: CanvasRenderingContext2D, x: number, y: number, r: number, P: Palette) {
  // gold, so it reads on every colour
  g.save();
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.beginPath();
  g.moveTo(-10, 6);
  g.lineTo(-11, -5);
  g.lineTo(-5, 0);
  g.lineTo(0, -9);
  g.lineTo(5, 0);
  g.lineTo(11, -5);
  g.lineTo(10, 6);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.strokeStyle = P.ink;
  g.stroke();
  g.fillStyle = GOLD;
  g.fill();
  g.restore();
}
function crate(g: CanvasRenderingContext2D, d: CrateLook, x: number, y: number, P: Palette, up: number) {
  // up: 1 high in the air, 0 on the ground
  if (d.k === 'wagon' && !d.box) {
    crate(g, { k: 'reinforce', box: true }, x, y - 5, P, up);
    g.fillStyle = P.paper;
    g.strokeStyle = P.ink;
    g.lineWidth = 4.5;
    g.beginPath();
    for (const i of [-13, 13]) {
      g.moveTo(x + i + 7, y + 13);
      g.arc(x + i, y + 13, 7, 0, TAU);
    }
    g.fill();
    g.stroke();
    return;
  }
  if (d.k === 'siege' && !d.grown) {
    g.save();
    g.translate(x, y);
    g.scale(1.75, 1.75);
    crate(g, { k: d.k, grown: true }, 0, 0, P, up);
    g.restore();
    return;
  }
  if (up > 0) {
    const h = y - 46;
    g.strokeStyle = P.ink;
    g.lineWidth = 2;
    g.beginPath();
    for (const i of [-24, -8, 8, 24]) {
      g.moveTo(x + i, h);
      g.lineTo(x + i * 0.35, y - 12);
    }
    g.stroke();
    g.fillStyle = P.paper;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, h, 26, Math.PI, TAU);
    g.quadraticCurveTo(x + 17, h - 7, x + 9, h);
    g.quadraticCurveTo(x, h - 7, x - 9, h);
    g.quadraticCurveTo(x - 17, h - 7, x - 26, h);
    g.closePath();
    g.fill();
    g.stroke();
  }
  if (!up) {
    g.globalAlpha = P.shade * 1.3;
    g.fillStyle = '#000';
    g.beginPath();
    g.roundRect(x - 10, y - 6, 32, 32, 6);
    g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = d.k === 'siege' ? GOLD : P.paper;
  g.strokeStyle = P.ink;
  g.lineWidth = 4.5;
  g.beginPath();
  g.roundRect(x - 15, y - 15, 30, 30, 5);
  g.fill();
  g.stroke();
  prize(g, d.k, x, y, 9, d.k === 'siege' ? '#1d1d1b' : P.ink);
}
const PRIZE: Record<DropKind, string> = {
  wagon: 'Wagon home',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};
const color = (s: SeenWar, o: PlayerId, P: Palette) => (o < 0 ? P.none : LINES[s.players[o].color].c);

function building(
  g: CanvasRenderingContext2D,
  k: PieceName,
  x: number,
  y: number,
  fill: string,
  P: Palette,
  scale = 1,
) {
  const { body, gap, line } = INKED[k];
  const n = PIECES[k].size || 1;
  scale *= n; // bigger, with ink as thick as everyone's
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = fill;
  g.fill(body);
  g.lineWidth = 6 / n;
  g.strokeStyle = P.ink;
  g.stroke(body);
  g.fillStyle = P.paper;
  g.fill(gap);
  g.lineWidth = 4 / n;
  g.stroke(line);
  g.restore();
}
// A tower going up inside its scaffolding. k: how much of it stands
function site(g: CanvasRenderingContext2D, { at: [x, y], k }: Site, fill: string, P: Palette) {
  const { size } = PIECES.tower as { size: number }; // it has one
  const top = 22 - 47 * k;
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = P.ink;
  g.save();
  g.beginPath();
  g.rect(-30, top, 60, 60);
  g.clip();
  building(g, 'tower', 0, 0, fill, P, 1 / size);
  g.restore();
  g.lineWidth = 2;
  g.beginPath();
  if (k < 1) {
    g.moveTo(-12, top);
    g.lineTo(12, top);
  }
  for (const i of [-20, 20]) {
    g.moveTo(i, 21);
    g.lineTo(i, -26);
  }
  for (const j of [8, -7, -22]) {
    g.moveTo(-23, j);
    g.lineTo(23, j);
  }
  g.stroke();
  g.restore();
}
function die(g: CanvasRenderingContext2D, x: number, y: number, n: number, c: string, on: string) {
  // one little die, with pips
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x - 7, y - 7, 14, 14, 3.4);
  g.fill();
  g.fillStyle = on;
  // `n` is what a die shows
  const p = (
    {
      1: [[0, 0]],
      2: [
        [-1, -1],
        [1, 1],
      ],
      3: [
        [-1, -1],
        [0, 0],
        [1, 1],
      ],
      4: [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ],
      5: [
        [-1, -1],
        [1, -1],
        [0, 0],
        [-1, 1],
        [1, 1],
      ],
      6: [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [1, -1],
        [1, 0],
        [1, 1],
      ],
    } as Record<number, Point[]>
  )[n];
  g.beginPath();
  for (const [i, j] of p) {
    g.moveTo(x + i * 3.8 + 1.5, y + j * 3.8);
    g.arc(x + i * 3.8, y + j * 3.8, 1.5, 0, TAU);
  }
  g.fill();
}

// Forests and hills: overlapping circles drawn as one shape.
// A hill is a stack of terraces seen a little from the south, one for each ring. The edge of a flat top is exactly where the rules put the
// ring; the rock face below it is only drawn. Where everything stands is worked out once, and each piece of ground draws what lies in it.
let relief: Relief | null = null;
const chance = (a: number, b: number) => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
}; // the same for the same place, every time
function terraces(hills: Circle[]): Relief {
  if (relief?.of === hills && relief.n === hills.length) return relief;
  const K = RULES.hill.rings;
  const deep = (r: number) => Math.max(6, Math.min(13, r * 0.1));
  const steps: Relief['steps'] = K.map((k) => ({
    rings: hills.map(([x, y, r]): Terrace => [x, y, r * k, deep(r)]),
    cracks: [],
  }));
  for (const { rings, cracks } of steps) {
    for (const [x, y, R, h] of rings) {
      for (let u = -R + 5, i = 0; u < R - 3; u += 7 + 8 * chance(x + i, y + R), i++) {
        cracks.push([
          x + u,
          y + Math.sqrt(R * R - u * u),
          (chance(i, x) - 0.5) * 3,
          h * (0.4 + 0.6 * chance(y, i)),
        ]);
      }
    }
  }
  // Grass, clear of every edge and rock face
  const tufts: Point[] = [];
  const free = (u: number, v: number, d: number) =>
    hills.every(([x, y, r]) =>
      K.every((k) => {
        const h = deep(r);
        const q = (Math.max(-1, Math.min(1, (v - y) / h)) * h) / 2;
        return Math.abs(Math.hypot(u - x, v - y) - r * k - Math.max(0, q)) > d;
      }),
    );
  for (const [x, y, r] of hills) {
    for (let i = 0, d: number; (d = 15 * Math.sqrt(i + 0.5)) < r - 8; i++) {
      const a = i * 2.4 + x;
      const u = x + Math.cos(a) * d;
      const v = y + Math.sin(a) * d;
      if (chance(u, v) < 0.62 && free(u, v, 7) && !tufts.some((q) => Math.hypot(q[0] - u, q[1] - v) < 17)) {
        tufts.push([u, v]);
      }
    }
  }
  return (relief = { of: hills, n: hills.length, steps, tufts });
}
// A forest lies flat, or it would pass for a hill: its height is in the firs, lit and shaded from the same side. Its edge is where the rules put it.
let copse: Trees | null = null;
const FIR: Record<'shade' | 'trunk' | 'lit' | 'dim', Point[]> = {
  shade: [
    [-5, 1],
    [6, 1],
    [14, 6],
    [3, 4],
  ],
  trunk: [
    [-1.5, -3],
    [1.5, -3],
    [1.5, 2.5],
    [-1.5, 2.5],
  ],
  lit: [
    [0, -17],
    [0, -1],
    [-6.5, -1],
    [-2.6, -7.5],
    [-5, -7.5],
  ],
  dim: [
    [0, -17],
    [5, -7.5],
    [2.6, -7.5],
    [6.5, -1],
    [0, -1],
  ],
};
function trees(woods: Circle[]): Trees {
  if (copse?.of === woods && copse.n === woods.length) return copse;
  const all: Trees['all'] = [];
  const inside = (u: number, v: number, d: number) =>
    woods.some(([x, y, r]) => Math.hypot(u - x, v - y) < r - d);
  for (const [x, y, r] of woods) {
    for (let i = 0, d: number; (d = 9.5 * Math.sqrt(i + 0.3)) < r; i++) {
      const a = i * 2.4 + x;
      const u = x + Math.cos(a) * d;
      const v = y + Math.sin(a) * d;
      const k = 0.8 + 0.45 * chance(u, v);
      if (
        inside(u, v, 5) &&
        inside(u, v - 17 * k, 1) &&
        !all.some((q) => Math.hypot(q[0] - u, (q[1] - v) * 0.85) < 14.5)
      ) {
        all.push([u, v, k]);
      }
    }
  }
  return (copse = { of: woods, n: woods.length, all });
}
// The country round about takes after what is in it: greener towards forests and ponds, drier towards hills, so that regions can be told apart from far off.
// Soft and pale, so that the edges that matter stay the ones you see. Being so soft, it is worked out once, small, and stretched: gradients in every tile are slow,
// and the browser's own are speckled, which shows when stretched.
let regions: Regions | null = null;
const SOFT = 8;
function tint(g: CanvasRenderingContext2D, s: SeenWar, P: Palette) {
  const of = [P, s.woods, s.hills, s.lakes, s.woods.length, s.hills.length, s.lakes.length];
  if (!regions || of.some((v, i) => v !== regions!.of[i])) {
    const c = document.createElement('canvas');
    const w = (c.width = Math.ceil(s.w / SOFT));
    const h = (c.height = Math.ceil(s.h / SOFT));
    const q = c.getContext('2d', { alpha: false })!;
    const pic = q.createImageData(w, h);
    const moss = new Float32Array(w * h);
    const heath = new Float32Array(w * h);
    regions = { of, c };
    const ponds = s.lakes
      .map((l): Circle => {
        const xs = l.map((p) => p[0]);
        const ys = l.map((p) => p[1]);
        const a = Math.min(...xs);
        const b = Math.max(...xs);
        const c = Math.min(...ys);
        const d = Math.max(...ys);
        return [(a + b) / 2, (c + d) / 2, Math.max(b - a, d - c) / 2];
      })
      .filter((c) => c[2] < 130);
    for (const [x, y, r, on] of [
      ...s.woods.map(([x, y, r]): Halo => [x, y, r * 1.4 + 190, moss]),
      ...ponds.map(([x, y, r]): Halo => [x, y, r + 190, moss]),
      ...s.hills.map(([x, y, r]): Halo => [x, y, r + 180, heath]),
    ]) {
      for (let i = Math.max(0, Math.floor((x - r) / SOFT)); i < Math.min(w, (x + r) / SOFT); i++) {
        for (let j = Math.max(0, Math.floor((y - r) / SOFT)); j < Math.min(h, (y + r) / SOFT); j++) {
          const u = (i + 0.5) * SOFT - x;
          const v = (j + 0.5) * SOFT - y;
          const d = 1 - (u * u + v * v) / (r * r);
          if (d > 0) on[j * w + i] += 0.12 * d * d;
        }
      }
    }
    const rgb = [1, 3, 5].map((i) => parseInt(P.land.slice(i, i + 2), 16));
    const M = P.moss.split(',');
    const H = P.heath.split(',');
    for (let i = 0; i < w * h; i++) {
      const all = 1 + 1.4 * (moss[i] + heath[i]);
      const m = moss[i] / all;
      const n = heath[i] / all;
      for (let k = 0; k < 3; k++) {
        pic.data[i * 4 + k] = Math.round(rgb[k] * (1 - m - n) + +M[k] * m + +H[k] * n);
      }
      pic.data[i * 4 + 3] = 255;
    } // however much there is, never as strong as the thing itself
    q.putImageData(pic, 0, 0);
  }
  g.drawImage(regions!.c, 0, 0, regions!.c.width * SOFT, regions!.c.height * SOFT);
}
// `box` is the part of the map to draw: what lies outside it is left out.
function land(g: CanvasRenderingContext2D, s: SeenWar, P: Palette, z: number, [x0, y0, x1, y1]: Box) {
  const near = z > 0.45;
  const by = <Spot extends readonly number[]>(l: Spot[], d: number) =>
    l.filter((q) => q[0] > x0 - d && q[0] < x1 + d && q[1] > y0 - d && q[1] < y1 + d);
  const round = <Ring extends Circle | Terrace>(l: Ring[]) =>
    l.filter(([x, y, r]) => x + r > x0 - 24 && x - r < x1 + 24 && y + r > y0 - 24 && y - r < y1 + 24); // from far off the small things cannot be seen, and cost time
  const ring = (x: number, y: number, r: number) => {
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, TAU);
  };
  if (s.woods.length || s.hills.length || s.lakes.length) tint(g, s, P);
  if (s.hills.length) {
    const { steps, tufts } = terraces(s.hills);
    steps.forEach((q, i) => {
      const rings = round(q.rings);
      if (!rings.length) return;
      g.globalAlpha = P.shade;
      g.fillStyle = '#000';
      g.beginPath();
      for (const [x, y, R, h] of rings) ring(x + h * 0.7, y + h * 1.5, R);
      g.fill();
      g.globalAlpha = 1; // short enough to stay on the terrace below
      g.fillStyle = P.cliff[i];
      g.beginPath();
      for (const [x, y, R, h] of rings) {
        ring(x, y, R);
        ring(x, y + h, R);
        g.rect(x - R, y, R * 2, h);
      }
      g.fill();
      g.strokeStyle = P.crag;
      if (near) {
        g.lineWidth = 1.8;
        g.beginPath();
        for (const [x, y, a, b] of by(q.cracks, 20)) {
          g.moveTo(x, y);
          g.lineTo(x + a, y + b);
        }
        g.stroke();
      }
      g.lineWidth = 2.4;
      g.beginPath();
      for (const [x, y, R] of rings) ring(x, y, R);
      g.stroke();
      g.fillStyle = P.hill[i];
      g.fill();
    });
    if (near) {
      g.strokeStyle = P.tuft;
      g.lineWidth = 1.8;
      g.beginPath();
      for (const [u, v] of by(tufts, 10)) {
        g.moveTo(u - 4, v - 3);
        g.lineTo(u - 1, v + 2);
        g.moveTo(u, v - 5);
        g.lineTo(u, v + 2);
        g.moveTo(u + 4, v - 3);
        g.lineTo(u + 1, v + 2);
      }
      g.stroke();
    }
  }
  const woods = round(s.woods);
  if (woods.length) {
    const firs = by(trees(s.woods).all, 26);
    const all = (part: keyof typeof FIR, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (const [u, v, k] of firs) {
        FIR[part].forEach(([a, b], i) =>
          i ? g.lineTo(u + a * k, v + b * k) : g.moveTo(u + a * k, v + b * k),
        );
        g.closePath();
      }
      g.fill();
    };
    g.strokeStyle = P.copse;
    g.lineWidth = 2.4;
    g.beginPath();
    for (const [x, y, r] of woods) ring(x, y, r);
    g.stroke();
    g.fillStyle = P.wood;
    g.fill();
    if (near) {
      g.globalAlpha = P.shade;
      all('shade', '#000');
      g.globalAlpha = 1;
      all('trunk', P.bark);
    }
    all('lit', P.tree[0]);
    all('dim', P.tree[1]);
  }
}
// An outline with its corners rounded off, for coasts and lakes.
function outline(g: CanvasRenderingContext2D, v: Outline) {
  const n = v.length;
  const m = (i: number): Point => [
    (v[i % n][0] + v[(i + 1) % n][0]) / 2,
    (v[i % n][1] + v[(i + 1) % n][1]) / 2,
  ];
  g.moveTo(...m(0));
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(...v[i % n], ...m(i));
  g.closePath();
}
const trace = (g: CanvasRenderingContext2D, v: Outline) => {
  if (v[0][0] === v[v.length - 1][0] && v[0][1] === v[v.length - 1][1]) return outline(g, v.slice(1));
  g.moveTo(...v[0]);
  for (let i = 1; i < v.length - 1; i++) {
    g.quadraticCurveTo(v[i][0], v[i][1], (v[i][0] + v[i + 1][0]) / 2, (v[i][1] + v[i + 1][1]) / 2);
  }
};
function bridge(g: CanvasRenderingContext2D, [x, y, ux, uy]: Bridge, P: Palette) {
  // planks on beams, a little above the water
  const { half: h, wide: w } = RULES.bridge;
  const put = (dx: number, dy: number, f: () => void) => {
    g.save();
    g.transform(ux, uy, -uy, ux, x + dx, y + dy);
    f();
    g.restore();
  };
  g.globalAlpha = P.shade * 1.6;
  g.fillStyle = '#000';
  put(6, 14, () => g.fillRect(8 - h, -w, h * 2 - 16, w * 2));
  g.globalAlpha = 1;
  g.fillStyle = P.beam;
  for (const d of [3, 7]) put(0, d, () => g.fillRect(-h, -w, h * 2, w * 2));
  put(0, 0, () => {
    g.fillStyle = P.deck;
    g.fillRect(-h, -w, h * 2, w * 2);
    g.lineCap = 'butt';
    g.strokeStyle = P.beam;
    g.lineWidth = 1.8;
    g.beginPath();
    for (let i = -h + 9; i < h - 2; i += 9) {
      g.moveTo(i, -w);
      g.lineTo(i, w);
    }
    g.stroke();
    g.strokeStyle = g.fillStyle = P.ink;
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    for (const q of [-w, w]) {
      g.moveTo(-h, q);
      g.lineTo(h, q);
    }
    g.stroke();
    for (const q of [-w, w]) for (const i of [-h, 0, h]) g.fillRect(i - 4, q - 4, 8, 8);
  }); // square posts: a dot would be a troop
}
// Short strokes on the water: along the stream, and here and there where it is deep. They keep still.
function ripples(g: CanvasRenderingContext2D, s: SeenWar, x0: number, y0: number, x1: number, y1: number) {
  const wave = (x: number, y: number, a: number, b: number) => {
    g.moveTo(x - a * 2, y - b * 2);
    g.quadraticCurveTo(x - a + b, y - b - a, x, y);
    g.quadraticCurveTo(x + a - b, y + b + a, x + a * 2, y + b * 2);
  };
  g.beginPath();
  for (let i = 1, v = s.river; i < v.length - 1; i++) {
    const a = i > 1 ? [(v[i - 1][0] + v[i][0]) / 2, (v[i - 1][1] + v[i][1]) / 2] : v[0];
    const c = [(v[i][0] + v[i + 1][0]) / 2, (v[i][1] + v[i + 1][1]) / 2];
    const n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 30));
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) / n;
      const w = 1 - u;
      const dx = w * (v[i][0] - a[0]) + u * (c[0] - v[i][0]);
      const dy = w * (v[i][1] - a[1]) + u * (c[1] - v[i][1]);
      const l = Math.hypot(dx, dy) || 1;
      const off = (chance(i, j) - 0.5) * RULES.river.width * 0.66;
      const len = 3 + 1.8 * chance(j, i);
      const x = w * w * a[0] + 2 * w * u * v[i][0] + u * u * c[0] - (dy / l) * off;
      const y = w * w * a[1] + 2 * w * u * v[i][1] + u * u * c[1] + (dx / l) * off;
      if (x > x0 && x < x1 && y > y0 && y < y1 && chance(j + 5, i) < 0.75 && !Sim.deep(s, x, y)) {
        wave(x, y, (dx / l) * len, (dy / l) * len);
      }
    }
  }
  if (s.coast.length || s.lakes.length) {
    for (let i = Math.floor(x0 / 74); i * 74 < x1; i++) {
      for (let j = Math.floor(y0 / 58); j * 58 < y1; j++) {
        const x = (i + 0.2 + 0.6 * chance(i, j)) * 74;
        const y = (j + 0.2 + 0.6 * chance(j, i + 7)) * 58;
        if (chance(i + 3, j) < 0.6 && Sim.deep(s, x, y) && Sim.shoreDist(s, x, y) > 34) wave(x, y, 5.5, 0);
      }
    }
  }
  g.stroke();
}
// A piece of the ground on a canvas of its own: `k` pixels to a map unit, from the pixel (ox, oy) of the whole picture on. The land is a sheet with the water cut out of it, so its edge
// is exactly the shore of the rules, wherever river, lake and sea meet. Laid over the water it throws a shadow, and shows a bank to the south.
// Where two lakes overlap, the shore of the one lies in the other, and is no shore at all
let joins: Shores | null = null;
function seams(g: CanvasRenderingContext2D, s: SeenWar, P: Palette) {
  if (s.lakes.length < 2) return;
  if (joins?.of !== s.lakes || joins.n !== s.lakes.length) {
    const seam = new Path2D();
    const rim = new Path2D();
    joins = { of: s.lakes, n: s.lakes.length, seam, rim };
    for (const l of s.lakes) {
      l.forEach(([x, y], i) => {
        const [u, v] = l[(i + 1) % l.length];
        const n = Math.ceil(Math.hypot(u - x, v - y) / 12);
        const at = (q: number): Point => [x + ((u - x) * q) / n, y + ((v - y) * q) / n];
        for (let j = 0; j < n; j++) {
          const to = s.lakes.some((o) => o !== l && Sim.inside(o, ...at(j + 0.5))) ? seam : rim;
          to.moveTo(...at(j));
          to.lineTo(...at(j + 1));
        }
      });
    }
  }
  g.lineCap = 'round';
  g.strokeStyle = P.water;
  g.lineWidth = 37;
  g.stroke(joins.seam);
  g.strokeStyle = P.shoal;
  g.lineWidth = 34;
  g.stroke(joins.rim); // the wash of the one had taken some of the other
}
const sheet = document.createElement('canvas');
function paint(c: HTMLCanvasElement, s: SeenWar, P: Palette, ox: number, oy: number, k: number, z: number) {
  const g = c.getContext('2d', { alpha: false })!;
  const w = c.width;
  const h = c.height;
  const near = z > 0.45;
  const pad = Math.ceil(15 * k) + 2;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const box: Box = [ox / k - 12, oy / k - 12, (ox + w) / k + 12, (oy + h) / k + 12];
  const world = (g: CanvasRenderingContext2D, p = 0) => {
    g.setTransform(k, 0, 0, k, p - ox, p - oy);
    g.lineCap = g.lineJoin = 'round';
  };
  const plain = (g: CanvasRenderingContext2D) => g.setTransform(1, 0, 0, 1, 0, 0);
  const edge = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    s.coast.length ? outline(g, s.coast) : g.roundRect(0, 0, s.w, s.h, 46);
  };
  const stream = (g: CanvasRenderingContext2D, c: string, n: number) => {
    if (!s.river.length) return;
    g.beginPath();
    trace(g, s.river);
    g.strokeStyle = c;
    g.lineWidth = RULES.river.width * n;
    g.lineCap = 'butt';
    g.stroke();
    g.lineCap = 'round';
  };
  const lakes = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    for (const l of s.lakes) outline(g, l);
  };
  // Most pieces are nothing but land, or nothing but what lies round it, and are done with far less work
  const X = (ox + w / 2) / k;
  const Y = (oy + h / 2) / k;
  const m = 50;
  const off = box[0] > s.w + m || box[1] > s.h + m || box[2] < -m || box[3] < -m;
  const brim = s.coast.length ? 0 : box[0] < m || box[1] < m || box[2] > s.w - m || box[3] > s.h - m;
  const close = (v: Outline, d: number, loop: boolean) =>
    v.some((b, i) => {
      const a = v[i || (loop ? v.length : 1) - 1];
      return (
        Math.max(a[0], b[0]) > box[0] - d &&
        Math.min(a[0], b[0]) < box[2] + d &&
        Math.max(a[1], b[1]) > box[1] - d &&
        Math.min(a[1], b[1]) < box[3] + d
      );
    });
  const dry =
    !close(s.coast, m, true) &&
    !close(s.river, m + RULES.river.width, false) &&
    !s.lakes.some((l) => close(l, m, true));
  const under = Sim.deep(s, X, Y);
  const out = s.coast.length ? dry && under && !s.lakes.some((l) => Sim.inside(l, X, Y)) : off;
  plain(g);
  if (dry && !brim && !under && !out) {
    g.fillStyle = P.land;
    g.fillRect(0, 0, w, h);
    world(g);
    land(g, s, P, z, box);
    return;
  }
  g.fillStyle = s.coast.length ? P.water : P.off;
  g.fillRect(0, 0, w, h);
  if (out && !(near && s.coast.length)) return;
  world(g);
  g.save();
  if (s.coast.length) {
    edge(g);
    g.strokeStyle = P.shoal;
    g.lineWidth = 74;
    g.stroke();
  } else {
    edge(g);
    g.clip();
  }
  // Pale is shallow, blue is deep. A river that can be waded is pale at the sides, one in flood is blue all over
  if (s.river.length || s.lakes.length) {
    g.save();
    edge(g);
    g.clip();
    stream(g, P.shoal, 1.2);
    lakes(g);
    g.fillStyle = P.water;
    g.fill();
    g.strokeStyle = P.shoal;
    g.lineWidth = 34;
    g.stroke();
    seams(g, s, P);
    g.restore();
    stream(g, P.water, s.wade! < RULES.troop.wade ? 1.2 : 0.5);
  }
  if (near) {
    g.strokeStyle = P.foam;
    g.lineWidth = 2.4;
    ripples(g, s, ...box);
  }
  if (out) {
    g.restore();
    return;
  }
  if (sheet.width !== W || sheet.height !== H) {
    sheet.width = W;
    sheet.height = H;
  }
  const q = sheet.getContext('2d')!;
  const only = (m: GlobalCompositeOperation) => {
    q.globalCompositeOperation = m;
  };
  plain(q);
  only('copy');
  q.fillStyle = 'transparent';
  q.fillRect(0, 0, W, H);
  only('source-over');
  world(q, pad);
  edge(q);
  q.fillStyle = '#000';
  q.fill();
  only('destination-out');
  stream(q, '#000', 1);
  if (s.lakes.length) {
    lakes(q);
    q.fill();
  }
  const dye = (c: string) => {
    plain(q);
    only('source-in');
    q.fillStyle = c;
    q.fillRect(0, 0, W, H);
  };
  const lay = (dx: number, dy: number) => g.drawImage(sheet, dx - pad, dy - pad);
  const px = (n: number) => Math.max(1, Math.round(n * k));
  plain(g);
  if (s.coast.length || s.river.length || s.lakes.length) {
    g.globalAlpha = P.shade;
    lay(px(6), px(14));
    g.globalAlpha = 1;
    dye(P.bank);
    lay(0, px(8));
    dye(P.shore);
    const e = px(1.2);
    for (const [i, j] of [
      [1, 0],
      [-1, 1],
      [-1, -1],
    ]) {
      lay(i * e, j * e);
    }
  }
  dye(P.land);
  only('source-atop');
  world(q, pad);
  land(q, s, P, z, box);
  only('source-over');
  lay(0, 0);
  world(g);
  for (const b of s.bridges) {
    if (b[0] > box[0] - 90 && b[0] < box[2] + 90 && b[1] > box[1] - 90 && b[1] < box[3] + 90) bridge(g, b, P);
  }
  g.restore();
}
// The ground does not change, so it is painted in square tiles, a few milliseconds' worth to a frame, which move about with the camera. Under them lies the
// whole map in one small picture (`wide`), so there is always something to see before a tile is ready. While zooming the tiles are stretched, and `wide` shows
// what lies round them. New ones are painted when the camera comes to rest, or on the way in when the old ones are too coarse; those (`last`) are shown until the new
// ones cover the screen. No spot is drawn twice in a frame if it can be helped: on a big screen that is most of the work.
const TILE = 256;
let scene: Scene | null = null;
const spare: HTMLCanvasElement[] = []; // tiles to be used again
const flare = document.createElement('canvas');
const save = (c?: HTMLCanvasElement) => {
  if (c && spare.length < 64) spare.push(c);
};
const douse = (set: Tiles) => {
  for (const l of set.lit.values()) save(l.c);
  set.lit.clear();
};
const drop = (set?: Tiles | null) => {
  if (set) {
    for (const c of set.tiles.values()) save(c);
    douse(set);
  }
};
// Lays the ground on the screen, shaken by (jx, jy) pixels. True when night and castle reach are on it already.
function ground(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  view: Frame,
  P: Palette,
  jx: number,
  jy: number,
  { night, soon }: Pick<Sky, 'night' | 'soon'>,
  flashes: Flash[],
): boolean {
  const {
    cam: { x, y, z },
    W,
    H,
    dpr,
    now,
  } = view;
  const k = dpr * z;
  const of = [
    P,
    dpr,
    s.w,
    s.h,
    s.wade,
    s.coast,
    s.river,
    s.lakes,
    s.lakes.length,
    s.bridges,
    s.bridges.length,
    s.woods,
    s.woods.length,
    s.hills,
    s.hills.length,
  ];
  const w = W * dpr;
  const h = H * dpr;
  const edge = 20 * dpr;
  const afresh = !scene || of.some((v, i) => v !== scene!.of[i]);
  const set = (): Tiles => ({ k, z, tiles: new Map(), lit: new Map() });
  const key = (i: number, j: number) => i * 4096 + j;
  const canvas = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  if (afresh) {
    const far = 120;
    const q = Math.min(
      2,
      Math.sqrt(Math.max(2.5e6, Math.min(5e6, w * h)) / ((s.w + far * 2) * (s.h + far * 2))),
    );
    const c = canvas(Math.ceil((s.w + far * 2) * q), Math.ceil((s.h + far * 2) * q));
    paint(c, s, P, -far * q, -far * q, q, z);
    drop(scene?.tiles);
    drop(scene?.last);
    scene = { of, wide: { c, q, far }, tiles: set(), last: null, z, moved: now };
  }
  // From here on there is a scene
  if (scene!.z !== z) {
    scene!.z = z;
    scene!.moved = now;
  }
  // The tiles of a set on the screen, or up to `more` pixels beyond it, and which of them are still to be painted
  const seen = (t: Tiles, more: number) => {
    const r = k / t.k;
    const a = (w / 2 + more) / r;
    const b = (h / 2 + more) / r;
    const X = x * t.k;
    const Y = y * t.k;
    return [
      Math.floor((X - a) / TILE),
      Math.floor((Y - b) / TILE),
      Math.ceil((X + a) / TILE),
      Math.ceil((Y + b) / TILE),
    ];
  };
  const wants = (t: Tiles, more = edge) => {
    const [a, b, c, d] = seen(t, more);
    const out: Point[] = [];
    for (let i = a; i < c; i++) for (let j = b; j < d; j++) if (!t.tiles.has(key(i, j))) out.push([i, j]);
    return out;
  };
  const f = k / scene!.tiles.k;
  const rest = now - scene!.moved >= 0.15;
  if (f !== 1 && (rest || (f > 1.6 && !wants(scene!.tiles).length))) {
    if (!scene!.last || !wants(scene!.tiles).length) {
      drop(scene!.last);
      scene!.last = scene!.tiles;
    } else drop(scene!.tiles);
    scene!.tiles = set();
  }
  const T = scene!.tiles;
  const u = (x * T.k) / TILE - 0.5;
  const v = (y * T.k) / TILE - 0.5;
  const away = ([i, j]: Point) => (i - u) * (i - u) + (j - v) * (j - v);
  const from = performance.now();
  let todo = f < 1 && !rest ? [] : wants(T);
  let n = todo.length; // on the way out they would be of no use a moment later
  if (!n && rest) {
    todo = wants(T, TILE * 1.5);
    n = 1;
  } // with nothing else to do, those just out of sight
  if (n < todo.length || !afresh) todo.sort((a, b) => away(a) - away(b));
  const dark = night > 0 || soon;
  const glow = (dark && lights(s)) as Lights; // nobody asks for it by day
  // Makes the night picture of a tile, unless it is right already
  const light = (i: number, j: number) => {
    const q = key(i, j);
    const old = T.lit.get(q);
    const h = glow.near(i, j, T.k);
    if (old?.h === h) return false;
    const c = old?.c || spare.pop() || canvas(TILE, TILE);
    stamp(c, T.tiles.get(q)!, s, view, P, i, j, T.k, glow);
    T.lit.set(q, { c, h });
    return true;
  };
  if (!dark && T.lit.size) douse(T);
  for (const [i, j] of todo.slice(0, n)) {
    const c = spare.pop() || canvas(TILE, TILE);
    paint(c, s, P, i * TILE, j * TILE, T.k, T.z);
    T.tiles.set(key(i, j), c);
    if (dark) light(i, j);
    if (!afresh && performance.now() - from > 4) break;
  }
  const [a, b, c, d] = seen(T, TILE * 3);
  for (const [q, pic] of T.tiles) {
    const i = Math.round(q / 4096);
    const j = q - i * 4096;
    if (i < a || i >= c || j < b || j >= d) {
      T.tiles.delete(q);
      save(pic);
      save(T.lit.get(q)?.c);
      T.lit.delete(q);
    }
  }
  if (scene!.last && !wants(T).length) {
    drop(scene!.last);
    scene!.last = null;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ox = w / 2 - x * k + jx * dpr;
  const oy = h / 2 - y * k + jy * dpr;
  // Where a square goes: whole pixels, or a line would show between two of them
  const at = (t: Tiles, i: number, j: number): [x: number, y: number, w: number, h: number] => {
    const r = k / t.k;
    const X = r === 1 ? Math.round(ox) : ox;
    const Y = r === 1 ? Math.round(oy) : oy;
    const u = Math.round(X + i * TILE * r);
    const v = Math.round(Y + j * TILE * r);
    return [u, v, Math.round(X + (i + 1) * TILE * r) - u, Math.round(Y + (j + 1) * TILE * r) - v];
  };
  const lay = (t: Tiles) => {
    const [a, b, c, d] = seen(t, edge);
    for (let i = a; i < c; i++) {
      for (let j = b; j < d; j++) {
        const pic = t.tiles.get(key(i, j));
        if (pic) g.drawImage(pic, ...at(t, i, j));
      }
    }
  };
  // Only what the picture holds is asked of it: past its edges some browsers stretch what there is over the whole of the place
  const under = (x: number, y: number, w: number, h: number) => {
    const { c, q, far } = scene!.wide;
    const r = q / k;
    const X = ox - far * k;
    const Y = oy - far * k;
    const l = Math.max(x, X);
    const t = Math.max(y, Y);
    const W = Math.min(x + w, X + c.width / r) - l;
    const H = Math.min(y + h, Y + c.height / r) - t;
    g.fillStyle = s.coast.length ? P.water : P.off;
    g.fillRect(x, y, w, h);
    if (W > 0 && H > 0) {
      const a = Math.max(0, (l - X) * r);
      const b = Math.max(0, (t - Y) * r);
      g.drawImage(c, a, b, Math.min(c.width - a, W * r), Math.min(c.height - b, H * r), l, t, W, H);
    }
  };
  const top = scene!.last || T;
  const bare = wants(top);
  if (!bare.length) {
    const blaze = flashes.reduce((n, [, , r]) => n + 4 * r * r * k * k, 0) > (w * h) / 5; // explosions over much of the screen are cheaper with all of it in one go
    if (!dark || top !== T || k !== T.k || blaze) {
      lay(top);
      return false;
    }
    // By night: the tiles as they are lit, made ready in the hour before, a few to a frame. A change of light may take a few frames too, but no tile is ever without
    const [a, b, c, d] = seen(T, edge);
    const all: Point[] = [];
    for (let i = a; i < c; i++) for (let j = b; j < d; j++) all.push([i, j]);
    let made = 0;
    for (const [i, j] of all) {
      if (T.lit.has(key(i, j)) ? T.seal !== glow.seal && made < 4 : night > 0 || made < 3) {
        made += +light(i, j);
      }
    }
    if (T.seal !== glow.seal && all.every(([i, j]) => T.lit.get(key(i, j))?.h === glow.near(i, j, T.k))) {
      T.seal = glow.seal;
    }
    if (night < 1) {
      lay(T);
      g.setTransform(k, 0, 0, k, ox, oy);
      reach(g, s, view, P);
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (!night) return true;
    }
    g.globalAlpha = night;
    for (const [i, j] of all) g.drawImage(T.lit.get(key(i, j))!.c, ...at(T, i, j));
    g.globalAlpha = 1;
    // Where something blows up the plain ground shows through
    for (const [X, Y, R] of flashes) {
      const n = R * k;
      const u = ox + X * k - n;
      const v = oy + Y * k - n;
      const l = Math.max(0, Math.floor(u));
      const t = Math.max(0, Math.floor(v));
      const p = Math.min(w, Math.ceil(u + n * 2)) - l;
      const q = Math.min(h, Math.ceil(v + n * 2)) - t;
      if (p <= 0 || q <= 0) continue;
      if (flare.width < p || flare.height < q) {
        flare.width = Math.max(flare.width, p);
        flare.height = Math.max(flare.height, q);
      }
      const f = flare.getContext('2d')!;
      f.save();
      f.beginPath();
      f.rect(0, 0, p, q);
      f.clip();
      for (const [i, j] of all) {
        const [x, y, a, b] = at(T, i, j);
        if (x < l + p && y < t + q && x + a > l && y + b > t) {
          f.drawImage(T.tiles.get(key(i, j))!, x - l, y - t);
        }
      }
      f.setTransform(k, 0, 0, k, ox - l, oy - t);
      reach(f, s, view, P);
      f.setTransform(1, 0, 0, 1, 0, 0);
      f.globalCompositeOperation = 'destination-in';
      f.drawImage(HOLE, u - l, v - t, n * 2, n * 2);
      f.restore();
      g.drawImage(flare, 0, 0, p, q, l, t, p, q);
      g.globalAlpha = night * (view.night ? 0.47 : 0.9);
      g.drawImage(LAMP, u, v, n * 2, n * 2);
      g.globalAlpha = 1;
    }
    return true;
  }
  if (!rest && scene!.wide.q > k * 0.7) {
    under(0, 0, w, h);
    return false;
  } // far enough off for the small picture to do
  // `wide` round the block of tiles there is, and in the gaps in it
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  for (const q of top.tiles.keys()) {
    const i = Math.round(q / 4096);
    const j = q - i * 4096;
    x0 = Math.min(x0, i);
    y0 = Math.min(y0, j);
    x1 = Math.max(x1, i);
    y1 = Math.max(y1, j);
  }
  const [l, t] = at(top, x0, y0);
  const [r, m, dx, dy] = at(top, x1, y1);
  const in_ = (v: number, most: number) => Math.max(0, Math.min(most, v));
  const L = in_(l, w);
  const R = Math.max(L, in_(r + dx, w));
  const A = in_(t, h);
  const B = Math.max(A, in_(m + dy, h));
  for (const [x, y, a, b] of [
    [0, 0, w, A],
    [0, B, w, h - B],
    [0, A, L, B - A],
    [R, A, w - R, B - A],
  ]) {
    if (a > 0 && b > 0) under(x, y, a, b);
  }
  for (const [i, j] of bare) if (i >= x0 && i <= x1 && j >= y0 && j <= y1) under(...at(top, i, j));
  lay(top);
  if (top !== T && now - scene!.moved > 1) lay(T);
  return false; // the new ones are long in coming: show what there is
}

// The light: how deep the night is and how red the sky, 0 to 1. It is dark from hour RULES.evening until the new day.
const sky = (s: SeenWar): Sky => {
  const F = RULES.evening;
  const h = ((s.t / RULES.daySeconds) % 1) * 24;
  const up = (a: number, b: number) => Math.max(0, Math.min(1, (h - a) / (b - a)));
  if (s.scripted && !s.mission) return { night: 0, red: 0, soon: false };
  const first = s.t < RULES.daySeconds;
  const night = h < 2 ? (first ? 0 : 0.55 * (1 - up(0, 2))) : h < 23 ? up(F - 2, F) : 1 - 0.45 * up(23, 24);
  return {
    night,
    soon: !night && h > F - 3,
    red: h < 4 ? (first ? 0 : 1 - up(0, 4)) : h < 23 ? up(F - 4, F - 1) * (1 - up(F - 1, F + 1)) : up(23, 24),
  };
};
// A round patch that fades from its middle: colours at shares of the way out
const spot = (stops: [at: number, colour: string][], c = document.createElement('canvas')) => {
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, v] of stops) r.addColorStop(k, v);
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return c;
};
const HOLE = spot([
  [0, '#000'],
  [0.72, 'rgba(0,0,0,.92)'],
  [1, 'rgba(0,0,0,0)'],
]);
const LAMP = spot([
  [0, 'rgba(255,196,84,.5)'],
  [0.7, 'rgba(255,196,84,.2)'],
  [1, 'rgba(255,196,84,0)'],
]);
const shade = document.createElement('canvas');
// Night lies over the ground only, so troops and buildings keep their colours. Buildings somebody owns, crates and explosions give light.
// Darkness with lamps in it on a small picture, as soft edges need few pixels. lamps: [x, y, r] in its own pixels
function darken(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  lamps: Circle[],
  dark: boolean,
  night: number,
) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'copy';
  c.globalAlpha = night * (dark ? 0.62 : 0.386);
  c.fillStyle = dark ? '#05080f' : '#002382';
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of lamps) c.drawImage(HOLE, x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = night * (dark ? 0.47 : 0.9);
  for (const [x, y, r] of lamps) c.drawImage(LAMP, x - r, y - r, r * 2, r * 2);
}
// Every lamp and every castle's reach, and a number (`seal`) that changes with them. near: the same number for what touches one tile
function lights(s: SeenWar): Lights {
  const all: Lamp[] = [];
  for (const b of s.structs) {
    if (b.o >= 0) all.push([b.x, b.y, RULES[b.k].attackRadius + 50, 0]);
    if (b.k === 'castle') all.push([b.x, b.y, RULES.castle.aura, b.o + 2]);
  }
  for (const d of s.drops) {
    if (s.t >= d.at) all.push([Math.round(d.x / 6) * 6, Math.round(d.y / 6) * 6, Sim.ringOf(d) * 1.15, 0]);
  } // a wagon moves its light in small steps
  const sum = (l: Lamp[]) => {
    let h = 7;
    for (const q of l) for (const v of q) h = Math.imul(h ^ Math.round(v * 8), 16777619);
    return h;
  };
  return {
    all,
    seal: sum(all),
    near(i, j, k) {
      const t = TILE / k;
      return sum(
        all.filter(
          ([x, y, r]) => x + r > i * t && x - r < (i + 1) * t && y + r > j * t && y - r < (j + 1) * t,
        ),
      );
    },
  };
}
// A tile as it looks in the middle of the night: at dusk and dawn it is laid over the plain one, more or less of it. The darkness is a pixel wider all round, or the tiles would not meet.
const CELL = 8;
const gloom = document.createElement('canvas');
gloom.width = gloom.height = TILE / CELL + 2;
function stamp(
  c: HTMLCanvasElement,
  pic: HTMLCanvasElement,
  s: SeenWar,
  view: Frame,
  P: Palette,
  i: number,
  j: number,
  k: number,
  { all }: Lights,
) {
  const g = c.getContext('2d', { alpha: false })!;
  const n = gloom.width;
  const t = TILE / k;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(pic, 0, 0);
  g.setTransform(k, 0, 0, k, -i * TILE, -j * TILE);
  reach(g, s, view, P, [i * t, j * t, (i + 1) * t, (j + 1) * t]);
  darken(
    gloom.getContext('2d')!,
    n,
    n,
    all
      .filter((l) => !l[3])
      .map(([x, y, r]): Circle => [
        (x * k - i * TILE) / CELL + 1,
        (y * k - j * TILE) / CELL + 1,
        (r * k) / CELL,
      ])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < n && y - r < n),
    view.night,
    1,
  );
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(gloom, -CELL, -CELL, n * CELL, n * CELL);
}
// The same over the whole screen, while zooming or before the tiles are ready
function dusk(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  { cam, W, H, dpr, night: dark }: Frame,
  night: number,
  flashes: Flash[],
) {
  const k = 0.25;
  const w = Math.ceil(W * k);
  const h = Math.ceil(H * k);
  const z = cam.z * k;
  if (shade.width !== w || shade.height !== h) {
    shade.width = w;
    shade.height = h;
  }
  darken(
    shade.getContext('2d')!,
    w,
    h,
    [...lights(s).all.filter((l) => !l[3]), ...flashes]
      .map(([x, y, r]): Circle => [(x - cam.x) * z + (W * k) / 2, (y - cam.y) * z + (H * k) / 2, r * z])
      .filter(([x, y, r]) => x + r > 0 && y + r > 0 && x - r < w && y - r < h),
    dark,
    night,
  );
  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(shade, 0, 0, w / k, h / k);
  g.restore();
}
// Castle reach, on land only. Cutting it off at the shore is slow, so only where it gets there
function reach(
  g: CanvasRenderingContext2D,
  s: SeenWar,
  view: Frame,
  P: Palette,
  [x0, y0, x1, y1]: Box = [-1e9, -1e9, 1e9, 1e9],
) {
  const R = RULES.castle.aura;
  for (const b of s.structs) {
    if (b.k === 'castle' && b.x + R > x0 && b.x - R < x1 && b.y + R > y0 && b.y - R < y1) {
      let cut = shoreside.get(b);
      if (cut === undefined) {
        const d = R + 30;
        shoreside.set(
          b,
          (cut = s.coast.length
            ? Sim.shoreDist(s, b.x, b.y) < d
            : b.x < d || b.y < d || b.x > s.w - d || b.y > s.h - d),
        );
      }
      if (cut) {
        g.save();
        g.beginPath();
        s.coast.length ? outline(g, s.coast) : g.roundRect(0, 0, s.w, s.h, 46);
        g.clip();
      }
      g.beginPath();
      g.arc(b.x, b.y, R, 0, TAU);
      g.globalAlpha = view.night ? 0.16 : 0.1;
      g.fillStyle = color(s, b.o, P);
      g.fill();
      g.globalAlpha = 1;
      if (cut) g.restore();
    }
  }
}
// Forgets the lunges, rattles and beats that are over.
function forgetPastMoves(now: number) {
  for (const [m, d] of [
    [lunge, 0.26],
    [rattle, 0.16],
    [beat, 0.3],
  ] as [Map<number, Lunge | number>, number][]) {
    for (const [k, v] of m) if (now - ((v as Lunge)[0] ?? v) > d) m.delete(k); // a plain moment has no [0]
  }
}
/** What every layer of a frame works with. `setStage` makes one for each frame. */
interface Stage {
  g: CanvasRenderingContext2D;
  s: SeenWar;
  view: Frame;
  palette: Palette;
  /** The colour of a player's things, or of what nobody owns. */
  colourOf: (o: PlayerId) => string;
  /** What a building or crate looks like: a piece of the campaign's, or its own kind. */
  lookOf: { (b: Seen<Struct>): Costume | StructKind; (b: Seen<Drop>): Costume | DropKind };
  /** How many times bigger the campaign's own places are, on a map seen from far off. */
  farScale: number;
  /** The same for one piece: 1 for all that are not the campaign's. */
  pieceScale: (k: PieceName) => number;
  /** How far the screen reaches from its middle, in map units, however much it shakes. */
  halfWidth: number;
  halfHeight: number;
  /** Is it on the screen, if it reaches `d` far? */
  isOnScreen: (x: number, y: number, d: number) => boolean;
  /** Is it a teammate's, and not the player's own? */
  isMate: (o: PlayerId) => boolean;
  /** Where on the screen a place of the map is. */
  screenX: (x: number) => number;
  screenY: (y: number) => number;
}
// Works out what the layers of this frame share. The shaking of the frame has to be settled by then, as more of the map can come into sight with it.
function setStage(g: CanvasRenderingContext2D, s: SeenWar, view: Frame, P: Palette): Stage {
  const { cam, W, H } = view;
  const { z } = cam;
  // `C(view.me!)` below: only somebody who plays has troops in hand, orders, walls or marks, and `me` is null for nobody who plays
  const C = (o: PlayerId) => color(s, o, P);
  // What it looks like. A crate that looks like any other keeps its own kind, which is not in PIECES. A mission's `look` names a piece, or nothing.
  const look = <Kind extends string>(b: (Seen<Struct> | Seen<Drop>) & { readonly k: Kind }) =>
    (Campaign.isMissionWar(s) && Campaign.look(s, b)) || b.k;
  const far = Math.max(1, Math.min(1.8, 0.42 / z));
  const big = (k: PieceName) => (PIECES[k].size ? far : 1); // on a map seen from far off, the campaign's own places stand out
  const mx = (W / 2 + motion.shake) / z;
  const my = (H / 2 + motion.shake) / z;
  const on = (x: number, y: number, d: number) =>
    Math.abs(x - cam.x) < mx + d && Math.abs(y - cam.y) < my + d; // is it on the screen, if it reaches d far?
  const mate = (o: PlayerId) => view.me !== null && o >= 0 && o !== view.me && Sim.ally(s, o, view.me); // teammates' things are edged in your colour
  const sx = (x: number) => (x - cam.x) * z + W / 2;
  const sy = (y: number) => (y - cam.y) * z + H / 2;
  return {
    g,
    s,
    view,
    palette: P,
    colourOf: C,
    lookOf: look,
    farScale: far,
    pieceScale: big,
    halfWidth: mx,
    halfHeight: my,
    isOnScreen: on,
    isMate: mate,
    screenX: sx,
    screenY: sy,
  };
}
// A last stand: the ground where its troops roll an extra die
function drawLastStands(stage: Stage) {
  const { g, s, view, colourOf: C } = stage;
  const { now } = view;
  for (const p of s.players) {
    if (p.stand) {
      for (const b of s.structs) {
        if (b.k === 'base' && b.o === p.id) {
          const R = RULES.stand.aura;
          const k = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(now * 4);
          g.globalAlpha = 0.12;
          g.fillStyle = C(p.id);
          g.beginPath();
          g.arc(b.x, b.y, R, 0, TAU);
          g.fill();
          g.globalAlpha = 0.45 + 0.4 * k;
          g.strokeStyle = C(p.id);
          g.lineWidth = 5;
          g.setLineDash([22, 14]);
          g.lineDashOffset = view.calm ? 0 : -now * 14;
          g.beginPath();
          g.arc(b.x, b.y, R, 0, TAU);
          g.stroke();
          g.setLineDash([]);
          g.lineDashOffset = 0;
          g.globalAlpha = 1;
        }
      }
    }
  }
}
// Rubble: walls that will stand again at dawn unless somebody is in the way
function drawRubble(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const p of s.players) {
    if (p.rubble?.length) {
      g.beginPath();
      for (const [x1, y1, x2, y2] of p.rubble) {
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
      }
      g.globalAlpha = 0.55;
      g.strokeStyle = C(p.id);
      g.lineWidth = 5;
      g.setLineDash([1, 9]);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
  }
}
function drawMateWalls(stage: Stage) {
  const { g, s, view, colourOf: C, isMate: mate } = stage;
  if (s.teams) {
    g.beginPath();
    for (const w of s.walls) {
      if (mate(w.o)) {
        g.moveTo(w.x1, w.y1);
        g.lineTo(w.x2, w.y2);
      }
    }
    g.strokeStyle = C(view.me!);
    g.lineWidth = 14;
    g.stroke();
  }
}
// Walls: pale track, solid part shrinks with health
function drawWalls(stage: Stage) {
  const { g, s, view, colourOf: C, isOnScreen: on } = stage;
  const { now } = view;
  for (const pass of [0, 1]) {
    for (const w of s.walls) {
      const u = view.calm ? 1 : Math.min(1, age(w, now) / 0.25);
      if (!on(w.x1, w.y1, 60)) continue;
      const sh = rattle.has(w.id) ? Math.sin(now * 90 + w.id) * 1.8 : 0;
      const k = (pass ? Math.max(0.06, w.hp / RULES.wall.hp) : 1) * (u < 1 ? Math.max(0.05, back(u)) : 1);
      if (!pass && w.hp >= RULES.wall.hp) continue;
      const mx = (w.x1 + w.x2) / 2 + sh;
      const my = (w.y1 + w.y2) / 2 - sh;
      const dx = ((w.x2 - w.x1) / 2) * k;
      const dy = ((w.y2 - w.y1) / 2) * k;
      g.globalAlpha = pass ? 1 : 0.28;
      g.strokeStyle = C(w.o);
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(mx - dx, my - dy);
      g.lineTo(mx + dx, my + dy);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}
// A mission's ground to hold: the arc shows how far along whoever stands there is
function drawMissionZone(stage: Stage) {
  const { g, s, palette: P, colourOf: C } = stage;
  const Z = s.mission?.zone;
  if (Z) {
    const c = Z.who! >= 0 ? C(Z.who!) : P.ink;
    g.globalAlpha = 0.12;
    g.fillStyle = c;
    g.beginPath();
    g.arc(Z.x, Z.y, Z.r, 0, TAU);
    g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = c;
    g.lineWidth = 3;
    g.setLineDash([3, 9]);
    g.stroke();
    g.setLineDash([]);
    if (Z.k! > 0 && Z.who! >= 0) {
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(Z.x, Z.y, Z.r, -TAU / 4, -TAU / 4 + TAU * Math.min(1, Z.k!));
      g.stroke();
      g.lineCap = 'round';
    }
    g.globalAlpha = 1;
  }
}
// Supply drops on the ground: a ring to hold, with a dial like any other takeover
function drawSupplyDrops(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, lookOf: look, farScale: far } = stage;
  const { now } = view;
  for (const d of s.drops || []) {
    const huge = d.k === 'siege';
    const R = Sim.ringOf(d);
    const landed = s.t >= d.at;
    const c = d.capBy >= 0 && !d.mixed ? C(d.capBy) : d.own! >= 0 ? C(d.own!) : P.ink;
    g.globalAlpha = landed ? 0.1 : 0.05;
    g.fillStyle = c;
    g.beginPath();
    g.arc(d.x, d.y, R, 0, TAU);
    g.fill();
    g.globalAlpha = landed ? 0.75 : 0.4;
    g.strokeStyle = c;
    g.lineWidth = huge ? 5 : 3;
    g.setLineDash([3, 9]);
    g.beginPath();
    g.arc(d.x, d.y, R, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    if (huge && !landed) {
      g.globalAlpha = 0.9;
      g.strokeStyle = GOLD;
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(d.x, d.y, R, -TAU / 4, -TAU / 4 + TAU * Math.max(0, 1 - (d.at - s.t) / RULES.final.fall));
      g.stroke();
      g.lineCap = 'round';
      if (d.at - s.t > RULES.supply.fall) prize(g, d.k, d.x, d.y, 26, P.ink);
    }
    if (d.k === 'wagon' && d.cap >= 1 && d.capBy >= 0) {
      // where it is going, for whoever wants to be there first
      g.globalAlpha = 0.6;
      g.strokeStyle = c;
      g.lineWidth = 6;
      g.setLineDash([1, 15]);
      g.lineDashOffset = view.calm ? 0 : -now * 16;
      g.beginPath();
      g.moveTo(d.x, d.y);
      for (const p of d.wp || []) g.lineTo(p[0], p[1]);
      g.lineTo(d.tx!, d.ty!); // it is under way
      g.stroke();
      g.setLineDash([]);
      g.lineDashOffset = 0;
    } else if (d.cap > 0) {
      g.globalAlpha = d.mixed ? 0.3 : 0.85;
      g.strokeStyle = C(d.capBy);
      g.lineWidth = 9;
      g.lineCap = 'butt';
      g.beginPath();
      g.arc(d.x, d.y, R, -TAU / 4, -TAU / 4 + TAU * Math.min(1, d.cap));
      g.stroke();
      g.lineCap = 'round';
    }
    g.globalAlpha = 1;
    const as = look(d);
    const at = PIECES[as as PieceName]?.label; // or undefined, for a kind of crate
    if (landed && as === d.k) crate(g, d, d.x, d.y, P, 0);
    else if (landed) {
      const size = PIECES[as as PieceName].size! * far; // the campaign's own have a size
      building(g, as as PieceName, d.x, d.y, C(d.own ?? d.capBy), P, far);
      if (at) prize(g, d.k, d.x + at[0] * size, d.y + at[1] * size, at[2] * size, P.ink);
    }
  }
}
// Takeover dial: fills clockwise from twelve in the attacker's colour
function drawTakeovers(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const b of s.structs) {
    if (b.capBy >= 0) {
      const R = RULES[b.k].r + 19;
      const c = C(b.capBy);
      g.setLineDash([3, 9]);
      g.lineWidth = 2;
      g.strokeStyle = c;
      g.globalAlpha = 0.6;
      g.beginPath();
      g.arc(b.x, b.y, RULES[b.k].attackRadius, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.28;
      g.fillStyle = c;
      g.beginPath();
      g.arc(b.x, b.y, R, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.arc(b.x, b.y, R, -TAU / 4, -TAU / 4 + TAU * b.cap);
      g.closePath();
      g.fill();
    }
  }
}
// Everything that stands on the ground throws a shadow, away from the light like the hills and trees
function drawBuildingShadows(stage: Stage) {
  const { g, s, palette: P, lookOf: look, pieceScale: big, isOnScreen: on } = stage;
  g.fillStyle = '#000';
  g.globalAlpha = P.shade * 1.3;
  for (const b of s.structs) {
    if (on(b.x, b.y, 130)) {
      const k = look(b);
      const n = (PIECES[k].size || 1) * big(k);
      g.save();
      g.translate(b.x + 7, b.y + 10);
      g.scale(n, n);
      g.fill(INKED[k].body);
      g.restore();
    }
  }
  g.globalAlpha = 1;
}
function drawRisingTower(stage: Stage) {
  const { g, s, palette: P, colourOf: C } = stage;
  const rising = Campaign.isMissionWar(s) && Campaign.site(s);
  if (rising) site(g, rising, C(rising.o), P);
}
function drawBuildings(stage: Stage) {
  const {
    g,
    s,
    view,
    palette: P,
    colourOf: C,
    lookOf: look,
    pieceScale: big,
    isOnScreen: on,
    isMate: mate,
  } = stage;
  const { now } = view;
  for (const b of s.structs) {
    const old = age(b, now);
    if (!on(b.x, b.y, 130)) continue;
    const f = fx.find((e) => e.id === b.id && e.k === 'take');
    const q = f && !view.calm ? 1 + 0.3 * Math.sin(Math.min(1, (now - f.t) / f.d) * Math.PI) : 1;
    const u = view.calm ? 1 : Math.min(1, old / 0.38);
    const v = beat.has(b.id) ? Math.sin(((now - beat.get(b.id)!) / 0.3) * Math.PI) * 0.07 : 0;
    if (mate(b.o)) {
      g.save();
      g.translate(b.x, b.y - (u < 1 ? 34 * (1 - u) ** 2 : 0));
      const m = (q + v) * (u < 1 ? 0.6 + 0.4 * back(u) : 1);
      g.scale(m, m);
      const n = (PIECES[look(b)].size || 1) * big(look(b));
      g.scale(n, n);
      g.strokeStyle = C(view.me!);
      g.lineWidth = 6 + 11 / n;
      g.stroke(INKED[look(b)].body);
      g.restore();
    }
    building(
      g,
      look(b),
      b.x,
      b.y - (u < 1 ? 34 * (1 - u) ** 2 : 0),
      C(b.o),
      P,
      (q + v) * (u < 1 ? 0.6 + 0.4 * back(u) : 1) * big(look(b)),
    );
    if (b.o >= 0 && b.o === s.crown) {
      crown(g, b.x, b.y - RULES[b.k].r - (b.k === 'base' ? 13 : 10), b.k === 'base' ? 15 : 9, P);
    }
  }
}
// Troops, by colour. The pip shows which way they face. Each is a circle of its own: many in one path are far slower to fill.
// Rivals in a forest are left out until one of ours is close. Someone watching, or already beaten, sees everything.
function drawTroops(stage: Stage): Dot[][] {
  const { g, s, view, palette: P, colourOf: C, isOnScreen: on, isMate: mate } = stage;
  const { now } = view;
  const { z } = view.cam;
  const spy = view.me !== null && s.over === null && s.players[view.me].alive;
  const L = view.lerp;
  const sides = s.players.map((): Dot[] => []);
  const troops: Dot[] = [];
  for (const t of s.troops) {
    let x = t.px + (t.x - t.px) * L;
    let y = t.py + (t.y - t.py) * L;
    if (!on(x, y, 30)) {
      age(t, now);
      continue;
    }
    if (spy && Sim.hidden(s, t, view.me)) continue;
    const l = lunge.size && lunge.get(t.id);
    if (l) {
      const u = (now - l[0]) / 0.26;
      const push = u < 0.35 ? (6 * u) / 0.35 : (6 * (1 - u)) / 0.65;
      x += push * l[1];
      y += push * l[2];
    }
    let r = 1;
    if (!view.calm) {
      const a = age(t, now);
      const h = now - (motion.hopAt.get(t) ?? -9);
      r =
        (a < 0.28 ? Math.max(0.05, back(a / 0.28)) : 1) *
        (h > 0 && h < 0.24 ? 1 + 0.38 * Math.sin((h / 0.24) * Math.PI) : 1);
    }
    const q = { t, x, y, r };
    troops.push(q);
    sides[t.o].push(q);
  }
  const discs = (list: Dot[], r: number, c: string) => {
    g.fillStyle = c;
    for (const q of list) {
      g.beginPath();
      g.arc(q.x, q.y, r * q.r, 0, TAU);
      g.fill();
    }
  };
  if (view.sel.size) {
    discs(
      troops.filter((q) => view.sel.has(q.t.id)),
      9,
      P.ink,
    );
  }
  for (const p of s.players) {
    if (Sim.sieging(s, p.id)) {
      // siege power: a golden edge, for everyone to see
      const R = 10.5 + (view.calm ? 0 : Math.sin(now * 5) * 0.9);
      if (z > 0.45) discs(sides[p.id], R + 1.2, P.ink);
      discs(sides[p.id], R, GOLD);
    }
  }
  if (s.teams) {
    discs(
      troops.filter((q) => mate(q.t.o)),
      9,
      C(view.me!),
    );
  }
  if (z > 0.45) {
    for (const p of s.players) {
      // speed lines on anyone ready to charge
      let any = false;
      g.beginPath();
      for (const { t, x, y } of sides[p.id]) {
        if ((t.x !== t.px || t.y !== t.py) && Sim.charging(s, t)) {
          any = true;
          const c = Math.cos(t.a);
          const q = Math.sin(t.a);
          g.moveTo(x - c * 8, y - q * 8);
          g.lineTo(x - c * 17, y - q * 17);
        }
      }
      if (any) {
        g.strokeStyle = C(p.id);
        g.lineWidth = 3;
        g.globalAlpha = 0.6;
        g.stroke();
        g.globalAlpha = 1;
      }
    }
  }
  for (const p of s.players) discs(sides[p.id], 6.4, C(p.id));
  if (z > 0.55) {
    g.fillStyle = '#fff';
    for (const { t, x, y } of troops) {
      g.beginPath();
      g.arc(x + Math.cos(t.a) * 2.9, y + Math.sin(t.a) * 2.9, 1.9, 0, TAU);
      g.fill();
    }
  }
  return sides;
}
// Airstrikes on their way in, for everyone to see
function drawAirstrikes(stage: Stage) {
  const { g, s, colourOf: C } = stage;
  for (const m of s.bombs || []) {
    const u = Math.max(0, (m.at - s.t) / RULES.strike.delay);
    const R = RULES.strike.r;
    const c = C(m.o);
    g.globalAlpha = 0.16;
    g.fillStyle = c;
    g.beginPath();
    g.arc(m.x, m.y, R, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = c;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(m.x, m.y, R, 0, TAU);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.arc(m.x, m.y, 8 + (R + 60) * u, 0, TAU);
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      g.moveTo(m.x + i * 12, m.y + j * 12);
      g.lineTo(m.x + i * 26, m.y + j * 26);
    }
    g.stroke();
  }
}
// Your last order: a streak from the troops to the spot, and a mark that stays until they get there
function drawLastOrder(stage: Stage) {
  const { g, view, colourOf: C } = stage;
  const { now } = view;
  const T = view.trail;
  const O = view.goal;
  if (O) {
    g.globalAlpha = 0.75;
    g.strokeStyle = C(view.me!);
    g.lineWidth = 3;
    g.setLineDash([5, 7]);
    g.lineDashOffset = view.calm ? 0 : -now * 16;
    g.beginPath();
    g.arc(O.x, O.y, O.r, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    g.globalAlpha = 1;
  }
  if (T && now - T.t < 0.5 && !view.calm) {
    const u = (now - T.t) / 0.5;
    const a = 1 - (1 - Math.min(1, u * 1.6)) ** 3;
    const b = Math.max(0, u * 1.5 - 0.5);
    const at = (k: number): Point => [T.x0 + (T.x - T.x0) * k, T.y0 + (T.y - T.y0) * k];
    g.globalAlpha = 0.55 * (1 - u);
    g.strokeStyle = C(view.me!);
    g.lineWidth = 10 * (1 - u) + 2;
    g.beginPath();
    g.moveTo(...at(b));
    g.lineTo(...at(a));
    g.stroke();
    g.globalAlpha = 1;
  }
}
// Effects
function drawEffects(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, isOnScreen: on } = stage;
  const { now } = view;
  const { z } = view.cam;
  let dice = 0;
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i];
    const u = (now - e.t) / e.d;
    if (u >= 1 || u < 0) {
      fx.splice(i, 1);
      continue;
    }
    if ((e.k === 'duel' || e.k === 'die' || e.k === 'hit' || e.k === 'turn') && !on(e.x, e.y, 50)) continue;
    if (e.k === 'duel') {
      if (z < 0.6 || ++dice > 26) continue;
      g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      const y = e.y - 25 - (view.calm ? 0 : Math.sin(Math.min(1, u * 2.4) * Math.PI) * 4);
      const A = LINES[s.players[e.a[0]].color];
      const B = LINES[s.players[e.b[0]].color];
      for (const [n, side, L] of [
        [e.a[2], -1, A],
        [e.b[2], 1, B],
      ] as const) {
        for (let i = Math.min(2, n || 0); i > 0; i--) {
          g.fillStyle = L.c;
          g.strokeStyle = P.land;
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(e.x + side * (8 + i * 4) - 7, y - i * 5 - 7, 14, 14, 3.4);
          g.fill();
          g.stroke();
        }
      } // the extra dice, stacked behind
      const fade = g.globalAlpha;
      const win = view.calm ? 0 : Math.max(0, Math.sin(Math.min(1, u * 2.2) * Math.PI)) * 0.3; // the winning die jumps, the losing one dims, and one that wins a tie for two reasons has a golden edge
      (
        [
          [e.a, -8, A],
          [e.b, 8, B],
        ] as const
      ).forEach(([d, dx, L], i) => {
        const k = e.w === i ? 1 + win : 1;
        g.globalAlpha = e.w >= 0 && e.w !== i ? fade * 0.55 : fade;
        g.save();
        g.translate(e.x + dx, y);
        g.scale(k, k);
        if (e.trump && e.w === i) {
          g.fillStyle = GOLD;
          g.strokeStyle = P.ink;
          g.lineWidth = 1.5;
          g.beginPath();
          g.roundRect(-10.5, -10.5, 21, 21, 6);
          g.fill();
          g.stroke();
        }
        die(g, 0, 0, d[1], L.c, L.on);
        g.restore();
      });
      g.globalAlpha = fade;
    } else if (e.k === 'die') {
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 3 * (1 - u) + 0.5;
      g.beginPath();
      g.arc(e.x, e.y, 6 + u * 11, 0, TAU);
      g.stroke();
    } else if (e.k === 'hit') {
      g.globalAlpha = 0.5 * (1 - u);
      g.strokeStyle = P.ink;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(e.x, e.y, 9, 0, TAU);
      g.stroke();
    } else if (e.k === 'bit') {
      const q = 1 - (1 - u) * (1 - u);
      g.globalAlpha = 1 - u;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x + e.vx * q * 0.7, e.y + e.vy * q * 0.7, e.r * (1 - u * 0.6), 0, TAU);
      g.fill();
    } else if (e.k === 'turn') {
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, 26 - 18 * u, 0, TAU);
      g.stroke();
    } else if (e.k === 'boom') {
      const R = RULES.strike.r;
      const q = 1 - (1 - u) ** 3;
      g.globalAlpha = (1 - u) * 0.75;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x, e.y, R * (0.4 + 0.75 * q), 0, TAU);
      g.fill();
      g.globalAlpha = 1 - u;
      g.strokeStyle = P.ink;
      g.lineWidth = 12 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, R * (0.5 + 1.3 * q), 0, TAU);
      g.stroke();
    } else if (e.k === 'open') {
      g.globalAlpha = Math.max(0, 1 - u * 2.2);
      g.strokeStyle = C(e.o);
      g.lineWidth = 10 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 20 + u * 200, 0, TAU);
      g.stroke();
      g.globalAlpha = u > 0.75 ? (1 - u) * 4 : 1;
      const K = LINES[s.players[e.o].color];
      const h = view.calm ? 0 : 26 * (1 - (1 - u) ** 2);
      g.save();
      g.translate(e.x, e.y - 24 - h);
      g.scale(1 / Math.min(1, z), 1 / Math.min(1, z));
      label(g, PRIZE[e.kind], 0, 0, K.c, K.on, 0);
      g.restore();
    } else if (e.k === 'out') {
      const q = 1 - (1 - u) ** 2;
      for (const i of [0, 1]) {
        g.globalAlpha = (1 - u) * (i ? 0.9 : 0.16);
        g.beginPath();
        g.arc(e.x, e.y, 30 + q * 760, 0, TAU);
        if (i) {
          g.strokeStyle = C(e.o);
          g.lineWidth = 26 * (1 - u);
          g.stroke();
        } else {
          g.fillStyle = C(e.o);
          g.fill();
        }
      }
    } else if (e.k === 'stand') {
      const q = 1 - (1 - u) ** 2;
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 16 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 30 + q * (RULES.stand.aura - 30), 0, TAU);
      g.stroke();
    } else if (e.k === 'take' && e.b === 'base') {
      const q = 1 - (1 - u) ** 2;
      g.globalAlpha = (1 - u) * 0.3;
      g.fillStyle = C(e.o);
      g.beginPath();
      g.arc(e.x, e.y, 30 + q * 260, 0, TAU);
      g.fill();
      g.globalAlpha = 1 - u;
      g.strokeStyle = C(e.o);
      g.lineWidth = 14 * (1 - u);
      g.stroke();
    } else {
      g.globalAlpha = (1 - u) * 0.8;
      g.strokeStyle = C(e.o);
      g.lineWidth = 6 * (1 - u);
      g.beginPath();
      g.arc(e.x, e.y, 20 + u * (e.k === 'take' ? 120 : 34), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}
function drawFallingCrates(stage: Stage) {
  const { g, s, view, palette: P } = stage;
  const { now } = view;
  for (const d of s.drops || []) {
    if (s.t < d.at && d.at - s.t < RULES.supply.fall) {
      const u = (d.at - s.t) / RULES.supply.fall;
      crate(g, d, d.x + (view.calm ? 0 : Math.sin(now * 1.7) * 12 * u), d.y - 230 * u, P, 1);
    }
  }
}
function drawPings(stage: Stage) {
  const { g, view, palette: P } = stage;
  const { now } = view;
  const { z } = view.cam;
  for (const p of view.pings) {
    const u = (now - p.t) / 0.7;
    if (u >= 1) continue;
    g.globalAlpha = 1 - u;
    g.strokeStyle = P.ink;
    g.lineWidth = 3 / z;
    g.beginPath();
    g.arc(p.x, p.y, (24 - 18 * u) / z, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}
// Tutorial pointers
function drawMarks(stage: Stage) {
  const { g, view, palette: P, colourOf: C } = stage;
  const { now } = view;
  for (const m of view.marks || []) {
    if (m.r || m.line) {
      const u = view.calm ? 0.4 : (now * 0.8) % 1;
      if (m.line) {
        g.globalAlpha = 0.45;
        g.strokeStyle = C(view.me!);
        g.lineWidth = 7;
        g.setLineDash([1, 14]);
        g.beginPath();
        g.moveTo(...m.line[0]);
        g.lineTo(...m.line[1]);
        g.stroke();
        g.setLineDash([]);
      } else {
        g.strokeStyle = P.ink;
        g.lineWidth = 4;
        g.globalAlpha = 0.9 - u * 0.9;
        g.beginPath();
        g.arc(m.at[0], m.at[1], m.r + u * 22, 0, TAU);
        g.stroke();
        g.globalAlpha = 0.6;
        g.lineWidth = 3;
        g.setLineDash([2, 10]);
        g.beginPath();
        g.arc(m.at[0], m.at[1], m.r, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      g.globalAlpha = 1;
    }
  }
}
// Something about to be built
function drawGhost(stage: Stage) {
  const { g, view, palette: P, colourOf: C, isOnScreen: on } = stage;
  const { z } = view.cam;
  const G = view.ghost;
  if (G && G.k !== 'wall' && G.x !== undefined) {
    const R: { r: number; aura?: number; attackRadius?: number } = RULES[G.k];
    const c = G.why ? P.no : C(view.me!);
    if (G.k === 'strike') {
      g.globalAlpha = 0.22;
      g.fillStyle = c;
      g.beginPath();
      g.arc(G.x, G.y, R.r, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = c;
      g.lineWidth = 4;
      g.stroke();
      prize(g, 'aim', G.x, G.y, 26, c);
    } else {
      g.globalAlpha = 0.14;
      g.fillStyle = c;
      g.beginPath();
      g.arc(G.x, G.y, R.aura || R.attackRadius!, 0, TAU);
      g.fill();
      g.globalAlpha = G.why ? 0.45 : 0.9;
      building(g, G.k, G.x, G.y, G.why ? P.none : c, P);
      g.globalAlpha = 1;
    }
  }
  if (G && G.k === 'wall' && G.plan) {
    for (const w of G.plan) {
      g.globalAlpha = w.why ? 0.5 : 0.85;
      g.strokeStyle = w.why ? P.no : C(view.me!);
      g.lineWidth = w.why ? 3 : 8;
      g.beginPath();
      g.moveTo(w.x1, w.y1);
      g.lineTo(w.x2, w.y2);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
  // With walls in hand: a dot on every loose end, and a ring where the line joins
  if (view.ends) {
    for (const [x, y] of view.ends) {
      if (on(x, y, 10)) {
        g.beginPath();
        g.arc(x, y, Math.max(6, 5 / z), 0, TAU);
        g.fillStyle = P.land;
        g.fill();
        g.strokeStyle = C(view.me!);
        g.lineWidth = Math.max(2.5, 2 / z);
        g.stroke();
      }
    }
  }
  if (G && G.k === 'wall') {
    for (const [x, y] of G.joins || []) {
      g.beginPath();
      g.arc(x, y, Math.max(13, 11 / z), 0, TAU);
      g.strokeStyle = P.ink;
      g.lineWidth = Math.max(3, 2.5 / z);
      g.stroke();
    }
  }
}
// Online, people's names in their colours: on their bases, or on their troops when no base of theirs is in sight. Computers have none.
function drawNames(stage: Stage, sides: Dot[][]) {
  const { g, s, view, isOnScreen: on, screenX: sx, screenY: sy } = stage;
  const { W } = view;
  const { z } = view.cam;
  if (view.names) {
    for (const p of s.players) {
      const name = view.names[p.id];
      if (!name || p.id === view.me || !p.alive) continue;
      const homes = s.structs.filter((b) => b.k === 'base' && b.o === p.id && on(b.x, b.y, 0));
      const k = W <= 640 ? 0.66 : Math.max(0.72, Math.min(1, z / 0.7));
      const at = (x: number, y: number) => {
        g.save();
        g.translate(x, y);
        g.scale(k, k);
        label(g, name, 0, 0, LINES[p.color].c, LINES[p.color].on, 0);
        g.restore();
      };
      for (const b of homes) at(sx(b.x), sy(b.y + RULES.base.r + 8) + 16 * k);
      const q = homes.length
        ? null
        : bearer(
            p.id,
            sides[p.id].filter((q) => on(q.x, q.y, 0)),
          );
      if (q) at(sx(q.x), sy(q.y - 12) - 16 * k);
    }
  }
}
function drawGhostRefusal(stage: Stage) {
  const { g, palette: P, view } = stage;
  const { W } = view;
  const G = view.ghost;
  if (G && G.why && G.sx !== undefined) label(g, G.why, G.sx, G.sy - 48, P.no, '#fff', W);
}
function drawTouch(stage: Stage) {
  const { g, view, colourOf: C } = stage;
  const { now } = view;
  const h = view.touch; // something under the finger from the first moment
  if (h && !view.gather) {
    const u = Math.min(1, (now - h.t) / 0.17);
    g.globalAlpha = 0.35 * u;
    g.strokeStyle = C(view.me!);
    g.lineWidth = 4;
    g.beginPath();
    g.arc(h.x, h.y, 44 - 28 * u, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}
function drawGatherRing(stage: Stage) {
  const { g, view, palette: P, colourOf: C } = stage;
  const { now } = view;
  const q = view.gather;
  if (q) {
    g.beginPath();
    g.arc(q.sx, q.sy, q.r, 0, TAU);
    g.globalAlpha = 0.13;
    g.fillStyle = C(view.me!);
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 3;
    g.strokeStyle = C(view.me!);
    g.stroke();
    const n = view.sel.size;
    const pop = view.calm ? 0 : Math.max(0, 1 - (now - (q.t || 0)) / 0.16) * 0.28;
    const ly = Math.max(26 + (view.top || 0), Math.min(q.sy - q.r - 20, q.sy - 74));
    g.save();
    g.translate(q.sx, ly);
    g.scale(1.25 + pop, 1.25 + pop);
    label(g, String(n), 0, 0, P.ink, P.land, 0);
    g.restore();
  }
}
function drawMarkNames(stage: Stage) {
  const { g, view, palette: P, farScale: far, screenX: sx, screenY: sy } = stage;
  const { W } = view;
  const { z } = view.cam;
  for (const m of view.marks || []) {
    if (m.tag) {
      if (!m.roof) label(g, m.tag, sx(m.at[0]), sy(m.at[1] - m.r!) - 34, P.ink, P.land, W);
      else if (sx(m.at[0]) > 0 && sx(m.at[0]) < W) {
        const k = Math.max(0.68, Math.min(1, z / 0.4));
        g.save();
        g.translate(sx(m.at[0]), sy(m.at[1] - m.roof * far) - 18 * k);
        g.scale(k, k);
        label(g, m.tag, 0, 0, P.ink, P.land, 0);
        g.restore();
      } // a name, right on the roof, and only where the place itself is in sight
    }
  }
}
function drawPracticeDuel(stage: Stage) {
  const { g, s, view, palette: P, screenX: sx, screenY: sy } = stage;
  const { now } = view;
  if (view.duel) {
    // the tutorial's slow fight: two troops, with dice big enough to read
    const d = view.duel;
    const R = Lesson.ROLL;
    const since = d.t - Lesson.WAIT;
    const met = d.t >= Lesson.MEET;
    const far = view.calm ? 0 : Math.max(0, 1 - d.t / Lesson.MEET) * 44;
    const shown = since >= R;
    const X = sx(d.x) + (d.up ? (d.up[d.n] ? -58 : 58) : 0);
    const Y = sy(d.y);
    const best = d.rounds[d.n].map((r) => Math.max(...r));
    const win = best[0] > best[1] ? 0 : 1;
    d.rounds[d.n].forEach((dice, i) => {
      const L = LINES[s.players[i ? 1 - view.me! : view.me!].color];
      const x = X + (i ? 58 + far : -58 - far);
      const out = shown && i !== win;
      const hop =
        shown && i === win && !view.calm
          ? Math.max(0, Math.sin(Math.min(1, (since - R) * 2.5) * Math.PI)) * 12
          : 0;
      g.globalAlpha = out ? Math.max(0.12, 1 - (since - R) * 1.4) : 1;
      g.fillStyle = L.c;
      g.strokeStyle = P.ink;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x, Y + 34 - hop, 15, 0, TAU);
      g.fill();
      g.stroke();
      if (met) {
        dice.forEach((n, j) => {
          const lost = shown && (i !== win || n !== best[i]);
          const pip =
            since < 0 ? 0 : shown ? n : view.calm ? 0 : 1 + ((Math.floor(now * 13) * 5 + i * 3 + j * 2) % 6);
          const w = dice.length > 1 ? 3 : 3.6;
          g.save();
          g.globalAlpha = lost ? 0.35 : 1;
          g.translate(x + (j - (dice.length - 1) / 2) * 50, Y - 30 - hop);
          g.scale(w, w);
          if (since >= 0 && !shown && !view.calm) g.rotate(Math.sin(now * 22 + i * 2 + j) * 0.22);
          if (pip) die(g, 0, 0, pip, L.c, L.on);
          else {
            g.fillStyle = L.c;
            g.beginPath();
            g.roundRect(-7, -7, 14, 14, 3.4);
            g.fill();
            g.fillStyle = L.on;
            g.font = '800 10px Overpass, system-ui, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('?', 0, 0.6);
          }
          g.restore();
        });
      }
    });
    g.globalAlpha = 1;
  }
}
// How long until a siege crate lands
function drawSiegeCountdowns(stage: Stage) {
  const { g, s, view, palette: P, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  for (const d of s.drops || []) {
    if (d.k === 'siege' && s.t < d.at) {
      const x = sx(d.x);
      const y = sy(d.y + Sim.ringOf(d)) + 22;
      if (x > -40 && x < W + 40 && y > 0 && y < H) {
        label(g, `Siege crate ${Math.ceil(d.at - s.t)}`, x, y, P.ink, P.land, 0);
      }
    }
  }
}
// Supply drops off screen
function drawCrateDirections(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  if (view.me !== null) {
    for (const d of s.drops || []) {
      if (d.own! >= 0 && !d.band?.length) continue; // a hoard is for finding
      const x = sx(d.x);
      const y = sy(d.y);
      if (x > -20 && x < W + 20 && y > -20 && y < H + 20) continue;
      const ex = Math.max(34, Math.min(W - 34, x));
      const ey = Math.max(150, Math.min(H - 160, y));
      const a = Math.atan2(y - ey, x - ex);
      g.fillStyle = P.ink;
      g.beginPath();
      g.arc(ex, ey, 20, 0, TAU);
      g.fill();
      g.beginPath();
      g.moveTo(ex + Math.cos(a) * 29, ey + Math.sin(a) * 29);
      g.lineTo(ex + Math.cos(a + 0.6) * 19, ey + Math.sin(a + 0.6) * 19);
      g.lineTo(ex + Math.cos(a - 0.6) * 19, ey + Math.sin(a - 0.6) * 19);
      g.fill();
      prize(g, d.k, ex, ey, 11, P.land);
      if (d.capBy >= 0) {
        g.strokeStyle = C(d.capBy);
        g.lineWidth = 5;
        g.beginPath();
        g.arc(ex, ey, 20, -TAU / 4, -TAU / 4 + TAU * Math.min(1, d.cap));
        g.stroke();
      }
    }
  }
}
// Your buildings, and teammates' bases, under attack off screen
function drawAttackWarnings(stage: Stage) {
  const { g, s, view, palette: P, colourOf: C, lookOf: look, isMate: mate, screenX: sx, screenY: sy } = stage;
  const { W, H } = view;
  if (view.me !== null) {
    for (const b of s.structs) {
      if ((b.o === view.me || (b.k === 'base' && mate(b.o))) && b.capBy >= 0) {
        const x = sx(b.x);
        const y = sy(b.y);
        if (x > 0 && x < W && y > 0 && y < H) continue;
        const ex = Math.max(34, Math.min(W - 34, x));
        const ey = Math.max(120, Math.min(H - 130, y));
        const c = C(b.capBy);
        g.fillStyle = P.paper;
        g.beginPath();
        g.arc(ex, ey, 21, 0, TAU);
        g.fill();
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(ex, ey);
        g.arc(ex, ey, 21, -TAU / 4, -TAU / 4 + TAU * b.cap);
        g.fill();
        building(g, look(b), ex, ey, C(b.o), P, 0.42 / (PIECES[look(b)].size || 1));
      }
    }
  }
}
/** Draws one frame: the war `s` as `view` has it, and everything the player has in hand. Takes in the events of `s.ev`, so call it once for each. */
function draw(g: CanvasRenderingContext2D, s: SeenWar, view: Frame): void {
  const P = view.night ? NIGHT : DAY;
  const { cam, W, H, dpr, now } = view;
  const z = cam.z;
  absorb(s, view);
  motion.shake *= Math.exp(-Math.min(0.1, now - was) * 5.5);
  was = now;
  if (motion.shake < 0.2) motion.shake = 0;
  const jx = motion.shake * Math.sin(now * 61);
  const jy = motion.shake * Math.sin(now * 47 + 2);
  const { night, red, soon } = sky(s);
  const flashes: Flash[] = night
    ? fx
        .filter((e) => e.k === 'boom' && now - e.t < e.d)
        .map((e): Flash => [e.x, e.y, RULES.strike.r * 4 * (1 - (now - e.t) / e.d)])
    : [];
  const lit = ground(g, s, view, P, jx, jy, { night, soon }, flashes);
  g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - cam.x * z + jx), dpr * (H / 2 - cam.y * z + jy));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const stage = setStage(g, s, view, P);
  const { halfWidth: mx, halfHeight: my } = stage;
  if (!lit) {
    reach(g, s, view, P, [cam.x - mx, cam.y - my, cam.x + mx, cam.y + my]);
    if (night) dusk(g, s, view, night, flashes);
  }
  if (red) {
    g.globalAlpha = red * (view.night ? 0.13 * (1 - 0.62 * night) : 0.25 * (1 - 0.386 * night));
    g.fillStyle = view.night ? '#ffb98a' : '#f76700';
    g.fillRect(cam.x - mx * 1.1, cam.y - my * 1.1, mx * 2.2, my * 2.2);
    g.globalAlpha = 1;
  } // a red sky

  drawLastStands(stage);
  forgetPastMoves(now);
  drawRubble(stage);
  drawMateWalls(stage);
  drawWalls(stage);
  drawMissionZone(stage);
  drawSupplyDrops(stage);
  drawTakeovers(stage);
  drawBuildingShadows(stage);
  drawRisingTower(stage);
  drawBuildings(stage);
  const sides = drawTroops(stage);
  drawAirstrikes(stage);
  drawLastOrder(stage);
  drawEffects(stage);
  drawFallingCrates(stage);
  drawPings(stage);
  drawMarks(stage);
  drawGhost(stage);

  // Screen-space overlays
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawNames(stage, sides);
  drawGhostRefusal(stage);
  drawTouch(stage);
  drawGatherRing(stage);
  drawMarkNames(stage);
  drawPracticeDuel(stage);
  drawSiegeCountdowns(stage);
  drawCrateDirections(stage);
  drawAttackWarnings(stage);
}
// Which of a rival's troops carries their name: one with many others round it, and the same one for as long as it is in sight, so that the name does not jump about
const flags = new Map<PlayerId, TroopId>();
function bearer(o: PlayerId, list: Dot[]): Dot | null {
  const old = list.find((q) => q.t.id === flags.get(o));
  if (old) return old;
  let best: Dot | null = null;
  let most = -1;
  for (let i = 0, step = Math.ceil(list.length / 24); i < list.length; i += step) {
    const a = list[i];
    let n = 0;
    for (const b of list) if (Math.abs(a.x - b.x) < 60 && Math.abs(a.y - b.y) < 60) n++;
    if (n > most) {
      most = n;
      best = a;
    }
  }
  if (best) flags.set(o, best.t.id);
  else flags.delete(o);
  return best;
}
// Words in a pill, in the middle of (x, y). W: the width of the screen, for one that must not stick out of it, or 0
function label(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  W: number,
) {
  g.font = '700 16px Overpass, system-ui, sans-serif';
  const w = g.measureText(text).width + 22;
  if (W) x = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x));
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x - w / 2, y - 14, w, 28, 14);
  g.fill();
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y + 1.5);
}
/** Forgets every effect and little movement, for another war. */
function clear(): void {
  fx.length = 0;
  motion.shake = 0;
  motion.firstSeen = new WeakMap();
  motion.hopAt = new WeakMap();
  lunge.clear();
  rattle.clear();
  beat.clear();
  flags.clear();
}
export { draw, icon, contents, LINES, hop, clear };
