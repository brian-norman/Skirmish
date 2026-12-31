// Where the computer aims its airstrikes.
import * as Sim from '../sim.ts';
import { ally, rnd, RULES } from '../sim.ts';
import { lengthOf } from './places.ts';
import type { Player, State, Troop } from '../sim/types.ts';
import type { Brain } from './types.ts';

// Aim an airstrike at the thickest crowd of rivals that is clear of our own troops.
export function aimAirstrike(s: State, p: Player, L: Brain) {
  const R = RULES.strike.r;
  let best: Troop | null = null;
  let most = L.crowd - 1;
  const foes = s.troops.filter((t) => !ally(s, t.o, p.id) && !t.moving && !Sim.hidden(s, t, p.id));
  for (let i = 0; i < foes.length; i += 4) {
    const f = foes[i];
    let n = 0;
    for (const t of s.troops) if (lengthOf(t.x - f.x, t.y - f.y) < R) n += ally(s, t.o, p.id) ? -2 : 1;
    if (n > most) {
      most = n;
      best = f;
    }
  }
  if (best) Sim.place(s, p.id, 'strike', best.x + (rnd(s) - 0.5) * 40, best.y + (rnd(s) - 0.5) * 40);
}
