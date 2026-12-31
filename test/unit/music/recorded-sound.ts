// Reading a recording: what sounds in it, and what is wrong with it.
import { DESTINATION } from './recording-context.ts';
import type { Entry } from './recording-context.ts';

/** Louder than this at its source nothing in the game is meant to be. */
const LOUDEST = 2;

/** The number of a part, for the part or a parameter of it. */
const partOf = (target: string) => target.split('.')[0];

/** All sources that are started, by their numbers. */
export const startedIn = (entries: Entry[]) =>
  entries.filter(([call]) => call === 'start').map(([, source]) => source);

/** The parts from which one gets through to the speakers, along the connections in the recording. */
function heardParts(entries: Entry[]): Set<string> {
  const into = new Map<string, string[]>();
  for (const [call, from, to] of entries) {
    if (call === 'connect') into.set(partOf(String(to)), [...(into.get(partOf(String(to))) ?? []), from]);
  }
  const heard = new Set([DESTINATION]);
  const next = [DESTINATION];
  for (let part = next.pop(); part !== undefined; part = next.pop()) {
    for (const from of into.get(part) ?? []) {
      if (heard.has(from)) continue;
      heard.add(from);
      next.push(from);
    }
  }
  return heard;
}

/** Whether every number is one, and every moment is not before the beginning. */
function badNumbers(entries: Entry[]): string[] {
  const timed = new Set([
    'start',
    'stop',
    'setValueAtTime',
    'linearRampToValueAtTime',
    'exponentialRampToValueAtTime',
  ]);
  return entries
    .filter(([call, , ...values]) => {
      const numbers = values.filter((value) => typeof value === 'number');
      if (numbers.some((number) => !Number.isFinite(number))) return true;
      const at = call === 'start' ? numbers[0] : numbers.at(-1);
      return timed.has(call) && at !== undefined && at < 0;
    })
    .map((entry) => `a number that is none, or too early: ${entry.join(' ')}`);
}

/** The parts whose way out is into a parameter of another, as a wobble is. Their level is no loudness. */
const modulatorsIn = (entries: Entry[]) =>
  new Set(
    entries.filter(([call, , to]) => call === 'connect' && String(to).includes('.')).map(([, from]) => from),
  );

/** Gains that would blow the speakers, and ramps to 0 that a browser refuses. */
function badLevels(entries: Entry[]): string[] {
  const modulators = modulatorsIn(entries);
  return entries
    .filter(([call, target, value]) => {
      if (call === 'exponentialRampToValueAtTime') return !(Number(value) > 0);
      const isLevel = target.endsWith('.gain') && /value/i.test(call) && !modulators.has(partOf(target));
      return isLevel && !(Number(value) >= 0 && Number(value) <= LOUDEST);
    })
    .map((entry) => `a level out of bounds: ${entry.join(' ')}`);
}

/**
 * Everything that is wrong with a sound. `all`: the recording from the beginning, with the way out in it. `sound`: the part of it that is to be judged.
 */
export function faultsOf(all: Entry[], sound: Entry[]): string[] {
  const heard = heardParts(all);
  const stopped = new Set(sound.filter(([call]) => call === 'stop').map(([, source]) => source));
  const started = startedIn(sound);
  return [
    ...badNumbers(sound),
    ...badLevels(sound),
    ...started.filter((source) => !stopped.has(source)).map((source) => `never stops: ${source}`),
    ...started.filter((source) => !heard.has(source)).map((source) => `leads nowhere: ${source}`),
  ];
}
