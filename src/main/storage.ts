// What the browser keeps between visits: under which keys, how to read and write them, and the player's settings.
//
// This is the one module that does something as it loads: it brings along what an older version saved and reads the settings, so that
// `prefs` is right for whoever looks at it first.
import type { Prefs, Saves } from './types.ts';

export const SAVE = 'skirmish.v1';
export const PREF = 'skirmish.prefs';
export const MSAVE = 'skirmish.mission';
export const WON = 'skirmish.campaign';
export const LSAVE = 'skirmish.lesson';
export const FSAVE = 'skirmish.first';
export const RSAVE = 'skirmish.room';
export const HSAVE = 'skirmish.host';
// the game used to be called Terminus: bring along wars and settings saved under that name
try {
  for (const k of ['v1', 'prefs']) {
    const was = localStorage.getItem('terminus.' + k);
    if (was === null) continue;
    if (localStorage.getItem('skirmish.' + k) === null) localStorage.setItem('skirmish.' + k, was);
    localStorage.removeItem('terminus.' + k);
  }
} catch {}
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
export const prefs = {
  color: 0,
  rivals: 3,
  level: 'normal',
  tips: 0,
  sound: true,
  ...store.get(PREF),
} as Prefs; // the lines that say `prefs.… ??=` add the rest
prefs.learnt ??= 0; // 1 after the basics of the first war, 2 after the practice map
prefs.wars ??= prefs.tips || store.get(SAVE) || store.get(WON) ? 9 : 0; // wars started: the first is easy, the first few open with the goal
