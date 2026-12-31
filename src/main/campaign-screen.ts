// The campaign: one line of missions, a word from whoever asks, go.
import * as Campaign from '../campaign.ts';
import * as Render from '../render.ts';
import { LINES, icon } from '../render.ts';
import * as Sim from '../sim.ts';
import type { MissionWar } from '../sim/types.ts';
import { frameDemo } from './camera.ts';
import { $ } from './elements.ts';
import { face, tag } from './page-parts.ts';
import { under, won } from './saves.ts';
import { session, view } from './state.ts';
import { PREF, prefs, store } from './storage.ts';
import type { Won } from './types.ts';
import { begin, counted, resume, seed, survey, toMenu } from './war.ts';

/** The mission being looked at, and the character: their ids. */
let pick: string | null = null;
let friend: string | null = null;
export function campaign(id?: string) {
  toMenu();
  $('menu').hidden = true;
  $('campaign').hidden = false;
  $('campaign').scrollTop = 0;
  const done = won();
  const old = under();
  pick = id || old?.s.mission.id || (Campaign.MISSIONS.find((m) => !done[m.id]) || Campaign.MISSIONS[0]).id;
  friend = null;
  brief();
}
function brief() {
  const done = won();
  const old = under();
  const M = Campaign.find(pick!)!; // `campaign` has picked one that is there
  const on = old?.s.mission.id === pick;
  const d = (done as Record<string, Won[keyof Won]>)[pick!]; // undefined for anything that is not won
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
      b.setAttribute('aria-pressed', String(m.id === pick));
      b.setAttribute(
        'aria-label',
        `Mission ${i + 1}${can ? `, ${m.name}${done[m.id] ? ', won' : ''}` : ', locked'}`,
      );
      b.style.setProperty('--c', LINES[Campaign.hue(m.star || m.foe, prefs.color)].c);
      if (can) f.innerHTML = face(m.star || m.foe, 'calm', true);
      else f.textContent = String(i + 1);
      b.append(f);
      li.append(b);
      return li;
    }),
  );
  const line = $('cpList');
  const at = line.children[Campaign.index(pick!)] as HTMLElement; // an <li> for each mission
  line.scrollLeft = at.offsetLeft - line.offsetLeft - (line.clientWidth - at.offsetWidth) / 2; // on a phone the line slides
  $('cpNo').textContent =
    `${Campaign.chapter(pick!)}, ${Campaign.index(pick!) + 1} of ${Campaign.MISSIONS.length}`;
  $('cpTitle').textContent = M.name;
  $('cpQuote').textContent = M.quote;
  $('cpWho').textContent = Campaign.CAST[M.from].name;
  $('cpFace').innerHTML = face(M.from, 'calm');
  const task = tag('b', M.task);
  if (M.piece) task.insertAdjacentHTML('afterbegin', icon(M.piece));
  $('cpBrief').replaceChildren(task, tag('p', M.how), ...(d ? [tag('p', `Won on day ${d.day}`)] : []));
  $('cpGo').textContent = on ? `Continue day ${old!.s.day + 1}` : d ? 'Play again' : 'Start';
  $('cpOver').hidden = !on;
  folk();
  preview();
}
// Behind the briefing lies the map of that mission as you will find it: at its start, or where you left it. It stands still: `demo` with an `s.mission` is this.
function preview() {
  const old = under();
  session.state = Sim.fit(
    old?.s.mission.id === pick
      ? old.s
      : Campaign.build(pick!, { color: prefs.color, done: won(), form: prefs.form }),
  );
  session.state.ev = [];
  session.timeOwed = 0;
  view.me = session.mySeat;
  view.marks = Campaign.marks(session.state as MissionWar);
  Render.clear();
  frameDemo();
}
function folk() {
  // everyone met so far. Tap a face for a word about them
  const all = Campaign.people(won());
  const who = all.find((c) => c.id === friend);
  $('cpCast').replaceChildren(
    ...all.map((c) => {
      const b = document.createElement('button');
      const f = document.createElement('i');
      b.type = 'button';
      b.dataset.id = c.id;
      b.setAttribute('aria-pressed', String(c.id === friend));
      b.setAttribute('aria-label', `${c.name}, ${c.side}`);
      b.style.setProperty('--c', LINES[Campaign.hue(c.id, prefs.color)].c);
      f.innerHTML = face(c.id, c.side === 'foe' ? 'cross' : c.side === 'friend' ? 'glad' : 'calm', true);
      b.append(f, tag('span', c.side));
      return b;
    }),
  );
  $('cpLore').hidden = !who;
  if (who) $('cpLore').replaceChildren(tag('b', who.name), ' ' + who.text);
}
export function mission(id: string) {
  prefs.wars ||= 1;
  store.set(PREF, prefs);
  const st = Campaign.build(id, { color: prefs.color, seed: seed(), done: won(), form: prefs.form });
  begin(st, 'normal');
  survey();
  counted('campaign');
}

export function wireCampaign() {
  $('campaignBtn').onclick = () => campaign();
  $('cpBack').onclick = toMenu;
  $('cpList').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (b && !b.disabled) {
      pick = b.dataset.id!;
      brief();
      $('cpList').querySelector<HTMLElement>('[aria-pressed=true]')!.focus({ preventScroll: true });
    }
  };
  $('cpCast').onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    friend = friend === b.dataset.id ? null : b.dataset.id!;
    folk();
    $('cpCast').querySelector<HTMLElement>(`[data-id=${b.dataset.id}]`)!.focus({ preventScroll: true });
    if (friend) $('cpLore').scrollIntoView({ block: 'nearest' });
  };
  $('cpGo').onclick = () => {
    const o = under();
    if (o?.s.mission.id === pick) resume(o);
    else mission(pick!);
  };
  $('cpOver').onclick = () => mission(pick!);
}
