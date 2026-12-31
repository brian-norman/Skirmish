// Starts the game. Everything that is on the page and moves is in main/.
import { expose } from './debug.ts';
import { wireTray } from './main/building.ts';
import { resize, wireCamera } from './main/camera.ts';
import { wireCampaign } from './main/campaign-screen.ts';
import { wireEndScreen } from './main/end-screen.ts';
import { wireFirstWar } from './main/first-war.ts';
import { wireHud } from './main/hud.ts';
import { wireKeyboard } from './main/keyboard.ts';
import { wireLeaving } from './main/leaving.ts';
import { invited, wireLobby } from './main/lobby.ts';
import { startLoop } from './main/loop.ts';
import { wireMenu } from './main/menu.ts';
import { dawn, wireMorning } from './main/morning.ts';
import { wireOnlineWar } from './main/online-war.ts';
import { wirePointer } from './main/pointer.ts';
import { wirePractice } from './main/practice.ts';
import { wireRulesPage } from './main/rules-page.ts';
import { wireSelection } from './main/selection.ts';
import { wireSingleWar } from './main/single-war.ts';
import { sound, wireSound } from './main/sound.ts';
import { camera, cameraMotion, session, view } from './main/state.ts';
import { prefs } from './main/storage.ts';
import { wireTips } from './main/tips.ts';
import { begin, toMenu } from './main/war.ts';
import { wireWarMenu } from './main/war-menu.ts';

declare global {
  /** The script `freshness` in index.html puts it there. */
  var gameStarted: (() => void) | undefined;
}

// The modules only say what there is to do, except for storage.ts, which reads the settings. What happens as the page loads happens here, in
// this order.
//
// Most of it could go in any order, as each connects its own buttons and fills in its own part of the page. What must stay as it is:
// - the rules page before the keyboard. Both listen for Escape, and the first to hear it keeps it from the other
// - the tips before `sound`, which saves the settings, and tips.ts adds to them which notes have been seen
// - everything before `toMenu`, which is the first to put something on the screen
wireCamera();
wireHud();
wireTray();
wireWarMenu();
wireSelection();
wireRulesPage();
wireLeaving();
wireTips();
wireFirstWar();
wirePractice();
wireCampaign();
wireLobby();
wireOnlineWar();
wireSound();
wireMorning();
wireEndScreen();
wireMenu();
wireSingleWar();
wirePointer();
wireKeyboard();

sound(prefs.sound);
resize();
toMenu();
invited();
addEventListener('hashchange', invited);
startLoop();
expose({
  get me() {
    return session.mySeat;
  },
  get s() {
    return session.state;
  },
  get opening() {
    return !!cameraMotion.opening;
  },
  cam: camera,
  view,
  begin,
  dawn,
});
globalThis.gameStarted?.(); // index.html waits for this, and loads the page again without it
