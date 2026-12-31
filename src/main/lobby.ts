// Friends: host a room, share its code, or type one in.
import { Music } from '../music.ts';
import type { Why } from '../net.ts';
import { Net } from '../net.ts';
import type { Level, Mode, SeatRow } from '../protocol.ts';
import { LINES } from '../render.ts';
import { showDemoBesideMenu } from './camera.ts';
import { setPageColour } from './colours.ts';
import { $ } from './elements.ts';
import { LEVEL_CHOICES, fillColourChoices, fillChoices } from './page-parts.ts';
import type { RowChoice } from './page-parts.ts';
import { roomToRejoin, roomToReopen } from './saves.ts';
import { session } from './state.ts';
import { HOST_KEY, PREFS_KEY, ROOM_KEY, prefs, store } from './storage.ts';
import type { SavedLodge, SavedTicket } from './types.ts';
import { returnToMenu } from './war.ts';

/** Why it did not work out, in words, for each `Why` of net.ts and what else can go wrong. */
export const REASONS: Record<Exclude<Why, 'left' | 'none'> | 'wait' | 'nowhere', string> &
  Partial<Record<Why, string>> = {
  over: 'That war is over.',
  nobody: 'No room has that code right now. Check it with the host.',
  wait: 'No room has that code right now. Check it, or wait here: you join as soon as the host is back.',
  started: 'That war has already started.',
  full: 'That room is full.',
  host: 'The host closed the room.',
  gone: 'The connection to the room was lost.',
  busy: 'Could not find a free code. Try again.',
  server:
    "The game server did not answer. Try again in a moment. If this keeps happening, it may have used up today's free limit.",
  moved: 'You are in this room in another tab.',
  taken: 'Somebody else has that room now. Host a new one.',
  drift: 'This device kept falling out of step with the others.',
  version:
    'That room is running another version of the game. Reload this page, and ask the host to do the same.',
  nowhere: 'This copy of the game has no server behind it, so it can only be played solo.',
};

/** The address of the page with the code of the room filled in. */
const roomLink = () => `${location.origin}${location.pathname}#${Net.code}`;

/** Who we are to the others in a room. */
const ourProfile = () => ({ name: prefs.name || '', color: prefs.color });
/** What to say to somebody who came by a link, once the server has answered. */
let invitation = '';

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
  const ok = Net.rematch(ourProfile());
  if (ok) {
    session.online = null;
    session.demo = true; // the war is over, so there is nothing left to save
  }
  showFriends();
}

/** What we are in the middle of, in words: opening or entering a room. Empty when it is nothing. */
let busyWith = '';
/** At the door of a room without a host, so another code may be tried as well. */
let waitingForHost = false;
/** How many were in the room when it was last shown. */
let seatedBefore = 0;

