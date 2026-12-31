// Does the game still draw exactly the same pictures? node tools/lab/pictures.ts <commit or folder> [part of a scene's name]
// For work on the drawing that must not change it: src/render.ts and what is behind it. Both versions are built and opened in Chromium, given the
// same wars and the same views, and asked for the same frames one after the other. Every pixel must be the same. It ends with an error when one is not, and
// leaves both pictures and one of where they differ in a temporary folder.
//
// What it covers: every shape and climate of country, wars of two, four and eight and in teams, from the first morning to the endgame, day and night,
// light and dark, reduced motion, computer and phone, missions, the practice map with its duel, and everything a player can have in hand. Each scene is several
// frames, because effects build up and tiles of the ground are kept from one to the next. Also what `icon` and `contents` make for the menus.
//
// How it is kept still: the clocks and Math.random of the page are replaced before the game loads, the page never gets a frame or a timer of its own, and every
// frame is asked for here. `performance.now` stands still, or in the scenes marked `slow` goes on a little each time it is asked, so that the ground gets only some of
// its tiles in a frame. A change to how often it is asked will therefore show there, though nothing is wrong.
//
// What it cannot see: anything outside the canvas (main.ts and style.css), how long a frame takes (frames.ts), other browsers and graphics cards. The words are in the
// computer's own font, as nothing is fetched. The wars are played by each version's own simulation, so when that has changed too, it says so and proves nothing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { builtGame, serve } from '../../test/support/serve.ts';
import * as AI from '../../src/ai.ts';
import * as Campaign from '../../src/campaign.ts';
import * as Sim from '../../src/sim.ts';
import * as Lesson from '../../src/tutorial.ts';
import { builtAt } from './versions.ts';

const STEP = 1 / 30;
const DAY = Sim.RULES.daySeconds;
const SCREENS = {
  computer: { width: 1280, height: 800, dpr: 1 },
  sharp: { width: 1000, height: 700, dpr: 2 },
  phone: { width: 390, height: 844, dpr: 2 },
  oldPhone: { width: 360, height: 640, dpr: 1 },
};

// ---- the wars ----------------------------------------------------------------

/** One war as it was at each of these times, in days. */
function playedTo(options, days) {
  const s = Sim.create({ human: false, ...options });
  return days.map((day) => {
    while (s.over === null && s.t < day * DAY) {
      Sim.step(s, STEP);
      AI.step(s, STEP, 'normal');
      s.ev.length = 0;
    }
    return JSON.stringify(s);
  });
}

function mission(id, days) {
  const s = Campaign.build(id, { seed: 3 });
  while (s.over === null && s.t < days * DAY) {
    Sim.step(s, STEP);
    AI.step(s, STEP, 'normal');
    Campaign.step(s, STEP);
    s.ev.length = 0;
  }
  return JSON.stringify(s);
}

/** The same war at another hour of its day. */
function atHour(war, hour) {
  const s = JSON.parse(war);
  s.day = Math.max(1, Math.floor(s.t / DAY));
  s.t = (s.day + hour / 24) * DAY;
  return JSON.stringify(s);
}

// ---- the scenes ---------------------------------------------------------------

