// Everything that happens in a war and shows for a moment.
import type { DuelSide } from '../../../../src/sim/types.ts';
import type { Stage } from './stage.ts';

/** Two explosions side by side, again and again. */
export function explosions({ s, view, index }: Stage) {
  const { x, y } = view.cam;
  if (index % 3 === 0) {
    s.ev.push({ k: 'boom', x: x - 90, y: y + 40, o: 0 }, { k: 'boom', x: x + 120, y: y - 70, o: 1 });
  }
}

/** Troops clash in every way they can, all round the middle of the screen. */
function duels({ s }: Stage, place: (i: number) => { x: number; y: number }, ids: [number, number]) {
  const duel = (i: number, winner: -1 | 0 | 1, trump: boolean) => {
    const a: DuelSide = [0, 1 + (i % 6), i % 3, ids[0]];
    const b: DuelSide = [1, 6 - (i % 6), (i + 1) % 4, ids[1]];
    s.ev.push({ k: 'duel', ...place(i), a, b, ux: 0.6, uy: 0.8, w: winner, trump });
  };
  const winners = [0, 1, -1] as const;
  for (let i = 0; i < 6; i++) duel(i, winners[i % 3], i === 1 || i === 3);
  duel(0, 1, true); // on top of the first, which gives way
}

/** One of every kind that can be seen, again and again. */
export function events(stage: Stage) {
  const { scene, s, view, index } = stage;
  if (index % 7) return;
  const { x, y } = view.cam;
  const reach = Math.min(scene.width, scene.height) / 2 / view.cam.z;
  const troops = s.troops.filter((troop) => Math.hypot(troop.x - x, troop.y - y) < reach);
  const [one, two] = [troops[0] ?? s.troops[0], troops[1] ?? s.troops[1]];
  const place = (i: number) => ({ x: x + reach * 0.8 * Math.cos(i), y: y + reach * 0.8 * Math.sin(i) });
  const base = s.structs.find((struct) => struct.k === 'base')!; // nobody is out without the war being over
  const post = s.structs.find((struct) => struct.k !== 'base') ?? base;

  duels(stage, place, [one.id, two.id]);
  for (const wall of s.walls.slice(0, 9)) {
    s.ev.push({ k: 'hit', x: wall.x1, y: wall.y1, o: wall.o, id: wall.id, by: one.id });
  }
  for (const struct of s.structs) s.ev.push({ k: 'spawn', id: struct.id });
  s.ev.push(
    { k: 'die', ...place(1.5), o: 1 },
    { k: 'turn', ...place(2.5), o: 0 },
    { k: 'break', ...place(3.5), o: 1 },
    { k: 'build', ...place(4.5), o: 0 },
    { k: 'boom', ...place(5.5), o: 0 },
    { k: 'stand', o: 0, on: true, x: base.x, y: base.y },
    { k: 'stand', o: 1, on: false, x: base.x, y: base.y },
    { k: 'take', id: post.id, x: post.x, y: post.y, o: 0, was: 1, b: post.k, prize: 0 },
  );
  if (index) {
    s.ev.push(
      { k: 'take', id: base.id, x: base.x, y: base.y, o: 1, was: 0, b: 'base', prize: 0 },
      { k: 'out', who: 0, by: 1, x, y, gave: false },
    );
  }
  (['wagon', 'siege', 'reinforce', 'strike', 'rush', 'turncoat'] as const).forEach((kind, i) => {
    s.ev.push({ k: 'open', ...place(i + 0.25), o: i % 2, kind, n: 3, from: -1 });
  });
}
