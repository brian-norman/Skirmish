// The camera in numbers: its limits, what it shows, and how it moves by itself.
import { describe, expect, test } from 'vitest';
import {
  cameraToShow,
  flightAt,
  flingFrom,
  glideShare,
  isAtRest,
  pinchOf,
  pinchZoom,
  placeOnMap,
  slowedFling,
  smoothedSpeed,
  wheelShare,
  withinLimits,
  zoomAtHome,
  zoomToWholeMap,
  zoomedAround,
} from '../../../src/main/camera-maths.ts';
import type { Fling } from '../../../src/main/types.ts';
import type { Camera } from '../../../src/render/types.ts';
import type { Point } from '../../../src/sim/types.ts';

const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const LAND = { w: 1940, h: 1440 };

const onScreen = (camera: Camera, screen: typeof DESK, [x, y]: Point): Point => [
  (x - camera.x) * camera.z + screen.width / 2,
  (y - camera.y) * camera.z + screen.height / 2,
];

describe('limits', () => {
  test('the whole map fits with 30 to spare on each side', () => {
    expect(zoomToWholeMap(DESK, LAND)).toBeCloseTo(800 / 1500);
    expect(zoomToWholeMap(PHONE, LAND)).toBeCloseTo(390 / 2000);
  });

  test.each([
    { name: 'too near', zoom: 9, kept: 2.6 },
    { name: 'too far', zoom: 0.01, kept: (800 / 1500) * 0.85 },
    { name: 'between', zoom: 1.3, kept: 1.3 },
  ])('the zoom, $name', ({ zoom, kept }) => {
    expect(withinLimits({ x: 0, y: 0, z: zoom }, DESK, LAND).z).toBeCloseTo(kept);
  });

  test.each([
    { x: -5, y: 9999, kept: { x: 0, y: LAND.h } },
    { x: 9999, y: -5, kept: { x: LAND.w, y: 0 } },
    { x: 700, y: 300, kept: { x: 700, y: 300 } },
  ])('($x, $y) in the middle of the screen', ({ x, y, kept }) => {
    expect(withinLimits({ x, y, z: 1 }, DESK, LAND)).toMatchObject(kept);
  });
});

describe('zooming', () => {
  const camera = { x: 900, y: 700, z: 1 };

  test('the place under the pointer stays where it is', () => {
    const before = placeOnMap(camera, DESK, 300, 650);
    const zoomed = zoomedAround(camera, DESK, LAND, { x: 300, y: 650, times: 1.4 });
    const after = placeOnMap(zoomed, DESK, 300, 650);

    expect(zoomed.z).toBeCloseTo(1.4);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });

  test('at the limit nothing moves', () => {
    const near = { ...camera, z: 2.6 };
    const zoomed = zoomedAround(near, DESK, LAND, { x: 300, y: 650, times: 2 });
    expect(zoomed.z).toBe(2.6);
    expect(zoomed.x).toBeCloseTo(near.x);
    expect(zoomed.y).toBeCloseTo(near.y);
  });

  test('two fingers that end twice as far apart bring the map twice as near', () => {
    const before = pinchOf({ x: 100, y: 200 }, { x: 160, y: 280 });
    const after = pinchOf({ x: 70, y: 160 }, { x: 190, y: 320 });

    expect(before).toEqual({ d: 100, x: 130, y: 240 });
    expect(pinchZoom(before, after)).toBe(2);
  });

  test('two fingers in one place do not send it to infinity', () => {
    const together = pinchOf({ x: 100, y: 200 }, { x: 100, y: 200 });
    expect(pinchZoom(together, { ...together, d: 3 })).toBe(3);
  });

  test.each([
    { name: 'a computer', screen: DESK, zoom: 800 / 760 },
    { name: 'a phone', screen: PHONE, zoom: 0.62 },
    { name: 'a huge screen', screen: { width: 4000, height: 2000 }, zoom: 2000 / 1500 },
  ])('home on $name', ({ screen, zoom }) => {
    expect(zoomAtHome(screen, LAND)).toBeCloseTo(zoom);
  });
});

