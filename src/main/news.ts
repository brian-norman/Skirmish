// News: big moments, in words that come and go at the top of the screen.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import { LINES } from '../render.ts';
import type { DropKind, PlayerId } from '../sim/types.ts';
import { zoomToFit } from './camera.ts';
import { $ } from './elements.ts';
import { faceSvg } from './page-parts.ts';
import { nameOf, isTeammate } from './players.ts';
import { camera, cameraMotion, hand, learning, messages, session } from './state.ts';
import { queueNote } from './tips.ts';

/** Does this now, or once the look at the whole map is over: big words would cover it. */
export const afterOpening = (f: () => void) => {
  if (messages.untilLookedOver) messages.untilLookedOver.push(f);
  else f();
};

/** What is in a crate, in words. */
const CRATE_NAMES: Record<DropKind, string> = {
  wagon: 'Wagon',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};

/**
 * Shows a line for a few seconds, and no more than three at once. o: in whose colour, or -1 for none. big: in large letters. said:
 * somebody on the map says it, so it stays longer. who: somebody in the campaign is speaking, on the map or not, so show their face, in this
 * mood.
 */
export function showNews(
  text: string,
  o: PlayerId = -1,
  big = false,
  said = false,
  mood: Mood | null = null,
  who: CharacterId | null = null,
) {
  // who: somebody in the campaign is speaking, on the map or not, so show their face
  const p = document.createElement('p');
  p.textContent = text;
  p.className = big ? 'big' : said ? 'say' : '';
  if (o >= 0) {
    const l = LINES[session.state.players[o].color];
    p.style.setProperty('--c', l.c);
    p.style.setProperty('--o', l.on);
  }
  if (who) {
    const f = document.createElement('span');
    const l = LINES[Campaign.hue(who, session.state.players[session.mySeat].color)];
    f.className = 'face';
    f.innerHTML = faceSvg(who, mood, true, session.state.players[session.mySeat].color);
    p.prepend(f);
    p.style.setProperty('--c', l.c);
    p.style.setProperty('--o', l.on);
  }
  $('news').append(p);
  while ($('news').childElementCount > 3) $('news').firstChild!.remove();
  setTimeout(() => p.remove(), said ? 5000 : big ? 3600 : 3000);
}

