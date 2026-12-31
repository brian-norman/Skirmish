// What the campaign keeps in the state of a war (`State.mission`), and who speaks in it. Types only: nothing here runs.
// It is saved with the war as plain JSON, as sim/types.ts explains, so the names cannot change. What its scripts note down for one character are
// the `ScriptNotes` there.
import type { DropId, PlayerId, Point, ScriptNotes, StructId, TroopId } from '../sim/types.ts';

/** Somebody in the story: a key of `CAST` in campaign.ts, of `MINDS` in ai.ts, of `HEADS` in faces.ts and of `SETS` in songs.ts. */
export type CharacterId = 'duchess' | 'magpie' | 'mason' | 'bees' | 'post' | 'major';
/** The face somebody makes. */
export type Mood = 'calm' | 'glad' | 'cross';
/** Something a character says. Without a mood they are calm. */
export type Speech = [who: CharacterId, line: string, mood?: Mood];
/** Ground that a mission is about holding, drawn as a circle with a dial. */
export interface HoldZone {
  x: number;
  y: number;
  /** Its radius. */
  r: number;
  /** Who has it to themselves, or `NOBODY`. Missing before the first step, as the two below are. */
  who?: PlayerId;
  /** Both sides are in it. */
  mixed?: boolean;
  /** How far along whoever has it is: a share. */
  k?: number;
}
/** What every mission keeps. */
interface MissionProgress extends ScriptNotes {
  /** The keys of everything that happens once and has happened. */
  said: string[];
  /** It is played by the rules of an ordinary war, endgame, wagons and tempers included. */
  real?: boolean;
  /** How hard the foe is: how many it has, how fast it trains and how sharp it is. Around 1. */
  push?: number;
  /** Why it was lost, in words for the player. */
  why?: string;
  /** Whose music plays, once that is no longer the mission's usual. */
  tune?: CharacterId;
  /** 1 once two characters have had their talk. */
  chat?: number;
  /** The answer that is still to come in that talk. */
  reply?: { at: number; line: Speech } | null;
  /** The buildings that a foe who leaves others alone had from the start. */
  own?: StructId[];
  /** The notes of friends and other rivals, by player. */
  pals?: Record<PlayerId, ScriptNotes>;
  /** When friends turned on the player, in the mission where they do. */
  turned?: number;
  /** The ground to hold, in the missions that have some. */
  zone?: HoldZone;
}
/** The crates or wagons that a mission lets fall one after the other. */
interface Deliveries {
  /** How many so far. */
  n: number;
  /** When the next may come. */
  at: number;
  /** Where the last one fell, so that the next falls elsewhere. Missing before the first. */
  last?: Point;
}
/** Two sides after the same hilltop. */
interface HillNotes {
  /** Days for which the player has held it. */
  held: number;
  /** Days for which the foe has. */
  built: number;
  zone: HoldZone;
}
/** What each mission keeps besides, by its id: every mission there is. What is not marked `?` is there from the start. */
export interface MissionNotes {
  crates: Deliveries;
  posts: {
    /** How full the Magpie's sack is: days for which she has held a post, added up over the posts. */
    sack: number;
  };
  tea: {
    /** The trolley. */
    cart: DropId;
    /** Which of the places on its way it is going to. */
    leg: number;
    /** How far it has rolled. */
    went: number;
    /** When the Magpie next goes for it. */
    next: number;
  };
  hill: HillNotes;
  stones: {
    /** Stone delivered: days for which a quarry was held, added up over the quarries. */
    stone: number;
  };
  honey: {
    /** The day of the last nightfall. */
    night?: number;
  };
  parcels: Deliveries;
  king: {
    /** Days with the crown, by player. */
    worn: number[];
  };
  bridge: Record<never, never>;
  siege: Record<never, never>;
  pantry: {
    /** Which half day brought the last crate, counted from the start. */
    fell?: number;
    /** The stash on a cart. */
    run?: DropId;
  };
  tower: HillNotes;
  orchard: Record<never, never>;
  mail: {
    /** How many coaches have set out. */
    sent: number;
  };
  parade: {
    /** Everyone who is on the march. */
    march: TroopId[];
    /** How many got through. */
    through: number;
  };
  medal: {
    /** Which place on the road the Major is going to. */
    leg: number;
    /** 1 while the Major waits for the road to be clear. */
    wait?: number;
    /** Where the Major is. Missing before the first step. */
    at?: Point;
  };
  crowning: {
    /** The notes of the foe's second march of the day. */
    eve?: ScriptNotes;
  };
  hammer: {
    /** The siege crate that everyone was last sent to. */
    fetch?: DropId;
    /** When the siege power runs out with which the Duchess last marched, which tells one from the next. */
    swing?: number;
  };
  masterpiece: {
    /** The day the palace guard last set out. */
    guard?: number;
  };
  friday: Record<never, never>;
}
/** Which mission, `id` in `MISSIONS` of campaign.ts. */
export type MissionId = keyof MissionNotes;
/** A mission of the campaign under way. Checking its `id` is enough to know which notes it has. A save can name one that is no more, which `usableMission` in main/save-format.ts passes over. */
export type Mission<Id extends MissionId = MissionId> = {
  [Each in Id]: { id: Each } & MissionProgress & MissionNotes[Each];
}[Id];
