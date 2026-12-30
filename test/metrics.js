// What "short, dramatic and fair" means, as numbers. How to decide with them is in .claude/rules/measuring.md.
// Everything here works on the plain records lab.js keeps of each war, so a definition can change without playing again.
const DAY = 45;
const SURE = 0.8;
const STEP = 5; // seconds in a day, the chance at which a war counts as decided, seconds between samples

// ---- win chances -----------------------------------------------------------
// Everyone's chance of winning at any moment, learnt from how these very wars ended: chance ~ exp(sum of W * feature).
// The features are logarithms, so it only matters how the players compare, not how many troops there are in all.
const F = 3;
const features = (r, k, i) => {
  const v = r.samples[k];
  const [t, base, bar, cas] = v.slice(i * 4, i * 4 + 4);
  return base ? [Math.log(t + 4), Math.log(2 * base + bar), Math.log(1 + cas)] : null;
};
function prepare(r) {
  return (r.x ||= r.samples.map((_, k) => Array.from({ length: r.n }, (_, i) => features(r, k, i))));
}
function odds(xs, W) {
  let sum = 0;
  const e = xs.map((x) => {
    if (!x) return 0;
    const v = Math.exp(x[0] * W[0] + x[1] * W[1] + x[2] * W[2]);
    sum += v;
    return v;
  });
  return e.map((v) => v / sum);
}
function learn(wars, W = [1, 1, 0]) {
  // Newton's method on the likelihood, with a weak pull towards [1, 1, 0] so that a few wars cannot give wild answers
  W = [...W];
  for (let it = 0; it < 12; it++) {
    const g = W.map((w, a) => -(w - [1, 1, 0][a]));
    const H = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    for (const r of wars) {
      if (r.over !== null) {
        const X = prepare(r);
        const each = 1 / Math.max(1, X.length); // a long war counts no more than a short one
        for (let k = 1; k < X.length; k += 2) {
          const xs = X[k];
          const p = odds(xs, W);
          if (!xs[r.over]) continue;
          const m = [0, 0, 0];
          xs.forEach((x, i) => {
            if (x) for (let a = 0; a < F; a++) m[a] += p[i] * x[a];
          });
          for (let a = 0; a < F; a++) {
            g[a] += 2 * each * 4 * (xs[r.over][a] - m[a]);
            for (let b = 0; b < F; b++) {
              let c = 0;
              xs.forEach((x, i) => {
                if (x) c += p[i] * (x[a] - m[a]) * (x[b] - m[b]);
              });
              H[a][b] += 2 * each * 4 * c;
            }
          }
        }
      }
    }
    const d = solve(H, g);
    const most = Math.max(...d.map(Math.abs));
    const k = most > 2 ? 2 / most : 1;
    W = W.map((w, a) => w + d[a] * k);
    if (most < 1e-4) break;
  }
  return W;
}
function solve(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < F; i++) {
    let p = i;
    for (let j = i + 1; j < F; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = 0; j < F; j++) {
      if (j !== i) {
        const q = M[j][i] / M[i][i];
        for (let k = i; k <= F; k++) M[j][k] -= q * M[i][k];
      }
    }
  }
  return M.map((r, i) => r[F] / r[i]);
}
// chances(r, W)[k][i]: player i's chance after k * STEP seconds. Everyone starts equal.
const chances = (r, W) => [Array(r.n).fill(1 / r.n), ...prepare(r).map((xs) => odds(xs, W))];