describe('showing places', () => {
  const places: Point[] = [
    [300, 400],
    [900, 500],
    [500, 800],
  ];

  test.each([
    { name: 'a computer', screen: DESK, covered: { left: 0, top: 152, bottom: 288 } },
    { name: 'a phone', screen: PHONE, covered: { left: 0, top: 152, bottom: 288 } },
    {
      name: 'a phone on its side',
      screen: { width: 844, height: 390 },
      covered: { left: 314, top: 24, bottom: 175 },
    },
  ])('all of them are in the free part of $name', ({ screen, covered }) => {
    const camera = cameraToShow(places, screen, LAND, covered);
    for (const place of places) {
      const [x, y] = onScreen(camera, screen, place);
      expect(x).toBeGreaterThanOrEqual(covered.left + 19.99);
      expect(x).toBeLessThanOrEqual(screen.width - 19.99);
      expect(y).toBeGreaterThanOrEqual(covered.top - 0.01);
      expect(y).toBeLessThanOrEqual(screen.height - covered.bottom + 0.01);
    }
  });

  test('a single place comes no nearer than 1.25', () => {
    const camera = cameraToShow([[300, 400]], DESK, LAND, { left: 0, top: 0, bottom: 0 });
    expect(camera).toEqual({ x: 300, y: 400, z: 1.25 });
  });
});

describe('the flight home', () => {
  const from = { x: 970, y: 720, z: 0.3 };
  const home = { x: 200, y: 300, z: 1 };

  test('begins and ends where it should', () => {
    const [first, last] = [flightAt(from, home, 0), flightAt(from, home, 1)];
    for (const side of ['x', 'y', 'z'] as const) {
      expect(first[side]).toBeCloseTo(from[side]);
      expect(last[side]).toBeCloseTo(home[side]);
    }
  });

  test('never turns back', () => {
    const zooms = Array.from({ length: 21 }, (_, i) => flightAt(from, home, i / 20).z);
    expect(zooms).toEqual(zooms.toSorted((a, b) => a - b));
  });

  test('goes evenly when the zoom hardly changes', () => {
    expect(flightAt({ ...from, z: 1.01 }, home, 0.5)).toMatchObject({ x: 585, y: 510 });
  });
});

describe('a fling', () => {
  test.each([
    { name: 'hardly moving', speed: { x: 54, y: 72 }, fling: null },
    { name: 'as fast as it was let go of', speed: { x: 300, y: -400 }, fling: { x: 300, y: -400 } },
    { name: 'never faster than 3200', speed: { x: 6000, y: 8000 }, fling: { x: 1920, y: 2560 } },
  ])('$name', ({ speed, fling }) => {
    expect(flingFrom(speed)).toEqual(fling);
  });

  test('slows down alike however many frames there are', () => {
    const fling = { x: 1000, y: -500 };
    const inOne = slowedFling(fling, 0.1);
    const inTwo = slowedFling(slowedFling(fling, 0.05), 0.05);

    expect(inOne.x).toBeCloseTo(inTwo.x);
    expect(inOne.x / inOne.y).toBeCloseTo(-2);
    expect(inOne.x).toBeCloseTo(1000 * Math.exp(-0.44));
  });

  test('comes to rest within a second and a half', () => {
    let fling: Fling = { x: 3200, y: 0 };
    let frames = 0;
    while (!isAtRest(fling)) {
      fling = slowedFling(fling, 1 / 60);
      frames++;
    }
    expect(frames / 60).toBeCloseTo(Math.log(3200 / 14) / 4.4, 1);
  });
});

describe('the speed of a finger', () => {
  const still = { x: 0, y: 0 };

  test('nears what it really is', () => {
    let speed: Fling = still;
    for (let i = 0; i < 30; i++) speed = smoothedSpeed(speed, 8, -4, 0.016);
    expect(speed.x).toBeCloseTo(500, 0);
    expect(speed.y).toBeCloseTo(-250, 0);
  });

  test('two moves at the same moment do not make it endless', () => {
    expect(smoothedSpeed(still, 8, 0, 0).x).toBeCloseTo(8 * 18);
  });

  test('after a long rest only the last move counts', () => {
    expect(smoothedSpeed({ x: 900, y: 900 }, 10, 0, 1)).toEqual({ x: 10, y: 0 });
  });
});

test.each([
  { name: 'wheel', shareOf: wheelShare },
  { name: 'glide', shareOf: glideShare },
])('$name: nothing in no time, everything in the end, and never too much', ({ shareOf }) => {
  expect(shareOf(0)).toBeCloseTo(0);
  expect(shareOf(0.1)).toBeGreaterThan(shareOf(0.05));
  expect(shareOf(10)).toBeCloseTo(1);
  expect(shareOf(10)).toBeLessThanOrEqual(1);
});
