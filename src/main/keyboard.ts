// The keyboard: moving the map, and shortcuts.
import { zoomAt } from './camera.ts';
import { frozen } from './commands.ts';
import { release, selectAll } from './selection.ts';
import { sound } from './sound.ts';
import { hand, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { pace, togglePause } from './war-menu.ts';

const panKeys = new Set(['arrowup', 'arrowleft', 'arrowdown', 'arrowright', 'w', 'a', 's', 'd']);

export function wireKeyboard() {
  addEventListener('keydown', (e) => {
    if (frozen() || e.metaKey || e.ctrlKey || (e.target as Element).tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (panKeys.has(k)) {
      hand.panKeysDown.add(k);
      e.preventDefault();
    } else if (k === ' ' && (e.target as Element).tagName !== 'BUTTON') {
      togglePause();
      e.preventDefault();
    } else if (k === 'escape') {
      hand.tool = null;
      view.ghost = null;
      release();
    } else if (k === 'q') selectAll();
    else if (k === 'm') sound(!prefs.sound);
    else if (k === '0' && !session.online) pace(0.5);
    else if (k === '1' && !session.online) pace(1);
    else if (k === '2' && !session.online) pace(2.5);
    else if (k === '=' || k === '+') zoomAt(viewport.width / 2, viewport.height / 2, 1.2);
    else if (k === '-') zoomAt(viewport.width / 2, viewport.height / 2, 1 / 1.2);
  });
  addEventListener('keyup', (e) => hand.panKeysDown.delete(e.key.toLowerCase()));
  addEventListener('blur', () => hand.panKeysDown.clear());
}
