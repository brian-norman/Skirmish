// The heads-up display: the clock, the players, the tray and the goal of a mission. What it says of the players is in hud-words.ts.
import * as Campaign from '../campaign.ts';
import * as Coach from '../coach.ts';
import { LINES, icon } from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { PlayerId } from '../sim/types.ts';
import { isCoachedWar } from './coached-war.ts';
import { $ } from './elements.ts';
import type { PieceButton } from './elements.ts';
import {
  classesOf,
  clockHandAngle,
  countTroops,
  describePlayer,
  shortNameFor,
  strengthOf,
} from './hud-words.ts';
import { showNews } from './news.ts';
import { KIT } from './pieces.ts';
import { nameOf, ourselves, temperOf } from './players.ts';
import { camera, cameraMotion, hand, learning, session, view } from './state.ts';

/** With more players than this their buttons are smaller. The goal of a mission needs room too. */
const MOST_AT_FULL_SIZE = 5;
const MOST_BESIDE_A_GOAL = 2;

/** All that the numbers on the screen depend on, when they were last drawn, so that nothing is touched while it stays the same. */
let shownBefore = '';
/** How the hand of the clock is turned, as it was last set. */
let clockHandTurn = '';

/**
 * Shows how things stand: the clock, everyone's troops, the tray and the troops picked up. Called every frame. force: even when nothing seems
 * different.
 */
export function updateHud(force?: boolean) {
  turnClockHand();
  const { state } = session;
  const troops = countTroops(state);
  const screen = isCoachedWar(state) ? Coach.screen(state) : null;
  const shownNow = allThatIsShown(troops, screen);
  if (shownNow === shownBefore && !force) return;
  shownBefore = shownNow;
  $('dayName').textContent = Sim.DAYS[state.day % Sim.DAYS.length];
  $('dayNo').textContent = `Day ${state.day + 1}`;
  updatePowers(troops, !!force);
  $('powers').classList.toggle('later', screen?.powers === false);
  $('hud')
    .querySelector('.date')
    ?.classList.toggle('later', screen?.date === false);
  $('allBtn').classList.toggle('later', screen?.all === false);
  $('concede').hidden = !canConcede();
  for (const button of $('tray').children) updatePiece(button, screen);
  updateSelection();
}

function turnClockHand() {
  const turn = `rotate(${clockHandAngle(session.state.t)} 50 50)`;
  if (turn === clockHandTurn) return;
  clockHandTurn = turn;
  $('hand').setAttribute('transform', turn);
}

/** Everything that `updateHud` shows besides the hand of the clock, to compare with what it showed before. */
function allThatIsShown(troops: number[], screen: Coach.Screen | null) {
  const { state } = session;
  const { inv } = state.players[session.mySeat];
  return [
    troops,
    state.day,
    inv.barracks,
    inv.castle,
    inv.wall,
    inv.strike,
    view.sel.size,
    hand.tool,
    state.crown,
    state.players.map((player) => [player.alive, player.stand, Sim.sieging(state, player.id)]),
    state.final !== null,
    screen && Object.values(screen),
  ].join();
}

/** Giving up is only offered in the endgame, while there is something to give up. */
const canConcede = () => {
  const { state, mySeat } = session;
  return state.final !== null && state.players[mySeat].alive && state.over === null && !learning.lesson;
};

// ---- the players ----------------------------------------------------------------------

/** Shows how strong everyone is, on a button for each player. */
function updatePowers(troops: number[], force: boolean) {
  const { state, online } = session;
  const powers = $('powers');
  if (powers.childElementCount !== state.players.length || force) {
    powers.innerHTML = state.players
      .map(
        (player) =>
          `<button type="button" data-p="${player.id}" style="--c:${LINES[player.color].c}"><i></i><em></em><span></span></button>`,
      )
      .join('');
  }
  const mostAtFullSize = state.mission ? MOST_BESIDE_A_GOAL : MOST_AT_FULL_SIZE;
  powers.classList.toggle('named', !!online);
  powers.classList.toggle('many', state.players.length > mostAtFullSize);
  state.players.forEach((_, player) => updatePower(powers.children[player], player, troops[player]));
}

function updatePower(button: HTMLButtonElement, player: PlayerId, troops: number) {
  const viewer = ourselves();
  const [, name, strength] = button.children;
  button.className = classesOf(viewer, player);
  name.textContent = shortNameFor(viewer, player);
  strength.textContent = strengthOf(viewer, player, troops);
  button.classList.toggle('siege', Sim.sieging(session.state, player));
  button.setAttribute('aria-label', describePlayer(viewer, player, troops, temperOf(player)));
}

