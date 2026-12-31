// The story from start to end: every mission in its order, the chapters, how far the player has come in it, and whom they have met.
import type { SeenWar } from '../seen.ts';
import type { MissionWar } from '../sim/types.ts';
import { CAST } from './cast.ts';
import { bridgeMission } from './missions/bridge.ts';
import { cratesMission } from './missions/crates.ts';
import { crowningMission } from './missions/crowning.ts';
import { fridayMission } from './missions/friday.ts';
import { hammerMission } from './missions/hammer.ts';
import { hillMission } from './missions/hill.ts';
import { honeyMission } from './missions/honey.ts';
import { kingMission } from './missions/king.ts';
import { mailMission } from './missions/mail.ts';
import { masterpieceMission } from './missions/masterpiece.ts';
import { medalMission } from './missions/medal.ts';
import { orchardMission } from './missions/orchard.ts';
import { pantryMission } from './missions/pantry.ts';
import { paradeMission } from './missions/parade.ts';
import { parcelsMission } from './missions/parcels.ts';
import { postsMission } from './missions/posts.ts';
import { siegeMission } from './missions/siege.ts';
import { stonesMission } from './missions/stones.ts';
import { teaMission } from './missions/tea.ts';
import { towerMission } from './missions/tower.ts';
import type { CharacterId, Mission, MissionId } from './state.ts';
import type { Acquaintance, AnyMission, MissionDefinition, Wins } from './types.ts';

// star: whose face stands for it on the line, if not the foe's. from: who asks. how: the one or two rules it turns on. tip: how to play it better, shown after a loss. won: who speaks at the end, and in what mood. Keep all of it short: people come to play.
// piece: the place or thing it is about, as a picture beside the task and the goal. look: which piece a building or crate wears, if not its own. site: a tower going up.
export const MISSIONS: AnyMission[] = [
  cratesMission,
  postsMission,
  teaMission,
  hillMission,
  stonesMission,
  honeyMission,
  parcelsMission,
  kingMission,
  bridgeMission,
  siegeMission,
  pantryMission,
  towerMission,
  orchardMission,
  mailMission,
  paradeMission,
  medalMission,
  crowningMission,
  hammerMission,
  masterpieceMission,
  fridayMission,
];

// The story comes in five chapters. Each starts with the mission named here.
const CHAPTERS: Partial<Record<MissionId, string>> = {
  crates: 'Small favours',
  honey: 'Good neighbours',
  siege: 'Notice to quit',
  mail: 'Old letters',
  masterpiece: 'At home',
};

/** The chapter that a mission belongs to. */
export const chapter = (id: string): string =>
  MISSIONS.slice(0, index(id) + 1).reduce((c, m) => CHAPTERS[m.id] || c, '');

/** The mission with this id. None, if a save names one that is no more. */
export const find = (id: string): MissionDefinition | undefined => MISSIONS.find((m) => m.id === id);

/** Whether this war is a mission. For the compiler: looking at `s.mission` by itself does not make a `State` a `MissionWar`. */
export const isMissionWar = <War extends SeenWar>(s: War): s is War & { mission: Mission } => !!s.mission;

/** The mission being played, or saved. main.ts opens no save whose mission is no more. */
export const of = (s: Pick<MissionWar, 'mission'>): MissionDefinition => find(s.mission.id)!;

/** The place of a mission in the story, from 0. */
export const index = (id: string): number => MISSIONS.findIndex((m) => m.id === id);

/** Whether a mission can be played: it is won, or the one before it is. */
export const open = (id: string, done: Wins): boolean => {
  const i = index(id);
  return !!done[id] || i === 0 || !!done[MISSIONS[i - 1].id];
};

/** The mission after this one, if there is one. */
export const next = (id: string): MissionDefinition | undefined => MISSIONS[index(id) + 1];

// `people`: who the player has come across, in order, with what is said of them now and where they stand
export function people(done: Wins): Acquaintance[] {
  const all: CharacterId[] = [];
  for (const m of MISSIONS) {
    if (open(m.id, done)) {
      for (const c of [m.from, m.foe, ...(m.pals || m.rivals || [])]) if (!all.includes(c)) all.push(c);
    }
  }
  return all.map((id) => {
    const [, side, text] = CAST[id].lore.filter(([m]) => !m || done[m]).pop()!;
    return { id, side, text, ...CAST[id] };
  });
}
