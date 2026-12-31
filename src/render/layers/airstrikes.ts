// Airstrikes on their way in.
import type { Seen } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Bomb } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import type { Stage } from '../stage.ts';

/** The ring that closes in on the target: how far beyond the blast it begins, and its radius when the bomb lands. */
const RING_BEGINS_BEYOND = 60;
const RING_ENDS_AT = 8;

/** The four lines of the cross hair, as ways out from its middle, and where on them each begins and ends. */
const FOUR_WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const HAIR_FROM = 12;
const HAIR_TO = 26;

/** Airstrikes on their way in, for everyone to see. */
export function drawAirstrikes(stage: Stage) {
  for (const bomb of stage.s.bombs) drawAirstrike(stage, bomb);
}

/** One airstrike: the ground it will hit, and a ring that closes round a cross hair until it lands. */
function drawAirstrike({ g, s, colourOf }: Stage, bomb: Seen<Bomb>) {
  const timeLeft = Math.max(0, (bomb.at - s.t) / RULES.strike.delay);
  const blast = RULES.strike.r;
  const colour = colourOf(bomb.o);
  g.globalAlpha = 0.16;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(bomb.x, bomb.y, blast, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  g.strokeStyle = colour;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(bomb.x, bomb.y, blast, 0, TAU);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(bomb.x, bomb.y, RING_ENDS_AT + (blast + RING_BEGINS_BEYOND) * timeLeft, 0, TAU);
  for (const [x, y] of FOUR_WAYS) {
    g.moveTo(bomb.x + x * HAIR_FROM, bomb.y + y * HAIR_FROM);
    g.lineTo(bomb.x + x * HAIR_TO, bomb.y + y * HAIR_TO);
  }
  g.stroke();
}
