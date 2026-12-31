// News: big moments, in words that come and go at the top of the screen.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import { LINES } from '../render.ts';
import type { DropKind, PlayerId } from '../sim/types.ts';
import { fitZ } from './camera.ts';
import { $ } from './elements.ts';
import { face } from './page-parts.ts';
import { called, mate } from './players.ts';
import { camera, cameraMotion, hand, learning, messages, session } from './state.ts';
import { note } from './tips.ts';

export const later = (f: () => void) => {
  if (messages.untilLookedOver) messages.untilLookedOver.push(f);
  else f();
};
const PRIZE: Record<DropKind, string> = {
  wagon: 'Wagon',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};
export function news(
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
    f.innerHTML = face(who, mood, true, session.state.players[session.mySeat].color);
    p.prepend(f);
    p.style.setProperty('--c', l.c);
    p.style.setProperty('--o', l.on);
  }
  $('news').append(p);
  while ($('news').childElementCount > 3) $('news').firstChild!.remove();
  setTimeout(() => p.remove(), said ? 5000 : big ? 3600 : 3000);
}
export function report() {
  for (const e of session.state.ev) {
    if (e.k === 'crown' && e.o >= 0) note('crown');
    else if (e.k === 'duel' && (e.a[0] === session.mySeat || e.b[0] === session.mySeat)) {
      note('dice');
      if (e.trump && (e.w ? e.b : e.a)[0] === session.mySeat) note('twice');
    } else if (
      e.k === 'hit' &&
      e.o !== session.mySeat &&
      session.state.troops.some((t) => t.id === e.by && t.o === session.mySeat)
    ) {
      note('walls');
    }
    if (e.k === 'say') news(e.text, e.o, e.big, !e.big, e.mood, session.state.mission && e.who);
    else if (e.k === 'join' || e.k === 'betray') {
      if (e.k === 'join') note('team');
      if (e.x !== undefined && !hand.press && !hand.pinch && !cameraMotion.opening) {
        cameraMotion.fling = null;
        cameraMotion.glideTo = { x: e.x, y: e.y!, z: Math.min(camera.z, Math.max(fitZ(), 0.62)) };
      }
    } // somebody changes sides: look there
    else if (e.k === 'mend') {
      news(
        e.o === session.mySeat
          ? `Dawn. ${e.n} of your walls stand again`
          : `Dawn. ${called(e.o)} has rebuilt ${e.n} ${e.n === 1 ? 'wall' : 'walls'}`,
        e.o,
      );
    } else if (e.k === 'final') {
      news('The endgame', -1, true);
      news('Faster takeovers, and no wall lasts');
      note('final');
    } else if (e.k === 'spent') {
      news(
        e.o === session.mySeat ? 'Your siege power is spent' : `${called(e.o)}'s siege power is spent`,
        e.o,
      );
    } else if (e.k === 'drop' && e.kind === 'siege') {
      news('Siege crate coming!', -1, true);
      note('siege');
    } else if (e.k === 'open' && e.kind === 'siege') {
      news(e.o === session.mySeat ? 'Siege power!' : `${called(e.o)} has siege power`, e.o, true);
      news(
        e.o === session.mySeat
          ? 'Attack now! Walls fall fast for a day'
          : mate(e.o)
            ? 'Attack together while it lasts'
            : 'Guard your bases for a day',
        e.o,
      );
    } else if (e.k === 'drop' && e.kind === 'wagon') {
      news('A wagon is falling. Bring it home');
      note('wagon');
    } else if (e.k === 'haul') {
      if (e.was === session.mySeat && !mate(e.o)) news(`${called(e.o)} took the wagon off you!`, e.o, true);
      else if (e.o === session.mySeat) {
        news(
          e.was >= 0 && !mate(e.was)
            ? 'The wagon is yours now! It is going home'
            : 'Your troops are walking the wagon home',
          session.mySeat,
        );
      } else news(`${called(e.o)} is walking a wagon home`, e.o);
    } else if (e.k === 'open' && e.kind === 'wagon') {
      news(
        e.o === session.mySeat
          ? `The wagon is home! ${e.n} troops climb out`
          : `${called(e.o)} got a wagon home`,
        e.o,
      );
    } else if (e.k === 'drop') {
      if (!learning.coach || session.state.coach!.told.crate !== undefined) {
        news(`Supply drop: ${PRIZE[e.kind].toLowerCase()}`);
      }
      note('crate');
    } else if (e.k === 'open' && e.o === session.mySeat) {
      // a wagon and a siege crate have been dealt with above
      news(
        (
          {
            reinforce: `${e.n} reinforcements join you`,
            strike: 'Airstrike ready. Drag it from the tray',
            rush: 'Double time! Your troops are faster and charge sooner',
            turncoat: `${e.n} of ${called(e.from)}'s troops join you`,
          } as Partial<Record<DropKind, string>>
        )[e.kind]!,
        session.mySeat,
      );
    } else if (e.k === 'open' && e.from === session.mySeat && e.n) {
      news(`${called(e.o)} turned ${e.n} of your troops`, e.o);
    } else if (e.k === 'crown' && e.o >= 0 && !learning.coach) {
      news(
        e.o === session.mySeat
          ? 'You wear the crown. Watch your back'
          : `${called(e.o)} wears the crown. ${mate(e.o) ? 'Help guard it' : 'Rob them for troops'}`,
        e.o,
      );
    } else if (e.k === 'stand' && e.on && e.o === session.mySeat) {
      news('Last stand!', session.mySeat, true);
      news('Extra die for troops near your base', session.mySeat);
    } else if (e.k === 'stand' && e.on && mate(e.o)) {
      news(`${called(e.o)} is making a last stand. Send help`, e.o);
    }
    if (e.k === 'take' && e.prize && e.o === session.mySeat) {
      news(`${e.prize} troops join you for robbing the crown`, session.mySeat);
    }
    if (e.k === 'take' && e.b === 'base' && e.was >= 0 && session.state.players[e.was].alive) {
      if (e.o === session.mySeat) news(`You took a base from ${called(e.was)}`, session.mySeat);
      else if (e.was === session.mySeat) news(`${called(e.o)} took one of your bases`, e.o);
      else if (mate(e.o)) news(`${called(e.o)} took a base from ${called(e.was)}`, e.o);
      else if (mate(e.was)) news(`${called(e.o)} took a base from ${called(e.was)}`, e.o);
    } else if (e.k === 'out' && e.who !== session.mySeat && session.state.over === null) {
      news(`${called(e.who)} ${e.gave ? 'concedes' : 'is out'}`, e.who, true);
    }
  }
}
