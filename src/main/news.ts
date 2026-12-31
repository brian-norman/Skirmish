// News: big moments, in words that come and go at the top of the screen. What the words are is in news-words.ts.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import { LINES } from '../render.ts';
import type { PlayerColour } from '../render/types.ts';
import type { PlayerId } from '../sim/types.ts';
import { zoomToFit } from './camera.ts';
import { $ } from './elements.ts';
import { tellingsOf } from './news-words.ts';
import { faceSvg } from './page-parts.ts';
import { ourselves } from './players.ts';
import { camera, cameraMotion, hand, messages, session } from './state.ts';
import { queueNote } from './tips.ts';

/** How many lines there are at once, at most. The oldest makes room. */
const MOST_LINES = 3;
/** How many milliseconds a line stays: one that is only told, one in large letters, and what somebody says. */
const TOLD_MS = 3000;
const BIG_MS = 3600;
const SAID_MS = 5000;

/** The camera comes at least this near to somebody who changes sides. */
const NEAR_ENOUGH = 0.62;

/** Does this now, or once the look at the whole map is over: big words would cover it. */
export const afterOpening = (tell: () => void) => {
  if (messages.untilLookedOver) messages.untilLookedOver.push(tell);
  else tell();
};

/** Gives a line a colour, and the one that reads on top of it. */
function paintLine(line: HTMLElement, colour: PlayerColour) {
  line.style.setProperty('--c', colour.c);
  line.style.setProperty('--o', colour.on);
}

/** Puts the face of whoever is speaking in front of a line, which gets their colour. */
function addFace(line: HTMLElement, who: CharacterId, mood: Mood | null) {
  const ourColour = session.state.players[session.mySeat].color;
  const face = document.createElement('span');
  face.className = 'face';
  face.innerHTML = faceSvg(who, mood, true, ourColour);
  line.prepend(face);
  paintLine(line, LINES[Campaign.hue(who, ourColour)]);
}

/** For how long a line can be read. */
function millisecondsFor(big: boolean, said: boolean) {
  if (said) return SAID_MS;
  return big ? BIG_MS : TOLD_MS;
}

/**
 * Shows a line for a few seconds, and no more than three at once. owner: in whose colour, or -1 for none. big: in large letters. said:
 * somebody on the map says it, so it stays longer. who: somebody in the campaign is speaking, on the map or not, so show their face, in this
 * mood.
 */
export function showNews(
  text: string,
  owner: PlayerId = -1,
  big = false,
  said = false,
  mood: Mood | null = null,
  who: CharacterId | null = null,
) {
  const line = document.createElement('p');
  line.textContent = text;
  if (big) line.className = 'big';
  else line.className = said ? 'say' : '';
  if (owner >= 0) paintLine(line, LINES[session.state.players[owner].color]);
  if (who) addFace(line, who, mood);
  $('news').append(line);
  while ($('news').childElementCount > MOST_LINES) $('news').firstElementChild?.remove();
  setTimeout(() => line.remove(), millisecondsFor(big, said));
}

/** Has the camera glide to where somebody changes sides, unless it is busy already. */
function lookAt(x: number, y: number) {
  if (hand.press || hand.pinch || cameraMotion.opening) return;
  cameraMotion.fling = null;
  cameraMotion.glideTo = { x, y, z: Math.min(camera.z, Math.max(zoomToFit(), NEAR_ENOUGH)) };
}

/** Puts the events of this frame into words, and brings up the notes on them. */
export function reportEvents() {
  const viewer = ourselves();
  for (const event of session.state.ev) {
    for (const telling of tellingsOf(event, viewer)) {
      if (typeof telling === 'string') queueNote(telling);
      else showNews(telling.text, telling.owner, telling.big, telling.said, telling.mood, telling.who);
    }
    if (event.k !== 'join' && event.k !== 'betray') continue;
    if (event.x !== undefined && event.y !== undefined) lookAt(event.x, event.y);
  }
}
