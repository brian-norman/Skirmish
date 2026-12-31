// Things on the map: crates, takeovers, airstrikes, crowns and broken walls.
import type { Drop, DropKind } from '../../../../src/sim/types.ts';
import { home, type Stage } from './stage.ts';

const KINDS: DropKind[] = ['reinforce', 'strike', 'rush', 'turncoat', 'wagon', 'siege'];

/** Crates and wagons of every kind: on their way down, lying there, being opened, fought over and walked home. */
export function crates(stage: Stage) {
  const { s, view, index } = stage;
  if (index) return;
  const { x, y } = view.cam;
  const crate = (kind: DropKind, dx: number, dy: number, rest: Partial<Drop> = {}): Drop => ({
    ...{ id: s.next++, k: kind, x: x + dx, y: y + dy, at: s.t - 1, capBy: -1, cap: 0 },
    ...rest,
  });
  const { id, x: tx, y: ty } = home(stage);
  s.drops = [
    ...KINDS.flatMap((kind, i) => [
      crate(kind, -260 + i * 110, -60),
      crate(kind, -260 + i * 110, 60, { at: s.t + 0.5 + i * 1.1 }),
    ]),
    crate('reinforce', -200, 190, { capBy: 0, cap: 0.4 }),
    crate('strike', -60, 190, { capBy: 1, cap: 0.7, mixed: true }),
    crate('siege', 160, 230, { at: s.t + Sim.RULES.final.fall * 0.6 }),
    crate('siege', 330, 160, { capBy: 1, cap: 0.6 }),
    crate('wagon', -330, 100, {
      ...{ capBy: 0, cap: 1, to: id, tx, ty, wp: [[x - 200, y - 200]], own: 1 },
      band: [1],
    }),
    crate('rush', -420, 0, { own: 1 }),
  ];
}

/** Buildings are being taken, everyone of the player's among them. */
export function attacked({ s }: Stage) {
  s.structs.forEach((struct, i) => {
    if (struct.o === 0 || i % 3 === 0) {
      struct.capBy = struct.o === 1 ? 0 : 1;
      struct.cap = 0.15 + (i % 5) * 0.2;
    }
  });
}

/** Everyone calls one, again and again. */
export function airstrikes({ s, view, index }: Stage) {
  if (index % 5) return;
  const { x, y } = view.cam;
  s.players.forEach((player, i) =>
    s.bombs.push({
      id: s.next++,
      o: player.id,
      x: x - 180 + i * 130,
      y: y + (i % 2) * 150,
      at: s.t + 0.6 + i * 0.3,
    }),
  );
}

/** The crown, last stands and siege power, and walls in every state. */
export function honours({ s, index }: Stage) {
  const [me, rival] = s.players;
  s.crown = 1;
  me.stand = true;
  rival.stand = index % 2 > 0;
  me.siege = s.t + 10;
  rival.siege = s.t + 10;
  if (index === 3) s.crown = s.structs.find((struct) => struct.k !== 'base' && struct.o >= 0)?.o ?? 0;
  s.walls.forEach((wall, i) => {
    if (i % 3 === 0) wall.hp = Sim.RULES.wall.hp * ((i % 7) / 7 + 0.05);
  });
}

/** Walls of the player that fell and will stand again. */
export function rubble({ s }: Stage) {
  s.players[0].rubble = s.walls
    .filter((_, i) => i % 4 === 0)
    .map(({ x1, y1, x2, y2 }) => [x1 + 20, y1 + 20, x2 + 20, y2 + 20]);
}
