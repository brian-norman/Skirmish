// Friends: host a room, share its code, or type one in.
import { Music } from '../music.ts';
import type { Why } from '../net.ts';
import { Net } from '../net.ts';
import type { Level, Mode } from '../protocol.ts';
import { showDemoBesideMenu } from './camera.ts';
import { $ } from './elements.ts';
import { REASONS, whyNotIn } from './online-words.ts';
import { LEVEL_CHOICES, fillChoices, fillColourChoices, numberChoices } from './page-parts.ts';
import type { RowChoice } from './page-parts.ts';
import { SIDES, showRoom } from './lobby-room.ts';
import { CODE_LENGTH, codeInLink, lettersOfCode, linkToRoom } from './room-link.ts';
import { roomToRejoin, roomToReopen } from './saves.ts';
import { session } from './state.ts';
import { HOST_KEY, PREFS_KEY, ROOM_KEY, prefs, store } from './storage.ts';
import type { SavedLodge, SavedTicket } from './types.ts';
import { returnToMenu } from './war.ts';

const CONNECTING = 'Connecting…';
/** What `busyWith` says on the way back into a war. */
const REJOINING = 'Getting you back into the war…';
/** And into our own room. */
const REOPENING = 'Getting you back into your room…';
/** For how long the button says that the link is copied, in ms. */
const COPIED_FOR = 1500;
const MODE_CHOICES: RowChoice[] = [
  ['free', 'Free for all'],
  ['sides', 'Two teams'],
  ['coop', 'Us against computers'],
];

/** What we are in the middle of, in words: opening or entering a room. Empty when it is nothing. */
let busyWith = '';
/** At the door of a room without a host, so another code may be tried as well. */
let waitingForHost = false;
/** What to say to somebody who came by a link, once the server has answered. */
let invitation = '';
/** How many were in the room when it was last shown. */
let seatedBefore = 0;
/** The timer that takes the word Copied off the button again, or 0. */
let copiedTimer = 0;

/** Who we are to the others in a room. */
const ourProfile = () => ({ name: prefs.name || '', color: prefs.color });

// ---- opening the page ----------------------------------------------------------------

/** Opens the page for playing with friends, and looks for the server. say: a line to begin with. */
export function showFriends(say = '') {
  returnToMenu();
  $('menu').hidden = true;
  $('friends').hidden = false;
  $('friends').scrollTop = 0;
  Net.open();
  updateRoom(say);
}

/** Back to the room everyone is in, for the same war once more. Without a connection to it, a new one has to do. */
export function askForRematch() {
  const isInRoom = Net.rematch(ourProfile());
  if (isInRoom) {
    session.online = null;
    session.demo = true; // the war is over, so there is nothing left to save
  }
  showFriends();
}

/** Somebody opened a friend's link, so show them the door with the code filled in. */
export function followInvitation() {
  const code = codeInLink(location.hash);
  if (!code || !session.demo || Net.phase !== 'idle') return;
  showFriends();
  invitation = `You are invited to room ${code}. Add your name and join.`;
  $('frCode').value = code;
  updateRoom(Net.status === 'ready' ? invitation : undefined);
}

// ---- showing it ----------------------------------------------------------------------

/** Shows the page as it should be now: the door, or the room and everyone in it. say: another line at the top. */
export function updateRoom(say?: string) {
  soundOfPeople();
  if ($('friends').hidden) return;
  showProgress(say);
  showDoor();
  if (Net.phase === 'lobby' && Net.view) showRoom(Net.view, copiedTimer !== 0);
  showDemoBesideMenu();
}

/** Somebody coming or leaving is heard, by whoever looks at this page. */
function soundOfPeople() {
  const seated = (Net.phase === 'lobby' && Net.view?.seats.length) || 0;
  if (seated === seatedBefore) return;
  if (!$('friends').hidden) Music.touch(seated > seatedBefore ? 'join' : 'leave');
  seatedBefore = seated;
}

/** The line at the top while we are not in a room: how it goes with the server, and with what we are doing. */
function showProgress(say: string | undefined) {
  if (say !== undefined) $('frSay').textContent = say;
  if (Net.status !== 'ready' && Net.phase !== 'lobby') {
    $('frSay').textContent = whyNoServer();
  } else if ($('frSay').textContent === CONNECTING) {
    $('frSay').textContent = invitation || busyWith;
    invitation = '';
  }
}

/** What there is to say while no server has answered. */
function whyNoServer(): string {
  if (Net.status === 'none') return REASONS.nowhere;
  return Net.status === 'down' ? REASONS.server : CONNECTING;
}

/** The door is where we host a room or type in a code. It gives way to the room. */
function showDoor() {
  const isInside = Net.phase === 'lobby';
  const isLive = Net.status === 'ready';
  $('frDoor').hidden = isInside;
  $('frRoom').hidden = !isInside;
  $('frHost').disabled = !isLive || !!busyWith;
  $('frGo').disabled = !isLive || (!!busyWith && !waitingForHost);
  const name = prefs.name || '';
  if ($('frName').value !== name) $('frName').value = name; // setting it would move the cursor
}

// ---- ways in and out -----------------------------------------------------------------

/** Back into the war or the room we were in. */
export function returnToRoom(kept: SavedLodge | SavedTicket | null) {
  showFriends();
  if (!kept) {
    updateRoom(REASONS.over);
    return;
  }
  $('frCode').value = kept.code;
  if (kept.go) enterRoom(() => Net.resume(kept), REJOINING);
  else enterRoom(() => Net.reopen(kept, ourProfile()), REOPENING);
}

