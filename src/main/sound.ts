// Whether there is sound, and the buttons for it.
import { Music } from '../music.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';

/** Every screen that has room for it has a button of its own. */
const soundButtons = () => document.querySelectorAll<HTMLButtonElement>('[data-sound]');

/** What browsers take for a tap or a key. Not all of them take each of these. */
const WAKING_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'];

/** Turns the sound on or off, and remembers it. */
export function setSound(on: boolean) {
  prefs.sound = on;
  store.set(PREFS_KEY, prefs);
  Music.set(on);
  for (const button of soundButtons()) {
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', 'Sound');
    button.title = on ? 'Sound on' : 'Sound off';
  }
}

/** Connects the buttons. Browsers only allow sound after a tap or key, so each of those wakes it. */
export function wireSound() {
  for (const button of soundButtons()) button.onclick = () => setSound(!prefs.sound);
  const wake = () => {
    if (prefs.sound) Music.wake();
  };
  for (const event of WAKING_EVENTS) addEventListener(event, wake, true);
}
