// What the players of a war are called, and who is on whose side, as somebody at the table sees it. Knows nothing of the page.
import * as AI from '../ai.ts';
import type { Temper } from '../ai.ts';
import { LINES } from '../render/palette.ts';
import * as Sim from '../sim.ts';
import type { PlayerId, State } from '../sim/types.ts';

/** Somebody who looks at a war from a seat of their own. */
export interface Viewer {
  s: State;
  /** Who they are in `s.players`. */
  seat: PlayerId;
  /** What people are called, by seat. Only in an online war. */
  names?: readonly string[];
}

/** On the viewer's team, but not the viewer. */
export const isTeammateOf = ({ s, seat }: Viewer, player: PlayerId): boolean =>
  player !== seat && Sim.ally(s, player, seat);

/** What to call a player in a sentence: You, their name, or else their colour. Nobody for `NOBODY`. */
export const nameFor = ({ s, seat, names }: Viewer, player: PlayerId): string => {
  if (player === seat) return 'You';
  return names?.[player] || s.players[player]?.name || LINES[s.players[player]?.color]?.name || 'Nobody';
};

/** Several names in a sentence: "Red, Green and Blue". */
export const listInWords = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];

/** Everyone on the team of this player, in words, and the viewer first. */
export const teamFor = (viewer: Viewer, player: PlayerId): string => {
  const isViewer = (member: { id: PlayerId }) => Number(member.id === viewer.seat);
  const members = viewer.s.players
    .filter((member) => Sim.ally(viewer.s, member.id, player))
    .sort((a, b) => isViewer(b) - isViewer(a) || a.id - b.id);
  return listInWords(members.map((member) => nameFor(viewer, member.id)));
};

/** The way of its own that a computer has in an ordinary war (`TEMPERS` in ai.ts). Null for anybody without one. */
export const temperIn = (s: State, playerId: PlayerId): Temper | null => {
  const player = s.players[playerId];
  if (!player.ai || Sim.tale(s) || s.coach) return null;
  return (player.temper && AI.TEMPERS[player.temper]) || null;
};
