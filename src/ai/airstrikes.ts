// Where the computer aims its airstrikes.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Player, State, Troop } from '../sim/types.ts';
import { distance } from './places.ts';
import type { Brain } from './types.ts';

/** It looks round every so many of the rivals only: whoever stands in a crowd has others beside them who are looked at. */
const LOOK_AT_EVERY = 4;
/** How far an airstrike may land beside its mark, to either side. */
const SPREAD = 40;
/** How many rivals fewer a crowd counts for each of our own in it. */
const COST_OF_OUR_OWN = 2;

/** Aims an airstrike at the thickest crowd of rivals that is clear of our own troops. */
export function aimAirstrike(s: State, player: Player, brain: Brain) {
  let best: Troop | null = null;
  let most = brain.crowd - 1;
  const targets = s.troops.filter(
    (troop) => !Sim.ally(s, troop.o, player.id) && !troop.moving && !Sim.hidden(s, troop, player.id),
  );
  for (let i = 0; i < targets.length; i += LOOK_AT_EVERY) {
    const crowd = crowdRound(s, player, targets[i]);
    if (crowd > most) {
      most = crowd;
      best = targets[i];
    }
  }
  if (!best) return;
  const x = best.x + (Sim.rnd(s) - 0.5) * SPREAD;
  const y = best.y + (Sim.rnd(s) - 0.5) * SPREAD;
  Sim.place(s, player.id, 'strike', x, y);
}

/** How many rivals an airstrike on this troop would hit, less what our own there are worth. */
function crowdRound(s: State, player: Player, target: Troop) {
  let crowd = 0;
  for (const troop of s.troops) {
    if (distance(troop, target) < RULES.strike.r) {
      crowd += Sim.ally(s, troop.o, player.id) ? -COST_OF_OUR_OWN : 1;
    }
  }
  return crowd;
}