// ---- the story of one war --------------------------------------------------
function story(r, W) {
  const P = chances(r, W);
  const n = r.n;
  const end = r.min * 60;
  const step = r.step || STEP;
  const perDay = DAY / step;
  const won = r.over;
  let fav = -1;
  let leads = 0;
  let doubt = 0;
  let low = 1;
  const swings = [];
  P.forEach((p, k) => {
    const top = p.indexOf(Math.max(...p));
    if (top !== fav && p[top] >= (fav < 0 ? 1 / n : p[fav]) + 0.1) {
      if (fav >= 0) leads++;
      fav = top;
    } // a clear favourite: 10 points ahead of the last one
    if (won !== null) {
      if (p[won] < SURE) doubt = Math.min(end, (k + 1) * step);
      if (k * step >= DAY) low = Math.min(low, p[won] * n);
    }
    if (k && k % perDay === 0) swings.push(Math.max(...p.map((x, i) => Math.abs(x - P[k - perDay][i]))));
  });
  const lost = [];
  for (let i = 0; i < n; i++) {
    if (i !== won) {
      const gone = r.out[i] ?? end;
      let k = Math.min(P.length - 1, Math.floor(gone / step));
      while (k > 0 && P[k][i] < 0.2 / n) k--;
      lost.push(gone - Math.min(gone, (k + 1) * step));
    }
  }
  return {
    leads,
    doubt: won === null ? null : doubt / end,
    back: won === null ? null : low < 0.5,
    swings,
    lost,
  };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => (a.length ? sum(a) / a.length : NaN);
const at = (a, q) => {
  a = [...a].sort((x, y) => x - y);
  const i = (a.length - 1) * q;
  const j = Math.floor(i);
  return a.length ? a[j] + (a[Math.min(a.length - 1, j + 1)] - a[j]) * (i - j) : NaN;
};

// ---- the measures ----------------------------------------------------------
// Length: minutes at normal speed, on maps that grow with the players. Never drop a war for being slow, or every answer looks shorter than it is.
// In doubt: how far into the war the winner's chance was last below SURE. After that everyone is going through the motions.
// Days with a twist: full days in which somebody's chance moved by `twist` or more from dawn to dawn. A flat middle shows up here.
// Changes of favourite: how often somebody new becomes the likeliest winner, by 10 points or more. The story has turns.
// Comebacks: wars whose winner once had, after the first day, less than half an even chance. Too few: falling behind is the end. Too many: the opening does not matter.
// Dead air: share of players' time in stretches of 15 seconds or more with no fight, loss, takeover or crate. Boredom.
// Hopeless: seconds a loser plays on after their chance fell for good below a fifth of an even one. Losing is fine, waiting to lose is not.
// Rivals apart: how differently two players at one table play (see `gap`). 1 is the gap that luck makes between equal computers. Every war should have its own cast.
// each: { id, name, unit, goal: which way is better (1 more, -1 less, 0 stay inside), want(n): [least, most], of(wars, stories) }
const twist = (n) => Math.min(0.15, 0.6 / n); // how far a win chance must move in a day to count: 15 points, less in big wars, where an even chance is smaller to begin with
const wide = (n) =>
  ({ 2: [2.5, 5], 3: [3.5, 6.5], 4: [4.5, 8], 5: [5.5, 9], 6: [6.5, 10], 7: [7, 11], 8: [7.5, 12] })[n];
const MEASURES = [
  {
    group: 'Short',
    id: 'length',
    name: 'Typical war',
    unit: 'min',
    goal: 0,
    want: wide,
    of: (R) =>
      at(
        R.map((r) => r.min),
        0.5,
      ),
  },
  {
    group: 'Short',
    id: 'tail',
    name: 'Long war (1 in 10)',
    unit: 'min',
    goal: -1,
    want: (n) => [0, wide(n)[1] * 1.5],
    of: (R) =>
      at(
        R.map((r) => r.min),
        0.9,
      ),
  },
  {
    group: 'Short',
    id: 'far',
    name: 'Big maps against small',
    unit: 'x',
    goal: -1,
    want: () => [0, 1.35],
    of: (R) => {
      const a = [...R].sort((p, q) => p.walk - q.walk || p.seed - q.seed);
      const k = Math.max(1, Math.floor(a.length / 3));
      return (
        at(
          a.slice(-k).map((r) => r.min),
          0.5,
        ) /
        at(
          a.slice(0, k).map((r) => r.min),
          0.5,
        )
      );
    },
  },
  {
    group: 'Dramatic',
    id: 'doubt',
    name: 'In doubt',
    unit: '%',
    goal: 1,
    want: (n) => [n < 3 ? 50 : 60, 85],
    of: (R, S) => 100 * mean(S.map((q) => q.doubt).filter((v) => v !== null)),
  },
  {
    group: 'Dramatic',
    id: 'twists',
    name: 'Days with a twist',
    unit: '%',
    goal: 1,
    want: () => [50, 100],
    of: (R, S) => {
      const a = S.flatMap((q) => q.swings);
      return (100 * a.filter((v) => v >= twist(R[0].n)).length) / Math.max(1, a.length);
    },
  },
  {
    group: 'Dramatic',
    id: 'leads',
    name: 'Changes of favourite',
    unit: '',
    goal: 1,
    want: (n) => [n < 3 ? 1 : 2, 99],
    of: (R, S) => mean(S.map((q) => q.leads)),
  },
  {
    group: 'Dramatic',
    id: 'back',
    name: 'Comebacks',
    unit: '%',
    goal: 0,
    want: (n) => (n < 3 ? [10, 30] : [15, 40]),
    of: (R, S) => 100 * mean(S.filter((q) => q.back !== null).map((q) => +q.back)),
  },
  {
    group: 'Dramatic',
    id: 'quiet',
    name: 'Dead air',
    unit: '%',
    goal: -1,
    want: () => [0, 5],
    of: (R) =>
      (100 * sum(R.map((r) => sum(r.quiet)))) / sum(R.map((r) => sum(r.out.map((o) => o ?? r.min * 60)))),
  },
  {
    group: 'Dramatic',
    id: 'lost',
    name: 'Hopeless',
    unit: 's',
    goal: -1,
    want: () => [0, DAY],
    of: (R, S) => mean(S.flatMap((q) => q.lost)),
  },
  {
    group: 'Dramatic',
    id: 'apart',
    name: 'Rivals apart',
    unit: 'x',
    goal: 1,
    want: () => [1.15, 99],
    of: (R) => (R[0].did ? mean(R.map(gap)) : NaN),
  },
  {
    group: 'Fair',
    id: 'early',
    name: 'Out before Day 4',
    unit: '%',
    goal: -1,
    min: 3,
    want: () => [0, 5],
    of: (R) => 100 * mean(R.flatMap((r) => r.out.map((o) => +(o !== null && o < 3 * DAY)))),
  },
  {
    group: 'Fair',
    id: 'stuck',
    name: 'Never ends',
    unit: '%',
    goal: -1,
    want: () => [0, 1],
    of: (R) => 100 * mean(R.map((r) => +(r.over === null))),
  },
];
// How differently the players at one table play: the usual gap between two of them over how often they do what, against the gap that luck alone makes
// between equal computers. USUAL holds the spread of each trait (TRAITS in strategies.js), and LUCK the gap, among computers that were all alike.
const USUAL = {
  first: 2.58,
  abroad: 5.29,
  barracks: 0.18,
  castles: 0.13,
  walls: 1.41,
  strikes: 0.16,
  crates: 0.34,
  outposts: 1.15,
  bases: 1.59,
  woods: 1.9,
  fronts: 0.71,
};
const LUCK = 1.34;
function gap(r) {
  const ks = Object.keys(USUAL);
  let all = 0;
  let pairs = 0;
  for (let i = 0; i < r.n; i++) {
    for (let j = 0; j < i; j++) {
      all += Math.sqrt(mean(ks.map((k) => ((r.did[i][k] - r.did[j][k]) / USUAL[k]) ** 2)));
      pairs++;
    }
  }
  return all / pairs / LUCK;
}
function measure(R, W) {
  W = learn(R, W);
  const S = R.map((r) => story(r, W));
  const v = {};
  for (const m of MEASURES) if (!(R[0].n < m.min) && !(m.id === 'apart' && !R[0].did)) v[m.id] = m.of(R, S);
  return { W, S, v };
}

// ---- how sure ----------------------------------------------------------------
// The bootstrap: draw as many wars again from these, with repeats, and see how much the answer moves. The win chances are learnt anew each time.
function dice(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function bootstrap(lists, of, times = 300) {
  // lists: the same wars played under one or two sets of rules. of(lists): { id: number }
  const next = dice(7);
  const N = lists[0].length;
  const got = {};
  for (let b = 0; b < times; b++) {
    const pick = Array.from({ length: N }, () => Math.floor(next() * N));
    const v = of(lists.map((l) => pick.map((i) => l[i])));
    for (const k in v) (got[k] ||= []).push(v[k]);
  }
  const out = {};
  for (const k in got) {
    const a = got[k].filter(Number.isFinite);
    out[k] = [at(a, 0.025), at(a, 0.975)];
  }
  return out;
}
// The range a share of N wars could really be (Wilson), as win rates in percent.
function share(won, N) {
  const z = 1.96;
  const p = won / N;
  const d = 1 + (z * z) / N;
  const m = (p + (z * z) / 2 / N) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / N + (z * z) / 4 / N / N)) / d;
  return [100 * (m - h), 100 * (m + h)];
}
// How often luck alone would spread the wins between seats at least this unevenly.
function luck(wins) {
  const N = sum(wins);
  const n = wins.length;
  const e = N / n;
  const chi = (w) => sum(w.map((x) => (x - e) ** 2 / e));
  const real = chi(wins);
  const next = dice(11);
  let as = 0;
  if (!N) return 1;
  for (let i = 0; i < 2000; i++) {
    const w = Array(n).fill(0);
    for (let k = 0; k < N; k++) w[Math.floor(next() * n)]++;
    as += chi(w) >= real - 1e-9;
  }
  return as / 2000;
}
// Can the chances be trusted? Learn them from four fifths of the wars, test them on the rest.
function honest(R) {
  const bins = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let f = 0; f < 5; f++) {
    const W = learn(R.filter((_, i) => i % 5 !== f));
    R.forEach((r, i) => {
      if (i % 5 === f && r.over !== null) {
        chances(r, W).forEach((p, k) => {
          if (k) {
            p.forEach((x, j) => {
              if (!x) return;
              const b = bins[x < 0.3 ? 0 : x < 0.7 ? 1 : 2];
              const w = 1 / r.samples.length;
              b[0] += w;
              b[1] += w * x;
              b[2] += w * (j === r.over);
            });
          }
        });
      }
    });
  }
  return bins.map(([n, said, came]) => (n ? [(100 * said) / n, (100 * came) / n] : null));
}

