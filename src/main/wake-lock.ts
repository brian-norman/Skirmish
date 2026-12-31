// The screen of a phone, which goes dark by itself unless it is asked not to.
import { $ } from './elements.ts';
import { session } from './state.ts';

/** After so many refusals it stops asking. */
const MOST_REFUSALS = 3;

/** What keeps the phone awake, while there is one. */
let wakeLock: WakeLockSentinel | null = null;
/** One has been asked for, or is being let go. */
let isPending = false;
/** How many times that was refused. */
let timesRefused = 0;

/** Whether a war is going on, and somebody looks at it. */
const isWarOn = () =>
  !session.demo &&
  !document.hidden &&
  $('paused').hidden &&
  $('end').hidden &&
  (session.online || session.speed > 0);

/** Asks for a lock. The browser takes it back by itself when the page is out of sight. */
async function takeLock() {
  wakeLock = await navigator.wakeLock.request('screen');
  wakeLock.addEventListener('release', () => {
    wakeLock = null;
  });
}

/** Keeps the phone awake while a war is on. Called every frame. */
export async function stayAwake() {
  const isWanted = isWarOn();
  if (timesRefused >= MOST_REFUSALS || isPending || !navigator.wakeLock || isWanted === !!wakeLock) return;
  isPending = true;
  try {
    if (isWanted) {
      await takeLock();
    } else {
      await wakeLock?.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
    timesRefused++;
  }
  isPending = false;
}
