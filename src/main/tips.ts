// The line above the tray: tips, which move on when you do the thing, and notes, which explain a rule the first time you meet it.
// What they say, and when a note is due, is in note-list.ts.
import type { NoteId } from '../coach/types.ts';
import { $ } from './elements.ts';
import { hintFor, isLeftToCoach, NOTES, notesOnSurroundings, withNote } from './note-list.ts';
import { learning, messages, session, view } from './state.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';

/** `prefs.tips` for somebody who wants no more of them. */
const NO_MORE_TIPS = 99;
/** Before it was kept which notes were seen, `prefs.tips` counted them too. From here on it had been through them all. */
const TIPS_WHEN_ALL_WERE_SEEN = 11;

/** Drops all that is still waiting to be told. */
export function forgetMessages() {
  messages.notes = [];
  messages.untilLookedOver = null;
}

/** This note has been shown, or something else has said the same, so it never comes again. Nothing happens for undefined. */
export const markNoteSeen = (note: NoteId | undefined) => {
  if (!note || prefs.seen.includes(note)) return;
  prefs.seen.push(note);
  store.set(PREFS_KEY, prefs);
};

/**
 * Shows a note once those before it are read, unless it was shown before or the coach will come to it. A crate does not wait, nor does a
 * golden die, so their lines go next.
 */
export const queueNote = (note: NoteId) => {
  if (isLeftToCoach(session.state, note)) return;
  if (prefs.seen.includes(note) || messages.notes.includes(note)) return;
  messages.notes = withNote(messages.notes, note);
  if (messages.notes.length === 1) showHint();
};

/** Explains what our troops are standing on, and how the war stands for us, if that is new. */
export function noteSurroundings() {
  notesOnSurroundings(session.state, session.mySeat).forEach(queueNote);
}

/** Shows the first of the notes, else the next tip, else nothing. The card of the first war has the place to itself. */
export function showHint() {
  if (learning.coach && !$('lesson').hidden) {
    $('hint').hidden = true;
    return;
  }
  const [note]: (NoteId | undefined)[] = messages.notes;
  const hint = hintFor(note, prefs.tips, !!learning.coach);
  markNoteSeen(note);
  $('hint').hidden = !hint || !!messages.untilLookedOver;
  if (hint) $('hintText').textContent = hint;
  messages.hintSince = view.now;
}

/** The player has done what this tip asks for, so on to the next one, if that is the one that is up. */
export function finishTip(tip: number) {
  if (session.demo || learning.lesson || learning.coach || prefs.tips !== tip) return;
  prefs.tips++;
  store.set(PREFS_KEY, prefs);
  showHint();
}

/** Settles which notes were seen by somebody from before that was kept, and connects the button that wants no more tips. */
export function wireTips() {
  prefs.seen ??= prefs.tips >= TIPS_WHEN_ALL_WERE_SEEN ? Object.keys(NOTES) : [];
  $('hintX').onclick = () => {
    prefs.tips = NO_MORE_TIPS;
    prefs.seen = Object.keys(NOTES);
    messages.notes = [];
    store.set(PREFS_KEY, prefs);
    showHint();
  };
}
