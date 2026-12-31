// Lengths and angles that come out alike to the last bit in every browser, unlike the ones built into Math.

const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);
const TAU = Math.PI * 2;

// Online, every player runs this same simulation, so it must give identical results in every browser.
// + - * / and sqrt are exact everywhere; the built-in sin, cos, atan2 and ** are not, so use these.
const Q = Math.PI / 2;

const sinr = (r: number) => {
  const q = r * r;
  return (
    r * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - q / 156))))))
  );
};

const cosr = (r: number) => {
  const q = r * r;
  return 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - (q / 90) * (1 - q / 132)))));
};

function sin(x: number): number {
  const k = Math.round(x / Q);
  const r = x - k * Q;
  const m = ((k % 4) + 4) % 4;
  return m === 0 ? sinr(r) : m === 1 ? cosr(r) : m === 2 ? -sinr(r) : -cosr(r);
}
const cos = (x: number): number => sin(x + Q);

// The angle of the way (x, y)
function atan2(y: number, x: number): number {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (!ax && !ay) return 0;
  let z = Math.min(ax, ay) / Math.max(ax, ay);
  for (let i = 0; i < 3; i++) z = z / (1 + Math.sqrt(1 + z * z));
  const q = z * z;
  let a = 8 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q / 11)))));
  if (ay > ax) a = Q - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

// Which way something lies, to within half a degree and without a root: good enough for the way troops face, which is worked out for everyone on the move.
function bearing(y: number, x: number) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (!ax && !ay) return 0;
  const z = Math.min(ax, ay) / Math.max(ax, ay);
  let a = z * (Q / 2 + 0.273 * (1 - z));
  if (ay > ax) a = Q - a;
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}

export { hyp, TAU, sin, cos, atan2, bearing };
