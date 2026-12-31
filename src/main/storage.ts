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
// the game used to be called Terminus: bring along wars and settings saved under that name
try {
  for (const k of ['v1', 'prefs']) {
    const was = localStorage.getItem('terminus.' + k);
    if (was === null) continue;
    if (localStorage.getItem('skirmish.' + k) === null) localStorage.setItem('skirmish.' + k, was);
    localStorage.removeItem('terminus.' + k);
  }
} catch {}

/** Reads and writes them. Without `localStorage`, or with no room left in it, nothing is kept, and the game goes on. */
export const store = {
  // Taken at its word: only what an older version may have left out is looked at, where it is used. Null when there is nothing.
  get<Key extends keyof Saves>(k: Key): Saves[Key] | null {
    try {
      return JSON.parse(localStorage.getItem(k)!); // null is read as null
    } catch {
      return null;
    }
  },
  set<Key extends keyof Saves>(k: Key, v: Saves[Key] | null) {
    try {
      v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

/** The player's settings. The lines below that say `??=`, and `wireTips`, add what an older version may have left out. */
export const prefs = {
  color: 0,
  rivals: 3,
  level: 'normal',
  tips: 0,
  sound: true,
  ...store.get(PREFS_KEY),
} as Prefs; // the lines that say `prefs.… ??=` add the rest
prefs.learnt ??= 0; // 1 after the basics of the first war, 2 after the practice map
prefs.wars ??= prefs.tips || store.get(SINGLE_WAR_KEY) || store.get(CAMPAIGN_KEY) ? 9 : 0; // wars started: the first is easy, the first few open with the goal
