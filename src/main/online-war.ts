// A war with others, from its start in the room to the loss of the connection. net.ts plays it.
import { Music } from '../music.ts';
import { Net } from '../net.ts';
import * as Render from '../render.ts';
import { LINES } from '../render.ts';
import * as Sim from '../sim.ts';
import { $ } from './elements.ts';
import { hud } from './hud.ts';
import { WHY, room } from './lobby.ts';
import { dawn } from './morning.ts';
import { later, news } from './news.ts';
import { called, sideOf } from './players.ts';
import { rules } from './rules-page.ts';
import { away, save } from './saves.ts';
import { hand, session, view } from './state.ts';
import { HSAVE, store } from './storage.ts';
import { note } from './tips.ts';
import { begin, counted, meetRivals, survey } from './war.ts';

function asked() {
  const all = Net.asking;
  const say = all.length
    ? `${all.length > 1 ? all.slice(0, -1).join(', ') + ' and ' + all.at(-1) + ' want' : all[0] + ' wants'} a rematch`
    : '';
  if ($('endNote').textContent === say) return;
  if (say) Music.touch('join');
  $('endNote').textContent = say;
}
/** How many seconds were left to choose when `online` last looked. Undefined before the first morning. */
let leftToChoose: number | undefined;
export function online() {
  // things only an online war needs on screen
  if (session.endShownForAll) asked();
  const lost = session.state.over === null && $('end').hidden ? Net.away : 0; // for a moment a line says so, after that a page
  if (lost > 5 === $('away').hidden) {
    $('away').hidden = lost <= 5;
    if (lost > 5) {
      rules(false);
      hand.press = null;
      view.gather = view.ghost = null;
    } else if (!lost && session.state.players[session.mySeat].alive) {
      news('You are back in the war', session.mySeat);
    }
  }
  const p = session.state.players[session.mySeat];
  const wait = session.state.players.some((q) => !q.ai && q.alive && q.offer);
  const left = Math.max(0, Math.ceil(Net.CHOOSE - (session.state.hold || 0)));
  if (p.offer && p.alive && $('dawn').hidden && $('end').hidden) {
    dawn();
    session.timeOwed = 0;
  }
  if (!$('dawn').hidden) {
    if (!p.offer) {
      $('dawn').hidden = true;
      hud(true);
    } else {
      if (left < 6 && left !== leftToChoose && !$('cards').inert) Music.touch('clock');
      leftToChoose = left;
    }
    if (p.offer) {
      $('dawnWait').textContent = $('cards').inert ? 'Sending your choice…' : `${left} seconds to choose`;
    }
  }
  const note = lost > 1.5 ? 'Reconnecting…' : wait && !p.offer ? 'Waiting for the others to choose…' : '';
  $('netNote').hidden = !note || !$('end').hidden;
  if ($('netNote').textContent !== note) $('netNote').textContent = note;
}

export function wireOnlineWar() {
  Net.cb.start = ({ seat, seed, level: lv, bots, teams, seats }) => {
    const used = seats.map((x) => x.color);
    const colors = [...used, ...LINES.map((_, i) => i).filter((i) => !used.includes(i))].slice(
      0,
      seats.length + bots,
    );
    const st = Sim.create({ players: colors.length, seed, colors, human: false, teams });
    seats.forEach((_, i) => {
      st.players[i].ai = false;
    });
    store.set(HSAVE, null);
    session.online = { names: seats.map((x) => x.name) };
    session.mySeat = seat;
    begin(st, lv);
    survey();
    news(Sim.country(session.state));
    meetRivals();
    counted(teams ? 'teams' : 'online', seats.length, Net.warId);
    if (teams) {
      note('team');
      const all = session.state.players.filter((p) => Sim.ally(session.state, p.id, session.mySeat)).length;
      if (all > 1) {
        later(() =>
          news(
            `${sideOf(session.mySeat)} against ${sideOf(session.state.players.find((p) => !Sim.ally(session.state, p.id, session.mySeat))!.id)}`,
            -1,
            true,
          ),
        );
      }
    }
  };
  Net.cb.lost = (why, was) => {
    if (was === 'lobby') return room(WHY[why] || WHY.gone);
    session.endShown = true;
    hand.tool = null;
    view.gather = view.ghost = null;
    hand.press = null;
    $('end').dataset.net = '1';
    $('again').textContent = why === 'moved' ? 'Play here' : 'Rejoin';
    $('endTitle').textContent = why === 'moved' ? 'You left this tab' : 'You were cut off';
    $('away').hidden = true;
    $('endText').textContent = WHY[why] || WHY.gone;
    $('rank').hidden = $('watch').hidden = true;
    $('dawn').hidden = true;
    $('end').hidden = false;
    session.online!.cut = true;
  };
  // The war as it stands now, after being out of touch or after coming back to the page.
  Net.cb.back = ({ state, seat, level: lv, seats, cold }) => {
    if (cold) {
      const t = away();
      session.online = { names: seats.map((x) => x.name) };
      session.mySeat = seat;
      begin(state, lv);
      session.warStats = t?.war || null;
      save();
      return news('Welcome back', session.mySeat, true);
    }
    session.state = state;
    view.sel = new Set();
    view.trail = view.goal = view.gather = view.ghost = null;
    hand.press = hand.tool = null;
    Render.clear();
    $('dawn').hidden = true;
    hud(true); // online() shows the morning again if it is still to come
  };
  // Somebody else lost touch or came back. The war goes on either way, so a line says it.
  Net.cb.seat = (i, away) => {
    if (
      session.online &&
      !session.online.cut &&
      session.state.players[i]?.alive &&
      session.state.over === null
    ) {
      news(away ? `A computer plays for ${called(i)}` : `${called(i)} is back`, i);
    }
  };
}
