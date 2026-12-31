// The menu under the clock: speed, and giving up.
import { Music } from '../music.ts';
import { giveCommand } from './commands.ts';
import { $ } from './elements.ts';
import { session } from './state.ts';

let speedBeforePause = 1; // the speed to go back to after a pause
export function setSpeed(v: number) {
  session.speed = v;
  if (v) speedBeforePause = v;
  for (const b of $('speed').children) {
    const on = +b.dataset.v! === v;
    b.setAttribute('aria-pressed', String(on));
    if (on) {
      $('pace').hidden = v === 1;
      $('pace').innerHTML = b.firstElementChild!.outerHTML;
      $('moreBtn').setAttribute(
        'aria-label',
        'Menu, speed and sound' + (v === 1 ? '' : `, now on ${b.textContent.trim().toLowerCase()}`),
      );
    } // folded away, a war standing still must say why
  }
}
export const changeSpeed = (v: number) => {
  if (v !== session.speed) Music.touch(!v ? 'halt' : v > session.speed ? 'faster' : 'slower');
  setSpeed(v);
};
/** Goes on at the speed there was before the pause. */
export const unpause = () => setSpeed(speedBeforePause);
export const togglePause = () => {
  if (session.online) return;
  changeSpeed(session.speed ? 0 : speedBeforePause);
};
const toggleConcedeConfirmation = (on: boolean) => {
  $('concede').classList.toggle('sure', on);
  $('concede').textContent = on ? 'Tap again to concede' : 'Concede';
};
export const toggleWarMenu = (on: boolean) => {
  toggleConcedeConfirmation(false);
  $('more').hidden = !on;
  $('moreBtn').setAttribute('aria-expanded', String(on));
};

export function wireWarMenu() {
  // Here and below, `e.target as Element`: these events only come from elements.
  $('speed').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (b) changeSpeed(+b.dataset.v!);
  };
  $('moreBtn').onclick = () => toggleWarMenu($('more').hidden as boolean); // nothing here is hidden "until found", which DOM allows too
  // Giving up takes two taps, and is only offered in the endgame
  $('concede').onclick = () => {
    if (!$('concede').classList.contains('sure')) return toggleConcedeConfirmation(true);
    if (giveCommand(['yield'])) toggleWarMenu(false);
  };
  addEventListener(
    'pointerdown',
    (e) => {
      if (!$('more').hidden && !(e.target as Element).closest('#more,#moreBtn')) toggleWarMenu(false);
    },
    true,
  ); // any touch elsewhere folds it away
}
