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

/** Every mission, in the order of the story. `MissionDefinition` says what each field is. Keep all that is said in them short: people come to play. */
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

/** The story comes in five chapters. Each starts with the mission named here. */
const CHAPTERS: Partial<Record<MissionId, string>> = {
  crates: 'Small favours',
  honey: 'Good neighbours',
  siege: 'Notice to quit',
  mail: 'Old letters',
  masterpiece: 'At home',
};

/** The chapter that a mission belongs to. */
export const chapter = (id: string): string =>
  MISSIONS.slice(0, index(id) + 1).reduce((name, mission) => CHAPTERS[mission.id] || name, '');

/** The mission with this id. None, if a save names one that is no more. */
export const find = (id: string): MissionDefinition | undefined =>
  MISSIONS.find((mission) => mission.id === id);

/** Whether this war is a mission. For the compiler: looking at `s.mission` by itself does not make a `State` a `MissionWar`. */
export const isMissionWar = <War extends SeenWar>(s: War): s is War & { mission: Mission } => !!s.mission;

/** The mission being played, or saved. `usableMission` in main/save-format.ts lets no save through whose mission is no more. */
export const of = (s: Pick<MissionWar, 'mission'>): MissionDefinition => find(s.mission.id)!;

/** The place of a mission in the story, from 0. */
export const index = (id: string): number => MISSIONS.findIndex((mission) => mission.id === id);

/** Whether a mission can be played: it is won, or the one before it is. */
export const open = (id: string, done: Wins): boolean => {
  const place = index(id);
  return !!done[id] || place === 0 || !!done[MISSIONS[place - 1].id];
};

/** The mission after this one, if there is one. */
export const next = (id: string): MissionDefinition | undefined => MISSIONS[index(id) + 1];

/** Who the player has come across, in order, with what is said of them now and where they stand. */
export function people(done: Wins): Acquaintance[] {
  const known = MISSIONS.filter((mission) => open(mission.id, done)).flatMap(castOf);
  return [...new Set(known)].map((id) => {
    const [, side, text] = CAST[id].lore.filter(([after]) => !after || done[after]).pop()!; // the first is said from the start
    return { id, side, text, ...CAST[id] };
  });
}

/** Everybody in a mission but the player, whoever asks for it first. */
const castOf = (mission: AnyMission): CharacterId[] => [
  mission.from,
  mission.foe,
  ...(mission.pals || mission.rivals || []),
];
