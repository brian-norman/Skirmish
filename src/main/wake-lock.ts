// The screen of a phone, which goes dark by itself unless it is asked not to.
import { $ } from './elements.ts';
import { session } from './state.ts';

// Keep the phone awake while a war is on.
let awake: WakeLockSentinel | null = null;
let waking = false;
/** How many times that was refused. */
let refused = 0;
export async function stayAwake() {
  const want =
    !session.demo &&
    !document.hidden &&
    $('paused').hidden &&
    $('end').hidden &&
    (session.online || session.speed > 0);
  if (refused >= 3 || waking || !navigator.wakeLock || want === !!awake) return;
  waking = true;
  try {
    if (want) {
      awake = await navigator.wakeLock.request('screen');
      awake.addEventListener('release', () => {
        awake = null;
      });
    } else {
      await awake!.release();
      awake = null;
    }
  } catch {
    awake = null;
    refused++;
  }
  waking = false;
}
