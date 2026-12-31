// Small wars with somebody looking at them, for the tests of what the page says.
import * as Coach from '../../../src/coach.ts';
import type { Viewer } from '../../../src/main/player-names.ts';
import { smallMission } from '../campaign/small-mission.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';

// In every war here player 0 is Blue, 1 Red, 2 Yellow and 3 Green, and unless a test says otherwise player 0 looks on.
export const ME = 0;

/** Four players, everyone for themselves. */
export const alone = (seat = ME): Viewer => ({ s: emptyWar(4), seat });
/** The viewer and Red against Yellow and Green. */
export const inTeams = (seat = ME): Viewer => ({ s: teamWar(0, 0, 1, 1), seat });
/** Ann and Bob, and two computers. */
export const online = (seat = ME): Viewer => ({ s: emptyWar(4), seat, names: ['Ann', 'Bob'] });
/** The same, with Ann and Bob on one side. */
export const onlineInTeams = (seat = ME): Viewer => ({ ...inTeams(seat), names: ['Ann', 'Bob'] });
/** A mission against the Magpie. */
export const onMission = (): Viewer => ({ s: smallMission(['magpie']), seat: ME });
/** The first war, after the basics. */
export const firstWar = (): Viewer & { s: ReturnType<typeof Coach.build> } => ({
  s: Coach.build({ seed: 1, again: true }),
  seat: ME,
});
