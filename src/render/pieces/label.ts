// Words in a pill, for all that is written on the map.

/** The height of a pill, and how much wider it is than its words. */
const HEIGHT = 28;
const PADDING = 22;
/** How far it stays from the edges of the screen. */
const MARGIN = 6;
/** Letters look right a little below the middle. */
const LOWERED = 1.5;

/** Words in a pill, in the middle of (x, y). `screenWidth` is for one that must not stick out of the screen, and 0 for all others. */
export function drawLabel(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  background: string,
  textColour: string,
  screenWidth: number,
) {
  g.font = '700 16px Overpass, system-ui, sans-serif';
  const width = g.measureText(text).width + PADDING;
  const middle = screenWidth
    ? Math.max(width / 2 + MARGIN, Math.min(screenWidth - width / 2 - MARGIN, x))
    : x;
  g.fillStyle = background;
  g.beginPath();
  g.roundRect(middle - width / 2, y - HEIGHT / 2, width, HEIGHT, HEIGHT / 2);
  g.fill();
  g.fillStyle = textColour;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, middle, y + LOWERED);
}
