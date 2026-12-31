// The news in words: what a line says about something that happened, which depends on who reads it. Knows nothing of the page.
import type { CharacterId, Mood } from '../campaign/state.ts';
import type { NoteId } from '../coach/types.ts';
import { NOBODY } from '../sim.ts';
import type { DropKind, EventMap, GameEvent, PlayerId } from '../sim/types.ts';
import { isTeammateOf, nameFor } from './player-names.ts';
import type { Viewer } from './player-names.ts';

/** A line of news. */
export interface NewsLine {
  text: string;
  /** In whose colour, or `NOBODY` for none. */
  owner: PlayerId;
  /** In large letters. */
  big?: boolean;
  /** Somebody on the map says it, so it stays longer. */
  said?: boolean;
  /** The character in the campaign who is speaking, on the map or not, and the face they make. */
  who?: CharacterId;
  mood?: Mood;
}
/** What to tell about an event: a line of news, or the id of a note that explains it. */
export type Telling = NewsLine | NoteId;

/** What is in a crate, in words. */
const CRATE_NAMES: Record<DropKind, string> = {
  wagon: 'Wagon',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};

const line = (text: string, owner: PlayerId = NOBODY): NewsLine => ({ text, owner });
const bigLine = (text: string, owner: PlayerId = NOBODY): NewsLine => ({ text, owner, big: true });

/** What there is to tell about an event, in order. Nothing for whatever the viewer sees by themselves, or has no part in. */
export function tellingsOf(event: GameEvent, viewer: Viewer): Telling[] {
  switch (event.k) {
    case 'say':
      return speechOf(event, viewer);
    case 'duel':
      return notesOnDuel(event, viewer);
    case 'hit':
      return isHitByOurs(event, viewer) ? ['walls'] : [];
    case 'join':
      return ['team'];
    case 'mend':
      return [wallsMended(event, viewer)];
    case 'final':
      return [bigLine('The endgame'), line('Faster takeovers, and no wall lasts'), 'final'];
    case 'spent':
      return [siegePowerSpent(event, viewer)];
    case 'drop':
      return crateFalling(event, viewer);
    case 'open':
      return crateOpened(event, viewer);
    case 'haul':
      return [wagonOnItsWay(event, viewer)];
    case 'crown':
      return crownTaken(event, viewer);
    case 'stand':
      return lastStand(event, viewer);
    case 'take':
      return [...crownRobbed(event, viewer), ...baseTaken(event, viewer)];
    case 'out':
      return playerOut(event, viewer);
    default:
      return [];
  }
}

/** Somebody says something, or the war itself does, in big letters. Only a mission has faces. */
const speechOf = ({ text, o: owner, big, who, mood }: EventMap['say'], { s }: Viewer): NewsLine[] => [
  { text, owner, big, said: !big, mood, who: s.mission && who },
];

/** One of ours rolled dice, and perhaps won a tie for having more reasons. */
function notesOnDuel({ a, b, w: winner, trump }: EventMap['duel'], { seat }: Viewer): NoteId[] {
  if (a[0] !== seat && b[0] !== seat) return [];
  const [owner] = winner ? b : a;
  return trump && owner === seat ? ['dice', 'twice'] : ['dice'];
}

const isHitByOurs = ({ o: owner, by }: EventMap['hit'], { s, seat }: Viewer) =>
  owner !== seat && s.troops.some((troop) => troop.id === by && troop.o === seat);

function wallsMended({ o: owner, n: count }: EventMap['mend'], viewer: Viewer): NewsLine {
  if (owner === viewer.seat) return line(`Dawn. ${count} of your walls stand again`, owner);
  return line(
    `Dawn. ${nameFor(viewer, owner)} has rebuilt ${count} ${count === 1 ? 'wall' : 'walls'}`,
    owner,
  );
}

const siegePowerSpent = ({ o: owner }: EventMap['spent'], viewer: Viewer): NewsLine =>
  line(
    owner === viewer.seat ? 'Your siege power is spent' : `${nameFor(viewer, owner)}'s siege power is spent`,
    owner,
  );

// ---- crates and wagons ----------------------------------------------------------------

function crateFalling({ kind }: EventMap['drop'], { s }: Viewer): Telling[] {
  if (kind === 'siege') return [bigLine('Siege crate coming!'), 'siege'];
  if (kind === 'wagon') return [line('A wagon is falling. Bring it home'), 'wagon'];
  // In the first war the coach tells of the first one.
  const isLeftToCoach = s.coach && s.coach.told.crate === undefined;
  return isLeftToCoach ? ['crate'] : [line(`Supply drop: ${CRATE_NAMES[kind].toLowerCase()}`), 'crate'];
}

