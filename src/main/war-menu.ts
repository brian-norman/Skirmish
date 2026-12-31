// The menu under the clock: speed, and giving up.
import { Music } from '../music.ts';
import { act } from './commands.ts';
import { $ } from './elements.ts';
import { session } from './state.ts';

let before = 1; // the speed to go back to after a pause
export function setSpeed(v: number) {
  session.speed = v;
  if (v) before = v;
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
export const pace = (v: number) => {
  if (v !== session.speed) Music.touch(!v ? 'halt' : v > session.speed ? 'faster' : 'slower');
  setSpeed(v);
};
/** Goes on at the speed there was before the pause. */
export const carryOn = () => setSpeed(before);
export const togglePause = () => {
  if (session.online) return;
  pace(session.speed ? 0 : before);
};
const sure = (on: boolean) => {
  $('concede').classList.toggle('sure', on);
  $('concede').textContent = on ? 'Tap again to concede' : 'Concede';
};
export const more = (on: boolean) => {
  sure(false);
  $('more').hidden = !on;
  $('moreBtn').setAttribute('aria-expanded', String(on));
};

export function wireWarMenu() {
  // Here and below, `e.target as Element`: these events only come from elements.
  $('speed').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (b) pace(+b.dataset.v!);
  };
  $('moreBtn').onclick = () => more($('more').hidden as boolean); // nothing here is hidden "until found", which DOM allows too
  // Giving up takes two taps, and is only offered in the endgame
  $('concede').onclick = () => {
    if (!$('concede').classList.contains('sure')) return sure(true);
    if (act(['yield'])) more(false);
  };
  addEventListener(
    'pointerdown',
    (e) => {
      if (!$('more').hidden && !(e.target as Element).closest('#more,#moreBtn')) more(false);
    },
    true,
  ); // any touch elsewhere folds it away
}