/** Puts the events of this frame into words, and brings up the notes on them. */
export function reportEvents() {
  for (const e of session.state.ev) {
    if (e.k === 'crown' && e.o >= 0) queueNote('crown');
    else if (e.k === 'duel' && (e.a[0] === session.mySeat || e.b[0] === session.mySeat)) {
      queueNote('dice');
      if (e.trump && (e.w ? e.b : e.a)[0] === session.mySeat) queueNote('twice');
    } else if (
      e.k === 'hit' &&
      e.o !== session.mySeat &&
      session.state.troops.some((t) => t.id === e.by && t.o === session.mySeat)
    ) {
      queueNote('walls');
    }
    if (e.k === 'say') showNews(e.text, e.o, e.big, !e.big, e.mood, session.state.mission && e.who);
    else if (e.k === 'join' || e.k === 'betray') {
      if (e.k === 'join') queueNote('team');
      if (e.x !== undefined && !hand.press && !hand.pinch && !cameraMotion.opening) {
        cameraMotion.fling = null;
        cameraMotion.glideTo = { x: e.x, y: e.y!, z: Math.min(camera.z, Math.max(zoomToFit(), 0.62)) };
      }
    } // somebody changes sides: look there
    else if (e.k === 'mend') {
      showNews(
        e.o === session.mySeat
          ? `Dawn. ${e.n} of your walls stand again`
          : `Dawn. ${nameOf(e.o)} has rebuilt ${e.n} ${e.n === 1 ? 'wall' : 'walls'}`,
        e.o,
      );
    } else if (e.k === 'final') {
      showNews('The endgame', -1, true);
      showNews('Faster takeovers, and no wall lasts');
      queueNote('final');
    } else if (e.k === 'spent') {
      showNews(
        e.o === session.mySeat ? 'Your siege power is spent' : `${nameOf(e.o)}'s siege power is spent`,
        e.o,
      );
    } else if (e.k === 'drop' && e.kind === 'siege') {
      showNews('Siege crate coming!', -1, true);
      queueNote('siege');
    } else if (e.k === 'open' && e.kind === 'siege') {
      showNews(e.o === session.mySeat ? 'Siege power!' : `${nameOf(e.o)} has siege power`, e.o, true);
      showNews(
        e.o === session.mySeat
          ? 'Attack now! Walls fall fast for a day'
          : isTeammate(e.o)
            ? 'Attack together while it lasts'
            : 'Guard your bases for a day',
        e.o,
      );
    } else if (e.k === 'drop' && e.kind === 'wagon') {
      showNews('A wagon is falling. Bring it home');
      queueNote('wagon');
    } else if (e.k === 'haul') {
      if (e.was === session.mySeat && !isTeammate(e.o)) {
        showNews(`${nameOf(e.o)} took the wagon off you!`, e.o, true);
      } else if (e.o === session.mySeat) {
        showNews(
          e.was >= 0 && !isTeammate(e.was)
            ? 'The wagon is yours now! It is going home'
            : 'Your troops are walking the wagon home',
          session.mySeat,
        );
      } else showNews(`${nameOf(e.o)} is walking a wagon home`, e.o);
    } else if (e.k === 'open' && e.kind === 'wagon') {
      showNews(
        e.o === session.mySeat
          ? `The wagon is home! ${e.n} troops climb out`
          : `${nameOf(e.o)} got a wagon home`,
        e.o,
      );
    } else if (e.k === 'drop') {
      if (!learning.coach || session.state.coach!.told.crate !== undefined) {
        showNews(`Supply drop: ${CRATE_NAMES[e.kind].toLowerCase()}`);
      }
      queueNote('crate');
    } else if (e.k === 'open' && e.o === session.mySeat) {
      // a wagon and a siege crate have been dealt with above
      showNews(
        (
          {
            reinforce: `${e.n} reinforcements join you`,
            strike: 'Airstrike ready. Drag it from the tray',
            rush: 'Double time! Your troops are faster and charge sooner',
            turncoat: `${e.n} of ${nameOf(e.from)}'s troops join you`,
          } as Partial<Record<DropKind, string>>
        )[e.kind]!,
        session.mySeat,
      );
    } else if (e.k === 'open' && e.from === session.mySeat && e.n) {
      showNews(`${nameOf(e.o)} turned ${e.n} of your troops`, e.o);
    } else if (e.k === 'crown' && e.o >= 0 && !learning.coach) {
      showNews(
        e.o === session.mySeat
          ? 'You wear the crown. Watch your back'
          : `${nameOf(e.o)} wears the crown. ${isTeammate(e.o) ? 'Help guard it' : 'Rob them for troops'}`,
        e.o,
      );
    } else if (e.k === 'stand' && e.on && e.o === session.mySeat) {
      showNews('Last stand!', session.mySeat, true);
      showNews('Extra die for troops near your base', session.mySeat);
    } else if (e.k === 'stand' && e.on && isTeammate(e.o)) {
      showNews(`${nameOf(e.o)} is making a last stand. Send help`, e.o);
    }
    if (e.k === 'take' && e.prize && e.o === session.mySeat) {
      showNews(`${e.prize} troops join you for robbing the crown`, session.mySeat);
    }
    if (e.k === 'take' && e.b === 'base' && e.was >= 0 && session.state.players[e.was].alive) {
      if (e.o === session.mySeat) showNews(`You took a base from ${nameOf(e.was)}`, session.mySeat);
      else if (e.was === session.mySeat) showNews(`${nameOf(e.o)} took one of your bases`, e.o);
      else if (isTeammate(e.o)) showNews(`${nameOf(e.o)} took a base from ${nameOf(e.was)}`, e.o);
      else if (isTeammate(e.was)) showNews(`${nameOf(e.o)} took a base from ${nameOf(e.was)}`, e.o);
    } else if (e.k === 'out' && e.who !== session.mySeat && session.state.over === null) {
      showNews(`${nameOf(e.who)} ${e.gave ? 'concedes' : 'is out'}`, e.who, true);
    }
  }
}