/** Shows the page as it should be now: the door, or the room and everyone in it. say: another line at the top. */
export function updateRoom(say?: string) {
  const here = (Net.phase === 'lobby' && Net.view?.seats.length) || 0;
  if (here !== seatedBefore) {
    if (!$('friends').hidden && (here || seatedBefore)) Music.touch(here > seatedBefore ? 'join' : 'leave');
    seatedBefore = here;
  }
  if ($('friends').hidden) return;
  const live = Net.status === 'ready';
  const inside = Net.phase === 'lobby';
  const v = Net.view;
  if (say !== undefined) $('frSay').textContent = say;
  if (!live && !inside) {
    $('frSay').textContent =
      Net.status === 'none' ? REASONS.nowhere : Net.status === 'down' ? REASONS.server : 'Connecting…';
  } else if ($('frSay').textContent === 'Connecting…') {
    $('frSay').textContent = invitation || busyWith;
    invitation = '';
  }
  $('frDoor').hidden = inside;
  $('frRoom').hidden = !inside;
  $('frHost').disabled = !live || !!busyWith;
  $('frGo').disabled = !live || (!!busyWith && !waitingForHost);
  $('frName').value !== (prefs.name || '') && ($('frName').value = prefs.name || '');
  if (!inside || !v) return showDemoBesideMenu();
  $('frShown').textContent = Net.code;
  if (!copiedTimer) $('frCopy').textContent = 'Copy link';
  $('frOpts').hidden = $('frStart').hidden = !Net.host;
  const fair = Net.fair(v);
  $('frStart').disabled = !fair;
  $('frSay').textContent = Net.host
    ? v.stale
      ? `${v.stale} has an old copy of the game open, and has to reload the page to join.`
      : !fair
        ? v.mode === 'coop'
          ? 'The room is full, so there is no seat for a computer to fight.'
          : 'Everyone is on the same team. Someone has to switch, or add a computer.'
        : v.seats.length < 2
          ? Net.again
            ? 'The others can join from their end screen.'
            : 'Send this code to your friends.'
          : 'Start when everyone is here.'
    : `Waiting for ${v.seats[0]?.[2] || 'the host'} to ${Net.hostAway ? 'come back' : 'start'}.`;
  const li = ([id, c, name]: SeatRow, i: number) => {
    const li = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.setProperty('--c', LINES[c].c);
    li.append(
      dot,
      Object.assign(document.createElement('span'), {
        textContent: name + (id === Net.me ? ' (you)' : i ? '' : ' (host)'),
      }),
    );
    return li;
  };
  const teams = Net.teams(v);
  const mine = v.seats.findIndex((x) => x[0] === Net.me);
  const text = (t: string) => Object.assign(document.createElement('li'), { textContent: t });
  const ps = (n: number) => (n ? [text(`${n} computer${n > 1 ? 's' : ''}`)] : []);
  $('frSides').hidden = !teams;
  $('frSeats').hidden = !!teams;
  $('frSeats').classList.toggle('many', v.seats.length > 4);
  if (!teams) {
    $('frSeats').replaceChildren(
      ...v.seats.map(li),
      ...(v.bots ? [text(`and ${v.bots} computer ${v.bots > 1 ? 'rivals' : 'rival'}`)] : []),
    );
  } else {
    for (const k of [0, 1] as const) {
      const box = $(`frSide${k}`);
      const on = teams[mine] === k;
      box.classList.toggle('on', on);
      box.querySelector('b')!.textContent = v.mode === 'coop' ? ['Your team', 'Rivals'][k] : `Team ${k + 1}`;
      box.querySelector('ul')!.replaceChildren(
        ...(v.seats.map((x, i) => (teams[i] === k ? li(x, i) : null)).filter(Boolean) as HTMLLIElement[]), // null is gone
        ...ps(teams.slice(v.seats.length).filter((t) => t === k).length),
      );
      box.querySelector('button')!.hidden = v.mode === 'coop' || on;
    }
  }
  const my = v.seats.find((x) => x[0] === Net.me);
  if (my) {
    setPageColour(my[1]);
    $(`frC${my[1]}`).checked = true;
  }
  for (const r of $('frInks').children) {
    r.disabled = v.seats.some((x) => x[0] !== Net.me && x[1] === +r.value);
  }
  for (const r of $('frBots').querySelectorAll('input')) {
    r.checked = +r.value === v.bots;
    r.disabled = +r.value + v.seats.length > Net.SEATS || (v.seats.length < 2 && r.value === '0');
  }
  if (v.mode === 'coop') $('frBot-0').disabled = true;
  for (const r of $('frLevels').querySelectorAll('input')) r.checked = r.value === v.level;
  for (const r of $('frModes').querySelectorAll('input')) r.checked = r.value === v.mode;
  showDemoBesideMenu();
}

/** What `busyWith` says on the way back into a war. */
const REJOINING = 'Getting you back into the war…';
/** And into our own room. */
const REOPENING = 'Getting you back into your room…';

/** Back into the war or the room we were in. */
export function returnToRoom(t: SavedLodge | SavedTicket | null) {
  showFriends();
  if (!t) return updateRoom(REASONS.over);
  $('frCode').value = t.code;
  if (t.go) enterRoom(() => Net.resume(t), REJOINING);
  else enterRoom(() => Net.reopen(t, ourProfile()), REOPENING);
}

/** Goes through a door (`f`), saying this meanwhile, and says why if that fails. One at a time, unless we are only waiting for a host. */
async function enterRoom(f: () => Promise<unknown>, label: string) {
  if (waitingForHost) {
    Net.close();
    busyWith = '';
  }
  if (busyWith) return;
  waitingForHost = false;
  busyWith = label;
  updateRoom(label);
  try {
    await f();
    busyWith = '';
    waitingForHost = false;
    updateRoom('');
  } catch (e) {
    if ((e as Error).message === 'left') return; // net.ts throws nothing else
    busyWith = '';
    waitingForHost = false;
    let why = (e as Error).message as Why; // or that of a fault, which has no line in `REASONS`
    if (why === 'nobody' && label === REJOINING) {
      store.set(ROOM_KEY, null);
      why = 'over';
    }
    if (why === 'taken') store.set(HOST_KEY, null);
    Net.close();
    updateRoom(REASONS[why] || 'That did not work. Try again in a moment.');
  }
}

