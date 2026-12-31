// Every sound by itself: that it is heard, ends, and asks nothing of the browser that it would refuse. How they sound is for people to judge, and
// how loud they are is test/pages/music.test.ts.
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createEngine } from '../../../src/music/engine.ts';
import type {
  AccentName,
  Accents,
  Mood,
  NoiseName,
  Noises,
  TouchName,
  Touches,
} from '../../../src/music/types.ts';
import { faultsOf, startedIn } from './recorded-sound.ts';
import { RecordedParam, RecordingContext } from './recording-context.ts';

/** For each sound the details to try it with. The compiler sees to it that none is missing. */
const ACCENTS: { [Name in AccentName]: Accents[Name][] } = {
  begin: [undefined],
  rise: ['base', 'barracks', 'castle'],
  fall: [undefined],
  base: [undefined],
  dawn: [undefined],
  dusk: [undefined],
  build: ['barracks', 'castle', undefined],
  send: [1, 15, 200],
  drop: [undefined],
  open: ['strike', 'rush', 'siege', 'turncoat', 'wagon'],
  robbed: ['', 'turncoat'],
  final: [undefined],
  call: [undefined],
  besieged: [undefined],
  spent: [undefined],
  boom: [undefined],
  prize: [undefined],
  out: [undefined],
  crown: [undefined],
  rival: [undefined],
  uncrown: [undefined],
  stand: [undefined],
  held: [undefined],
  muster: [undefined],
  march: [undefined],
  mend: [1, 40],
  say: ['magpie', 'duchess', 'bees', 'major', 'mason'],
  learn: [undefined],
  win: [undefined],
  lose: [undefined],
};
const NOISES: { [Name in NoiseName]: Noises[Name][] } = {
  clash: [undefined],
  fallen: [undefined],
  chip: [undefined],
  crumble: [undefined],
  recruit: [0, 17],
  falling: [0, 3],
  boom: [undefined],
  chute: [undefined],
  land: [undefined],
  crack: [undefined],
  creak: [undefined],
  turn: [undefined],
  raised: ['barracks', 'castle', undefined],
  alarm: [undefined],
  gaining: [1, 6],
  prying: [1, 7],
};
const TOUCHES: { [Name in TouchName]: Touches[Name][] } = {
  gather: [0, 7, 100],
  release: [undefined],
  send: [1, 100],
  place: ['barracks', 'castle', 'strike'],
  bricks: [1, 50],
  card: [0, 1],
  button: [undefined],
  no: [undefined],
  faster: [undefined],
  slower: [undefined],
  halt: [undefined],
  join: [undefined],
  leave: [undefined],
  clock: [undefined],
  dice: [0, 1000],
};
/** So quiet that hardly anything else is heard: the game waits, and there is no wind. */
const QUIET: Mood = { size: 0, heat: 0, day: 3, calm: true, air: 0 };

beforeAll(() => void vi.stubGlobal('AudioParam', RecordedParam));
afterAll(() => void vi.unstubAllGlobals());

/** An engine that has played for a moment, and where in the recording that was. */
function playingEngine() {
  const context = new RecordingContext();
  const engine = createEngine(context.asAudioContext, 11);
  for (let step = 0; step < 4; step++) engine.step(step, 0.05 + step * 0.15, QUIET);
  return { context, engine, from: context.entries.length };
}

/** Each name with each of its details. */
const casesOf = <Name extends string>(table: Record<Name, unknown[]>) =>
  (Object.keys(table) as Name[]).flatMap((name) => table[name].map((detail) => ({ name, detail })));

describe('a touch', () => {
  test.each(casesOf(TOUCHES))('$name ($detail) is heard, and ends', ({ name, detail }) => {
    const { context, engine, from } = playingEngine();

    engine.touch(name, detail as never);

    const sound = context.entries.slice(from);
    expect(startedIn(sound)).not.toEqual([]);
    expect(faultsOf(context.entries, sound)).toEqual([]);
  });
});

describe('a noise', () => {
  test.each(casesOf(NOISES))('$name ($detail) is heard, and ends', ({ name, detail }) => {
    const { context, engine, from } = playingEngine();

    engine.fx(name, { k: detail, pan: -3, v: 1.5, far: 0.5, late: 0.1 } as never);

    const sound = context.entries.slice(from);
    expect(startedIn(sound)).not.toEqual([]);
    expect(faultsOf(context.entries, sound)).toEqual([]);
  });
});

describe('an accent', () => {
  /** How many sources the step after the music's first four starts, with or without an accent. */
  function nextStep(ask: (engine: ReturnType<typeof createEngine>) => void) {
    const { context, engine, from } = playingEngine();
    ask(engine);
    const asked = context.entries.length;
    engine.step(4, 0.65, QUIET);
    return { all: context.entries, sound: context.entries.slice(from), soundedAtOnce: asked > from };
  }

  test.each(casesOf(ACCENTS))('$name ($detail) is heard with the next step', ({ name, detail }) => {
    const without = nextStep(() => {});
    const { all, sound, soundedAtOnce } = nextStep((engine) => engine.accent(name, detail as never));

    expect(soundedAtOnce, 'it waits for the step').toBe(false);
    expect(startedIn(sound).length).toBeGreaterThan(startedIn(without.sound).length);
    expect(faultsOf(all, sound)).toEqual([]);
  });

  test('is played once, however often it is asked for before that', () => {
    const once = nextStep((engine) => engine.accent('learn'));
    const thrice = nextStep((engine) => {
      for (let i = 0; i < 3; i++) engine.accent('learn');
    });

    expect(thrice.sound).toEqual(once.sound);
  });

  test('is left out when four others wait', () => {
    const four = (engine: ReturnType<typeof createEngine>) => {
      for (const name of ['base', 'fall', 'crown', 'boom'] as const) engine.accent(name);
    };
    const withFive = nextStep((engine) => {
      four(engine);
      engine.accent('learn');
    });

    expect(withFive.sound).toEqual(nextStep(four).sound);
  });
});

test('the same seed plays the same, and another does not', () => {
  const recordingOf = (seed: number) => {
    const context = new RecordingContext();
    const engine = createEngine(context.asAudioContext, seed);
    let t = 0;
    for (let step = 0; step < 64; step++) t += engine.step(step, t, { size: 1, heat: 1, day: 0 });
    return context.entries;
  };

  expect(recordingOf(5)).toEqual(recordingOf(5));
  expect(recordingOf(5)).not.toEqual(recordingOf(6));
});

test('parts are taken away once their sound is over', () => {
  const { context, engine } = playingEngine();
  engine.touch('clock'); // makes the exits it needs, which stay, as every sound shares them
  context.advance(20);
  const from = context.entries.length;

  engine.touch('clock');
  context.advance(20);

  const partsIn = (call: string) =>
    context.entries
      .slice(from)
      .filter((entry) => entry[0] === call)
      .map(([, part]) => part)
      .toSorted();
  expect(partsIn('create')).not.toEqual([]);
  expect(partsIn('disconnect')).toEqual(partsIn('create'));
});
