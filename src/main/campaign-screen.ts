// The campaign: one line of missions, a word from whoever asks, go.
import * as Campaign from '../campaign.ts';
import * as Render from '../render.ts';
import { LINES, icon } from '../render.ts';
import * as Sim from '../sim.ts';
import type { MissionWar } from '../sim/types.ts';
import { showDemoBesideMenu } from './camera.ts';
import { $ } from './elements.ts';
import { faceSvg, textElement } from './page-parts.ts';
import { missionToResume, missionsWon } from './saves.ts';
import { session, view } from './state.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';
import type { Won } from './types.ts';
import { beginWar, countWar, resumeWar, randomSeed, openOnWholeMap, returnToMenu } from './war.ts';

/** The mission being looked at, and the character: their ids. */
let shownMission: string | null = null;
let shownCharacter: string | null = null;

/** Opens the campaign at this mission, or at the one that was left or comes next. */
export function showCampaign(id?: string) {
  returnToMenu();
  $('menu').hidden = true;
  $('campaign').hidden = false;
  $('campaign').scrollTop = 0;
  const done = missionsWon();
  const old = missionToResume();
  shownMission =
    id || old?.s.mission.id || (Campaign.MISSIONS.find((m) => !done[m.id]) || Campaign.MISSIONS[0]).id;
  shownCharacter = null;
  showBriefing();
}

/** Shows the line of missions, and what the one being looked at is about. */
function showBriefing() {
  const done = missionsWon();
  const old = missionToResume();
  const M = Campaign.find(shownMission!)!; // `showCampaign` has picked one that is there
  const on = old?.s.mission.id === shownMission;
  const d = (done as Record<string, Won[keyof Won]>)[shownMission!]; // undefined for anything that is not won
  $('cpList').replaceChildren(
    ...Campaign.MISSIONS.map((m, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const can = Campaign.open(m.id, done);
      const f = document.createElement('i');
      b.type = 'button';
      b.dataset.id = m.id;
      b.disabled = !can;
      b.className = done[m.id] ? 'done' : '';
      b.setAttribute('aria-pressed', String(m.id === shownMission));
      b.setAttribute(
        'aria-label',
        `Mission ${i + 1}${can ? `, ${m.name}${done[m.id] ? ', won' : ''}` : ', locked'}`,
      );
      b.style.setProperty('--c', LINES[Campaign.hue(m.star || m.foe, prefs.color)].c);
      if (can) f.innerHTML = faceSvg(m.star || m.foe, 'calm', true);
      else f.textContent = String(i + 1);
      b.append(f);
      li.append(b);
      return li;
    }),
  );
  const line = $('cpList');
  const at = line.children[Campaign.index(shownMission!)] as HTMLElement; // an <li> for each mission
  line.scrollLeft = at.offsetLeft - line.offsetLeft - (line.clientWidth - at.offsetWidth) / 2; // on a phone the line slides
  $('cpNo').textContent =
    `${Campaign.chapter(shownMission!)}, ${Campaign.index(shownMission!) + 1} of ${Campaign.MISSIONS.length}`;
  $('cpTitle').textContent = M.name;
  $('cpQuote').textContent = M.quote;
  $('cpWho').textContent = Campaign.CAST[M.from].name;
  $('cpFace').innerHTML = faceSvg(M.from, 'calm');
  const task = textElement('b', M.task);
  if (M.piece) task.insertAdjacentHTML('afterbegin', icon(M.piece));
  $('cpBrief').replaceChildren(
    task,
    textElement('p', M.how),
    ...(d ? [textElement('p', `Won on day ${d.day}`)] : []),
  );
  $('cpGo').textContent = on ? `Continue day ${old!.s.day + 1}` : d ? 'Play again' : 'Start';
  $('cpOver').hidden = !on;
  showCharacters();
  showMissionMap();
}

/**
 * Behind the briefing lies the map of that mission as you will find it: at its start, or where you left it. It stands still: `demo` with a
 * mission in the war is this.
 */
function showMissionMap() {
  const old = missionToResume();
  session.state = Sim.fit(
    old?.s.mission.id === shownMission
      ? old.s
      : Campaign.build(shownMission!, { color: prefs.color, done: missionsWon(), form: prefs.form }),
  );
  session.state.ev = [];
  session.timeOwed = 0;
  view.me = session.mySeat;
  view.marks = Campaign.marks(session.state as MissionWar);
  Render.clear();
  showDemoBesideMenu();
}

/** Shows everyone met so far. Tap a face for a word about them. */
function showCharacters() {
  // everyone met so far. Tap a face for a word about them
  const all = Campaign.people(missionsWon());
  const who = all.find((c) => c.id === shownCharacter);
  $('cpCast').replaceChildren(
    ...all.map((c) => {
      const b = document.createElement('button');
      const f = document.createElement('i');
      b.type = 'button';
      b.dataset.id = c.id;
      b.setAttribute('aria-pressed', String(c.id === shownCharacter));
      b.setAttribute('aria-label', `${c.name}, ${c.side}`);
      b.style.setProperty('--c', LINES[Campaign.hue(c.id, prefs.color)].c);
      f.innerHTML = faceSvg(c.id, c.side === 'foe' ? 'cross' : c.side === 'friend' ? 'glad' : 'calm', true);
      b.append(f, textElement('span', c.side));
      return b;
    }),
  );
  $('cpLore').hidden = !who;
  if (who) $('cpLore').replaceChildren(textElement('b', who.name), ' ' + who.text);
}

/** Begins this mission from its start. */
export function beginMission(id: string) {
  prefs.wars ||= 1;
  store.set(PREFS_KEY, prefs);
  const st = Campaign.build(id, {
    color: prefs.color,
    seed: randomSeed(),
    done: missionsWon(),
    form: prefs.form,
  });
  beginWar(st, 'normal');
  openOnWholeMap();
  countWar('campaign');
}

/** Connects the list, the faces and the buttons. */
export function wireCampaign() {
  $('campaignBtn').onclick = () => showCampaign();
  $('cpBack').onclick = returnToMenu;
  $('cpList').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (b && !b.disabled) {
      shownMission = b.dataset.id!;
      showBriefing();
      $('cpList').querySelector<HTMLElement>('[aria-pressed=true]')!.focus({ preventScroll: true });
    }
  };
  $('cpCast').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    shownCharacter = shownCharacter === b.dataset.id ? null : b.dataset.id!;
    showCharacters();
    $('cpCast').querySelector<HTMLElement>(`[data-id=${b.dataset.id}]`)!.focus({ preventScroll: true });
    if (shownCharacter) $('cpLore').scrollIntoView({ block: 'nearest' });
  };
  $('cpGo').onclick = () => {
    const o = missionToResume();
    if (o?.s.mission.id === shownMission) resumeWar(o);
    else beginMission(shownMission!);
  };
  $('cpOver').onclick = () => beginMission(shownMission!);
}
