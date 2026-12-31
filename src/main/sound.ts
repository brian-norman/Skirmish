// Whether there is sound, and the buttons for it.
import { Music } from '../music.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';

/** Turns the sound on or off, and remembers it. */
export function setSound(v: boolean) {
  prefs.sound = v;
  store.set(PREFS_KEY, prefs);
  Music.set(v);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sound]')) {
    b.setAttribute('aria-pressed', String(v));
    b.setAttribute('aria-label', 'Sound');
    b.title = v ? 'Sound on' : 'Sound off';
  }
}

/** Connects the buttons. Browsers only allow sound after a tap or key, so each of those wakes it. */
export function wireSound() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-sound]')) {
    b.onclick = () => setSound(!prefs.sound);
  }
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(
      k,
      () => {
        if (prefs.sound) Music.wake();
      },
      true,
    );
  }
}