function crateOpened(event: EventMap['open'], viewer: Viewer): NewsLine[] {
  const { kind, o: owner, n: count, from } = event;
  const isOurs = owner === viewer.seat;
  if (kind === 'siege') return siegePowerWon(owner, viewer);
  if (kind === 'wagon') {
    return [
      line(
        isOurs
          ? `The wagon is home! ${count} troops climb out`
          : `${nameFor(viewer, owner)} got a wagon home`,
        owner,
      ),
    ];
  }
  if (isOurs) {
    const contents = {
      reinforce: `${count} reinforcements join you`,
      strike: 'Airstrike ready. Drag it from the tray',
      rush: 'Double time! Your troops are faster and charge sooner',
      turncoat: `${count} of ${nameFor(viewer, from)}'s troops join you`,
    };
    return [line(contents[kind], owner)];
  }
  if (from === viewer.seat && count) {
    return [line(`${nameFor(viewer, owner)} turned ${count} of your troops`, owner)];
  }
  return [];
}

function siegePowerWon(owner: PlayerId, viewer: Viewer): NewsLine[] {
  if (owner === viewer.seat) {
    return [bigLine('Siege power!', owner), line('Attack now! Walls fall fast for a day', owner)];
  }
  const advice = isTeammateOf(viewer, owner)
    ? 'Attack together while it lasts'
    : 'Guard your bases for a day';
  return [bigLine(`${nameFor(viewer, owner)} has siege power`, owner), line(advice, owner)];
}

function wagonOnItsWay({ o: owner, was }: EventMap['haul'], viewer: Viewer): NewsLine {
  const { seat } = viewer;
  if (was === seat && !isTeammateOf(viewer, owner)) {
    return bigLine(`${nameFor(viewer, owner)} took the wagon off you!`, owner);
  }
  if (owner !== seat) return line(`${nameFor(viewer, owner)} is walking a wagon home`, owner);
  return line(
    was >= 0 && !isTeammateOf(viewer, was)
      ? 'The wagon is yours now! It is going home'
      : 'Your troops are walking the wagon home',
    owner,
  );
}

// ---- the crown, bases and players -------------------------------------------------------

function crownTaken({ o: owner }: EventMap['crown'], viewer: Viewer): Telling[] {
  if (owner < 0) return [];
  // In the first war the note says enough.
  if (viewer.s.coach) return ['crown'];
  if (owner === viewer.seat) return ['crown', line('You wear the crown. Watch your back', owner)];
  const advice = isTeammateOf(viewer, owner) ? 'Help guard it' : 'Rob them for troops';
  return ['crown', line(`${nameFor(viewer, owner)} wears the crown. ${advice}`, owner)];
}

function lastStand({ o: owner, on: begins }: EventMap['stand'], viewer: Viewer): NewsLine[] {
  if (!begins) return [];
  if (owner === viewer.seat) {
    return [bigLine('Last stand!', owner), line('Extra die for troops near your base', owner)];
  }
  if (isTeammateOf(viewer, owner)) {
    return [line(`${nameFor(viewer, owner)} is making a last stand. Send help`, owner)];
  }
  return [];
}

const crownRobbed = ({ o: owner, prize }: EventMap['take'], { seat }: Viewer): NewsLine[] =>
  prize && owner === seat ? [line(`${prize} troops join you for robbing the crown`, owner)] : [];

/** A base changes hands, and whoever had it goes on with another. When it was their last, `out` tells of it. */
function baseTaken({ b: kind, o: owner, was }: EventMap['take'], viewer: Viewer): NewsLine[] {
  const { s, seat } = viewer;
  if (kind !== 'base' || was < 0 || !s.players[was].alive) return [];
  if (owner === seat) return [line(`You took a base from ${nameFor(viewer, was)}`, owner)];
  if (was === seat) return [line(`${nameFor(viewer, owner)} took one of your bases`, owner)];
  if (!isTeammateOf(viewer, owner) && !isTeammateOf(viewer, was)) return [];
  return [line(`${nameFor(viewer, owner)} took a base from ${nameFor(viewer, was)}`, owner)];
}

function playerOut({ who, gave }: EventMap['out'], viewer: Viewer): NewsLine[] {
  if (who === viewer.seat || viewer.s.over !== null) return [];
  return [bigLine(`${nameFor(viewer, who)} ${gave ? 'concedes' : 'is out'}`, who)];
}