// What a scene can say, besides its `war`:
//   screen   one of SCREENS                          camera   which way it moves, a name in `cameras`
//   show     what is put in front of it, names in `extras`    view     fields of `View`, like `calm` and `night`
//   frames   how many                                steps    steps of the war in each
//   dt       seconds of the page's clock in each     slow     milliseconds that go by whenever the clock is asked
//   wide     how far off the camera is, 1 for the whole map
function allScenes() {
  const scenes = [];
  const add = (name, war, rest = {}) =>
    scenes.push({ name, war, screen: 'computer', camera: 'home', frames: 6, steps: 2, dt: 0.07, ...rest });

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
  const lateWars = [
    ['two', twoLate],
    ['four', fourLate],
    ['eight', eightLate],
  ];

  add('two, start', twoStart, { steps: 1 });
  add('two, middle', twoMiddle, { screen: 'phone' });
  add('four, start', fourStart, { camera: 'whole', screen: 'sharp' });
  add('four, middle', fourMiddle, { camera: 'fight' });
  add('eight, start', eightStart, { camera: 'whole' });
  add('eight, middle', eightMiddle, { camera: 'fight', screen: 'phone', frames: 10 });
  add('teams', teams, { camera: 'fight', show: ['names'] });
  add('teams, late, phone', teamsLate, { camera: 'home', screen: 'phone', show: ['names'] });
  add('teams, middle distance', teamsLate, { camera: 'middle', view: { night: true }, show: ['names'] });
  for (const [name, war] of lateWars) {
    add(`${name}, late`, war, { camera: 'fight', frames: 12, screen: 'sharp' });
    add(`${name}, late, dark colours`, war, { camera: 'fight', view: { night: true } });
    add(`${name}, late, calm`, war, { camera: 'fight', view: { calm: true } });
    add(`${name}, late, watched by nobody`, war, { camera: 'whole', view: { me: null } });
  }

  // The hours
  for (const hour of [0.5, 3, 13.4, 14.5, 15.6, 18, 21, 23.5]) {
    const war = atHour(fourMiddle, hour);
    add(`hour ${hour}`, war, { screen: hour < 15 ? 'phone' : 'computer' });
    add(`hour ${hour}, dark colours`, war, { camera: 'fight', view: { night: true } });
  }
  add('from dusk into the night', atHour(fourMiddle, 14.6), { frames: 12, steps: 10, dt: 0.3 });
  add('from night into the morning', atHour(eightMiddle, 23.3), { frames: 12, steps: 10, dt: 0.3 });
  add('first morning', atHour(twoStart, 2).replace('"day":1', '"day":0'), { steps: 1 });

  // The camera, and the ground that is painted as it goes
  const night = atHour(eightLate, 20);
  for (const camera of ['pan', 'zoomIn', 'zoomOut']) {
    const rest = { camera, frames: 18, steps: 1, dt: 0.06 };
    add(`${camera}`, fourMiddle, rest);
    add(`${camera}, slow`, fourMiddle, { ...rest, slow: 1.5, screen: 'sharp' });
    add(`${camera}, night, slow`, night, { ...rest, slow: 1.5 });
    add(`${camera}, night, phone`, night, { ...rest, screen: 'phone', view: { night: true } });
  }
  // Another zoom before the ground of the last one is painted
  const jerks = { camera: 'jerks', frames: 24, steps: 1, dt: 0.25, slow: 5, screen: 'sharp' };
  add('jerks, slow', fourMiddle, jerks);
  add('jerks, night, slow', night, jerks);
  add('names, passing by', teams, { camera: 'pan', frames: 14, show: ['names'], screen: 'oldPhone' });
  add('explosions by night', night, { camera: 'fight', show: ['explosions'], frames: 8 });
  add('explosions all over by night', night, { camera: 'near', show: ['explosions'], screen: 'phone' });
  add('explosions by night, zooming', night, { camera: 'zoomIn', show: ['explosions'], dt: 0.05 });

  // Every shape and every climate
  const climates = [...Object.keys(Sim.CLIMATES), 'mixed'];
  Object.keys(Sim.SHAPES).forEach((shape, i) => {
    const climate = climates[i % climates.length];
    const [war] = playedTo({ players: 2 + (i % 5), seed: 70 + i, shape, climate }, [0.4]);
    add(`${shape}, ${climate}`, war, { camera: 'whole', frames: 2, screen: i % 2 ? 'computer' : 'sharp' });
    add(`${shape}, ${climate}, near`, war, { camera: 'pan', frames: 5, dt: 0.2, view: { night: i % 2 > 0 } });
  });
  for (const climate of climates) {
    const [war] = playedTo({ players: 3, seed: 90, shape: 'plains', climate }, [0]);
    add(`${climate}`, war, { camera: 'middle', frames: 3, dt: 0.2 });
  }

  // What shows only sometimes
  for (const [name, war, rest] of [
    ['', fourLate, {}],
    [', dark colours', fourLate, { view: { night: true } }],
    [', calm', fourLate, { view: { calm: true } }],
    [', phone', twoLate, { screen: 'phone' }],
    [', old phone', twoMiddle, { screen: 'oldPhone', camera: 'whole' }],
  ]) {
    add(`crates${name}`, war, { show: ['crates'], camera: 'middle', frames: 10, dt: 0.4, ...rest });
    add(`crates out of sight${name}`, war, { show: ['crates', 'attacked'], camera: 'corner', ...rest });
    add(`airstrikes${name}`, war, { show: ['airstrikes'], frames: 14, steps: 6, dt: 0.2, ...rest });
    add(`honours${name}`, war, { show: ['honours', 'rubble'], camera: 'middle', ...rest });
    add(`events${name}`, war, { show: ['events'], camera: 'near', frames: 14, dt: 0.09, ...rest });
    add(`events, all in view${name}`, war, {
      show: ['events'],
      frames: 6,
      dt: 0.12,
      ...rest,
      camera: 'whole',
    });
    add(`in hand${name}`, war, { show: ['hands'], frames: 10, dt: 0.06, ...rest });
    add(`ghosts${name}`, war, { show: ['ghosts'], frames: 8, ...rest });
    add(`marks${name}`, war, { show: ['marks'], ...rest });
  }

  // The campaign and the practice map
  for (const { id } of Campaign.MISSIONS) {
    add(`mission ${id}`, mission(id, 0.02), { camera: 'whole', show: ['mission'], frames: 3 });
    add(`mission ${id}, later`, mission(id, 1.6), { camera: 'middle', show: ['mission'], screen: 'phone' });
  }
  add('a tower going up', mission('tower', 0.7), { camera: 'middle', show: ['mission', 'tower'], frames: 8 });
  for (const standing of [true, false]) {
    const war = JSON.stringify(Lesson.build(standing, [0, 1]));
    const screen = standing ? 'phone' : 'computer';
    const name = `practice map, ${standing ? 'standing' : 'lying'}`;
    add(name, war, { screen, camera: 'whole', show: ['marks'] });
    add(`${name}, duel`, war, { screen, show: ['duel'], frames: 18 });
    add(`${name}, duel, calm`, war, { screen, show: ['duel'], frames: 9, view: { calm: true, night: true } });
  }
  return scenes;
}

