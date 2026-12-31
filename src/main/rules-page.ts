// The page with the rules, which guide.ts writes.
import * as Guide from '../guide.ts';
import { $ } from './elements.ts';
import { hand, session, view } from './state.ts';
import { toggleWarMenu } from './war-menu.ts';

/** The button to go back to when they close. */
let openedFrom: HTMLElement | null = null;

/**
 * Opens the rules, over the menu or over a war, or closes them. Alone, the war waits; online it goes on, so anything that needs an answer
 * closes them.
 */
export function toggleRules(on: boolean) {
  if ($('rules').hidden === !on) return;
  $('rules').hidden = !on;
  if (session.demo) $('menu').hidden = on;
  if (on) showRules();
  else openedFrom!.focus({ preventScroll: true }); // they were open, so `showRules` has set it
}

/** Fills them in, the first time, and shows them from the top. */
function showRules() {
  openedFrom = session.demo ? $('guideBtn') : $('moreBtn');
  toggleWarMenu(false);
  if (!session.demo) letGoOfMap();
  if (!$('guide').firstChild) Guide.fill($('guide'));
  $('rulesBack').textContent = session.demo ? 'Back' : 'Close';
  $('rules').scrollTop = 0;
  $('rules').focus({ preventScroll: true });
}

/** Whatever the player was in the middle of ends here: its end would happen where the map does not hear of it. */
function letGoOfMap() {
  hand.press = null;
  hand.fingers.clear();
  hand.pinch = null;
  hand.tool = null;
  view.gather = view.ghost = null;
  hand.panKeysDown.clear();
}

/** Connects the buttons, and Escape. That listener has to be added before the one in keyboard.ts, which it stops. */
export function wireRulesPage() {
  $('guideBtn').onclick = $('rulesBtn').onclick = () => toggleRules(true);
  $('rulesBack').onclick = () => toggleRules(false);
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('rules').hidden) {
      event.stopImmediatePropagation();
      toggleRules(false);
    }
  });
}
