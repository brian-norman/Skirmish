// A single war against the computer.
import * as Sim from '../sim.ts';
import { palette } from './colours.ts';
import { $ } from './elements.ts';
import { showPrefs } from './menu.ts';
import { later, news } from './news.ts';
import { session } from './state.ts';
import { PREF, SAVE, prefs, store } from './storage.ts';
import { begin, counted, meetRivals, resume, seed, survey } from './war.ts';

export const fresh = (first?: boolean) => {
  // someone who has only had the basics meets one easy rival
  if (!prefs.wars && prefs.learnt && !first) {
    prefs.rivals = 1;
    prefs.level = 'easy';
    showPrefs();
  }
  prefs.wars++;
  store.set(PREF, prefs);
  begin(
    Sim.create({ players: prefs.rivals + 1, seed: seed(), colors: palette(prefs.color, prefs.rivals + 1) }),
    prefs.level,
  );
  survey();
  counted('solo');
  news(Sim.country(session.state));
  meetRivals();
  if (prefs.wars <= 3) later(() => news('Take every rival base to win', -1, true));
};

export function wireSingleWar() {
  $('menu').onsubmit = (e) => {
    e.preventDefault();
    if (!$('setup').hidden) fresh(true);
  }; // from the menu, what it shows is what you get
  $('resume').onclick = () => {
    const o = store.get(SAVE);
    if (o) resume(o);
  };
}
