// How dark the night is and how red the sky, by the hour.
import type { SeenWar } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Sky } from '../types.ts';

const HOURS_IN_A_DAY = 24;

/** The last hour before midnight, when the night begins to give way. By this hour (after midnight) it is over. */
const NIGHT_WANES_AT = 23;
const NIGHT_IS_OVER_AT = 2;
/** How dark it still is at midnight, and how much of the darkness has gone by then: shares. */
const MIDNIGHT_DARKNESS = 0.55;
const GONE_BY_MIDNIGHT = 0.45;

/** The red of the morning is gone by this hour. It is reddest at midnight. */
const DAWN_IS_OVER_AT = 4;

/** Hours before `RULES.evening`: when the sky begins to turn red, when the tiles are made ready for the night, and when it begins to get dark. */
const REDDENS_BEFORE = 4;
const READY_BEFORE = 3;
const DARKENS_BEFORE = 2;

/** How far the hour is on its way from one to another: a share, 0 before and 1 after. */
const shareOfWay = (hour: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (hour - from) / (to - from)));

/** How deep the night is. The first day begins in full light. */
function nightAt(hour: number, isFirstDay: boolean) {
  if (hour < NIGHT_IS_OVER_AT) {
    return isFirstDay ? 0 : MIDNIGHT_DARKNESS * (1 - shareOfWay(hour, 0, NIGHT_IS_OVER_AT));
  }
  if (hour < NIGHT_WANES_AT) return shareOfWay(hour, RULES.evening - DARKENS_BEFORE, RULES.evening);
  return 1 - GONE_BY_MIDNIGHT * shareOfWay(hour, NIGHT_WANES_AT, HOURS_IN_A_DAY);
}

/** How red the sky is: in the evening, and round midnight, when the new day begins. */
function redAt(hour: number, isFirstDay: boolean) {
  if (hour < DAWN_IS_OVER_AT) return isFirstDay ? 0 : 1 - shareOfWay(hour, 0, DAWN_IS_OVER_AT);
  if (hour >= NIGHT_WANES_AT) return shareOfWay(hour, NIGHT_WANES_AT, HOURS_IN_A_DAY);
  const reddest = RULES.evening - 1;
  return (
    shareOfWay(hour, RULES.evening - REDDENS_BEFORE, reddest) *
    (1 - shareOfWay(hour, reddest, RULES.evening + 1))
  );
}

/** The light: how deep the night is and how red the sky, 0 to 1. It is dark from hour RULES.evening until the new day. */
export const skyOf = (s: SeenWar): Sky => {
  if (s.scripted && !s.mission) return { night: 0, red: 0, soon: false };
  const hour = ((s.t / RULES.daySeconds) % 1) * HOURS_IN_A_DAY;
  const isFirstDay = s.t < RULES.daySeconds;
  const night = nightAt(hour, isFirstDay);
  return { night, soon: !night && hour > RULES.evening - READY_BEFORE, red: redAt(hour, isFirstDay) };
};
