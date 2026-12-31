// Looking after what is ours: help for a building in trouble, ours or a teammate's, and who stays behind as a guard.
import * as Sim from '../sim.ts';
import type { Player, State, Struct } from '../sim/types.ts';
import { USUAL_ALARM } from './levels.ts';
import { AT_POST } from './outlook.ts';
import { distance, distanceFromGoal, isBoundFor } from './places.ts';
import type { Brain, Outlook } from './types.ts';

/** Rivals this near to a building mean trouble. */
const TROUBLE_WITHIN = 190;
/** How many more than it takes run to a base. */
const MORE_FOR_A_BASE = 6;
/** A teammate gets help from whoever has so many more than their own guard. */
const FEWEST_TO_SPARE = 4;

/** Sends help to every building of its own in trouble. Where there are enough already, they stay. */
export function defendBuildings(s: State, player: Player, brain: Brain, view: Outlook) {
  for (const struct of view.mine) {
    const isBase = struct.k === 'base';
    if (brain.shy && !isBase) continue;
    const rivals = view.rivalsNear(struct, TROUBLE_WITHIN);
    if (!rivals) continue;
    const here = s.troops.filter(
      (troop) =>
        troop.o === player.id &&
        (distance(troop, struct) < AT_POST || (brain.tally && isBoundFor(troop, struct, AT_POST))),
    ).length;
    const wanted = Math.ceil(rivals * (brain.alarm || USUAL_ALARM)) + 2 - here;
    if (wanted > 0) {
      const help = view.takeClosest(struct, wanted + (isBase ? MORE_FOR_A_BASE : 0));
      Sim.order(s, player.id, help, struct.x, struct.y);
    } else {
      view.free = view.free.filter((troop) => distance(troop, struct) > AT_POST);
    }
  }
}

/** A teammate whose base is in trouble gets whatever help their own people there lack. */
export function helpTeammates(s: State, player: Player, brain: Brain, view: Outlook) {
  if (!s.teams) return;
  for (const struct of s.structs) {
    if (struct.k === 'base' && struct.o !== player.id && Sim.ally(s, struct.o, player.id)) {
      helpTeammate(s, player, brain, struct, view);
    }
  }
}

function helpTeammate(s: State, player: Player, brain: Brain, base: Struct, view: Outlook) {
  const rivals = view.rivalsNear(base, TROUBLE_WITHIN);
  if (!rivals) return;
  const friends = view.seen.filter(
    (troop) => !view.isRival(troop) && distance(troop, base) < TROUBLE_WITHIN,
  ).length;
  const wanted = Math.ceil(rivals * 1.2) + 2 - friends;
  if (wanted <= 0 || view.free.length < brain.guard + FEWEST_TO_SPARE) return;
  if (s.troops.some((troop) => troop.o === player.id && isBoundFor(troop, base, AT_POST))) return;
  const help = view.takeClosest(base, Math.min(wanted, view.free.length - brain.guard));
  Sim.order(s, player.id, help, base.x, base.y);
}

/** Leaves a guard at each base: whoever is closest is no longer free. They are where they should be, and need no order. */
export function guardBases(brain: Brain, view: Outlook) {
  for (const struct of view.mine) if (struct.k === 'base') view.takeClosest(struct, brain.guard);
}

/** Leaves `keep` troops at every outpost, or a third side strolls in and takes it. Sends more where there are fewer. */
export function guardOutposts(s: State, player: Player, keep: number, view: Outlook) {
  for (const struct of view.mine) {
    if (struct.k === 'base') continue;
    const posted = s.troops.filter(
      (troop) => troop.o === player.id && distanceFromGoal(troop, struct) < AT_POST,
    ).length;
    let spare = posted - keep;
    if (spare < 0) Sim.order(s, player.id, view.takeClosest(struct, -spare), struct.x, struct.y);
    // As many of those here as can be spared stay free, and nobody when more were sent for.
    view.free = view.free.filter((troop) => distanceFromGoal(troop, struct) >= AT_POST || spare-- > 0);
  }
}
