// The menu, which is the first thing on the screen, and its second page, where a single war is set up.
import * as Campaign from '../campaign.ts';
import type { Level } from '../protocol.ts';
import { showDemoBesideMenu } from './camera.ts';
import { playerColours, setPageColour } from './colours.ts';
import { $ } from './elements.ts';
import { LEVEL_CHOICES, fillColourChoices, fillChoices, textElement } from './page-parts.ts';
import type { RowChoice } from './page-parts.ts';
import { roomToRejoin, lessonToResume, roomToReopen, missionToResume, missionsWon } from './saves.ts';
import { session } from './state.ts';
import { FIRST_WAR_KEY, PREFS_KEY, SINGLE_WAR_KEY, prefs, store } from './storage.ts';

/**
 * The menu leads with one thing: whatever was left behind, else the first war, else the campaign. The rest is smaller, and what a war needs to
 * know is asked only once you want one.
 */
export function showHome() {
  type Offered = [name: string, more: string, offered: unknown];
  type Choice = 'rejoin' | 'resume' | 'firstBtn' | 'learn' | 'campaignBtn' | 'soloBtn' | 'friendsBtn';
  const mine = roomToReopen();
  const room = mine || roomToRejoin();
  const old = store.get(SINGLE_WAR_KEY);
  const begun = store.get(FIRST_WAR_KEY);
  const left = lessonToResume();
  const done = missionsWon();
  const on = missionToResume();
  const next = Campaign.MISSIONS.find((m) => !done[m.id]);
  const tried = !!on || !!done[Campaign.MISSIONS[0].id];
  const novice = !prefs.learnt && prefs.wars <= 3 && !tried;
  const lead: Choice = room
    ? 'rejoin'
    : old
      ? 'resume'
      : begun
        ? 'firstBtn'
        : left
          ? 'learn'
          : novice
            ? 'firstBtn'
            : on || next
              ? 'campaignBtn'
              : 'soloBtn';
  const all: Record<string, Offered> = {
    // what it says, a line below it when it leads, and whether it is a choice at all or only a link at the foot
    rejoin: [
      `${mine ? 'Back to' : 'Rejoin'} room ${room?.code}`,
      mine ? 'You are the host' : 'Take your colour back',
      room,
    ],
    resume: ['Resume war', `You left on day ${(old?.s.day as number) + 1}`, old], // without one nobody sees it
    firstBtn: [
      begun ? 'Resume first war' : 'Learn to play',
      begun ? `You left on day ${begun.s.day + 1}` : 'A real war, with a little help',
      begun || novice,
    ],
    learn: [
      left ? 'Resume practice' : 'Practice tactics',
      left ? 'Pick up where you left off' : 'Forests, hills, crates and more',
      left || prefs.learnt === 1,
    ],
    campaignBtn: [
      'Campaign',
      on
        ? `Continue “${Campaign.of(on.s).name}”`
        : tried && next
          ? `Next: “${next.name}”`
          : `A story in ${Campaign.MISSIONS.length} missions`,
      true,
    ],
    soloBtn: ['Single war', 'Pick your rivals and go', true],
    friendsBtn: ['Play with friends', '', true],
  } satisfies Record<Choice, Offered>;
  const ids = [lead, ...Object.keys(all).filter((k) => k !== lead && all[k][2])];
  const el = Object.fromEntries(
    [...Object.keys(all), 'relearn', 'guideBtn'].map((k): [string, HTMLButtonElement] => [
      k,
      $(k as Choice | 'relearn' | 'guideBtn'),
    ]),
  ); // looked up first: moving one group takes the other off the page for a moment
  for (const k in all) {
    const b = el[k];
    const [name, more] = all[k];
    b.hidden = !all[k][2] && (k !== 'learn' || novice) && k !== 'firstBtn';
    b.className = k === lead ? 'go' : ids.includes(k) ? 'pill' : '';
    if (!b.hidden) {
      b.replaceChildren(textElement('b', name), ...(k === lead ? [textElement('small', more)] : []));
    }
  }
  el.relearn.hidden = !left;
  $('choices').replaceChildren(...ids.map((k) => el[k]));
  $('links').replaceChildren(
    ...Object.keys(el)
      .filter((k) => !ids.includes(k))
      .map((k) => el[k]),
  ); // moved, not only restyled, so the keyboard meets them in the same order
  $('setupSay').textContent = old
    ? `This replaces the war you left on day ${old.s.day + 1}.`
    : 'Every rival is out for themselves.';
  toggleSetup(false);
}

/** Shows the page where a single war is set up, or goes back to the first. */
function toggleSetup(on: boolean) {
  $('home').hidden = on;
  $('setup').hidden = !on;
  $('menu').scrollTop = 0;
  showDemoBesideMenu();
}

/** Shows the settings of a single war, after something else than the player has changed them. */
export const showWarChoices = () => {
  for (const k of ['rivals', 'level'] as const) $('menu').elements[k].value = String(prefs[k]);
  showWarLength();
};

/** More rivals mean a bigger map and a longer war. No minutes: difficulty and the player change those too much. */
const showWarLength = () => {
  const n = prefs.rivals;
  $('howLong').textContent =
    n < 3 ? 'Small map, quick war' : n < 6 ? 'Medium map, longer war' : 'Big map, long war';
};

/** Fills in what there is to choose, and connects the menu, all but the buttons that begin a war (single-war.ts and others). */
export function wireMenu() {
  fillColourChoices('inks', 'color', 'c');
  fillChoices(
    'rivals',
    'rivals',
    [1, 2, 3, 4, 5, 6, 7].map((n): RowChoice => [n, n]),
  );
  fillChoices('levels', 'level', LEVEL_CHOICES);
  for (const k of ['color', 'rivals', 'level'] as const) $('menu').elements[k].value = String(prefs[k]);
  showWarLength();
  $('menu').onchange = () => {
    const f = $('menu').elements;
    prefs.color = +f.color.value;
    prefs.rivals = +f.rivals.value;
    prefs.level = f.level.value as Level; // HOW has no others
    store.set(PREFS_KEY, prefs);
    setPageColour(prefs.color);
    showWarLength();
    if (session.demo) {
      playerColours(prefs.color, session.state.players.length).forEach((c, i) => {
        session.state.players[i].color = c;
      });
    }
  };
  $('soloBtn').onclick = () => {
    toggleSetup(true);
    $('play').focus({ preventScroll: true });
  };
  $('setupBack').onclick = () => {
    toggleSetup(false);
    $('soloBtn').focus({ preventScroll: true });
  };
}
