// What a scene of pictures.ts is made of. Types only: nothing here runs.
import type { View } from '../../../src/render/types.ts';

/** The size of a screen in CSS pixels, and pixels of the canvas to one of those. */
export interface Screen {
  width: number;
  height: number;
  dpr: number;
}
export type ScreenName = 'computer' | 'sharp' | 'phone' | 'oldPhone';
/** Which way the camera moves: in-page/cameras.ts. */
export type CameraName =
  'home' | 'fight' | 'near' | 'middle' | 'whole' | 'corner' | 'pan' | 'zoomIn' | 'zoomOut' | 'jerks';
/** What can be put in front of the camera: in-page/extras.ts. */
export type ExtraName =
  | 'airstrikes'
  | 'attacked'
  | 'crates'
  | 'duel'
  | 'events'
  | 'explosions'
  | 'ghosts'
  | 'hands'
  | 'honours'
  | 'marks'
  | 'mission'
  | 'names'
  | 'rubble'
  | 'tower';

/** A few frames of one war. */
export interface Scene {
  name: string;
  /** The state it begins with, in JSON. */
  war: string;
  screen: ScreenName;
  camera: CameraName;
  /** How many frames it has. */
  frames: number;
  /** Steps of the war in each. */
  steps: number;
  /** Seconds of the page's clock in each. */
  dt: number;
  /** What is put in front of it. */
  show?: ExtraName[];
  /** How it is looked at, where that is not the usual. */
  view?: Partial<Pick<View, 'calm' | 'me' | 'night'>>;
  /** Milliseconds that go by whenever the clock is asked. Missing means none. */
  slow?: number;
}
/** What a page has to know of a scene. */
export type SceneInPage = Omit<Scene, 'war' | 'screen'> & Screen;

/** The sums of a picture and of the war it shows: the same ones for the same, and for nothing else. */
export interface Sums {
  picture: string;
  war: string;
}
/** A small picture of the menus: what it shows, and the picture as text. */
export type SmallPicture = [name: string, picture: string];
