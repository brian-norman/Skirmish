// Every scene that pictures.ts compares.
import * as Campaign from '../../../src/campaign.ts';
import * as Sim from '../../../src/sim.ts';
import type { ClimateName, ShapeName } from '../../../src/sim/types.ts';
import * as Lesson from '../../../src/tutorial.ts';
import type { CameraName, Scene } from './kinds.ts';
import { atHour, mission, playedTo } from './wars.ts';

/** What is not as in most scenes. */
type Unusual = Partial<Omit<Scene, 'name' | 'war'>>;

/** One scene. */
const scene = (name: string, war: string, unusual: Unusual = {}): Scene => ({
  name,
  war,
  screen: 'computer',
  camera: 'home',
  frames: 6,
  steps: 2,
  dt: 0.07,
  ...unusual,
});

/** The wars that are looked at again and again. */
function usualWars() {
  const [twoStart, twoMiddle, twoLate] = playedTo(
    { players: 2, seed: 11, shape: 'plains' },
    [0.05, 2.4, 5.3],
  );
  const [fourStart, fourMiddle, fourLate] = playedTo(
    { players: 4, seed: 23, shape: 'continents', climate: 'mixed' },
    [0.05, 2.5, 5.6],
  );
  const [eightStart, eightMiddle, eightLate] = playedTo(
    { players: 8, seed: 500, shape: 'island' },
    [0.05, 2.5, 5.5],
  );
  const [teams, teamsLate] = playedTo(
    { players: 4, seed: 42, shape: 'moat', teams: [0, 0, 1, 1] },
    [1.5, 4.5],
  );
  return {
    ...{ twoStart, twoMiddle, twoLate },
    ...{ fourStart, fourMiddle, fourLate },
    ...{ eightStart, eightMiddle, eightLate },
    ...{ teams, teamsLate },
  };
}
type Wars = ReturnType<typeof usualWars>;

/** From the first morning to the endgame, near and from afar. */
function stagesOfWars(wars: Wars): Scene[] {
  const { twoStart, twoMiddle, fourStart, fourMiddle, eightStart, eightMiddle, teams, teamsLate } = wars;
  const late = [
    ['two', wars.twoLate],
    ['four', wars.fourLate],
    ['eight', wars.eightLate],
  ];
  return [
    scene('two, start', twoStart, { steps: 1 }),
    scene('two, middle', twoMiddle, { screen: 'phone' }),
    scene('four, start', fourStart, { camera: 'whole', screen: 'sharp' }),
    scene('four, middle', fourMiddle, { camera: 'fight' }),
    scene('eight, start', eightStart, { camera: 'whole' }),
    scene('eight, middle', eightMiddle, { camera: 'fight', screen: 'phone', frames: 10 }),
    scene('teams', teams, { camera: 'fight', show: ['names'] }),
    scene('teams, late, phone', teamsLate, { camera: 'home', screen: 'phone', show: ['names'] }),
    scene('teams, middle distance', teamsLate, { camera: 'middle', view: { night: true }, show: ['names'] }),
    ...late.flatMap(([name, war]) => [
      scene(`${name}, late`, war, { camera: 'fight', frames: 12, screen: 'sharp' }),
      scene(`${name}, late, dark colours`, war, { camera: 'fight', view: { night: true } }),
      scene(`${name}, late, calm`, war, { camera: 'fight', view: { calm: true } }),
      scene(`${name}, late, watched by nobody`, war, { camera: 'whole', view: { me: null } }),
    ]),
  ];
}

/** The light of every hour. */
function hours({ twoStart, fourMiddle, eightMiddle }: Wars): Scene[] {
  const single = [0.5, 3, 13.4, 14.5, 15.6, 18, 21, 23.5].flatMap((hour) => {
    const war = atHour(fourMiddle, hour);
    return [
      scene(`hour ${hour}`, war, { screen: hour < 15 ? 'phone' : 'computer' }),
      scene(`hour ${hour}, dark colours`, war, { camera: 'fight', view: { night: true } }),
    ];
  });
  const passing = { frames: 12, steps: 10, dt: 0.3 };
  return [
    ...single,
    scene('from dusk into the night', atHour(fourMiddle, 14.6), passing),
    scene('from night into the morning', atHour(eightMiddle, 23.3), passing),
    scene('first morning', atHour(twoStart, 2).replace('"day":1', '"day":0'), { steps: 1 }),
  ];
}

/** The camera, and the ground that is painted as it goes. */
function movingCamera({ fourMiddle, eightLate, teams }: Wars): Scene[] {
  const night = atHour(eightLate, 20);
  const smooth = (['pan', 'zoomIn', 'zoomOut'] satisfies CameraName[]).flatMap((camera) => {
    const moving: Unusual = { camera, frames: 18, steps: 1, dt: 0.06 };
    return [
      scene(camera, fourMiddle, moving),
      scene(`${camera}, slow`, fourMiddle, { ...moving, slow: 1.5, screen: 'sharp' }),
      scene(`${camera}, night, slow`, night, { ...moving, slow: 1.5 }),
      scene(`${camera}, night, phone`, night, { ...moving, screen: 'phone', view: { night: true } }),
    ];
  });
  // Another zoom before the ground of the last one is painted
  const jerks: Unusual = { camera: 'jerks', frames: 24, steps: 1, dt: 0.25, slow: 5, screen: 'sharp' };
  return [
    ...smooth,
    scene('jerks, slow', fourMiddle, jerks),
    scene('jerks, night, slow', night, jerks),
    scene('names, passing by', teams, { camera: 'pan', frames: 14, show: ['names'], screen: 'oldPhone' }),
    scene('explosions by night', night, { camera: 'fight', show: ['explosions'], frames: 8 }),
    scene('explosions all over by night', night, { camera: 'near', show: ['explosions'], screen: 'phone' }),
    scene('explosions by night, zooming', night, { camera: 'zoomIn', show: ['explosions'], dt: 0.05 }),
  ];
}