// ---- in the page ---------------------------------------------------------------

// Runs before the game loads.
function holdStill() {
  const clock = { now: 1000, perLook: 0 };
  let seed = 1;
  const RealDate = Date;
  self.held = {
    clock,
    again() {
      clock.now = 1000;
      seed = 1;
    },
  };
  performance.now = () => (clock.now += clock.perLook);
  self.Date = class extends RealDate {
    constructor(...from) {
      super(...(from.length ? from : [1.7e12]));
    }
    static now() {
      return 1.7e12;
    }
  };
  Math.random = () => {
    seed = Math.imul(seed, 48271) & 0x7fffffff || 1;
    return seed / 0x80000000;
  };
  // The page itself must never draw: how often it could would be different every time
  self.requestAnimationFrame = () => 0;
  self.setTimeout = () => 0;
  self.setInterval = () => 0;
}

// Runs once the game is there. Leaves `studio` on the page, with a `begin` for a scene, a `frame` for the next picture of it and a `png` of the last.
function openStudio(given) {
  const { step, pieces, contents } = given;
  const RULES = Sim.RULES;
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  let scene;
  let s;
  let view;
  let index;
  let focus;

  const nearestRival = () => {
    let best = null;
    let least = Infinity;
    for (const troop of s.troops) {
      if (troop.o !== 0) continue;
      for (const rival of s.troops) {
        const distance = Math.hypot(rival.x - troop.x, rival.y - troop.y);
        if (!Sim.ally(s, 0, rival.o) && distance < least) {
          least = distance;
          best = troop;
        }
      }
    }
    return best;
  };
  const home = () => s.structs.find((struct) => struct.o === 0) || s.structs[0];
  const whole = () => Math.min(scene.width / (s.w + 60), scene.height / (s.h + 60));
  // Each says where the camera is, from how far the scene is: a share.
  const cameras = {
    home: () => ({ x: home().x, y: home().y, z: 0.9 }),
    fight: () => ({ x: focus.x, y: focus.y, z: 1 }),
    near: () => ({ x: focus.x, y: focus.y, z: 2.1 }),
    middle: () => ({ x: s.w / 2, y: s.h / 2, z: 0.5 }),
    whole: () => ({ x: s.w / 2, y: s.h / 2, z: whole() }),
    corner: () => ({ x: 60, y: 60, z: 1.2 }),
    pan: (share) => ({ x: s.w * (0.1 + 0.8 * share), y: s.h * (0.2 + 0.5 * share), z: 0.8 }),
    // They zoom for two thirds of the scene, and then keep still
    zoomIn: (share) => ({ ...focus, z: whole() * Math.pow(1.3 / whole(), Math.min(1, share * 1.5)) }),
    zoomOut: (share) => ({ ...focus, z: 1.3 * Math.pow(whole() / 1.3, Math.min(1, share * 1.5)) }),
    jerks: (share) => ({ ...focus, z: [1.3, 0.45, 0.9, 0.6][Math.min(3, Math.floor(share * 4))] }),
  };

  const crate = (k, x, y, rest) => ({ id: s.next++, k, x, y, at: s.t - 1, capBy: -1, cap: 0, ...rest });
  // Each is called before every frame, after the steps of the war, and puts something in `s` or in `view`.
  const extras = {
    crates() {
      if (index) return;
      const { x, y } = view.cam;
      const kinds = ['reinforce', 'strike', 'rush', 'turncoat', 'wagon', 'siege'];
      s.drops = kinds.flatMap((k, i) => [
        crate(k, x - 260 + i * 110, y - 60),
        crate(k, x - 260 + i * 110, y + 60, { at: s.t + 0.5 + i * 1.1 }),
      ]);
      s.drops.push(
        crate('reinforce', x - 200, y + 190, { capBy: 0, cap: 0.4 }),
        crate('strike', x - 60, y + 190, { capBy: 1, cap: 0.7, mixed: true }),
        crate('siege', x + 160, y + 230, { at: s.t + RULES.final.fall * 0.6 }),
        crate('siege', x + 330, y + 160, { capBy: 1, cap: 0.6 }),
        crate('wagon', x - 330, y + 100, {
          capBy: 0,
          cap: 1,
          to: home().id,
          tx: home().x,
          ty: home().y,
          wp: [[x - 200, y - 200]],
          own: 1,
          band: [1],
        }),
        crate('rush', x - 420, y, { own: 1 }),
      );
    },
    attacked() {
      s.structs.forEach((struct, i) => {
        if (struct.o === 0 || i % 3 === 0) {
          struct.capBy = struct.o === 1 ? 0 : 1;
          struct.cap = 0.15 + (i % 5) * 0.2;
        }
      });
    },
    airstrikes() {
      if (index % 5) return;
      const { x, y } = view.cam;
      s.players.forEach((player, i) =>
        s.bombs.push({
          id: s.next++,
          o: player.id,
          x: x - 180 + i * 130,
          y: y + (i % 2) * 150,
          at: s.t + 0.6 + i * 0.3,
        }),
      );
    },
    honours() {
      s.crown = 1;
      s.players[0].stand = true;
      s.players[1].stand = index % 2 > 0;
      s.players[0].siege = s.t + 10;
      s.players[1].siege = s.t + 10;
      if (index === 3) s.crown = s.structs.find((struct) => struct.k !== 'base' && struct.o >= 0)?.o ?? 0;
      s.walls.forEach((wall, i) => {
        if (i % 3 === 0) wall.hp = RULES.wall.hp * ((i % 7) / 7 + 0.05);
      });
    },
    rubble() {
      const lines = s.walls.filter((_, i) => i % 4 === 0);
      s.players[0].rubble = lines.map(({ x1, y1, x2, y2 }) => [x1 + 20, y1 + 20, x2 + 20, y2 + 20]);
    },
    explosions() {
      const { x, y } = view.cam;
      if (index % 3 === 0) {
        s.ev.push({ k: 'boom', x: x - 90, y: y + 40, o: 0 }, { k: 'boom', x: x + 120, y: y - 70, o: 1 });
      }
    },
    events() {
      if (index % 7) return;
      const { x, y } = view.cam;
      const reach = Math.min(scene.width, scene.height) / 2 / view.cam.z;
      const troops = s.troops.filter((troop) => Math.hypot(troop.x - x, troop.y - y) < reach);
      const [one, two] = [troops[0] || s.troops[0], troops[1] || s.troops[1]];
      const place = (i) => ({ x: x + reach * 0.8 * Math.cos(i), y: y + reach * 0.8 * Math.sin(i) });
      const base = s.structs.find((struct) => struct.k === 'base');
      const post = s.structs.find((struct) => struct.k !== 'base') || base;
      const duel = (i, winner, trump) => {
        const [a, b] = [
          [0, 1 + (i % 6), i % 3, one.id],
          [1, 6 - (i % 6), (i + 1) % 4, two.id],
        ];
        s.ev.push({ k: 'duel', ...place(i), a, b, ux: 0.6, uy: 0.8, w: winner, trump });
      };
      for (let i = 0; i < 6; i++) duel(i, [0, 1, -1][i % 3], i === 1 || i === 3);
      duel(0, 1, true); // on top of the first, which gives way
      s.walls.slice(0, 9).forEach((wall) => {
        s.ev.push({ k: 'hit', x: wall.x1, y: wall.y1, o: wall.o, id: wall.id, by: one.id });
      });
      for (const struct of s.structs) s.ev.push({ k: 'spawn', id: struct.id });
      s.ev.push(
        { k: 'die', ...place(1.5), o: 1 },
        { k: 'turn', ...place(2.5), o: 0 },
        { k: 'break', ...place(3.5), o: 1 },
        { k: 'build', ...place(4.5), o: 0 },
        { k: 'boom', ...place(5.5), o: 0 },
        { k: 'stand', o: 0, on: true, x: base.x, y: base.y },
        { k: 'stand', o: 1, on: false, x: base.x, y: base.y },
        { k: 'take', id: post.id, x: post.x, y: post.y, o: 0, was: 1, b: post.k, prize: 0 },
      );
      if (index) {
        s.ev.push(
          { k: 'take', id: base.id, x: base.x, y: base.y, o: 1, was: 0, b: 'base', prize: 0 },
          { k: 'out', who: 0, by: 1, x, y, gave: false },
        );
      }
      ['wagon', 'siege', 'reinforce', 'strike', 'rush', 'turncoat'].forEach((kind, i) => {
        s.ev.push({ k: 'open', ...place(i + 0.25), o: i % 2, kind, n: 3, from: -1 });
      });
    },
    hands() {
      const { x, y, z } = view.cam;
      const mine = s.troops.filter((troop) => troop.o === 0);
      if (index === 1) Render.hop(mine, view.now);
      view.sel = new Set(index === 0 ? [] : mine.filter((_, i) => i % 3).map((troop) => troop.id));
      view.touch = index < 3 ? { x: 200, y: 300, t: view.now - index * 0.07 } : null;
      view.gather =
        index > 1 && index < 6 ? { sx: 210, sy: 240, r: 30 + index * 20, t: view.now - 0.05 } : null;
      if (index === 1) view.trail = { x: x + 100, y: y + 70, x0: x - 120, y0: y - 60, t: view.now };
      view.goal = index > 1 ? { x: x + 100, y: y + 70, r: 50, t: 0, ids: new Set() } : null;
      if (index % 4 === 1) view.pings.push({ x: x + (index * 40) / z, y, t: view.now });
    },
    ghosts() {
      const { x, y, z } = view.cam;
      const [sx, sy] = [scene.width / 2 + 40, scene.height / 2 + 60];
      const at = { x: x + 40 / z, y: y + 60 / z, sx, sy };
      const line = (i, why) => ({ x1: x - 90 + i * 30, y1: y, x2: x - 60 + i * 30, y2: y + 6, why });
      const wall = { k: 'wall', plan: [line(0), line(1, ''), line(2, 'Water')], joins: [[x - 90, y]] };
      view.ghost = [
        { k: 'barracks', ...at, why: '' },
        { k: 'barracks', ...at, why: 'Troops are here' },
        { k: 'castle', ...at, why: '' },
        { k: 'castle', ...at, sx: 5, why: 'Trees are in the way' },
        { k: 'strike', ...at, why: '' },
        { k: 'strike', ...at, why: 'Off the map' },
        { ...wall, sx, sy, why: 'Out of walls' },
        { ...wall },
      ][index % 8];
      view.ends =
        view.ghost.k === 'wall'
          ? s.walls.flatMap(({ x1, y1, x2, y2 }) => [
              [x1, y1],
              [x2, y2],
            ])
          : null;
    },
    marks() {
      const { x, y } = view.cam;
      view.marks = [
        { at: [x - 80, y], r: 40 },
        { at: [x + 90, y + 60], r: 60, tag: 'Tap here' },
        { at: [x, y - 120], tag: 'The name of a roof', roof: 30 },
        {
          line: [
            [x - 150, y + 90],
            [x + 20, y + 130],
          ],
        },
        { at: [x + 1e4, y], tag: 'Far away', roof: 30 },
      ];
      view.top = 40;
    },
    names() {
      view.names = s.players.map((player) => (player.id === 2 ? null : `Somebody ${player.id}`));
    },
    mission() {
      view.marks = Campaign.marks(s);
      if (s.mission.zone) Object.assign(s.mission.zone, { who: index % 2 ? 0 : -1, k: index / 6 });
    },
    // Whoever holds the hill builds there
    tower() {
      s.mission.held = index * 0.4;
      s.mission.built = index * 0.2;
    },
    duel() {
      const rounds = [
        [[5], [3]],
        [
          [2, 4],
          [6, 1],
        ],
      ];
      const moments = [0.2, 1, 2, 5, 8.3, 8.7, 9.15, 9.4, 10];
      const { x, y } = view.cam;
      s.duel = {
        x,
        y,
        rounds,
        n: index >= moments.length ? 1 : 0,
        t: moments[index % moments.length],
        last: 0,
      };
      if (index % 2) s.duel.up = [0, 1];
      view.duel = s.duel;
    },
  };

  function advance() {
    const mark = view.now;
    view.now += scene.dt;
    self.held.clock.now += scene.dt * 1000;
    view.lerp = (index * 0.37) % 1;
    for (let i = 0; i < scene.steps; i++) {
      Sim.step(s, step);
      AI.step(s, step, 'normal');
      if (s.mission) Campaign.step(s, step);
    }
    view.pings = view.pings.filter((ping) => mark - ping.t < 0.7);
  }

  const sum = async (bytes) => {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  };

  self.studio = {
    begin(next, war) {
      scene = next;
      index = 0;
      self.held.again();
      self.held.clock.perLook = scene.slow || 0;
      s = Sim.fit(JSON.parse(war));
      s.ev.length = 0;
      focus = { x: s.w / 2, y: s.h / 2 };
      const troop = nearestRival();
      if (troop) focus = { x: troop.x, y: troop.y };
      canvas.width = scene.width * scene.dpr;
      canvas.height = scene.height * scene.dpr;
      const [night, calm, me] = [false, false, 0];
      const hands = { sel: new Set(), pings: [], gather: null, ghost: null };
      view = { cam: { x: 0, y: 0, z: 1 }, me, now: 100, lerp: 0, night, calm, ...hands, ...scene.view };
      Render.clear();
    },
    // The next picture, as sums of its pixels and of the war it is of.
    async frame() {
      if (index) advance();
      Object.assign(view.cam, cameras[scene.camera](scene.frames > 1 ? index / (scene.frames - 1) : 0));
      for (const name of scene.show || []) extras[name]();
      const war = JSON.stringify(s);
      const { width, height, dpr } = scene;
      Render.draw(pen, s, { ...view, W: width, H: height, dpr });
      if (JSON.stringify(s) !== war) throw new Error('Drawing has changed the war');
      s.ev.length = 0;
      index++;
      const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
      return { picture: await sum(data), war: await sum(new TextEncoder().encode(war)) };
    },
    png: () => canvas.toDataURL(),
    // The small pictures of the menus
    small: () => [
      ...pieces.map((name) => [`icon ${name}`, Render.icon(name)]),
      ...contents.map((name) => [`contents ${name}`, Render.contents(name).toDataURL()]),
      ['LINES', JSON.stringify(Render.LINES)],
    ],
  };
}

