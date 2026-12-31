// The morning, when everybody chooses a card.
import { Music } from '../music.ts';
import { icon } from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { Stats } from '../stats.ts';
import { giveCommand } from './commands.ts';
import { $ } from './elements.ts';
import { updateHud } from './hud.ts';
import { KIT } from './pieces.ts';
import { toggleRules } from './rules-page.ts';
import { saveWar } from './saves.ts';
import { hand, session, view } from './state.ts';

/** The world holds still, and the player chooses one of two cards. */
export function showMorning() {
  toggleRules(false);
  const p = session.state.players[session.mySeat];
  Music.accent('dawn');
  hand.tool = null;
  view.gather = view.ghost = null;
  hand.press = null;
  $('dawnTitle').textContent = Sim.DAYS[session.state.day % 7];
  const now = session.state.final !== null && session.state.final >= session.state.day * RULES.daySeconds; // it began with this very morning, after the walls were handed out
  const wait =
    Sim.tale(session.state) || !RULES.final.on ? -1 : now ? 0 : RULES.final.late - session.state.day; // the endgame comes on this day at the latest
  $('gift').textContent =
    session.state.final !== null && !now
      ? 'The endgame: no free walls, and those standing crumble.'
      : wait === 0 || wait === 1
        ? `You receive ${RULES.dailyWalls} walls. The endgame begins ${wait ? 'tomorrow: walls will crumble and takeovers go twice as fast.' : 'today.'}`
        : `You receive ${RULES.dailyWalls} walls.${!Sim.tale(session.state) && session.state.walls.some((w) => w.o === session.mySeat && !Sim.rings(session.state, w)) ? ' Walls away from a base lose a third of their strength.' : ''}`;
  $('cards').innerHTML = p
    .offer! // there is one, or it would be no morning
    .map(
      (k, i) =>
        `<button type="button" data-i="${i}"><span>${icon(k)}</span><b>${k === 'wall' ? RULES.wallBundle + ' walls' : KIT[k].name}</b><small>${KIT[k].about}</small></button>`,
    )
    .join('');
  $('morrow').hidden = !session.state.morrow;
  if (session.state.morrow) {
    $('morrow').innerHTML =
      'Tomorrow' +
      session.state.morrow
        .map((k) => `<span role="img" aria-label="${KIT[k].name}" title="${KIT[k].name}">${icon(k)}</span>`)
        .join('');
  }
  $('cards').inert = false;
  $('dawnWait').textContent = '';
  $('dawn').hidden = false;
  ($('cards').firstChild as HTMLElement).focus({ preventScroll: true });
}

/** Connects the cards. */
export function wireMorning() {
  $('cards').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || !session.state.players[session.mySeat].offer) return;
    Music.touch('card', +b.dataset.i!);
    const i = +b.dataset.i! as 0 | 1; // `showMorning` made two
    const two = session.state.players[session.mySeat].offer!;
    const took = () => Stats.pick(session.warStats, two[i], two[1 - i]);
    if (session.online) {
      if (giveCommand(['pick', i])) {
        $('cards').inert = true;
        took();
      }
      return;
    }
    giveCommand(['pick', i]);
    took();
    $('dawn').hidden = true;
    updateHud(true);
    saveWar();
  };
}
