// @ts-nocheck
// Maps without a sea, by the checks in shapes.ts.
import { testShapes } from './shapes.ts';

testShapes((shape) => !shape.coast && !shape.land);
