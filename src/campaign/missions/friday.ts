// Fridays at four: a war of all against all, with every rule there is.
import * as Sim from '../../sim.ts';
import { RULES } from '../../sim.ts';
import type { MissionWar } from '../../sim/types.ts';
import { hue } from '../cast.ts';
import { castPlayers } from '../maps/start.ts';
import { speakOnce } from '../speech.ts';
import type { CharacterId } from '../state.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** Who else is there, besides the Duchess. */
const RIVALS: CharacterId[] = ['magpie', 'mason', 'bees', 'post', 'major'];
/** The map is always the one that comes of this number. */
const MAP_SEED = 5;

export const fridayMission: MissionDefinition<'friday'> = {
  id: 'friday',
  push: 0.55,
  real: true,
  star: 'duchess',
  tune: 'duchess',
  from: 'duchess',
  foe: 'duchess',
  rivals: RIVALS,
  name: 'Fridays at four',
  task: 'Be the last one standing',
  piece: 'trolley',
  quote: 'You are all invited, dears. In writing, with a stamp. Do bring your troops.',
  how: `Everyone for themselves, with everything there is: castles, wagons, the crown, and from Day ${RULES.final.late + 1} the hammer.`,
  tip: 'Let them wear each other out. Take grey posts, rob the crown, and be first at the hammer.',
  build(color, seed, push) {
    // a war like any other, on a map that is always the same
    const cast = [fridayMission.foe, ...RIVALS];
    const s = Sim.create({
      players: 1 + cast.length,
      seed: MAP_SEED,
      shape: 'mere',
      climate: 'mixed',
      colors: [color, ...cast.map((who) => hue(who, color))],
    });
    s.mission = { id: 'friday', said: [] };
    s.rng = seed | 0;
    return castPlayers(s as MissionWar<'friday'>, fridayMission, cast, push); // it has just become that mission
  },
  // Everybody plays by themselves, by the rules of any war. Only what is said comes from here. Times are in seconds.
  step(s) {
    const out = s.players.filter((player) => !player.alive).length;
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
    const rivals = s.players.slice(1);
    const left = rivals.filter((player) => player.alive);
    const strongest = [...left].sort((a, b) => Sim.strength(s, b.id) - Sim.strength(s, a.id))[0];
    const strength = strongest ? Sim.strength(s, strongest.id) : 0;
    const everyones = s.players.reduce(
      (sum, player) => sum + (player.alive ? Sim.strength(s, player.id) : 0),
      0,
    );
    return {
      text: `Be the last one standing: ${left.length} to go`,
      k: 1 - left.length / rivals.length,
      foe: strength / (everyones || 1),
      foeText: strongest ? `Strongest rival: ${strongest.short}` : 'Nobody else is left',
    };
  },
  marks: () => [],
  won: ['duchess', 'Oh, well played! Same time next week?', 'glad'],
  prize: 'That is everything there is to know. Now try it on strangers: a single war, or your friends.',
};
