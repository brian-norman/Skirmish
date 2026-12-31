// Leaving the war for the menu, or the page for something else.
import { Stats } from '../stats.ts';
import { frozen } from './commands.ts';
import { $ } from './elements.ts';
import { save } from './saves.ts';
import { hand, session, view } from './state.ts';
import { carryOn, setSpeed } from './war-menu.ts';
import { toMenu } from './war.ts';

// Leaving the page pauses a solo war, and says so when you come back. The morning and end screens already wait.
function hold() {
  hand.press = null;
  hand.fingers.clear();
  hand.pinch = null;
  view.gather = view.ghost = null;
  hand.panKeysDown.clear();
  setSpeed(0);
  $('paused').hidden = false;
  $('unpause').focus({ preventScroll: true });
}

export function wireLeaving() {
  $('menuBtn').onclick = toMenu;
  $('awayMenu').onclick = toMenu;
  $('unpause').onclick = () => {
    $('paused').hidden = true;
    carryOn();
  };
  $('pausedMenu').onclick = toMenu;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || session.demo) return;
    Stats.away(session.warStats, session.state);
    save();
    if (session.speed && !session.online && !frozen()) hold();
  });
}
