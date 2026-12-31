// What must hold of the campaign, whatever it is played with.
import * as Campaign from '../../../src/campaign.ts';
import type { AnyMission } from '../../../src/campaign/types.ts';
import { mean } from '../metrics/averages.ts';
import type { Outcome } from './bots.ts';

/** What came of playing some missions. */
export interface PlayedMissions {
  missions: AnyMission[];
  /** The bots and the strengths they were played with, such as `plain/f0`. */
  tries: string[];
  /** The wars of a mission and a try. */
  outcomesOf: (mission: AnyMission, attempt: string) => Outcome[];
}
/** Something that must hold. */
export interface Verdict {
  /** The mission it is about, or null for the story as a whole. */
  id: string | null;
  good: boolean;
  text: string;
}

/** A mission is a gate, so somebody must get through this often. */
const OFTEN_ENOUGH = 0.6;

/** A share, in whole percent. */
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Judges what was played, which must be all of the usual tries. */
export function verdicts({ missions, outcomesOf }: PlayedMissions): Verdict[] {
  const shareWon = (mission: AnyMission, attempt: string) =>
    mean(outcomesOf(mission, attempt).map(({ hasWon }) => Number(hasWon)));

  const ofMissions = missions.flatMap((mission): Verdict[] => {
    const { id } = mission;
    const idle = shareWon(mission, 'idle/f-3');
    const best = Math.max(shareWon(mission, 'plain/f0'), shareWon(mission, 'keen/f0'));
    const later = shareWon(mission, 'plain/f-3');
    return [
      { id, good: !idle, text: `doing nothing never wins (${percent(idle)})` },
      { id, good: best >= OFTEN_ENOUGH, text: `can be won (${percent(best)})` },
      {
        id,
        good: later >= OFTEN_ENOUGH,
        text: `plain play gets through after a few losses (${percent(later)})`,
      },
    ];
  });
  if (missions.length < Campaign.MISSIONS.length) return ofMissions;

  /** How often the missions of one third of the story are won. */
  const wonIn = (third: number) => {
    const [from, to] = [third, third + 1].map((i) => Math.round((i * missions.length) / 3));
    const attempts = ['plain/f0', 'keen/f0', 'keen/f1.5'];
    return mean(
      missions.slice(from, to).map((mission) => mean(attempts.map((attempt) => shareWon(mission, attempt)))),
    );
  };
  const [beginning, middle, end] = [0, 1, 2].map(wonIn);
  const shares = [beginning, middle, end].map(percent).join(', ');
  return [
    ...ofMissions,
    {
      id: null,
      good: beginning > middle && middle > end,
      text: `the story gets harder as it goes: beginning, middle and end won ${shares}`,
    },
  ];
}
