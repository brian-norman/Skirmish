// The accents, by name: answers in tune and on the beat, played by the orchestra. How each is made is in accents/.
import * as holdings from './accents/holdings.ts';
import * as people from './accents/people.ts';
import * as supplies from './accents/supplies.ts';
import * as war from './accents/war.ts';
import type { Answers } from './types.ts';

/** How each accent is played. */
export const ACCENTS: Answers = {
  begin: war.begin,
  rise: holdings.rise,
  fall: holdings.fall,
  dawn: war.dawn,
  dusk: war.dusk,
  build: holdings.build,
  send: people.send,
  drop: supplies.drop,
  open: supplies.open,
  robbed: supplies.robbed,
  final: war.final,
  call: supplies.call,
  besieged: supplies.besieged,
  spent: supplies.spent,
  boom: war.boom,
  prize: people.prize,
  base: holdings.base,
  out: war.out,
  crown: people.crown,
  rival: people.rival,
  uncrown: people.uncrown,
  stand: war.stand,
  held: war.held,
  muster: people.muster,
  march: people.march,
  mend: holdings.mend,
  say: people.say,
  learn: people.learn,
  win: war.win,
  lose: war.lose,
};