/** We are through the door, or have given up on it. */
function stopWaiting() {
  busyWith = '';
  waitingForHost = false;
}

/** Goes through a door, saying this meanwhile, and says why if that fails. One at a time, unless we are only waiting for a host. */
async function enterRoom(goThrough: () => Promise<unknown>, label: string) {
  if (waitingForHost) {
    Net.close();
    busyWith = '';
  }
  if (busyWith) return;
  waitingForHost = false;
  busyWith = label;
  updateRoom(label);
  try {
    await goThrough();
    stopWaiting();
    updateRoom('');
  } catch (error) {
    const why = (error as Error).message as Why; // net.ts throws nothing else, but for faults, which have a message too
    if (why === 'left') return; // we are somewhere else by now
    stopWaiting();
    turnedAway(why, label);
  }
}

/** Says why we did not get in, and forgets a way back that leads nowhere. label: what we were trying to do. */
function turnedAway(why: Why, label: string) {
  const isWarOver = why === 'nobody' && label === REJOINING;
  if (isWarOver) store.set(ROOM_KEY, null);
  if (why === 'taken') store.set(HOST_KEY, null);
  Net.close();
  updateRoom(whyNotIn(isWarOver ? 'over' : why));
}

/** Out of the room, or away from its door. Outside of both, back to the menu. */
function goBack() {
  if (Net.phase !== 'lobby' && !busyWith) {
    returnToMenu();
    return;
  }
  if (Net.host) store.set(HOST_KEY, null); // left on purpose, so the menu does not offer it
  Net.close();
  stopWaiting();
  updateRoom('');
}

/** Enters the room whose code was typed in. If we were there before, as who we were. */
function joinTypedRoom() {
  const code = $('frCode').value;
  if (code.length !== CODE_LENGTH) {
    updateRoom('Codes are four letters.');
    return;
  }
  $('frCode').blur();
  const kept = [roomToReopen(), roomToRejoin()].find((way) => way?.code === code);
  if (kept) returnToRoom(kept);
  else enterRoom(() => Net.join(code, ourProfile()), 'Looking for the room…');
}

/** Copies the link to this room, and has the button say so for a moment. */
async function copyLink() {
  let isCopied = true;
  try {
    await navigator.clipboard.writeText(linkToRoom(location, Net.code));
  } catch {
    isCopied = false;
  }
  $('frCopy').textContent = isCopied ? 'Copied' : 'Select it';
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copiedTimer = 0;
    updateRoom();
  }, COPIED_FOR);
}

/** Keeps the way back to our own room for as long as we have one, and shows what has changed. */
function lobbyChanged() {
  const { lodge } = Net;
  if (lodge) store.set(HOST_KEY, { ...lodge, saved: Date.now() });
  else if (Net.phase === 'lobby') store.set(HOST_KEY, null); // somebody else is host now
  updateRoom();
}

// ---- the buttons ---------------------------------------------------------------------

/** Connects everything on the page, and listens for changes in the room. */
export function wireLobby() {
  $('rejoin').onclick = () => returnToRoom(roomToReopen() || roomToRejoin());
  $('friendsBtn').onclick = () => showFriends();
  $('frBack').onclick = goBack;
  wireDoor();
  $('frCopy').onclick = copyLink;
  $('frStart').onclick = () => Net.start();
  wireRoom();
  Net.cb.change = lobbyChanged;
  Net.cb.wait = () => {
    waitingForHost = true;
    updateRoom(REASONS.wait);
  };
}

/** Our name, hosting a room, and entering one. */
function wireDoor() {
  $('frName').oninput = () => {
    prefs.name = $('frName').value;
    store.set(PREFS_KEY, prefs);
    Net.profile(ourProfile());
  };
  $('frHost').onclick = () => enterRoom(() => Net.create(ourProfile()), 'Opening a room…');
  $('frCode').oninput = () => {
    $('frCode').value = lettersOfCode($('frCode').value);
  };
  $('frJoin').onsubmit = (event) => {
    event.preventDefault();
    joinTypedRoom();
  };
}

/** What can be chosen in a room: a colour and a side by everyone, the rest by the host. */
function wireRoom() {
  fillColourChoices('frInks', 'frColor', 'frC');
  fillChoices('frBots', 'frBot', numberChoices(0, Net.SEATS - 1));
  fillChoices('frLevels', 'frLevel', LEVEL_CHOICES);
  fillChoices('frModes', 'frMode', MODE_CHOICES);
  $('frInks').onchange = (event) => {
    prefs.color = +chosenIn(event);
    store.set(PREFS_KEY, prefs);
    $('menu').elements.color.value = String(prefs.color);
    Net.profile(ourProfile());
  };
  for (const side of SIDES) {
    $(`frSide${side}`).querySelector('button')!.onclick = () => Net.pick(side); // index.html has one in both
  }
  // `as`: `MODE_CHOICES` and `LEVEL_CHOICES` have no others.
  $('frModes').onchange = (event) => Net.setup({ mode: chosenIn(event) as Mode });
  $('frBots').onchange = (event) => Net.setup({ bots: +chosenIn(event) });
  $('frLevels').onchange = (event) => Net.setup({ level: chosenIn(event) as Level });
}

/** The value that was chosen in a row. Only its choices send this event. */
const chosenIn = (event: Event) => (event.target as HTMLInputElement).value;
