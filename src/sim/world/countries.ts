// The kinds of country there are: the shapes of the land, and what grows on it.
import type { Climate, ClimateName, Shape, ShapeName, State } from '../types.ts';

/**
 * The lie of the land. A country is a shape (the outline of its land) and a climate (what grows on it). Whatever is
 * drawn, seats are treated alike: bays bite between bases, never at one, and what a climate adds is set out per seat, or
 * alternates round the map so that every base lies between two different regions.
 */
export const SHAPES: Record<ShapeName, Shape> = {
  plains: { name: 'Open plains', odds: 3 },
  valley: { name: 'The long valley', odds: 2, ratio: 0.6 },
  island: { name: 'The island', odds: 3, coast: 0.45, size: 1.06, ratio: 0.8 },
  bay: { name: 'The great bay', odds: 3, coast: 0.8, size: 1.06, bays: 1 },
  narrows: { name: 'The narrows', odds: 3, coast: 0.8, size: 1.08, bays: 2 },
  headlands: { name: 'The headlands', odds: 3, coast: 0.6, size: 1.1, bays: 9, ratio: 0.8 },
  mere: { name: 'The great lake', odds: 3, size: 1.05, mere: true, ratio: 0.82 },
  // Built of parts, in LANDS (lands.ts)
  continents: { name: 'The continents', odds: 5, size: 1.14, ratio: 0.8, land: 'continents' },
  isles: { name: 'The archipelago', odds: 3, size: 1.12, ratio: 0.82, land: 'isles' },
  ragged: { name: 'The broken coast', odds: 4, size: 1.1, ratio: 0.8, land: 'ragged' },
  // One great landmark in the middle, with the castle in it
  peak: { name: 'The great mountain', odds: 3, heart: 'peak', dry: true },
  wildwood: { name: 'The old forest', odds: 3, heart: 'wildwood', dry: true },
  moat: { name: 'The river isle', odds: 3, heart: 'moat' },
};

/**
 * woods, hills: how many more each seat gets than usual. lakes: how many each. river: how likely one is.
 * form: which hills it has most of. ponds: its lakes are many and small.
 */
export const CLIMATES: Record<ClimateName, Climate> = {
  meadow: { name: 'gentle meadows', woods: 0, hills: 0, lakes: 0, river: 0.85 },
  forest: { name: 'deep forest', woods: 2, hills: 0, lakes: 0, river: 0.6, big: true },
  highland: { name: 'high ground', woods: -1, hills: 2, lakes: 0, river: 0.5 },
  lakes: { name: 'a land of lakes', woods: 0, hills: 0, lakes: 1, river: 0.4 },
  ranges: { name: 'mountain ranges', woods: 0, hills: 1, lakes: 0, river: 0.4, form: 'range' },
  fens: { name: 'misty fens', woods: 1, hills: -1, lakes: 3, river: 0.3, ponds: true },
};

/** What to call a map, for anyone who looks at it. '' for one made by hand. */
export const country = (s: State): string => {
  if (!s.place) return '';
  const [shape, climate] = s.place;
  const grows = climate === 'mixed' ? 'a land of many kinds' : CLIMATES[climate].name;
  return `${SHAPES[shape].name}: ${grows}`;
};
