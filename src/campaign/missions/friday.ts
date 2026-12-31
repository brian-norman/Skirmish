// Fridays at four: a war of all against all, with every rule there is.
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { MissionWar } from '../../sim/types.ts';
import { hue } from '../cast.ts';
import { castPlayers } from '../maps/start.ts';
import { speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

export const fridayMission: MissionDefinition<'friday'> = {
  id: 'friday',
  push: 0.55,
  real: true,
  star: 'duchess',
  tune: 'duchess',
  from: 'duchess',
  foe: 'duchess',
  rivals: ['magpie', 'mason', 'bees', 'post', 'major'],
  name: 'Fridays at four',
  task: 'Be the last one standing',
  piece: 'trolley',
  quote: 'You are all invited, dears. In writing, with a stamp. Do bring your troops.',
  how: `Everyone for themselves, with everything there is: castles, wagons, the crown, and from Day ${RULES.final.late + 1} the hammer.`,
  tip: 'Let them wear each other out. Take grey posts, rob the crown, and be first at the hammer.',
  build(color, seed, push) {
    // a war like any other, on a map that is always the same
    const M = fridayMission;
    const cast = [M.foe, ...M.rivals!];
    const s = Sim.create({
      players: 7,
      seed: 5,
      shape: 'mere',
      climate: 'mixed',
      colors: [color, ...cast.map((c) => hue(c, color))],
    });
    s.mission = { id: 'friday', said: [] };
    s.rng = seed | 0;
    return castPlayers(s as MissionWar<'friday'>, M, cast, push); // it has just become that mission
  },
  step(s) {
    const out = s.players.filter((p) => !p.alive).length;
    if (s.t > 4) speakOnce(s, 'hello', 'duchess', 'You all came!', 'glad');
    if (s.t > 10) speakOnce(s, 'jam', 'magpie', 'I brought back the teapot.', 'glad');
    if (s.t > 14) speakOnce(s, 'chair', 'duchess', 'Same chair, dear. I kept it.', 'glad');
    if (s.t > 18) speakOnce(s, 'lost', 'major', 'Is this the right house?');
    if (s.t > DAY) speakOnce(s, 'letter', 'post', 'A letter for the Duchess. From me.');
    if (s.t > DAY + 4) speakOnce(s, 'letter2', 'duchess', 'A reply! With a stamp!', 'glad');
    if (out > 1) speakOnce(s, 'out', 'duchess', 'There is cake for whoever is out.', 'glad');
    if (s.final !== null) speakOnce(s, 'final', 'mason', 'Mind the hammer. It is on loan.');
  },
  goal: (s) => {
    const all = s.players.slice(1);
    const on = all.filter((p) => p.alive);
    const top = [...on].sort((a, b) => Sim.strength(s, b.id) - Sim.strength(s, a.id))[0];
    const might = top ? Sim.strength(s, top.id) : 0;
    const sum = s.players.reduce((n, p) => n + (p.alive ? Sim.strength(s, p.id) : 0), 0);
    return {
      text: `Be the last one standing: ${on.length} to go`,
      k: 1 - on.length / all.length,
      foe: might / (sum || 1),
      foeText: top ? `Strongest rival: ${top.short}` : 'Nobody else is left',
    };
  },
  marks: () => [],
  won: ['duchess', 'Oh, well played! Same time next week?', 'glad'],
  prize: 'That is everything there is to know. Now try it on strangers: a single war, or your friends.',
};
