// The morning, when everybody chooses a card. What it says is in morning-words.ts.
import { Music } from '../music.ts';
import { icon } from '../render.ts';
import * as Sim from '../sim.ts';
import type { Piece } from '../sim/types.ts';
import { Stats } from '../stats.ts';
import { giveCommand } from './commands.ts';
import { $ } from './elements.ts';
import { emptyHand } from './empty-hand.ts';
import { updateHud } from './hud.ts';
import { cardName, giftFor } from './morning-words.ts';
import { KIT } from './pieces.ts';
import { toggleRules } from './rules-page.ts';
import { saveWar } from './saves.ts';
import { session } from './state.ts';

const cardHtml = (piece: Piece, i: number) =>
  `<button type="button" data-i="${i}"><span>${icon(piece)}</span><b>${cardName(piece)}</b><small>${KIT[piece].about}</small></button>`;

const pictureHtml = (piece: Piece) =>
  `<span role="img" aria-label="${KIT[piece].name}" title="${KIT[piece].name}">${icon(piece)}</span>`;

/** The world holds still, and the player chooses one of two cards. */
export function showMorning() {
  const { state, mySeat } = session;
  toggleRules(false);
  Music.accent('dawn');
  emptyHand();
  $('dawnTitle').textContent = Sim.DAYS[state.day % Sim.DAYS.length];
  $('gift').textContent = giftFor(state, mySeat);
  const offer = state.players[mySeat].offer ?? []; // there is one, or it would be no morning
  $('cards').innerHTML = offer.map(cardHtml).join('');
  $('morrow').hidden = !state.morrow;
  if (state.morrow) $('morrow').innerHTML = `Tomorrow${state.morrow.map(pictureHtml).join('')}`;
  $('cards').inert = false;
  $('dawnWait').textContent = '';
  $('dawn').hidden = false;
  $('cards').querySelector('button')?.focus({ preventScroll: true });
}

/** The player takes the first card (0) or the second (1). Online the page waits until the room has heard. */
function takeCard(which: 0 | 1) {
  const { offer } = session.state.players[session.mySeat];
  if (!offer) return;
  Music.touch('card', which);
  const isTaken = giveCommand(['pick', which]);
  if (session.online && !isTaken) return;
  if (session.online) $('cards').inert = true;
  Stats.pick(session.warStats, offer[which], offer[1 - which]);
  if (session.online) return;
  $('dawn').hidden = true;
  updateHud(true);
  saveWar();
}

/** Connects the cards. */
export function wireMorning() {
  $('cards').onclick = (event) => {
    const card = (event.target as Element).closest('button');
    if (card) takeCard(card.dataset.i === '1' ? 1 : 0);
  };
}
