// What the page points out on the map: the coach, the practice map and the campaign say what, and render.ts draws it. Types only: nothing here runs.
import type { Point } from './sim/types.ts';

/** Something to look at. */
export type Mark = RingMark | RoofMark | LineMark;
/** A ring that beats round a place. */
export interface RingMark {
  at: Point;
  /** Its radius. */
  r: number;
  /** Words above it. */
  tag?: string;
  roof?: undefined;
  line?: undefined;
}
/** The name of a building, written over its roof. */
export interface RoofMark {
  at: Point;
  tag: string;
  /** How high its roof is above its middle. */
  roof: number;
  r?: undefined;
  line?: undefined;
}
/** A dotted line along which to build, by its two ends. */
export interface LineMark {
  line: [Point, Point];
  at?: undefined;
  r?: undefined;
  tag?: undefined;
  roof?: undefined;
}
