// Where the camera is.
import type { Camera } from '../../../../src/render/types.ts';
import type { CameraName } from '../kinds.ts';
import { home, type Stage } from './stage.ts';

/** The zoom with the whole map in view. */
const whole = ({ scene, s }: Stage) => Math.min(scene.width / (s.w + 60), scene.height / (s.h + 60));
/** How near zooming goes. */
const CLOSE = 1.3;
/** Zooming takes two thirds of the scene, and then the camera keeps still. */
const zoomed = (share: number) => Math.min(1, share * 1.5);

/** Each says where it is after a share of the scene. */
export const cameras: Record<CameraName, (stage: Stage, share: number) => Camera> = {
  home: (stage) => ({ x: home(stage).x, y: home(stage).y, z: 0.9 }),
  fight: ({ focus }) => ({ ...focus, z: 1 }),
  near: ({ focus }) => ({ ...focus, z: 2.1 }),
  middle: ({ s }) => ({ x: s.w / 2, y: s.h / 2, z: 0.5 }),
  whole: (stage) => ({ x: stage.s.w / 2, y: stage.s.h / 2, z: whole(stage) }),
  corner: () => ({ x: 60, y: 60, z: 1.2 }),
  pan: ({ s }, share) => ({ x: s.w * (0.1 + 0.8 * share), y: s.h * (0.2 + 0.5 * share), z: 0.8 }),
  zoomIn: (stage, share) => ({
    ...stage.focus,
    z: whole(stage) * Math.pow(CLOSE / whole(stage), zoomed(share)),
  }),
  zoomOut: (stage, share) => ({
    ...stage.focus,
    z: CLOSE * Math.pow(whole(stage) / CLOSE, zoomed(share)),
  }),
  jerks: ({ focus }, share) => ({
    ...focus,
    z: [CLOSE, 0.45, 0.9, 0.6][Math.min(3, Math.floor(share * 4))],
  }),
};
