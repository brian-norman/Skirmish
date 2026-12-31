// Airstrikes landing.
import { cacheOf } from '../cache.ts';
import { rollDie } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { segDist } from '../geometry.ts';
import { ally } from '../players.ts';
import { RULES } from '../rules.ts';
import type { Bomb, State } from '../types.ts';
import { keepRubble } from '../walls.ts';

/**
 * Lets every airstrike land that is due: troops in its ring roll for their lives, and walls take the blow. Emits `boom` for each, then `die` and
 * `break` for whoever and whatever falls, which is gone afterwards.
 */
export function landAirstrikes(s: State) {
  let someLanded = false;
  for (const bomb of s.bombs) {
    if (s.t < bomb.at) continue;
    bomb.gone = true;
    someLanded = true;
    emit(s, 'boom', { x: bomb.x, y: bomb.y, o: bomb.o });
    hitTroops(s, bomb);
    hitWalls(s, bomb);
  }
  if (!someLanded) return;
  s.bombs = s.bombs.filter((bomb) => !bomb.gone);
  s.troops = s.troops.filter((troop) => !troop.dead);
  s.walls = s.walls.filter((wall) => wall.hp > 0);
  cacheOf(s).walls = null;
}

/** Everyone in the ring, whoever's they are, rolls a die, and falls when it is low. Only rivals count as kills. */
function hitTroops(s: State, bomb: Bomb) {
  for (const troop of s.troops) {
    if (lengthOf(troop.x - bomb.x, troop.y - bomb.y) >= RULES.strike.r) continue;
    if (rollDie(s) > RULES.strike.dies) continue;
    troop.dead = true;
    s.players[troop.o].lost++;
    if (!ally(s, troop.o, bomb.o)) s.players[bomb.o].kills++;
    emit(s, 'die', { x: troop.x, y: troop.y, o: troop.o });
  }
}

/** Every wall that reaches into the ring is damaged. */
function hitWalls(s: State, bomb: Bomb) {
  for (const wall of s.walls) {
    if (segDist(bomb.x, bomb.y, wall.x1, wall.y1, wall.x2, wall.y2) >= RULES.strike.r) continue;
    const stood = wall.hp > 0; // another airstrike may have broken it just now
    wall.hp -= RULES.strike.wall;
    if (stood && wall.hp <= 0) {
      keepRubble(s, wall);
      emit(s, 'break', { x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2, o: wall.o });
    }
  }
}