// Where two pictures differ: how many pixels, the box round them, and a picture of them in red.
async function compare([one, two]) {
  const read = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const pen = canvas.getContext('2d', { willReadFrequently: true });
    pen.drawImage(image, 0, 0);
    return { canvas, pen, pixels: pen.getImageData(0, 0, canvas.width, canvas.height) };
  };
  const [before, after] = [await read(one), await read(two)];
  const { width } = before.canvas;
  const was = before.pixels.data;
  const now = after.pixels.data;
  let count = 0;
  const box = [Infinity, Infinity, -1, -1];
  for (let i = 0; i < now.length; i += 4) {
    if (
      was[i] === now[i] &&
      was[i + 1] === now[i + 1] &&
      was[i + 2] === now[i + 2] &&
      was[i + 3] === now[i + 3]
    ) {
      for (let j = 0; j < 3; j++) now[i + j] = 200 + now[i + j] / 5;
      continue;
    }
    count++;
    const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
    now.set([255, 0, 0, 255], i);
  }
  after.pen.putImageData(after.pixels, 0, 0);
  return { count, box, picture: after.canvas.toDataURL() };
}

// ---- comparing --------------------------------------------------------------------

const PIECES = [
  ...['base', 'barracks', 'castle', 'wall', 'strike', 'post', 'hive', 'quarry', 'tent', 'palace', 'tower'],
  ...['manor', 'gate', 'coach', 'crown', 'wagon', 'trolley', 'jar', 'cart'],
];
const CONTENTS = ['wagon', 'siege', 'reinforce', 'strike', 'rush', 'turncoat', 'aim'];

