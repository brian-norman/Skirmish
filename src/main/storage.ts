// What the browser keeps between visits: under which keys, how to read and write them, and the player's settings.
//
// This is the one module that does something as it loads: it brings along what an older version saved and reads the settings, so that
// `prefs` is right for whoever looks at it first.
import type { Prefs, Saves } from './types.ts';

/** Under which keys the saves are. `Saves` in types.ts says what each holds, and why these names cannot change. */
export const SINGLE_WAR_KEY = 'skirmish.v1';
export const PREFS_KEY = 'skirmish.prefs';
export const MISSION_KEY = 'skirmish.mission';
export const CAMPAIGN_KEY = 'skirmish.campaign';
export const LESSON_KEY = 'skirmish.lesson';
export const FIRST_WAR_KEY = 'skirmish.first';
export const ROOM_KEY = 'skirmish.room';
export const HOST_KEY = 'skirmish.host';

// The game used to be called Terminus: bring along wars and settings saved under that name, unless there are newer ones.
try {
  for (const name of ['v1', 'prefs']) {
    const oldKey = `terminus.${name}`;
    const newKey = `skirmish.${name}`;
    const saved = localStorage.getItem(oldKey);
    if (saved === null) continue;
    if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, saved);
    localStorage.removeItem(oldKey);
  }
} catch {}

/** Reads and writes them. Without `localStorage`, or with no room left in it, nothing is kept, and the game goes on. */
export const store = {
  /**
   * Null when there is nothing, or no JSON. Trusted: that what is there is what `Saves` says. Only what an older version may have left out is
   * looked at, where it is used.
   */
  get<Key extends keyof Saves>(key: Key): Saves[Key] | null {
    try {
      return JSON.parse(localStorage.getItem(key)!); // null is read as null
    } catch {
      return null;
    }
  },
  /** Null takes it away. */
  set<Key extends keyof Saves>(key: Key, value: Saves[Key] | null) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

/** `prefs.tips` for somebody who wants no more of them, or needs none. */
export const NO_MORE_TIPS = 99;

/** The player's settings. The lines below that say `??=`, and `wireTips`, add what an older version may have left out. */
export const prefs = {
  color: 0,
  rivals: 3,
  level: 'normal',
  tips: 0,
  sound: true,
  ...store.get(PREFS_KEY), // trusted: `color` is a place in `LINES`, and `rivals` and `level` are among the choices
} as Prefs; // the lines that say `prefs.… ??=` add the rest

/** `Prefs.wars` for somebody who has played, but not when that was counted. More than the first few, in which the game still explains itself. */
const NOT_NEW = 9;
/** Whether an older version has left something behind that only a player has. */
const hasPlayed = () => Boolean(prefs.tips || store.get(SINGLE_WAR_KEY) || store.get(CAMPAIGN_KEY));

prefs.learnt ??= 0;
prefs.wars ??= hasPlayed() ? NOT_NEW : 0;
