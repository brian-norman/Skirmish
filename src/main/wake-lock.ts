// The screen of a phone, which goes dark by itself unless it is asked not to.
import { $ } from './elements.ts';
import { session } from './state.ts';

/** What keeps the phone awake, while there is one. */
let wakeLock: WakeLockSentinel | null = null;
/** One has been asked for, or is being let go. */
let wakeLockPending = false;
/** How many times that was refused. */
let timesRefused = 0;

/** Keeps the phone awake while a war is on. Called every frame. After three refusals it stops asking. */
export async function stayAwake() {
  const want =
    !session.demo &&
    !document.hidden &&
    $('paused').hidden &&
    $('end').hidden &&
    (session.online || session.speed > 0);
  if (timesRefused >= 3 || wakeLockPending || !navigator.wakeLock || want === !!wakeLock) return;
  wakeLockPending = true;
  try {
    if (want) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } else {
      await wakeLock!.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
    timesRefused++;
  }
  wakeLockPending = false;
}
