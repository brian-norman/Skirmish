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

/** How many times nearer one press of a key brings the map. */
const KEY_ZOOM = 1.2;

/** Zooms around the middle of the screen. */
const zoom = (times: number) => zoomAt(viewport.width / 2, viewport.height / 2, times);

/** An online war goes at one speed for everyone. */
const setOwnSpeed = (speed: number) => {
  if (!session.online) changeSpeed(speed);
};

/** Puts back what is in hand, and lets go of the troops. */
function letGo() {
  hand.tool = null;
  view.ghost = null;
  clearSelection();
}

/** What the other keys do, by their name in small letters. */
const SHORTCUTS = new Map([
  ['escape', letGo],
  ['q', selectAll],
  ['m', () => setSound(!prefs.sound)],
  ['0', () => setOwnSpeed(0.5)],
  ['1', () => setOwnSpeed(1)],
  ['2', () => setOwnSpeed(2.5)],
  ['=', () => zoom(KEY_ZOOM)],
  ['+', () => zoom(KEY_ZOOM)],
  ['-', () => zoom(1 / KEY_ZOOM)],
]);

/** Moves the map or does what the key is a shortcut for, unless the browser or a field wants it. */
function pressKey(event: KeyboardEvent) {
  const { tagName } = event.target as Element;
  if (isMapFrozen() || event.metaKey || event.ctrlKey || tagName === 'INPUT') return;
  const key = event.key.toLowerCase();
  if (PAN_KEYS.has(key)) {
    hand.panKeysDown.add(key);
    event.preventDefault();
  } else if (key === ' ') {
    if (tagName === 'BUTTON') return; // which it presses
    togglePause();
    event.preventDefault();
  } else {
    SHORTCUTS.get(key)?.();
  }
}

/** Listens to the keys. The rules page has to do so first, as it keeps an Escape to itself. */
export function wireKeyboard() {
  addEventListener('keydown', pressKey);
  addEventListener('keyup', (event) => hand.panKeysDown.delete(event.key.toLowerCase()));
  addEventListener('blur', () => hand.panKeysDown.clear());
}