/** The timer that takes the word Copied off the button again, or 0. */
let copiedTimer = 0;

/** Somebody opened a friend's link, so show them the door with the code filled in. */
export function followInvitation() {
  // someone opened a friend's link
  const c = location.hash.slice(1).toUpperCase();
  if (!/^[A-HJ-NP-Z]{4}$/.test(c) || !session.demo || Net.phase !== 'idle') return;
  showFriends();
  invitation = `You are invited to room ${c}. Add your name and join.`;
  $('frCode').value = c;
  updateRoom(Net.status === 'ready' ? invitation : undefined);
}

/** Connects everything on the page, and listens for changes in the room. */
export function wireLobby() {
  $('rejoin').onclick = () => returnToRoom(roomToReopen() || roomToRejoin());
  $('friendsBtn').onclick = () => showFriends();
  $('frBack').onclick = () => {
    if (Net.phase === 'lobby' || busyWith) {
      if (Net.host) store.set(HOST_KEY, null);
      Net.close();
      busyWith = '';
      waitingForHost = false;
      updateRoom('');
    } else returnToMenu();
  };
  $('frName').oninput = () => {
    prefs.name = $('frName').value;
    store.set(PREFS_KEY, prefs);
    Net.profile(ourProfile());
  };
  $('frHost').onclick = () => enterRoom(() => Net.create(ourProfile()), 'Opening a room…');
  $('frCode').oninput = () => {
    $('frCode').value = $('frCode')
      .value.toUpperCase()
      .replace(/[^A-Z]/g, '');
  };
  $('frJoin').onsubmit = (e) => {
    e.preventDefault();
    const c = $('frCode').value;
    if (c.length !== 4) return updateRoom('Codes are four letters.');
    $('frCode').blur();
    const back = [roomToReopen(), roomToRejoin()].find((t) => t?.code === c);
    if (back) return returnToRoom(back);
    enterRoom(() => Net.join(c, ourProfile()), 'Looking for the room…');
  };
  $('frCopy').onclick = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(roomLink());
    } catch {
      ok = false;
    }
    $('frCopy').textContent = ok ? 'Copied' : 'Select it';
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      copiedTimer = 0;
      updateRoom();
    }, 1500);
  };
  $('frStart').onclick = () => Net.start();
  fillColourChoices('frInks', 'frColor', 'frC');
  fillChoices(
    'frBots',
    'frBot',
    [0, 1, 2, 3, 4, 5, 6, 7].map((n): RowChoice => [n, n]),
  );
  fillChoices('frLevels', 'frLevel', LEVEL_CHOICES);
  $('frInks').onchange = (e) => {
    prefs.color = +(e.target as HTMLInputElement).value;
    store.set(PREFS_KEY, prefs);
    $('menu').elements.color.value = String(prefs.color);
    Net.profile(ourProfile());
  };
  fillChoices('frModes', 'frMode', [
    ['free', 'Free for all'],
    ['sides', 'Two teams'],
    ['coop', 'Us against computers'],
  ]);
  $('frModes').onchange = (e) => Net.setup({ mode: (e.target as HTMLInputElement).value as Mode });
  for (const k of [0, 1] as const) $(`frSide${k}`).querySelector('button')!.onclick = () => Net.pick(k);
  $('frBots').onchange = (e) => Net.setup({ bots: +(e.target as HTMLInputElement).value });
  $('frLevels').onchange = (e) => Net.setup({ level: (e.target as HTMLInputElement).value as Level });
  Net.cb.change = () => {
    const t = Net.lodge;
    if (t) store.set(HOST_KEY, { ...t, saved: Date.now() });
    else if (Net.phase === 'lobby') store.set(HOST_KEY, null);
    updateRoom();
  };
  Net.cb.wait = () => {
    waitingForHost = true;
    updateRoom(REASONS.wait);
  };
}
