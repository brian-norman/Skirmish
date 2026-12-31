// What the heads-up display says about a war: the clock, and how strong everyone is. Knows nothing of the page.
import { LINES } from '../render/palette.ts';
import type { Temper } from '../ai.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { PlayerId, State } from '../sim/types.ts';
import { isTeammateOf } from './player-names.ts';
import type { Viewer } from './player-names.ts';

/**
 * How far the hand of the clock is turned at this moment of the war, in degrees. In half degrees, as finer steps cannot be seen, and each costs
 * the page a repaint.
 */
export const clockHandAngle = (warSeconds: number): number =>
  Math.round(((warSeconds / RULES.daySeconds) % 1) * 720) / 2;

/** How many troops everybody has, by player. */
export function countTroops(s: State): number[] {
  const counts = s.players.map(() => 0);
  for (const troop of s.troops) counts[troop.o]++;
  return counts;
}

/** What a player is called beside their colour: online by their name, in the campaign as a character. */
const properName = ({ s, names }: Viewer, player: PlayerId) => names?.[player] || s.players[player].name;

/** The name beside a player's number, where there is little room. Ours is left out. */
export const shortNameFor = ({ s, seat, names }: Viewer, player: PlayerId): string =>
  (player !== seat && (names?.[player] || s.players[player].short)) || '';

/** How many troops a player has. For us also how many there is room for. */
export const strengthOf = ({ s, seat }: Viewer, player: PlayerId, troops: number): string =>
  player === seat ? `${troops}/${Sim.housing(s, seat)}` : String(troops);

/** The classes of a player's button: whether they are out, whose side they are on, and what honours or trouble they have. */
export function classesOf(viewer: Viewer, playerId: PlayerId): string {
  const { s, seat } = viewer;
  const player = s.players[playerId];
  let classes = player.alive ? '' : 'out ';
  if (playerId === seat) classes += 'me ';
  else if (isTeammateOf(viewer, playerId)) classes += 'mate ';
  if (s.crown === playerId) classes += 'crown ';
  if (player.stand) classes += 'stand';
  return classes;
}

/** All there is to know about a player, for somebody who cannot see the button. temper: the way of its own that a computer has, if any. */
export function describePlayer(
  viewer: Viewer,
  playerId: PlayerId,
  troops: number,
  temper: Temper | null,
): string {
  const { s, seat } = viewer;
  const player = s.players[playerId];
  const name = properName(viewer, playerId);
  const who = [LINES[player.color].name];
  if (name) who.unshift(name);
  if (playerId === seat) who.push('you');
  else if (isTeammateOf(viewer, playerId)) who.push('on your team');
  if (temper) who.push(temper.is);
  const how = [player.alive ? `${troops} troops` : 'defeated'];
  if (s.crown === playerId) how.push('wears the crown');
  if (player.stand) how.push('last stand');
  if (Sim.sieging(s, playerId)) how.push('siege power');
  return `${who.join(', ')}: ${how.join(', ')}`;
}
