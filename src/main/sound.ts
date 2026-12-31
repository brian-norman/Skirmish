// Whether there is sound, and the buttons for it.
import { Music } from '../music.ts';
import { PREF, prefs, store } from './storage.ts';

export function sound(v: boolean) {
  prefs.sound = v;
  store.set(PREF, prefs);
  Music.set(v);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sound]')) {
    b.setAttribute('aria-pressed', String(v));
    b.setAttribute('aria-label', 'Sound');
    b.title = v ? 'Sound on' : 'Sound off';
  }
}

export function wireSound() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-sound]')) {
    b.onclick = () => sound(!prefs.sound);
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
