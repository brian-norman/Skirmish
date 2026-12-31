// How every piece looks, as paths, and its picture for the menus.
import type { PieceLook, PieceName } from '../types.ts';

/**
 * The pieces, in map units around 0, 0. The body takes its owner's colour and a thick ink line, a gap shows paper through it, and `line` is more ink.
 * The map, the tray and the morning cards all draw from here. Walls on the map are plain lines.
 */
export const PIECES: Record<PieceName, PieceLook> = {
  base: {
    body: 'M29 0A29 29 0 1 1 -29 0A29 29 0 1 1 29 0Z',
    gap: 'M0 -18L5.1 -6L18.1 -4.9L8.2 3.7L11.2 16.4L0 9.6L-11.2 16.4L-8.2 3.7L-18.1 -4.9L-5.1 -6Z',
  }, // a star, like a capital on a map
  barracks: {
    body: 'M-23 15V-4L0 -17L23 -4V15Z',
    gap: 'M-17 12V4A4 4 0 0 1 -9 4V12ZM-4 12V4A4 4 0 0 1 4 4V12ZM9 12V4A4 4 0 0 1 17 4V12Z',
  }, // a long hall with three doors
  castle: {
    body: 'M-19 18V-18H-14.5V-8.5H-2.2V-18H2.2V-8.5H14.5V-18H19V18Z',
    gap: 'M-6.5 15V7A6.5 6.5 0 0 1 6.5 7V15Z',
  },
  wall: { body: 'M-22 -13H22V13H-22Z', line: 'M-22 0H22M-7 -13V0M9 -13V0M-14 0V13M1 0V13M15 0V13' },
  strike: {
    body: 'M0 -10L-10 -14V-24L0 -19L10 -24V-14ZM0 22C-6 22 -11 12 -11 4C-11 -4 -7 -11 0 -11C7 -11 11 -4 11 4C11 12 6 22 0 22Z',
    shine: 'M-5 4Q-5 -1 -2.5 -4',
    turn: 35,
  }, // a falling bomb
  // Places and things of the campaign (`look` of a mission in campaign/ says what wears which, or shows it beside a task). `size` is how much bigger they are on the map, `label` where the contents are drawn.
  post: {
    size: 1.3,
    body: 'M-15 19V1H-22L0 -21L5 -16V-22H12V-9L22 1H15V19Z',
    gap: 'M-6.5 16V5A6.5 6.5 0 0 1 6.5 5V16Z',
    line: 'M2.5 9V10',
  }, // a cottage that is mostly door
  hive: {
    size: 1.4,
    body: 'M-16 19A4.9 4.9 0 0 1 -16 9.2H-18A4.9 4.9 0 0 1 -18 -.6H-14A4.9 4.9 0 0 1 -14 -10.4H-7A4.9 4.9 0 0 1 -7 -20.2H7A4.9 4.9 0 0 1 7 -10.4H14A4.9 4.9 0 0 1 14 -.6H18A4.9 4.9 0 0 1 18 9.2H16A4.9 4.9 0 0 1 16 19Z',
    gap: 'M-5 16V9A5 5 0 0 1 5 9V16Z',
    line: 'M-16 9.2H-9M9 9.2H16M-14 -.6H14M-7 -10.4H7',
  }, // coils of straw
  quarry: {
    size: 1.4,
    body: 'M-23 19V7H-16V-5H-8V-17H8V-5H16V7H23V19Z',
    line: 'M-16 7H16M-8 -5H8M-8 7V19M8 7V19M0 -5V7',
  }, // cut stone, stacked
  tent: {
    size: 1.35,
    body: 'M0 -13Q8 2 25 18H-25Q-8 2 0 -13ZM0 -25L14 -20L0 -15Z',
    gap: 'M0 -1Q3 9 8 15.5H-8Q-3 9 0 -1Z',
    line: 'M0 -24V-12',
  },
  palace: {
    size: 1.9,
    body: 'M-24 19V-3Q-24 -9 -18 -14Q-12 -9 -12 -3V0H-9V-9Q-9 -17 0 -24Q9 -17 9 -9V0H12V-3Q12 -9 18 -14Q24 -9 24 -3V19Z',
    gap: 'M0 -14L1.9 -8.9L7.2 -8.6L3.1 -5.2L4.5 0L0 -2.9L-4.5 0L-3.1 -5.2L-7.2 -8.6L-1.9 -8.9ZM-4.5 16.5V9.5A4.5 4.5 0 0 1 4.5 9.5V16.5ZM-19.5 11V4.5A2.5 2.5 0 0 1 -14.5 4.5V11ZM14.5 11V4.5A2.5 2.5 0 0 1 19.5 4.5V11Z',
  }, // three domes, and the star of a base
  tower: {
    size: 1.7,
    body: 'M-13 20L-9.5 -10H-14V-23H-8V-18.5H-3V-23H3V-18.5H8V-23H14V-10H9.5L13 20Z',
    gap: 'M-4 17V11A4 4 0 0 1 4 11V17ZM-2 1V-4A2 2 0 0 1 2 -4V1Z',
  },
  manor: {
    size: 1.35,
    body: 'M-25 19V0L-16.5 -11L-9.5 -2V-11L0 -22L9.5 -11V-2L16.5 -11L25 0V19Z',
    gap: 'M-4 16V9A4 4 0 0 1 4 9V16ZM-3 -3V-10H3V-3ZM-19 11V4H-14V11ZM14 11V4H19V11Z',
  },
  gate: {
    size: 1.7,
    body: 'M-25 20V-21H-20.5V-15.5H-15.5V-21H-11V-9H11V-21H15.5V-15.5H20.5V-21H25V20Z',
    gap: 'M-7.5 17V4A7.5 7.5 0 0 1 7.5 4V17Z',
    line: 'M-2.6 -2V17M2.6 -2V17M-7 4H7M-7 10.5H7',
  }, // with its portcullis down
  coach: {
    size: 1.55,
    body: 'M-19 -13Q-19 -19 -13 -19H13Q19 -19 19 -13V6H23V11H-23V6H-19ZM-18 16A5 5 0 1 1 -8 16A5 5 0 1 1 -18 16ZM8 16A5 5 0 1 1 18 16A5 5 0 1 1 8 16Z',
    gap: 'M-13 -13H13V3H-13Z',
    line: 'M-13 -13L0 -4L13 -13',
  }, // the mail
  crown: { body: 'M-19 14L-23 -11L-11 -1L0 -18L11 -1L23 -11L19 14Z', line: 'M-18 7H18' }, // these two are only shown beside a task
  wagon: {
    body: 'M-23 -14H14V7H-23ZM14 2L24 -8M-17 15A5.5 5.5 0 1 1 -6 15A5.5 5.5 0 1 1 -17 15ZM0 15A5.5 5.5 0 1 1 11 15A5.5 5.5 0 1 1 0 15Z',
    line: 'M-23 -3.5H14M-4.5 -14V7',
  },
  trolley: {
    size: 1.5,
    body: 'M-22 4H22V10H-22ZM-17 16A4.5 4.5 0 1 1 -8 16A4.5 4.5 0 1 1 -17 16ZM8 16A4.5 4.5 0 1 1 17 16A4.5 4.5 0 1 1 8 16ZM-7 2C-15 -4 -11 -15 0 -15C5 -15 8 -12.5 9.5 -8.5L15 -15L18.5 -13L11 -1L7 2ZM-3 -18A3 3 0 1 1 3 -18A3 3 0 1 1 -3 -18Z',
    line: 'M-10 -10C-20 -14 -20 0 -11 -2M22 4L26 -7',
  }, // tea for everybody
  jar: {
    size: 1.4,
    body: 'M-14 -21H14V-13H-14ZM-12 -13H12Q19 -10 19 -3V13Q19 19 13 19H-13Q-19 19 -19 13V-3Q-19 -10 -12 -13Z',
    gap: 'M-13 -6H13V13H-13Z',
    label: [0, 3.5, 7.5],
  }, // out of the pantry, with what is in it on the label
  cart: {
    size: 1.7,
    body: 'M-10 -24H10V-18H-10ZM-9 -18H9Q14 -16 14 -10V5H-14V-10Q-14 -16 -9 -18ZM-23 5H23V11H-23ZM-18 16A5 5 0 1 1 -8 16A5 5 0 1 1 -18 16ZM8 16A5 5 0 1 1 18 16A5 5 0 1 1 8 16Z',
    gap: 'M-9.5 -13H9.5V2H-9.5Z',
    label: [0, -5.5, 5.8],
  }, // the same, on its way out
};

/** How many times as big a piece is on the map: more than once only for the campaign's own. */
export const sizeOf = (name: PieceName) => PIECES[name].size || 1;

/** The parts of a piece in its picture, from the lowest up. style.css colours each by its name. */
const PARTS = ['body', 'gap', 'line', 'shine'] as const;

/** A piece as an SVG picture, for the menus. */
export const icon = (name: PieceName): string => {
  const look = PIECES[name];
  const paths = PARTS.map((part) => (look[part] ? `<path class="${part}" d="${look[part]}"/>` : ''));
  return `<svg class="piece${look.size ? ' fine' : ''}" viewBox="-26 -26 52 52" aria-hidden="true"><g transform="rotate(${look.turn || 0})">${paths.join('')}</g></svg>`;
};
