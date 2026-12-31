// What each event of the war sounds like, for somebody who plays in it. Only a melee is elsewhere (melee.ts), as its blows are too many to hear.
import type { SeenEvent } from '../seen.ts';
import * as Sim from '../sim.ts';
import type { EventKind, StructKind } from '../sim/types.ts';
import { hear } from './ear.ts';
import type { Frame } from './ear.ts';
import { playAccent } from './player.ts';

/** An event of this kind. */
type Heard<Kind extends EventKind> = Extract<SeenEvent, { k: Kind }>;
type Handlers = { [Kind in EventKind]?: (frame: Frame, event: Heard<Kind>) => void };

/** Walking a wagon home is answered like an order to so many troops. */
const WAGON_CREW = 20;

/** What kind of building stands at this very place. */
const kindAt = ({ s }: Frame, x: number, y: number): StructKind | undefined =>
  s.structs.find((struct) => struct.x === x && struct.y === y)?.k;

const HANDLERS: Handlers = {
  break: (frame, { x, y }) => hear(frame, 'crumble', x, y),
  spawn(frame, { id }) {
    const struct = frame.s.structs.find((one) => one.id === id);
    if (struct?.o === frame.me) hear(frame, 'recruit', struct.x, struct.y, { k: id });
  },
  turn: (frame, { x, y }) => hear(frame, 'turn', x, y),
  aim(frame, { x, y }) {
    const seconds = Sim.RULES.strike.delay / (frame.speed || 1);
    hear(frame, 'falling', x, y, { k: seconds, loud: 1.2 });
  },
  boom(frame, { x, y }) {
    hear(frame, 'boom', x, y);
    playAccent('boom');
  },
  final: () => playAccent('final'),
  spent: () => playAccent('spent'),
  haul(frame, { x, y, o, was }) {
    hear(frame, 'creak', x, y, { loud: 1.3 });
    if (o === frame.me) playAccent('send', WAGON_CREW);
    else if (was === frame.me) playAccent('robbed', '');
  },
  drop(frame, { x, y, kind }) {
    if (kind === 'siege') return playAccent('call');
    playAccent('drop');
    hear(frame, 'chute', x, y, { loud: 1.3 });
  },
  open(frame, { x, y, o, kind, from }) {
    const { s, me } = frame;
    hear(frame, 'crack', x, y);
    if (kind === 'siege') {
      if (Sim.ally(s, o, me)) playAccent('open', 'siege');
      else playAccent('besieged');
    } else if (o === me) {
      playAccent('open', kind);
    } else {
      playAccent('robbed', from === me ? 'turncoat' : '');
    }
  },
  crown({ me }, { o, was }) {
    if (o === me) playAccent('crown');
    else if (was === me) playAccent('uncrown');
    else if (o >= 0) playAccent('rival');
  },
  stand({ s, me }, { o, on }) {
    if (o === me && s.players[me].alive) playAccent(on ? 'stand' : 'held');
  },
  build(frame, { x, y, o }) {
    const kind = kindAt(frame, x, y);
    if (o === frame.me) playAccent('build', kind);
    else hear(frame, 'raised', x, y, { k: kind });
  },
  mend: (_, { n }) => playAccent('mend', n),
  say(_, { who }) {
    if (who) playAccent('say', who);
  },
  join: () => playAccent('held'),
  betray: () => playAccent('robbed', 'turncoat'),
  out: () => playAccent('out'),
  take({ me }, { o, was, b: kind, prize }) {
    if (kind === 'base') playAccent('base');
    if (o === me) playAccent('rise', kind);
    else if (was === me) playAccent('fall');
    if (prize && o === me) playAccent('prize');
  },
};

/** Makes the sounds of one event, if it has any. */
export function hearEvent(frame: Frame, event: SeenEvent): void {
  const handle = HANDLERS[event.k] as ((frame: Frame, event: SeenEvent) => void) | undefined; // they belong together by their kind
  handle?.(frame, event);
}
