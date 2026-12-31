// The end of a war, for us or for everyone, and what comes after it.
import * as Campaign from '../campaign.ts';
import type { Speech } from '../campaign/state.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import * as Sim from '../sim.ts';
import { Stats } from '../stats.ts';
import { campaign, mission } from './campaign-screen.ts';
import { $ } from './elements.ts';
import { first } from './first-war.ts';
import { friends, rejoin, rematch } from './lobby.ts';
import { showPrefs } from './menu.ts';
import { face, tag } from './page-parts.ts';
import { called, sideOf } from './players.ts';
import { rules } from './rules-page.ts';
import { away, saveRoom, slot, won } from './saves.ts';
import { fresh } from './single-war.ts';
import { hand, learning, session, view } from './state.ts';
import { PREF, WON, prefs, store } from './storage.ts';
import { toMenu } from './war.ts';

export const victory = () =>
  session.state.over !== null && Sim.ally(session.state, session.state.over, session.mySeat);
export function finish(victory: boolean) {
  rules(false);
  $('end').dataset.net = session.online ? '1' : '';
  session.endShown = true;
  session.endShownForAll = session.state.over !== null;
  const p = session.state.players[session.mySeat];
  if (session.endShownForAll || !session.state.teams) {
    Stats.end(
      session.warStats,
      { won: victory, days: session.state.day + 1, kills: p.kills, taken: p.taken, gave: !!p.gave },
      session.state,
    );
  }
  if (session.online) saveRoom();
  else store.set(slot(), null);
  Music.accent(victory ? 'win' : 'lose');
  hand.tool = null;
  view.gather = view.ghost = null;
  hand.press = null;
  $('endTitle').textContent = victory ? 'Last colour standing' : 'End of the line';
  $('endText').textContent = victory ? 'Every base on the map is yours.' : 'Your last base has been taken.';
  const quit = session.state.players.find((q) => q.gave && !Sim.ally(session.state, q.id, session.mySeat)); // a rival who gave up instead of being beaten
  if (
    victory &&
    quit &&
    session.state.players.filter((q) => !Sim.ally(session.state, q.id, session.mySeat)).every((q) => !q.alive)
  ) {
    $('endText').textContent = `${called(quit.id)} conceded. The map is yours.`;
  }
  const place = victory ? 1 : p.place; // only where it says more than won or lost
  $('rank').hidden =
    !place ||
    !!learning.lesson ||
    !!session.state.teams ||
    !!session.state.mission ||
    session.state.players.length < 3;
  $('rank').innerHTML =
    `<b>${['1st', '2nd', '3rd'][place! - 1] || place + 'th'}</b> of ${session.state.players.length}`;
  $('again').textContent = learning.lesson ? 'Play for real' : 'Play again';
  if (session.online) {
    $('again').textContent = session.endShownForAll ? 'Rematch' : 'New room';
    if (!victory) {
      $('endText').textContent =
        session.state.over !== null
          ? `${session.online.names[session.state.over] || LINES[session.state.players[session.state.over].color].name} took the whole map.`
          : session.state.teams
            ? 'Your last base has been taken. Your team fights on, and can still win it for you.'
            : 'Your last base has been taken. The others fight on.';
    }
  }
  if (session.state.teams) {
    if (session.endShownForAll) {
      $('endTitle').textContent = victory ? 'Your team wins' : 'Your team is beaten';
      $('endText').textContent = victory
        ? p.alive
          ? 'Every base on the map is in your hands.'
          : 'You fell, but your team took every base on the map.'
        : `${sideOf(session.state.over!)} took the whole map.`;
    } else $('endTitle').textContent = 'You are out';
  }
  if (p.gave && !victory) {
    $('endTitle').textContent = 'You conceded';
    if (!session.endShownForAll) {
      $('endText').textContent = session.state.teams
        ? 'Your team fights on, and can still win it for you.'
        : 'The others fight on.';
    } else if (!session.state.teams) {
      $('endText').textContent = `The map goes to ${called(session.state.over!)}.`;
    }
  }
  if (learning.lesson) {
    prefs.tips = 99;
    prefs.learnt = 2;
    store.set(PREF, prefs);
    $('endTitle').textContent = 'You are ready';
    $('endText').textContent =
      'You have used every trick in the game. Now try them on somebody who fights back.';
    if (!prefs.wars) $('again').textContent = 'Play an easy war';
  }
  if (session.state.coach) {
    if (victory) {
      $('endTitle').textContent = 'You won your first war';
      if (!prefs.wars) {
        prefs.wars = 1;
        prefs.rivals = 2;
        prefs.level = 'easy';
        showPrefs();
        store.set(PREF, prefs);
        $('again').textContent = 'Play two easy rivals';
      } else $('again').textContent = 'Play a single war';
    } else $('again').textContent = 'Try again';
  }
  $('endFace').hidden = !session.state.mission;
  $('endPrize').textContent =
    session.state.coach && !victory
      ? 'More buildings train more troops. Take the grey ones early, and go for their base once you have twice as many troops as they do.'
      : '';
  if (Campaign.isMissionWar(session.state)) {
    const M = Campaign.of(session.state);
    const done = won();
    const next = Campaign.next(M.id);
    const [who, line, mood]: Speech = victory ? M.won : [M.foe, '', 'glad'];
    if (!done[M.id]) {
      prefs.form = Campaign.form(prefs.form, victory);
      store.set(PREF, prefs);
    } // going back to an old mission does not count
    if (victory) {
      done[M.id] = { day: session.state.day + 1 };
      store.set(WON, done);
    }
    $('endTitle').textContent = victory ? M.name : 'Not this time';
    $('endText').textContent = victory
      ? Campaign.quote(who, line)
      : session.state.mission.why || 'Your last base has been taken.';
    $('endPrize').textContent = victory ? M.prize || '' : M.tip;
    $('endFace').innerHTML = face(who, mood || 'calm', false, p.color);
    $('again').textContent = !victory ? 'Try again' : next ? 'Next mission' : 'Campaign';
  }
  // Who took your last base, in their colour. It replaces the plain words, and goes before what became of the others.
  if (!victory && !p.alive && p.by >= 0 && !session.state.mission?.why) {
    const b = tag('b', called(p.by));
    const l = LINES[session.state.players[p.by].color];
    const rest = $('endText').textContent.replace('Your last base has been taken.', '').trim();
    b.className = 'by';
    b.style.setProperty('--c', l.c);
    b.style.setProperty('--o', l.on);
    $('endText').replaceChildren(
      b,
      session.state.over === p.by && !session.state.teams && session.state.players.length > 2
        ? ' took your last base, and with it the whole map.'
        : ` took your last base. ${rest}`.trimEnd(),
    );
  }
  $('watch').hidden = session.state.over !== null;
  $('dawn').hidden = true;
  $('end').hidden = false;
  $('again').focus({ preventScroll: true });
}

export function wireEndScreen() {
  $('again').onclick = () => {
    if (session.state.mission) {
      const id = session.state.mission.id;
      if (!victory()) mission(id);
      else campaign(Campaign.next(id)?.id || id);
    } else if (session.state.coach && !victory()) first(true);
    else if (session.online?.cut) rejoin(away());
    else if (session.online && session.state.over !== null) rematch();
    else if (session.online || $('end').dataset.net) friends();
    else fresh();
  };
  $('toMenu').onclick = toMenu;
  $('watch').onclick = () => {
    $('end').hidden = true;
  };
}
