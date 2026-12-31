// A war with others, from its start in the room to the loss of the connection. net.ts plays it.
import { Music } from '../music.ts';
import type { Callbacks } from '../net.ts';
import { Net } from '../net.ts';
import * as Render from '../render.ts';
import { LINES } from '../render.ts';
import * as Sim from '../sim.ts';
import type { PlayerId } from '../sim/types.ts';
import { $ } from './elements.ts';
import { updateHud } from './hud.ts';
import { updateRoom } from './lobby.ts';
import { showMorning } from './morning.ts';
import { afterOpening, showNews } from './news.ts';
import { connectionNote, rematchRequests, whyOut } from './online-words.ts';
import { coloursFor } from './player-colours.ts';
import { nameOf, teamInWords } from './players.ts';
import { toggleRules } from './rules-page.ts';
import { roomToRejoin, saveWar } from './saves.ts';
import { hand, session, view } from './state.ts';
import { HOST_KEY, store } from './storage.ts';
import { queueNote } from './tips.ts';
import { beginWar, countWar, introduceRivals, openOnWholeMap } from './war.ts';

/** For how many seconds a line is enough to say that the connection is lost. After that a page does. */
const LINE_IS_ENOUGH = 5;
/** The last seconds of a morning are heard: fewer than this. */
const CLOCK_TICKS = 6;

// ---- every frame ---------------------------------------------------------------------

/**
 * Shows what only an online war needs: a lost connection, the mornings that everybody waits for, and who wants a rematch. Called every frame
 * of one.
 */
export function updateOnlineWar() {
  if (session.endShownForAll) showRematchRequests();
  const secondsLost = session.state.over === null && $('end').hidden ? Net.away : 0;
  updateAwayPage(secondsLost);
  updateMorning();

  const { players } = session.state;
  const isWaiting =
    !players[session.mySeat].offer && players.some(({ ai, alive, offer }) => !ai && alive && offer);
  const note = connectionNote(secondsLost, isWaiting);
  $('netNote').hidden = !note || !$('end').hidden;
  if ($('netNote').textContent !== note) $('netNote').textContent = note;
}

/** Says on the end screen who wants to play again. */
function showRematchRequests() {
  const say = rematchRequests(Net.asking);
  if ($('endNote').textContent === say) return;
  if (say) Music.touch('join');
  $('endNote').textContent = say;
}

/** Covers the map with a page once the connection has been lost for too long, and takes it away again. */
function updateAwayPage(secondsLost: number) {
  const isLong = secondsLost > LINE_IS_ENOUGH;
  if ($('away').hidden === !isLong) return;
  $('away').hidden = !isLong;
  if (isLong) {
    toggleRules(false);
    hand.press = null;
    view.gather = view.ghost = null;
  } else if (!secondsLost && session.state.players[session.mySeat].alive) {
    showNews('You are back in the war', session.mySeat);
  }
}

/** How many seconds were left to choose when `updateMorning` last looked. Undefined before the first morning. */
let leftToChoose: number | undefined;

/** Shows the cards for as long as there is a choice to make, and how long that is. */
function updateMorning() {
  const { offer, alive } = session.state.players[session.mySeat];
  if (offer && alive && $('dawn').hidden && $('end').hidden) {
    showMorning();
    session.timeOwed = 0;
  }
  if ($('dawn').hidden) return;
  if (!offer) {
    $('dawn').hidden = true;
    updateHud(true);
    return;
  }
  const left = Math.max(0, Math.ceil(Net.CHOOSE - (session.state.hold || 0)));
  const hasChosen = $('cards').inert;
  if (left < CLOCK_TICKS && left !== leftToChoose && !hasChosen) Music.touch('clock');
  leftToChoose = left;
  $('dawnWait').textContent = hasChosen ? 'Sending your choice…' : `${left} seconds to choose`;
}

// ---- what net.ts has to say ----------------------------------------------------------

/** The war begins: the same map for everyone, people first and then computers, in the colours that are left. */
const beginOnlineWar: Callbacks['start'] = ({ seat, seed, level, bots, teams, seats: people }) => {
  const taken = people.map((person) => person.color);
  const colors = coloursFor(taken, people.length + bots, LINES.length);
  const war = Sim.create({ players: colors.length, seed, colors, human: false, teams });
  for (const player of war.players.slice(0, people.length)) player.ai = false;
  store.set(HOST_KEY, null);
  session.online = { names: people.map((person) => person.name) };
  session.mySeat = seat;
  beginWar(war, level);
  openOnWholeMap();
  showNews(Sim.country(session.state));
  introduceRivals();
  countWar(teams ? 'teams' : 'online', people.length, Net.warId);
  if (teams) introduceTeams();
};

/** Says who fights whom, if we are not alone. Worked out when it is said: by then our copy of the war may have been replaced. */
function introduceTeams() {
  queueNote('team');
  const isOurs = (id: PlayerId) => Sim.ally(session.state, id, session.mySeat);
  if (session.state.players.filter(({ id }) => isOurs(id)).length < 2) return;
  afterOpening(() => {
    const rival = session.state.players.find(({ id }) => !isOurs(id))!; // no war begins without one
    showNews(`${teamInWords(session.mySeat)} against ${teamInWords(rival.id)}`, -1, true);
  });
}

/** We are out of the room or the war for good. The end screen says why, and offers a way back. */
const showCutOff: Callbacks['lost'] = (why, was) => {
  if (was === 'lobby') {
    updateRoom(whyOut(why));
    return;
  }
  const isElsewhere = why === 'moved';
  session.endShown = true;
  hand.tool = null;
  view.gather = view.ghost = null;
  hand.press = null;
  $('end').dataset.net = '1';
  $('again').textContent = isElsewhere ? 'Play here' : 'Rejoin';
  $('endTitle').textContent = isElsewhere ? 'You left this tab' : 'You were cut off';
  $('away').hidden = true;
  $('endText').textContent = whyOut(why);
  $('rank').hidden = $('watch').hidden = true;
  $('dawn').hidden = true;
  $('end').hidden = false;
  session.online!.cut = true;
};

/** The war as it stands now, after being out of touch or after coming back to the page (`cold`). */
const showWarAsItStands: Callbacks['back'] = ({ state, seat, level, seats: people, cold }) => {
  if (cold) {
    const ticket = roomToRejoin();
    session.online = { names: people.map((person) => person.name) };
    session.mySeat = seat;
    beginWar(state, level);
    session.warStats = ticket?.war || null;
    saveWar();
    showNews('Welcome back', session.mySeat, true);
    return;
  }
  session.state = state;
  view.sel = new Set();
  view.trail = view.goal = view.gather = view.ghost = null;
  hand.press = hand.tool = null;
  Render.clear();
  $('dawn').hidden = true;
  updateHud(true); // `updateMorning` shows the cards again if there is still a choice to make
};

/** Somebody else lost touch or came back. The war goes on either way, so a line says it. */
const tellOfSeat: Callbacks['seat'] = (seat, isAway) => {
  const { online, state } = session;
  if (!online || online.cut || !state.players[seat]?.alive || state.over !== null) return;
  showNews(isAway ? `A computer plays for ${nameOf(seat)}` : `${nameOf(seat)} is back`, seat);
};

/** Listens for what net.ts has to say about the war. */
export function wireOnlineWar() {
  Net.cb.start = beginOnlineWar;
  Net.cb.lost = showCutOff;
  Net.cb.back = showWarAsItStands;
  Net.cb.seat = tellOfSeat;
}