async function open(browser, folder) {
  const game = await serve(folder);
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(
    (url) => !url.href.startsWith(game.url),
    (route) => route.abort(),
  );
  await page.addInitScript(holdStill);
  await page.goto(game.url);
  if (errors.length) throw new Error(`The game does not start: ${errors.join(', ')}`);
  await page.evaluate(openStudio, { step: STEP, pieces: PIECES, contents: CONTENTS });
  return { page, stop: game.stop };
}

const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));

/** Draws one scene in both pages. Returns what is wrong with it, or ''. */
async function check({ war, ...scene }, pages, folder) {
  const begin = ([next, state]) => self.studio.begin(next, state);
  await Promise.all(pages.map((page) => page.evaluate(begin, [scene, war])));
  let first = null;
  let differing = 0;
  for (let i = 0; i < scene.frames; i++) {
    const [was, now] = await Promise.all(pages.map((page) => page.evaluate(() => self.studio.frame())));
    if (was.war !== now.war) {
      return `the war itself goes differently from frame ${i + 1} on, so nothing is proved`;
    }
    if (was.picture === now.picture) continue;
    differing++;
    if (first) continue;
    const pictures = await Promise.all(pages.map((page) => page.evaluate(() => self.studio.png())));
    const { count, box, picture } = await pages[0].evaluate(compare, pictures);
    const file = path.join(folder, scene.name.replaceAll(/[^a-z0-9.]+/gi, '-'));
    save(`${file}-before.png`, pictures[0]);
    save(`${file}-after.png`, pictures[1]);
    save(`${file}-difference.png`, picture);
    first = `frame ${i + 1}: ${count} pixels between (${box[0]}, ${box[1]}) and (${box[2]}, ${box[3]}), ${file}-*.png`;
  }
  return first ? `${differing} of ${scene.frames} frames differ, first ${first}` : '';
}

