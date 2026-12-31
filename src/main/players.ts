// Who is who in this war, in words.
import * as AI from '../ai.ts';
import { LINES } from '../render.ts';
import * as Sim from '../sim.ts';
import type { PlayerId } from '../sim/types.ts';
import { learning, session } from './state.ts';

/**
 * Every computer in an ordinary war has a way of its own (TEMPERS in ai.ts). Few enough to remember are introduced at the start; tapping a
 * colour at the top tells you again. Null for anybody without one.
 */
export const temperOf = (i: PlayerId) => {
  const p = session.state.players[i];
  return (
    (p.ai && !Sim.tale(session.state) && !session.state.coach && !learning.lesson && AI.TEMPERS[p.temper!]) ||
    null
  );
};

/** On your team, but not you. */
export const isTeammate = (i: PlayerId) => i !== session.mySeat && Sim.ally(session.state, i, session.mySeat);

/** Everyone on the team of this player, in words, and you first. */
export const teamInWords = (o: PlayerId) => {
  const q = session.state.players
    .filter((p) => Sim.ally(session.state, p.id, o))
    .sort((a, b) => +(b.id === session.mySeat) - +(a.id === session.mySeat) || a.id - b.id)
    .map((p) => nameOf(p.id));
  return q.length > 1 ? q.slice(0, -1).join(', ') + ' and ' + q[q.length - 1] : q[0];
};

/** What to call a player in a sentence: You, their name, or else their colour. */
export const nameOf = (i: PlayerId): string =>
  i === session.mySeat
    ? 'You'
    : session.online?.names[i] ||
      session.state.players[i]?.name ||
      LINES[session.state.players[i]?.color]?.name ||
      'Nobody';
