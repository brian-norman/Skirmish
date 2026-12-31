// What a page test finds on the page, by its bare name: the game's modules and the war on the screen, which src/debug.ts puts there,
// and what the tests put there themselves. All of it has the type of the real thing, so a field that gets another name in src/ no longer
// compiles here either.
import type * as AIModule from '../../src/ai.ts';
import type * as CampaignModule from '../../src/campaign.ts';
import type * as CoachModule from '../../src/coach.ts';
import type { GameOnScreen } from '../../src/debug.ts';
import type * as FacesModule from '../../src/faces.ts';
import type * as GuideModule from '../../src/guide.ts';
import type { Music as MusicObject } from '../../src/music.ts';
import type { Net as NetObject } from '../../src/net.ts';
import type { Relay as RelayObject } from '../../src/relay-client.ts';
import type * as RenderModule from '../../src/render.ts';
import type * as SimModule from '../../src/sim.ts';
import type { PlayerId } from '../../src/sim/types.ts';
import type * as SongsModule from '../../src/songs.ts';
import type { Stats as StatsObject } from '../../src/stats.ts';
import type * as LessonModule from '../../src/tutorial.ts';
import type { PageTools } from './page-tools.ts';
import type { Measure, Render, Samples } from '../pages/music/measure.ts';
import type { WallField } from '../pages/walls/field.ts';
import type { Stillness } from '../pages/online/watching.ts';

declare global {
  const AI: typeof AIModule;
  const Campaign: typeof CampaignModule;
  const Coach: typeof CoachModule;
  const Faces: typeof FacesModule;
  const Guide: typeof GuideModule;
  const Lesson: typeof LessonModule;
  const Music: typeof MusicObject;
  const Net: typeof NetObject;
  const Relay: typeof RelayObject;
  const Render: typeof RenderModule;
  const Sim: typeof SimModule;
  const Songs: typeof SongsModule;
  const Stats: typeof StatsObject;
  const __game: GameOnScreen;
  // warp.ts: resolves after so many ms of the page's own time.
  const __wait: (ms: number) => Promise<void>;

  // What a test puts on the page is a `var`, so that it is found on `self`. Each is only there in the tests named with it.
  // page-tools.ts, on every page that `open` or the table of online/ opens, and those of the statistics.
  var tools: PageTools;
  // feel: how the phone was made to buzz, and what was asked of its lock on the screen.
  var buzzes: unknown[];
  var wakeLocks: ('on' | 'off')[];
  // feel: how many copies of a part of a picture were drawn, and how many of those took in something from past its edge.
  var copies: { drawn: number; pastTheEdge: number };
  // walls: the middle of the field, and what is done there.
  var field: WallField;
  // music: renders and measures, and what it heard of the music without any accent.
  var render: Render;
  var measure: Measure;
  var withoutAccent: Promise<Samples> | undefined;
  // online: for how long the war stood still on this screen, the lines it showed, and its stand-in for a player.
  var stillness: Stillness | undefined;
  var linesSeen: string[] | undefined;
  var standIn: number | undefined;
  // online: the fingerprints of the war, by turn, and the copy of it that is to be replaced.
  var fingerprints: Record<number, number>;
  var copyBefore: unknown;
  // online/relay: what was put on the clipboard.
  var copied: string;
  // online/stats: takes the last base of `who`, and tells the page that `by` did.
  var fall: (who: PlayerId, by: PlayerId) => void;
}
