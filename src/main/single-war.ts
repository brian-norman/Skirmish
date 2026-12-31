// A single war against the computer.
import * as Sim from '../sim.ts';
import { playerColours } from './colours.ts';
import { $ } from './elements.ts';
import { showWarChoices } from './menu.ts';
import { afterOpening, showNews } from './news.ts';
import { session } from './state.ts';
import { PREFS_KEY, SINGLE_WAR_KEY, prefs, store } from './storage.ts';
import { beginWar, countWar, introduceRivals, openOnWholeMap, randomSeed, resumeWar } from './war.ts';

/** How many wars open by saying what they are about. */
const WARS_WITH_GOAL = 3;

/**
 * Begins a war with the rivals from the settings. justChosen: they come from the menu, and what it shows is what you get. Otherwise somebody
 * who has only had the basics meets one easy rival.
 */
export const beginSingleWar = (justChosen?: boolean) => {
  if (!prefs.wars && prefs.learnt && !justChosen) {
    prefs.rivals = 1;
    prefs.level = 'easy';
    showWarChoices();
  }
  prefs.wars++;
  store.set(PREFS_KEY, prefs);
  const players = prefs.rivals + 1;
  const war = Sim.create({ players, seed: randomSeed(), colors: playerColours(prefs.color, players) });
  beginWar(war, prefs.level);
  openOnWholeMap();
  countWar('solo');
  showNews(Sim.country(session.state));
  introduceRivals();
  if (prefs.wars <= WARS_WITH_GOAL) {
    afterOpening(() => showNews('Take every rival base to win', -1, true));
  }
};

/** Connects the buttons in the menu that begin a war, or go on with one. */
export function wireSingleWar() {
  $('menu').onsubmit = (event) => {
    event.preventDefault();
    if (!$('setup').hidden) beginSingleWar(true);
  };
  $('resume').onclick = () => {
    const saved = store.get(SINGLE_WAR_KEY);
    if (saved) resumeWar(saved);
  };
}
