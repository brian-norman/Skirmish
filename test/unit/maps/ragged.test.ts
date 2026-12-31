// Ragged land maps, by the checks in shapes.ts.
import { testShapes } from './shapes.ts';

testShapes((shape, name) => shape.land !== undefined && name !== 'isles' && name !== 'continents');
