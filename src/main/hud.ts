// The heads-up display: the clock, the players, the tray and the goal of a mission.
import * as Campaign from '../campaign.ts';
import * as Coach from '../coach.ts';
import { LINES, icon } from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { CoachedWar, MissionWar } from '../sim/types.ts';
import { $ } from './elements.ts';
import { showNews } from './news.ts';
import { KIT } from './pieces.ts';
import { nameOf, isTeammate, temperOf } from './players.ts';
import { camera, cameraMotion, hand, learning, session, view } from './state.ts';

/** All that the numbers on the screen depend on, when they were last drawn, so that nothing is touched while it stays the same. */
let shownBefore = '';
/** How the hand of the clock is turned, as it was last set. */
let clockHandTurn = '';

/**
 * Shows how things stand: the clock, everyone's troops, the tray and the troops picked up. Called every frame. force: even when nothing seems
 * different.
 */
export function updateHud(force?: boolean) {
  const turn = `rotate(${Math.round(((session.state.t / RULES.daySeconds) % 1) * 720) / 2} 50 50)`;
  if (turn !== clockHandTurn) $('hand').setAttribute('transform', (clockHandTurn = turn)); // finer steps cannot be seen, and each costs the page a repaint
  const n = session.state.players.map(() => 0);
  for (const t of session.state.troops) n[t.o]++;
  const me = session.state.players[session.mySeat];
  const k = [
    n,
    session.state.day,
    me.inv.barracks,
    me.inv.castle,
    me.inv.wall,
    me.inv.strike,
    view.sel.size,
    hand.tool,
    session.state.crown,
    session.state.players.map((p) => [p.alive, p.stand, Sim.sieging(session.state, p.id)]),
    session.state.final !== null,
    learning.coach && Object.values(Coach.screen(session.state as CoachedWar)),
  ].join();
  if (k === shownBefore && !force) return;
  shownBefore = k;
  $('dayName').textContent = Sim.DAYS[session.state.day % 7];
  $('dayNo').textContent = `Day ${session.state.day + 1}`;
  if ($('powers').childElementCount !== session.state.players.length || force) {
    $('powers').innerHTML = session.state.players
      .map(
        (p) =>
          `<button type="button" data-p="${p.id}" style="--c:${LINES[p.color].c}"><i></i><em></em><span></span></button>`,
      )
      .join('');
  }
  $('powers').classList.toggle('named', !!session.online);
  $('powers').classList.toggle('many', session.state.players.length > (session.state.mission ? 2 : 5)); // the goal needs the room
  session.state.players.forEach((p, i) => {
    const b = $('powers').children[i];
    b.className =
      (p.alive ? '' : 'out ') +
      (i === session.mySeat ? 'me ' : isTeammate(i) ? 'mate ' : '') +
      (session.state.crown === i ? 'crown ' : '') +
      (p.stand ? 'stand' : '');
    b.children[1].textContent = (i !== session.mySeat && (session.online?.names[i] || p.short)) || '';
    b.lastChild!.textContent =
      i === session.mySeat ? `${n[i]}/${Sim.housing(session.state, session.mySeat)}` : String(n[i]);
    b.classList.toggle('siege', Sim.sieging(session.state, i));
    b.setAttribute(
      'aria-label',
      `${session.online?.names[i] || p.name ? (session.online?.names[i] || p.name) + ', ' : ''}${LINES[p.color].name}${i === session.mySeat ? ', you' : isTeammate(i) ? ', on your team' : ''}${temperOf(i) ? ', ' + temperOf(i)!.is : ''}: ${p.alive ? n[i] + ' troops' : 'defeated'}${session.state.crown === i ? ', wears the crown' : ''}${p.stand ? ', last stand' : ''}${Sim.sieging(session.state, i) ? ', siege power' : ''}`,
    );
  });
  const has: Partial<Coach.Screen> = learning.coach ? Coach.screen(session.state as CoachedWar) : {};
  $('powers').classList.toggle('later', has.powers === false);
  $('hud')
    .querySelector('.date')!
    .classList.toggle('later', has.date === false);
  $('allBtn').classList.toggle('later', has.all === false);
  $('concede').hidden =
    session.state.final === null || !me.alive || session.state.over !== null || !!learning.lesson;
  for (const b of $('tray').children) {
    const q = me.inv[b.dataset.k];
    if (q > +b.lastChild!.textContent!) {
      const c = b.lastChild as HTMLElement; // the <b> with the number
      c.classList.remove('up');
      void c.offsetWidth;
      c.classList.add('up');
    }
    b.lastChild!.textContent = String(q);
    b.disabled = !q;
    b.hidden = b.dataset.k === 'strike' ? !q : has[b.dataset.k] === false;
    b.setAttribute('aria-pressed', String(hand.tool === b.dataset.k));
    b.setAttribute('aria-label', `${KIT[b.dataset.k].name}, ${q} left`);
  }
  $('selChip').hidden = !view.sel.size;
  $('selChip').textContent = `${view.sel.size} selected ×`;
  $('selChip').setAttribute('aria-label', `${view.sel.size} selected, clear`);
  $('allBtn').hidden = !!view.sel.size;
}

/** Shows how far the mission is, and points at what matters on the map. Only in a mission. */
export function updateGoal() {
  const q = Campaign.goal(session.state as MissionWar);
  const M = Campaign.of(session.state as MissionWar);
  if ($('goalPic').dataset.k !== (M.piece || '')) {
    $('goalPic').dataset.k = M.piece || '';
    $('goalPic').innerHTML = M.piece ? icon(M.piece) : '';
  }
  $('goal').style.setProperty('--foe', LINES[session.state.players[1].color].c);
  if ($('goalText').textContent !== q.text) $('goalText').textContent = q.text;
  if ($('goalFoe').textContent !== q.foeText) $('goalFoe').textContent = q.foeText;
  $('goalBar').style.transform = `scaleX(${Math.max(0, Math.min(1, q.k))})`;
  $('goalFoeBar').style.transform = `scaleX(${Math.max(0, Math.min(1, q.foe))})`;
  view.marks = session.state.over === null ? Campaign.marks(session.state as MissionWar) : [];
}

/** Draws the dial, and connects the colours at the top. */
export function wireHud() {
  {
    const a = (RULES.evening / 24) * Math.PI * 2;
    $('dusk').setAttribute(
      'd',
      `M50 50L${50 + 41.5 * Math.sin(a)} ${50 - 41.5 * Math.cos(a)}A41.5 41.5 0 0 1 50 8.5Z`,
    );
  } // the hours of night, up to the new day
  $('ticks').innerHTML = Array.from(
    { length: 12 },
    (_, i) =>
      `<line class="tick" x1="50" y1="${i % 3 ? 14 : 12}" x2="50" y2="${i % 3 ? 16 : 20}" transform="rotate(${i * 30} 50 50)"/>`,
  ).join('');
  $('powers').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    const q = session.state.structs.find((x) => x.k === 'base' && x.o === +b.dataset.p!);
    if (q) {
      cameraMotion.fling = cameraMotion.opening = null;
      cameraMotion.glideTo = { x: q.x, y: q.y, z: camera.z };
    }
    const who = +b.dataset.p!;
    const way = session.state.players[who].alive && temperOf(who);
    if (way) showNews(`${nameOf(who)} is ${way.is}. ${way.way}`, who);
  };
}