/** Has the camera glide to somebody's base, and tells again what kind of rival they are. */
function showPlayer(player: PlayerId) {
  const base = session.state.structs.find((struct) => struct.k === 'base' && struct.o === player);
  if (base) {
    cameraMotion.fling = null;
    cameraMotion.opening = null;
    cameraMotion.glideTo = { x: base.x, y: base.y, z: camera.z };
  }
  const temper = session.state.players[player].alive && temperOf(player);
  if (temper) showNews(`${nameOf(player)} is ${temper.is}. ${temper.way}`, player);
}

// ---- the tray -----------------------------------------------------------------------------

/** Shows how many of a piece there are to build with. screen: in the first war, which pieces are needed by now. */
function updatePiece(button: PieceButton, screen: Coach.Screen | null) {
  const piece = button.dataset.k;
  const count = session.state.players[session.mySeat].inv[piece];
  const number = button.querySelector('b')!; // `wireTray` has put it there
  if (count > Number(number.textContent)) restartAnimation(number, 'up');
  number.textContent = String(count);
  button.disabled = !count;
  button.hidden = piece === 'strike' ? !count : screen?.[piece] === false;
  button.setAttribute('aria-pressed', String(hand.tool === piece));
  button.setAttribute('aria-label', `${KIT[piece].name}, ${count} left`);
}

/** Plays the animation of a class from its beginning, also when it is on already. */
function restartAnimation(element: HTMLElement, className: string) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

/** Shows how many troops are picked up, on a button that lets go of them, or else the one that picks up all. */
function updateSelection() {
  const count = view.sel.size;
  $('selChip').hidden = !count;
  $('selChip').textContent = `${count} selected ×`;
  $('selChip').setAttribute('aria-label', `${count} selected, clear`);
  $('allBtn').hidden = !!count;
}

// ---- the goal of a mission ----------------------------------------------------------------

/** Shows how far the mission is, and points at what matters on the map. Only in a mission. */
export function updateGoal() {
  const { state } = session;
  if (!Campaign.isMissionWar(state)) return;
  const goal = Campaign.goal(state);
  const piece = Campaign.of(state).piece || '';
  if ($('goalPic').dataset.k !== piece) {
    $('goalPic').dataset.k = piece;
    $('goalPic').innerHTML = piece && icon(piece);
  }
  $('goal').style.setProperty('--foe', LINES[state.players[1].color].c);
  if ($('goalText').textContent !== goal.text) $('goalText').textContent = goal.text;
  if ($('goalFoe').textContent !== goal.foeText) $('goalFoe').textContent = goal.foeText;
  fillBar($('goalBar'), goal.k);
  fillBar($('goalFoeBar'), goal.foe);
  view.marks = state.over === null ? Campaign.marks(state) : [];
}

/** share: it can go a little past either end, and the bar does not. */
function fillBar(bar: HTMLElement, share: number) {
  bar.style.transform = `scaleX(${Math.max(0, Math.min(1, share))})`;
}

// ---- at the start ---------------------------------------------------------------------------

/** The hours of night on the dial, up to the new day: a slice of it, as an SVG path. */
function nightPath() {
  const middle = 50;
  const radius = 41.5;
  const dusk = (RULES.evening / 24) * Math.PI * 2;
  const x = middle + radius * Math.sin(dusk);
  const y = middle - radius * Math.cos(dusk);
  return `M50 50L${x} ${y}A41.5 41.5 0 0 1 50 8.5Z`;
}

/** A mark for every other hour on the dial, longer at six, noon, six and midnight. */
const hourMarks = () =>
  Array.from({ length: 12 }, (_, i) => {
    const [from, to] = i % 3 ? [14, 16] : [12, 20];
    return `<line class="tick" x1="50" y1="${from}" x2="50" y2="${to}" transform="rotate(${i * 30} 50 50)"/>`;
  }).join('');

/** Draws the dial, and connects the colours at the top. */
export function wireHud() {
  $('dusk').setAttribute('d', nightPath());
  $('ticks').innerHTML = hourMarks();
  $('powers').onclick = (event) => {
    const button = (event.target as Element).closest('button');
    if (button) showPlayer(Number(button.dataset.p));
  };
}
