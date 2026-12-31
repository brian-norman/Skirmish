// The colours of the drawing: those that players wear, and those of the map by day and by night.
import type { SeenWar } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import type { Palette, PlayerColour } from './types.ts';

/** Player colours, in the flat inks of a transit map. `on` is the text colour that reads on top. */
export const LINES: PlayerColour[] = [
  { name: 'Blue', c: '#0b6fc4', on: '#fff' },
  { name: 'Red', c: '#d92b26', on: '#fff' },
  { name: 'Yellow', c: '#f5b60a', on: '#1d1d1b' },
  { name: 'Green', c: '#0b8449', on: '#fff' },
  { name: 'Purple', c: '#8f3f9e', on: '#fff' },
  { name: 'Pink', c: '#f07fae', on: '#1d1d1b' },
  { name: 'Orange', c: '#f07d00', on: '#1d1d1b' },
  { name: 'Turquoise', c: '#14b0bd', on: '#1d1d1b' },
];

/** The map in light colours. */
export const LIGHT_PALETTE: Palette = {
  land: '#f7f6f1',
  off: '#e6e4dc',
  water: '#b5d9e8',
  shoal: '#dcedf3',
  foam: '#f4fafc',
  bank: '#d3c29a',
  shore: '#a48c5f',
  deck: '#ecdcb6',
  beam: '#a98c5d',
  ink: '#1d1d1b',
  paper: '#ffffff',
  none: '#aeaba2',
  no: '#d92b26',
  moss: '197,218,160',
  heath: '232,208,146',
  wood: '#d5e3c3',
  copse: '#7d9f6a',
  tree: ['#a5c48e', '#7fa56d'],
  bark: '#8a7350',
  hill: ['#efe6cc', '#e8d8b0', '#e0c992'],
  cliff: ['#cdb789', '#c0a470', '#b3925a'],
  crag: '#97794a',
  tuft: '#b0a263',
  shade: 0.1,
};

/** The map in dark colours, for a device that asks for them (`View.night`). */
export const DARK_PALETTE: Palette = {
  land: '#1c2226',
  off: '#12171a',
  water: '#28434f',
  shoal: '#365866',
  foam: '#5b8494',
  bank: '#4a4230',
  shore: '#80755a',
  deck: '#5b523e',
  beam: '#39332a',
  ink: '#f2f0e8',
  paper: '#1c2226',
  none: '#78807f',
  no: '#ff6f61',
  moss: '44,82,56',
  heath: '92,80,48',
  wood: '#22362b',
  copse: '#4d7259',
  tree: ['#456b52', '#30503d'],
  bark: '#54503c',
  hill: ['#30352f', '#3f4137', '#504d3e'],
  cliff: ['#4a4230', '#554a34', '#615338'],
  crag: '#80755a',
  tuft: '#6d6f52',
  shade: 0.3,
};

/** The crown, siege power, and dice that win for a reason. */
export const GOLD = '#ffd34d';

/** The colour of a player's things, or of what nobody owns. */
export const ownerColour = (s: SeenWar, owner: PlayerId, palette: Palette) =>
  owner < 0 ? palette.none : LINES[s.players[owner].color].c;
