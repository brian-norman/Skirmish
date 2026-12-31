// @ts-nocheck
// Maps put together from pieces of land, by the checks in shapes.ts.
import { testShapes } from './shapes.ts';

testShapes((shape, name) => shape.land && name !== 'isles');
