// Leaving the war for the menu, or the page for something else.
import { Stats } from '../stats.ts';
import { isMapFrozen } from './commands.ts';
import { $ } from './elements.ts';
import { forgetAllThatIsDown } from './empty-hand.ts';
import { saveWar } from './saves.ts';
import { session } from './state.ts';
import { unpause, setSpeed } from './war-menu.ts';
import { returnToMenu } from './war.ts';

/** Leaving the page pauses a solo war, and says so when you come back. The morning and end screens already wait. */
function pauseForAbsence() {
  forgetAllThatIsDown();
  setSpeed(0);
  $('paused').hidden = false;
  $('unpause').focus({ preventScroll: true });
}

/** Connects every way out of a war but the one on the end screen, and notices when the page goes out of sight. */
export function wireLeaving() {
  $('menuBtn').onclick = returnToMenu;
  $('awayMenu').onclick = returnToMenu;
  $('unpause').onclick = () => {
    $('paused').hidden = true;
    unpause();
  };
  $('pausedMenu').onclick = returnToMenu;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || session.demo) return;
    Stats.away(session.warStats, session.state, 'hidden');
    saveWar();
    if (session.speed && !session.online && !isMapFrozen()) pauseForAbsence();
  });
}
