// The menu under the clock: speed, and giving up.
import { Music } from '../music.ts';
import { giveCommand } from './commands.ts';
import { $ } from './elements.ts';
import { session } from './state.ts';

/** The speed of a war that nobody has sped up or slowed down. */
const USUAL_SPEED = 1;

/** The speed to go back to after a pause. */
let speedBeforePause = USUAL_SPEED;

/** Sets how fast the war goes, and shows it on the buttons. 0 is a pause. */
export function setSpeed(speed: number) {
  session.speed = speed;
  if (speed) speedBeforePause = speed;
  for (const button of $('speed').children) {
    const isOn = Number(button.dataset.v) === speed;
    button.setAttribute('aria-pressed', String(isOn));
    if (isOn) showSpeedOutside(button, speed);
  }
}

/** Shows the speed on the button that unfolds the menu too: folded away, a war standing still must say why. */
function showSpeedOutside(button: HTMLButtonElement, speed: number) {
  const isUsual = speed === USUAL_SPEED;
  const name = button.textContent.trim().toLowerCase();
  $('pace').hidden = isUsual;
  $('pace').innerHTML = button.firstElementChild?.outerHTML ?? '';
  $('moreBtn').setAttribute('aria-label', `Menu, speed and sound${isUsual ? '' : `, now on ${name}`}`);
}

/** The same, when the player asks for it: with a sound. */
export const changeSpeed = (speed: number) => {
  if (speed !== session.speed) Music.touch(soundOfChange(speed));
  setSpeed(speed);
};

const soundOfChange = (speed: number) => {
  if (!speed) return 'halt';
  return speed > session.speed ? 'faster' : 'slower';
};

/** Goes on at the speed there was before the pause. */
export const unpause = () => setSpeed(speedBeforePause);

/** Pauses, or goes on. An online war cannot be paused. */
export const togglePause = () => {
  if (session.online) return;
  changeSpeed(session.speed ? 0 : speedBeforePause);
};

/** Giving up takes two taps. isAsked: the first has been made. */
const toggleConcedeConfirmation = (isAsked: boolean) => {
  $('concede').classList.toggle('sure', isAsked);
  $('concede').textContent = isAsked ? 'Tap again to concede' : 'Concede';
};

/** Unfolds the menu, or folds it away. */
export const toggleWarMenu = (isOpen: boolean) => {
  toggleConcedeConfirmation(false);
  $('more').hidden = !isOpen;
  $('moreBtn').setAttribute('aria-expanded', String(isOpen));
};

/** Connects its buttons, and folds it away at any touch elsewhere. */
export function wireWarMenu() {
  // Here and below, `event.target as Element`: these events only come from elements.
  $('speed').onclick = (event) => {
    const button = (event.target as Element).closest('button');
    if (button) changeSpeed(Number(button.dataset.v));
  };
  $('moreBtn').onclick = () => toggleWarMenu(!!$('more').hidden);
  // Giving up takes two taps, and is only offered in the endgame
  $('concede').onclick = () => {
    if (!$('concede').classList.contains('sure')) return toggleConcedeConfirmation(true);
    if (giveCommand(['yield'])) toggleWarMenu(false);
  };
  const foldAwayFromOutside = (event: PointerEvent) => {
    if (!$('more').hidden && !(event.target as Element).closest('#more,#moreBtn')) toggleWarMenu(false);
  };
  addEventListener('pointerdown', foldAwayFromOutside, true);
}
