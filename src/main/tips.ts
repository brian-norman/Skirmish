// The line above the tray: tips, which move on when you do the thing, and notes, which explain a rule the first time you meet it.
import * as Coach from '../coach.ts';
import type { NoteId } from '../coach/types.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { $ } from './elements.ts';
import { learning, messages, session, view } from './state.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';

/** Drops all that is still waiting to be told. */
export function forgetMessages() {
  messages.notes = [];
  messages.untilLookedOver = null;
}

/** Tips move on when you do the thing. */
const TIPS = [
  'Press and hold near your troops to gather them',
  'Now tap anywhere on the map to send them',
  'Drag a barracks from the tray onto open ground',
  'Grey posts belong to no one. Keep troops beside one until its dial fills',
  'Take a rival base the same way. Break their gate first',
  'A run-up or a hit from behind rolls an extra die. Attack from two sides',
];

/** Notes explain a thing the first time you meet it, in whatever order that happens. Each is shown once ever. */
const NOTES: Record<NoteId, string> = {
  wood: 'Forest: rivals cannot see your troops in here until they are close',
  hill: 'Hill: whoever stands on a higher ring rolls an extra die, and climbing is slow',
  river: 'River: slow to wade, and no extra die in the water. Troops use a bridge when that is quicker',
  lake: 'Deep water: nobody can cross a lake or the sea. Troops walk round by themselves, so narrow ground between shores is worth holding',
  wagon:
    'Too heavy to open here. Stand by the wagon and your troops walk it home, unless rivals rob them on the way',
  bar: "A wall holds your wagon up until its troops break through. It works on rivals' wagons too",
  crate: 'A supply crate is falling. Keep troops inside its ring, and rivals out, until it opens',
  crown: 'The crown marks the strongest player. Take one of their buildings and fresh troops join you',
  behind: 'You are behind, so your buildings train a little faster until you catch up',
  final:
    'The endgame has begun. Takeovers are twice as fast, and even walls round a base crumble. You can concede from the menu under the clock',
  siege: `Whoever holds the siege crate's ring gets ${RULES.final.troops} troops and a day of siege power: walls fall much faster`,
  dice: 'Every fight is a roll of the dice, and the higher number lives. An extra die means the best of two rolls counts',
  twice:
    'A golden die: your troops had two reasons for an extra die, like a castle and a hill, so they win ties too',
  walls: 'Your troops are breaking a rival wall. The more of them, the faster it falls',
  team: "Teammates share castles and what they see, walk through each other's walls and help each other's troops nearby. Those edged in your colour are on your team",
  full: `No room for more troops. Each barracks makes room for ${RULES.barracks.houses} more`,
};

/**
 * This note has been shown, or something else has said the same, so it never comes again. Nothing happens for undefined, or for what has no
 * line in `NOTES`.
 */
export const markNoteSeen = (k: NoteId | undefined) => {
  if (NOTES[k!] && !prefs.seen.includes(k!)) {
    prefs.seen.push(k!); // nobody has a line for undefined
    store.set(PREFS_KEY, prefs);
  }
};

/**
 * Shows a note once those before it are read, unless it was shown before or the coach will come to it. A crate does not wait, nor does a
 * golden die, so their lines go next.
 */
export const queueNote = (k: NoteId) => {
  if (
    learning.coach &&
    (Coach.learning(session.state) ||
      Coach.CUES.some((c) => c.note === k && session.state.coach!.told[c.id] === undefined))
  ) {
    return;
  }
  if (!prefs.seen.includes(k) && !messages.notes.includes(k)) {
    messages.notes.splice(
      k === 'crate' || k === 'siege' || k === 'wagon' || k === 'bar' || k === 'twice'
        ? 1
        : messages.notes.length,
      0,
      k,
    );
    if (messages.notes.length === 1) showHint();
  }
};

/** Explains what our troops are standing on, and how the war stands for us, if that is new. */
export function noteSurroundings() {
  // what are your troops standing on?
  for (const t of session.state.troops) {
    if (t.o === session.mySeat) {
      if (t.land === Sim.WOOD) queueNote('wood');
      if (t.high) queueNote('hill');
      if (Sim.inWater(session.state, t.x, t.y) || Sim.onBridge(session.state, t.x, t.y)) queueNote('river');
      if (
        (session.state.lakes.length || session.state.coast.length) &&
        Sim.shoreDist(session.state, t.x, t.y) < 34
      ) {
        queueNote('lake');
      }
    }
  }
  if (session.state.drops.some((d) => d.bar && d.capBy === session.mySeat)) queueNote('bar');
  if (Sim.troopCount(session.state, session.mySeat) >= Sim.housing(session.state, session.mySeat)) {
    queueNote('full');
  }
  if (session.state.players[session.mySeat].spur >= RULES.behind.most) queueNote('behind');
}

/** Shows the first of the notes, else the next tip, else nothing. The card of the first war has the place to itself. */
export function showHint() {
  if (learning.coach && !$('lesson').hidden) {
    $('hint').hidden = true;
    return;
  }
  const say = NOTES[messages.notes[0]] || (!learning.coach && TIPS[prefs.tips]);
  if (messages.notes[0]) markNoteSeen(messages.notes[0]);
  $('hint').hidden = !say || !!messages.untilLookedOver;
  if (say) $('hintText').textContent = say;
  messages.hintSince = view.now;
}

/** The player has done what tip `i` asks for, so on to the next one, if that is the one that is up. */
export function finishTip(i: number) {
  if (session.demo || learning.lesson || learning.coach || prefs.tips !== i) return;
  prefs.tips++;
  store.set(PREFS_KEY, prefs);
  showHint();
}

/** Settles which notes were seen by somebody from before that was kept, and connects the button that wants no more tips. */
export function wireTips() {
  prefs.seen ??= prefs.tips >= 11 ? Object.keys(NOTES) : [];
  $('hintX').onclick = () => {
    prefs.tips = 99;
    prefs.seen = Object.keys(NOTES);
    messages.notes = [];
    store.set(PREFS_KEY, prefs);
    showHint();
  };
}
