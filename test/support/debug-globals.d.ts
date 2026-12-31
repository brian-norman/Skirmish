// What a page test finds on the page, by its bare name: the game's modules and the war on the screen, which src/debug.ts puts there,
// and what the tests put there themselves.
import type * as AIModule from '../../src/ai.ts';
import type * as CampaignModule from '../../src/campaign.ts';
import type * as CoachModule from '../../src/coach.ts';
import type * as FacesModule from '../../src/faces.ts';
import type * as GuideModule from '../../src/guide.ts';
import type { Music as MusicObject } from '../../src/music.ts';
import type { Net as NetObject } from '../../src/net.ts';
import type { Relay as RelayObject } from '../../src/relay-client.ts';
import type * as RenderModule from '../../src/render.ts';
import type * as SimModule from '../../src/sim.ts';
import type * as SongsModule from '../../src/songs.ts';
import type { Stats as StatsObject } from '../../src/stats.ts';
import type * as LessonModule from '../../src/tutorial.ts';

type Spot = [x: number, y: number];

// The war on the screen, as main.ts sees it.
interface GameOnScreen {
  readonly s: ReturnType<typeof SimModule.create>;
  // The seat of whoever looks at it.
  readonly me: number;
  // Still flying in from the whole map?
  readonly opening: boolean;
  readonly cam: { x: number; y: number; z: number };
  readonly view: {
    sel: Set<number>;
    // Where the first war and the practice map point.
    marks: { at?: Spot; line?: [Spot, Spot] }[];
  };
  begin(state: ReturnType<typeof SimModule.create>, level: string, seat?: number): void;
}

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
}