/** Every shape and every climate. */
function countries(): Scene[] {
  // The rules have an entry for each, and nothing else.
  const climates = [...(Object.keys(Sim.CLIMATES) as ClimateName[]), 'mixed' as const];
  const shapes = Object.keys(Sim.SHAPES) as ShapeName[];
  return [
    ...shapes.flatMap((shape, i) => {
      const climate = climates[i % climates.length];
      const [war] = playedTo({ players: 2 + (i % 5), seed: 70 + i, shape, climate }, [0.4]);
      const isOdd = i % 2 > 0;
      return [
        scene(`${shape}, ${climate}`, war, {
          camera: 'whole',
          frames: 2,
          screen: isOdd ? 'computer' : 'sharp',
        }),
        scene(`${shape}, ${climate}, near`, war, {
          camera: 'pan',
          frames: 5,
          dt: 0.2,
          view: { night: isOdd },
        }),
      ];
    }),
    ...climates.map((climate) => {
      const [war] = playedTo({ players: 3, seed: 90, shape: 'plains', climate }, [0]);
      return scene(climate, war, { camera: 'middle', frames: 3, dt: 0.2 });
    }),
  ];
}

/** What shows only sometimes. */
function rarities({ twoMiddle, twoLate, fourLate }: Wars): Scene[] {
  const ways: [name: string, war: string, unusual: Unusual][] = [
    ['', fourLate, {}],
    [', dark colours', fourLate, { view: { night: true } }],
    [', calm', fourLate, { view: { calm: true } }],
    [', phone', twoLate, { screen: 'phone' }],
    [', old phone', twoMiddle, { screen: 'oldPhone', camera: 'whole' }],
  ];
  return ways.flatMap(([name, war, rest]) => [
    scene(`crates${name}`, war, { show: ['crates'], camera: 'middle', frames: 10, dt: 0.4, ...rest }),
    scene(`crates out of sight${name}`, war, { show: ['crates', 'attacked'], camera: 'corner', ...rest }),
    scene(`airstrikes${name}`, war, { show: ['airstrikes'], frames: 14, steps: 6, dt: 0.2, ...rest }),
    scene(`honours${name}`, war, { show: ['honours', 'rubble'], camera: 'middle', ...rest }),
    scene(`events${name}`, war, { show: ['events'], camera: 'near', frames: 14, dt: 0.09, ...rest }),
    scene(`events, all in view${name}`, war, {
      show: ['events'],
      frames: 6,
      dt: 0.12,
      ...rest,
      camera: 'whole',
    }),
    scene(`in hand${name}`, war, { show: ['hands'], frames: 10, dt: 0.06, ...rest }),
    scene(`ghosts${name}`, war, { show: ['ghosts'], frames: 8, ...rest }),
    scene(`marks${name}`, war, { show: ['marks'], ...rest }),
  ]);
}

/** The campaign and the practice map. */
function lessons(): Scene[] {
  const missions = Campaign.MISSIONS.flatMap(({ id }) => [
    scene(`mission ${id}`, mission(id, 0.02), { camera: 'whole', show: ['mission'], frames: 3 }),
    scene(`mission ${id}, later`, mission(id, 1.6), {
      camera: 'middle',
      show: ['mission'],
      screen: 'phone',
    }),
  ]);
  const practice = [true, false].flatMap((isStanding) => {
    const war = JSON.stringify(Lesson.build(isStanding, [0, 1]));
    const screen = isStanding ? 'phone' : 'computer';
    const name = `practice map, ${isStanding ? 'standing' : 'lying'}`;
    return [
      scene(name, war, { screen, camera: 'whole', show: ['marks'] }),
      scene(`${name}, duel`, war, { screen, show: ['duel'], frames: 18 }),
      scene(`${name}, duel, calm`, war, {
        screen,
        show: ['duel'],
        frames: 9,
        view: { calm: true, night: true },
      }),
    ];
  });
  return [
    ...missions,
    scene('a tower going up', mission('tower', 0.7), {
      camera: 'middle',
      show: ['mission', 'tower'],
      frames: 8,
    }),
    ...practice,
  ];
}

/** All of them. Playing their wars takes a while. */
export function allScenes(): Scene[] {
  const wars = usualWars();
  return [
    ...stagesOfWars(wars),
    ...hours(wars),
    ...movingCamera(wars),
    ...countries(),
    ...rarities(wars),
    ...lessons(),
  ];
}
