// Starts the game. Everything that is on the page and moves is in main/, by concern:
//
// What everybody uses
//   types.ts            what the page remembers. state.ts holds it
//   state.ts            the war on the screen, the camera, the hand, the lesson and the messages
//   storage.ts          what the browser keeps between visits, and the player's settings
//   elements.ts         `$`, and the elements of the page that have an id
//   page-parts.ts       pieces of HTML that several screens are made of
//   places.ts           places on the map or on the screen, and how they are measured
//   commands.ts         what the player does to the war, and whether they can right now
//   haptics.ts          what the phone does in the hand
//   refusal.ts          the answer to what cannot be done
//   pieces.ts           what the pieces are called, and what they do
// Who is who
//   players.ts, player-names.ts    what players are called: in the war on the screen, and in any
//   colours.ts, player-colours.ts    which colours they wear, and the page with them
// The passing of time
//   loop.ts             every frame, all that is done in it
//   war-time.ts         moving the war on
//   camera-motion.ts    the camera, when it moves by itself
//   wake-lock.ts        keeping the screen of a phone on
//   big-moments.ts      big moments, felt in the hand
// The map under the hand
//   camera.ts, camera-maths.ts    which part of the map is on the screen, and the sums for it
//   pointer.ts          a finger or a mouse on the map
//   keyboard.ts         the keyboard
//   selection.ts, gather-ring.ts    picking up troops and sending them, and which ones a finger gets hold of
//   building.ts         putting a piece from the tray on the map
//   walls.ts, wall-plan.ts    drawing a line of walls, and working it out
//   empty-hand.ts       putting everything down
// Round the map
//   hud.ts, hud-words.ts    the clock, the players, the tray and the goal of a mission
//   war-menu.ts         the menu under the clock: speed, and giving up
//   sound.ts            whether there is sound
//   news.ts, news-words.ts    big moments, in words that come and go
//   tips.ts, note-list.ts    the line above the tray, and all that it can say
// A war from beginning to end
//   war.ts              a war comes on the screen, and leaves it again
//   single-war.ts       a war against the computer
//   morning.ts, morning-words.ts    the cards of the morning
//   end-screen.ts, end-words.ts    the end, and what comes after it
//   saves.ts, save-format.ts    wars that were left behind, and what is kept of them
//   leaving.ts          leaving for the menu, or for something else
// Learning
//   first-war.ts, coached-war.ts    the first war, with a coach
//   practice.ts         the practice map
//   lesson-card.ts, card-words.ts    the card of both
//   finger.ts           the finger that acts out the next move
//   rules-page.ts       the page with the rules
// Screens before a war
//   menu.ts, menu-choices.ts    the menu, and what it offers
//   campaign-screen.ts, mission-list.ts    the campaign
// With friends
//   lobby.ts            the ways into a room and out of it
//   lobby-room.ts, lobby-rows.ts    the room as the page shows it
//   room-link.ts        the code of a room, and the link with it
//   online-war.ts       a war with others
//   online-words.ts     what the page says about rooms and online wars
//
// Where a line names two files, one of them mostly has only words or sums and knows nothing of the page, so that Node can test it.
import { expose } from './debug.ts';
import { wireTray } from './main/building.ts';
import { fitCanvasToWindow, wireCamera } from './main/camera.ts';
import { wireCampaign } from './main/campaign-screen.ts';
import { wireEndScreen } from './main/end-screen.ts';
import { wireFirstWar } from './main/first-war.ts';
import { wireHud } from './main/hud.ts';
import { wireKeyboard } from './main/keyboard.ts';
import { wireLeaving } from './main/leaving.ts';
import { followInvitation, wireLobby } from './main/lobby.ts';
import { startLoop } from './main/loop.ts';
import { wireMenu } from './main/menu.ts';
import { showMorning, wireMorning } from './main/morning.ts';
import { wireOnlineWar } from './main/online-war.ts';
import { wirePointer } from './main/pointer.ts';
import { wirePractice } from './main/practice.ts';
import { wireRulesPage } from './main/rules-page.ts';
import { wireSelection } from './main/selection.ts';
import { wireSingleWar } from './main/single-war.ts';
import { setSound, wireSound } from './main/sound.ts';
import { camera, cameraMotion, session, view } from './main/state.ts';
import { prefs } from './main/storage.ts';
import { wireTips } from './main/tips.ts';
import { beginWar, returnToMenu } from './main/war.ts';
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
// - the tips before `setSound`, which saves the settings, and tips.ts adds to them which notes have been seen
// - everything before `returnToMenu`, which is the first to put something on the screen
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

setSound(prefs.sound);
fitCanvasToWindow();
returnToMenu();
followInvitation();
addEventListener('hashchange', followInvitation);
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
  begin: beginWar,
  dawn: showMorning,
});
globalThis.gameStarted?.(); // index.html waits for this, and loads the page again without it
