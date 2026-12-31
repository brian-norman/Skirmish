// The keyboard: moving the map, and shortcuts.
import { zoomAt } from './camera.ts';
import { isMapFrozen } from './commands.ts';
import { clearSelection, selectAll } from './selection.ts';
import { setSound } from './sound.ts';
import { hand, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { changeSpeed, togglePause } from './war-menu.ts';

/** The keys that move the map, for as long as they are down. */
const PAN_KEYS = new Set(['arrowup', 'arrowleft', 'arrowdown', 'arrowright', 'w', 'a', 's', 'd']);

/** Listens to the keys. The rules page has to do so first, as it keeps an Escape to itself. */
export function wireKeyboard() {
  addEventListener('keydown', (e) => {
    if (isMapFrozen() || e.metaKey || e.ctrlKey || (e.target as Element).tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (PAN_KEYS.has(k)) {
      hand.panKeysDown.add(k);
      e.preventDefault();
    } else if (k === ' ' && (e.target as Element).tagName !== 'BUTTON') {
      togglePause();
      e.preventDefault();
    } else if (k === 'escape') {
      hand.tool = null;
      view.ghost = null;
      clearSelection();
    } else if (k === 'q') selectAll();
    else if (k === 'm') setSound(!prefs.sound);
    else if (k === '0' && !session.online) changeSpeed(0.5);
    else if (k === '1' && !session.online) changeSpeed(1);
    else if (k === '2' && !session.online) changeSpeed(2.5);
    else if (k === '=' || k === '+') zoomAt(viewport.width / 2, viewport.height / 2, 1.2);
    else if (k === '-') zoomAt(viewport.width / 2, viewport.height / 2, 1 / 1.2);
  });
  addEventListener('keyup', (e) => hand.panKeysDown.delete(e.key.toLowerCase()));
  addEventListener('blur', () => hand.panKeysDown.clear());
}