async function checkSmallPictures(pages) {
  const [was, now] = await Promise.all(pages.map((page) => page.evaluate(() => self.studio.small())));
  return was
    .filter(([, picture], i) => picture !== now[i][1])
    .map(([name]) => name)
    .join(', ');
}

async function main() {
  const [ref, part = ''] = process.argv.slice(2);
  if (!ref) {
    console.log('Compare with what? node tools/lab/pictures.ts <commit or folder> [part of a scene’s name]');
    process.exitCode = 2;
    return;
  }
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pictures-'));
  const builds = await builtAt(ref, folder).then(async (before) => [before, await builtGame()]);
  const scenes = allScenes().filter(({ name }) => name.includes(part));
  // Without a graphics card, whose drivers need not be exact
  const args = ['--disable-gpu', '--disable-accelerated-2d-canvas'];
  const browser = await chromium.launch({ args });
  const games = await Promise.all(builds.map((build) => open(browser, build)));
  const pages = games.map(({ page }) => page);
  let wrong = 0;
  const tell = (name, fault) => {
    if (fault) wrong++;
    console.log(`${fault ? 'DIFFERENT' : 'identical'}  ${name}${fault ? `: ${fault}` : ''}`);
  };
  tell('small pictures', await checkSmallPictures(pages));
  for (const scene of scenes) {
    const { width, height, dpr } = SCREENS[scene.screen];
    tell(scene.name, await check({ ...scene, width, height, dpr }, pages, folder));
  }
  await browser.close();
  await Promise.all(games.map(({ stop }) => stop()));
  const pictures = scenes.reduce((sum, { frames }) => sum + frames, 0);
  console.log(
    `\n${wrong || 'None'} of ${scenes.length + 1} scenes differ from ${ref}, in ${pictures} frames`,
  );
  for (const name of ['then', 'then.tar', 'dist']) {
    fs.rmSync(path.join(folder, name), { recursive: true, force: true });
  }
  if (!wrong) fs.rmSync(folder, { recursive: true });
  process.exitCode = wrong ? 1 : 0;
}
await main();
