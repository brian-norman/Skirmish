// A single war against the computer.
import * as Sim from '../sim.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { showWarChoices } from './menu.ts';
import { afterOpening, showNews } from './news.ts';
import { session } from './state.ts';
import { PREFS_KEY, SINGLE_WAR_KEY, prefs, store } from './storage.ts';
import { beginWar, countWar, introduceRivals, resumeWar, randomSeed, openOnWholeMap } from './war.ts';

/**
 * Begins a war with the rivals from the settings. first: they were just chosen in the menu. Otherwise somebody who has only had the basics
 * meets one easy rival.
 */
export const beginSingleWar = (first?: boolean) => {
  // someone who has only had the basics meets one easy rival
  if (!prefs.wars && prefs.learnt && !first) {
    prefs.rivals = 1;
    prefs.level = 'easy';
    showWarChoices();
  }
  prefs.wars++;
  store.set(PREFS_KEY, prefs);
  beginWar(
    Sim.create({
      players: prefs.rivals + 1,
      seed: randomSeed(),
      colors: playerColours(prefs.color, prefs.rivals + 1),
    }),
    prefs.level,
  );
  openOnWholeMap();
  countWar('solo');
  showNews(Sim.country(session.state));
  introduceRivals();
  if (prefs.wars <= 3) afterOpening(() => showNews('Take every rival base to win', -1, true));
};

/** Connects the buttons in the menu that begin a war, or go on with one. */
export function wireSingleWar() {
  $('menu').onsubmit = (e) => {
    e.preventDefault();
    if (!$('setup').hidden) beginSingleWar(true);
  }; // from the menu, what it shows is what you get
  $('resume').onclick = () => {
    const o = store.get(SINGLE_WAR_KEY);
    if (o) resumeWar(o);
  };
}
