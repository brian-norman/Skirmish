// Friends: host a room, share its code, or type one in.
import { Music } from '../music.ts';
import type { Why } from '../net.ts';
import { Net } from '../net.ts';
import type { Level, Mode, SeatRow } from '../protocol.ts';
import { LINES } from '../render.ts';
import { frameDemo } from './camera.ts';
import { tint } from './colours.ts';
import { $ } from './elements.ts';
import { HOW, inks, stops } from './page-parts.ts';
import type { Stop } from './page-parts.ts';
import { away, hosted } from './saves.ts';
import { session } from './state.ts';
import { HSAVE, PREF, RSAVE, prefs, store } from './storage.ts';
import type { SavedLodge, SavedTicket } from './types.ts';
import { toMenu } from './war.ts';

export const WHY: Record<Exclude<Why, 'left' | 'none'> | 'wait' | 'nowhere', string> &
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
const link = () => `${location.origin}${location.pathname}#${Net.code}`; // fills in the code
const who = () => ({ name: prefs.name || '', color: prefs.color });
let invite = '';
export function friends(say = '') {
  toMenu();
  $('menu').hidden = true;
  $('friends').hidden = false;
  $('friends').scrollTop = 0;
  Net.open();
  room(say);
}
// Back to the room everyone is in, for the same war once more. Without a connection to it, a new one has to do.
export function rematch() {
  const ok = Net.rematch(who());
  if (ok) {
    session.online = null;
    session.demo = true;
  }
  friends();
} // demo: the war is over, so there is nothing left to save
let doing = '';
let waiting = false;
let seated = 0; // waiting: at the door of a room without a host, so another code may be tried as well
export function room(say?: string) {
  const here = (Net.phase === 'lobby' && Net.view?.seats.length) || 0;
  if (here !== seated) {
    if (!$('friends').hidden && (here || seated)) Music.touch(here > seated ? 'join' : 'leave');
    seated = here;
  }
  if ($('friends').hidden) return;
  const live = Net.status === 'ready';
  const inside = Net.phase === 'lobby';
  const v = Net.view;
  if (say !== undefined) $('frSay').textContent = say;
  if (!live && !inside) {
    $('frSay').textContent =
      Net.status === 'none' ? WHY.nowhere : Net.status === 'down' ? WHY.server : 'Connecting…';
  } else if ($('frSay').textContent === 'Connecting…') {
    $('frSay').textContent = invite || doing;
    invite = '';
  }
  $('frDoor').hidden = inside;
  $('frRoom').hidden = !inside;
  $('frHost').disabled = !live || !!doing;
  $('frGo').disabled = !live || (!!doing && !waiting);
  $('frName').value !== (prefs.name || '') && ($('frName').value = prefs.name || '');
  if (!inside || !v) return frameDemo();
  $('frShown').textContent = Net.code;
  if (!copied) $('frCopy').textContent = 'Copy link';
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
    tint(my[1]);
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
  frameDemo();
}
const REJOIN = 'Getting you back into the war…';
const REOPEN = 'Getting you back into your room…';
export function rejoin(t: SavedLodge | SavedTicket | null) {
  friends();
  if (!t) return room(WHY.over);
  $('frCode').value = t.code;
  if (t.go) tryRoom(() => Net.resume(t), REJOIN);
  else tryRoom(() => Net.reopen(t, who()), REOPEN);
}
async function tryRoom(f: () => Promise<unknown>, label: string) {
  if (waiting) {
    Net.close();
    doing = '';
  }
  if (doing) return;
  waiting = false;
  doing = label;
  room(label);
  try {
    await f();
    doing = '';
    waiting = false;
    room('');
  } catch (e) {
    if ((e as Error).message === 'left') return; // net.ts throws nothing else
    doing = '';
    waiting = false;
    let why = (e as Error).message as Why; // or that of a fault, which has no line in `WHY`
    if (why === 'nobody' && label === REJOIN) {
      store.set(RSAVE, null);
      why = 'over';
    }
    if (why === 'taken') store.set(HSAVE, null);
    Net.close();
    room(WHY[why] || 'That did not work. Try again in a moment.');
  }
}
let copied = 0;
export function invited() {
  // someone opened a friend's link
  const c = location.hash.slice(1).toUpperCase();
  if (!/^[A-HJ-NP-Z]{4}$/.test(c) || !session.demo || Net.phase !== 'idle') return;
  friends();
  invite = `You are invited to room ${c}. Add your name and join.`;
  $('frCode').value = c;
  room(Net.status === 'ready' ? invite : undefined);
}

export function wireLobby() {
  $('rejoin').onclick = () => rejoin(hosted() || away());
  $('friendsBtn').onclick = () => friends();
  $('frBack').onclick = () => {
    if (Net.phase === 'lobby' || doing) {
      if (Net.host) store.set(HSAVE, null);
      Net.close();
      doing = '';
      waiting = false;
      room('');
    } else toMenu();
  };
  $('frName').oninput = () => {
    prefs.name = $('frName').value;
    store.set(PREF, prefs);
    Net.profile(who());
  };
  $('frHost').onclick = () => tryRoom(() => Net.create(who()), 'Opening a room…');
  $('frCode').oninput = () => {
    $('frCode').value = $('frCode')
      .value.toUpperCase()
      .replace(/[^A-Z]/g, '');
  };
  $('frJoin').onsubmit = (e) => {
    e.preventDefault();
    const c = $('frCode').value;
    if (c.length !== 4) return room('Codes are four letters.');
    $('frCode').blur();
    const back = [hosted(), away()].find((t) => t?.code === c);
    if (back) return rejoin(back);
    tryRoom(() => Net.join(c, who()), 'Looking for the room…');
  };
  $('frCopy').onclick = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(link());
    } catch {
      ok = false;
    }
    $('frCopy').textContent = ok ? 'Copied' : 'Select it';
    clearTimeout(copied);
    copied = setTimeout(() => {
      copied = 0;
      room();
    }, 1500);
  };
  $('frStart').onclick = () => Net.start();
  inks('frInks', 'frColor', 'frC');
  stops(
    'frBots',
    'frBot',
    [0, 1, 2, 3, 4, 5, 6, 7].map((n): Stop => [n, n]),
  );
  stops('frLevels', 'frLevel', HOW);
  $('frInks').onchange = (e) => {
    prefs.color = +(e.target as HTMLInputElement).value;
    store.set(PREF, prefs);
    $('menu').elements.color.value = String(prefs.color);
    Net.profile(who());
  };
  stops('frModes', 'frMode', [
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
    if (t) store.set(HSAVE, { ...t, saved: Date.now() });
    else if (Net.phase === 'lobby') store.set(HSAVE, null);
    room();
  };
  Net.cb.wait = () => {
    waiting = true;
    room(WHY.wait);
  };
}
