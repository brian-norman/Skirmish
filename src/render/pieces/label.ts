// Words in a pill, for all that is written on the map.

/** Words in a pill, in the middle of (x, y). `W`: the width of the screen, for one that must not stick out of it, or 0. */
export function drawLabel(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bg: string,
  fg: string,
  W: number,
) {
  g.font = '700 16px Overpass, system-ui, sans-serif';
  const w = g.measureText(text).width + 22;
  if (W) x = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x));
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(x - w / 2, y - 14, w, 28, 14);
  g.fill();
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y + 1.5);
}
