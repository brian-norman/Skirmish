// King of the fair: wear the paper crown the longest.
import { end } from '../ending.ts';
import { grove, round } from '../maps/landscape.ts';
import { base, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { FOE, ME } from '../seats.ts';
import { say, tell } from '../speech.ts';
import type { CharacterId } from '../state.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

const REIGN = 2; // days with the paper crown

export const kingMission: MissionDefinition<'king'> = {
  id: 'king',
  push: 0.5,
  star: 'duchess',
  real: true,
  tune: 'duchess',
  from: 'duchess',
  foe: 'magpie',
  rivals: ['mason', 'bees', 'post'],
  name: 'King of the fair',
  task: `Wear the paper crown for ${REIGN} days in all`,
  piece: 'crown',
  quote:
    'A summer fair, dear! They never come for tea, but they will come for a crown. I do hope you win it.',
  how: 'Everyone for themselves. Take a building from whoever wears the crown, and troops join you at once.',
  tip: 'Take the grey posts early. Rob the crown when it is close, and guard your posts once it is yours.',
  build(color, seed, push) {
    const s = start(kingMission, 1800, 1300, color, seed, push);
    s.scripted = false;
    s.nextDrop = 12;
    s.lakes = [round(900, 650, 135)];
    s.hills = [
      [620, 520, 80],
      [1190, 520, 80],
      [900, 890, 80],
    ];
    s.woods = [
      ...grove(900, 130, 48),
      ...grove(160, 480, 45),
      ...grove(1640, 480, 45),
      ...grove(560, 1150, 48),
      ...grove(1240, 1150, 48),
    ];
    for (const [o, x, y] of [
      [ME, 900, 1100],
      [FOE, 1540, 830],
      [4, 1330, 260],
      [2, 470, 260],
      [3, 260, 830],
    ]) {
      base(s, o, x, y, o ? 13 * push : 16);
    }
    posts(s, -1, [
      [1200, 960],
      [1420, 560],
      [900, 330],
      [380, 560],
      [600, 960],
    ]);
    s.mission.worn = [0, 0, 0, 0, 0];
    return s;
  },
  step(s, dt) {
    const M = s.mission;
    const w = M.worn;
    const o = s.crown;
    if (s.t > 4) tell(s, 'hello', 'duchess', 'Do play nicely!', 'glad');
    if (s.t > 11) tell(s, 'round', 'post', 'Your letters came back again, Your Grace.');
    if (s.t > 15) tell(s, 'round2', 'duchess', 'All of them? They must be so busy.');
    if (s.t > 27) tell(s, 'twin', 'bees', 'Tell my twin: boots, behind the palace.', 'cross');
    if (s.t > 31) tell(s, 'twin2', 'mason', 'Boots? Then what did I build?', 'cross');
    if (o >= 0) {
      w[o] += dt / DAY;
      if (o === ME) tell(s, 'mine', 'duchess', 'It suits you, dear. Mine will be gold.', 'glad');
      else {
        tell(
          s,
          'theirs' + o,
          s.players[o].mind as CharacterId, // everybody here but the player is one
          {
            magpie: 'It is not even real gold!',
            mason: 'It is not level.',
            bees: 'The bees think it is a flower.',
            post: 'Nobody signed for this.',
          }[s.players[o].mind as 'magpie' | 'mason' | 'bees' | 'post'], // whom this mission has
        );
      }
    }
    const top = w.indexOf(Math.max(...w));
    if (w[top] > REIGN * 0.75) {
      once(s, 'close' + top, () =>
        say(
          s,
          top === ME
            ? 'Half a day more, and the fair is yours'
            : `${s.players[top].name} is nearly king of the fair`,
          top,
          true,
        ),
      );
    }
    if (w[top] >= REIGN) {
      end(s, top === ME, `${s.players[top].name} is king of the fair, and waves at you. For an hour.`);
    }
  },
  goal: (s) => {
    const w = s.mission.worn;
    const b = w.slice(1).reduce((m, v, i, a) => (v > a[m] ? i : m), 0) + 1;
    return {
      text: `Wear the crown: ${Math.min(REIGN, w[ME]).toFixed(1)} of ${REIGN} days`,
      k: w[ME] / REIGN,
      foe: w[b] / REIGN,
      foeText: w[b] ? `${s.players[b].short}: ${w[b].toFixed(1)} days` : 'Nobody else has worn it yet',
    };
  },
  marks: () => [],
  won: ['duchess', 'They came for the crown, and then they all went home. Only you stayed, dear.'],
};
