// The wars that pictures are taken of.
import * as Campaign from '../../../src/campaign.ts';
import type { MissionId } from '../../../src/campaign/state.ts';
import * as Sim from '../../../src/sim.ts';
import type { CreateOptions, State } from '../../../src/sim/types.ts';
import { playWhile, STEP_SECONDS } from '../playing.ts';

const DAY = Sim.RULES.daySeconds;

/** One war as it was at each of these times, in days. */
export function playedTo(options: CreateOptions, days: number[]): string[] {
  const s = Sim.create({ human: false, ...options });
  return days.map((day) => {
    playWhile(s, () => s.t < day * DAY);
    return JSON.stringify(s);
  });
}

/** A mission after so many days in which the player does nothing. */
export function mission(id: MissionId, days: number): string {
  const s: State = Campaign.build(id, { seed: 3 });
  playWhile(s, () => s.t < days * DAY, { afterStep: () => Campaign.step(s, STEP_SECONDS) });
  return JSON.stringify(s);
}

/** The same war at another hour of its day. */
export function atHour(war: string, hour: number): string {
  const s: State = JSON.parse(war);
  s.day = Math.max(1, Math.floor(s.t / DAY));
  s.t = (s.day + hour / 24) * DAY;
  return JSON.stringify(s);
}
