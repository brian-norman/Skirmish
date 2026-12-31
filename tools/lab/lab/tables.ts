// Who meets whom when strategies are set against each other.
import fs from 'node:fs';
import path from 'node:path';
import type { Strategy } from '../strategies.ts';
import { hashOf } from '../versions.ts';

/** One war between plans. */
export interface Table {
  /** Which map. */
  index: number;
  /** The plan of each seat. */
  seats: string[];
  /** One of them is a control, so it does not count among the strategies. */
  isControl: boolean;
  /**
   * What the table is known by, made of its map, its players and what their scripts say. So a new or changed strategy only costs the wars it is
   * in.
   */
  key: string;
}

const KIT = fs.readFileSync(path.join(import.meta.dirname, '../strategies/kit.ts'), 'utf8');

/** All that decides how somebody with this strategy plays, in a few letters. */
const signatureOf = ({ mind, keeps, plan, pick }: Strategy) =>
  hashOf(JSON.stringify([mind, keeps]), String(plan), String(pick), KIT).slice(0, 6);

/** So many strategies drawn by lot, so that adding one leaves most tables as they were. */
function drawn(strategies: Strategy[], index: number, count: number) {
  const lot = new Map(strategies.map((strategy) => [strategy, hashOf(strategy.id, index)]));
  return [...strategies]
    .sort((a, b) => {
      if (lot.get(a) === lot.get(b)) return 0;
      return lot.get(a)! < lot.get(b)! ? -1 : 1; // everyone has a lot
    })
    .slice(0, count);
}

/** The strategies there are for so many players. */
export const strategiesFor = (plans: Record<string, Strategy>, players: number) =>
  Object.values(plans).filter((plan) => players >= (plan.from || 2));

/** Of these strategies the ones that count, so without the controls. */
export const realOnes = (strategies: Strategy[]) => strategies.filter((strategy) => !strategy.meant);

/** Everyone against everyone. Each map is played twice, with seats changed. Controls play fewer duels, and none among themselves. */
function duels(strategies: Strategy[], warsPerPair: number, only?: string[]): Table[] {
  const isWanted = (...pair: Strategy[]) => !only || pair.some(({ id }) => only.includes(id));
  return strategies.flatMap((a, i) =>
    strategies.slice(0, i).flatMap((b) => {
      if (!isWanted(a, b) || (a.meant && b.meant)) return [];
      const isControl = Boolean(a.meant || b.meant);
      const wars = isControl ? Math.ceil(warsPerPair / 4) * 2 : warsPerPair;
      return Array.from({ length: wars }, (_, war) =>
        tableOf(war >> 1, war % 2 ? [a, b] : [b, a], isControl),
      );
    }),
  );
}

/** Tables with strategies drawn by lot, and for each control some in which it takes a seat. */
function drawnTables(strategies: Strategy[], players: number, wars: number): Table[] {
  const real = realOnes(strategies);
  const tables = Array.from({ length: wars }, (_, index) =>
    tableOf(index, drawn(real, index, players), false),
  );
  for (const control of strategies.filter(({ meant }) => meant)) {
    for (let index = 0; index < Math.ceil(wars / 6); index++) {
      const seats = drawn(real, index, players - 1).toSpliced(index % players, 0, control);
      tables.push(tableOf(index, seats, true));
    }
  }
  return tables;
}

/** One table. */
const tableOf = (index: number, seats: Strategy[], isControl: boolean): Table => ({
  index,
  seats: seats.map(({ id }) => id),
  isControl,
  key: [index, ...seats.map((strategy) => strategy.id + signatureOf(strategy))].join(' '),
});

/** The wars to play between these strategies: so many for each pair in duels, so many in all with more players. `only` is for duels. */
export const tablesOf = (strategies: Strategy[], players: number, wars: number, only?: string[]) =>
  players === 2 ? duels(strategies, wars, only) : drawnTables(strategies, players, wars);