// ---- strategies against each other -------------------------------------------------
// From wars between the plans in strategies.js. A win share of 1 is an even one: half the duels, a quarter of the wars of four.
const PULL = Math.log(2) / 0.2; // how fast people drift to what wins: twice as many pick a plan that wins 60% of its duels as one that wins 50%
const band = (n) => (n < 3 ? [0.8, 1.2] : n < 4 ? [0.7, 1.35] : [0.6, 1.5]);
const KNOWN = 8; // viable: neither below nor above this. KNOWN: how many wars a guess at a match-up is worth
function field(R, ids) {
  const n = R[0]?.seats.length || 2;
  const K = ids.length;
  const at = new Map(ids.map((k, i) => [k, i]));
  const won = Array(K).fill(0);
  const sat = Array(K).fill(0);
  const met = ids.map(() => Array(K).fill(0));
  const beat = ids.map(() => Array(K).fill(0));
  for (const r of R) {
    if (r.over !== null) {
      const w = r.seats[r.over];
      const here = r.seats.map((k) => at.get(k));
      r.seats.forEach((k, i) => {
        const a = here[i];
        sat[a]++;
        if (k === w) won[a]++;
        for (const b of here) {
          if (b !== a) {
            met[a][b]++;
            if (k === w) beat[a][b]++;
          }
        }
      });
    }
  }
  const share = won.map((w, i) => (sat[i] ? (n * w) / sat[i] : 1));
  // How strong each is by itself: the chance to win is your strength as a share of all the strength at the table. Half a war won and half lost against an average player stand in for what was never played.
  let w = Array(K).fill(1);
  const sets = new Map();
  for (const r of R) {
    if (r.over !== null) {
      const here = r.seats.map((k) => at.get(k)).sort((x, y) => x - y);
      const k = here.join();
      (sets.get(k) || sets.set(k, [here, 0]).get(k))[1]++;
    }
  }
  for (let i = 0; i < 60; i++) {
    const d = w.map((x) => 1 / (x + 1));
    for (const [here, N] of sets.values()) {
      let all = 0;
      for (const x of here) all += w[x];
      for (const x of here) d[x] += N / all;
    }
    w = w.map((_, x) => (won[x] + 0.5) / d[x]);
  }
  // What a wins with b at the table. A few wars say little, so they are mixed with what the strength of the two explains.
  const even = mean(w);
  const guess = (a, b) => (n * w[a]) / (w[a] + w[b] + (n - 2) * even);
  const M = ids.map((_, a) =>
    ids.map((_, b) => (a === b ? guess(a, a) : (n * beat[a][b] + KNOWN * guess(a, b)) / (met[a][b] + KNOWN))),
  );
  // The settled field: everyone keeps moving towards what wins against what the others play, until nobody moves.
  let mix = Array(K).fill(1 / K);
  let worth;
  const score = () => {
    const usual = sum(mix.map((x, b) => x * w[b]));
    return ids.map((_, a) =>
      n < 3
        ? sum(mix.map((x, b) => x * M[a][b]))
        : Math.max(
            0,
            (n * w[a]) / (w[a] + (n - 1) * usual) +
              (n - 1) * sum(mix.map((x, b) => x * (M[a][b] - guess(a, b)))),
          ),
    );
  };
  for (let i = 0; i < 300; i++) {
    worth = score();
    const e = worth.map((v) => Math.exp(PULL * (v - 1)));
    const all = sum(e);
    const k = i < 100 ? 0.2 : 0.05;
    mix = mix.map((v, a) => v + k * (e[a] / all - v));
  }
  worth = score(); // and what each wins there from the others: one that beats them all mostly meets itself in the end, and would look even
  const rest = ids.map((_, a) => {
    const m = mix.map((x, b) => (b === a ? 0 : x / (1 - mix[a])));
    const usual = sum(m.map((x, b) => x * w[b]));
    const extra = sum(m.map((x, b) => x * (M[a][b] - (n < 3 ? 0 : guess(a, b)))));
    return n < 3 ? extra : Math.max(0, (n * w[a]) / (w[a] + (n - 1) * usual) + (n - 1) * extra);
  });
  const [lo, hi] = band(n);
  const v = {
    viable: worth.filter((x) => x >= lo).length,
    real: Math.exp(-sum(mix.map((x) => (x > 0 ? x * Math.log(x) : 0)))),
    top: Math.max(...rest),
  };
  if (n === 2) {
    // how far match-ups stray from what the strength of the two explains, less what luck alone would add
    let off = 0;
    let pairs = 0;
    for (let a = 0; a < K; a++) {
      for (let b = 0; b < a; b++) {
        if (met[a][b] > 1) {
          const N = met[a][b];
          const p = beat[a][b] / N;
          off += (p - guess(a, b) / 2) ** 2 - ((p * (1 - p)) / (N - 1)) * (1 - 2 / K);
          pairs++;
        }
      }
    }
    v.spread = (1e4 * off) / Math.max(1, pairs);
    v.counter = Math.sqrt(Math.max(0, v.spread));
  } // spread, its square, may fall below nothing: that is luck, and the ranges need it
  return { n, ids, share, sat, won, met, beat, mix, worth, rest, lo, hi, v };
}
// Viable: plans that still win about an even share in the settled field. Real choices: how many equally popular plans that field is worth (the exponential of its
// entropy), as a count alone hides that everybody plays the same thing. Counterplay: how far match-ups stray from general strength. With none there is one ladder, and only its top matters.
const BALANCE = [
  // want(n, K): K is how many strategies there are to choose from
  { id: 'viable', name: 'Viable strategies', unit: '', goal: 1, want: (n, K) => [Math.ceil(K * 0.75), 99] },
  { id: 'real', name: 'Real choices', unit: '', goal: 1, want: (n, K) => [K * 0.6, 99] },
  { id: 'top', name: 'Best against the rest', unit: 'x', goal: -1, want: (n) => [0, band(n)[1]] },
  { id: 'counter', name: 'Counterplay', unit: 'pt', goal: 1, want: () => [5, 99] },
];
// Drawn again and again like bootstrap, but these measures lean one way when wars are few, so the ranges are mirrored to lean back.
function wobble(lists, of, real, squares = true, times = 200) {
  // squares: the range of counterplay comes from its square, which has luck taken out already, so it is only centred
  const next = dice(7);
  const got = {};
  for (let b = 0; b < times; b++) {
    const pick = Array.from({ length: Math.max(...lists.map((l) => l.length)) }, () => next());
    const v = of(lists.map((l) => l.map((_, i) => l[Math.floor(pick[i] * l.length)])));
    for (const k in v) (got[k] ||= []).push(v[k]);
  }
  const out = {};
  for (const k in got) out[k] = [2 * real[k] - at(got[k], 0.975), 2 * real[k] - at(got[k], 0.025)];
  if (squares && got.spread) {
    const off = real.spread - mean(got.spread);
    out.counter = [0.025, 0.975].map((q) => Math.sqrt(Math.max(0, at(got.spread, q) + off)));
  }
  return out;
}
// How differently two plans are played: the usual gap between them over all traits, where 1 is the usual gap of a plan from the average.
function apart(did) {
  // { id: { trait: average } }
  const ids = Object.keys(did);
  const traits = Object.keys(did[ids[0]]);
  const z = {};
  for (const t of traits) {
    const a = ids.map((k) => did[k][t]);
    const m = mean(a);
    const sd = Math.sqrt(mean(a.map((x) => (x - m) ** 2))) || 1;
    ids.forEach((k, i) => (z[k] ||= []).push((a[i] - m) / sd));
  }
  return { z, gap: (a, b) => Math.sqrt(mean(z[a].map((x, i) => (x - z[b][i]) ** 2))) };
}

export {
  USUAL,
  DAY,
  STEP,
  SURE,
  twist,
  MEASURES,
  measure,
  learn,
  chances,
  story,
  bootstrap,
  share,
  luck,
  honest,
  mean,
  at,
  field,
  band,
  BALANCE,
  wobble,
  apart,
};
