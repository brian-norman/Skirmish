// Plays one war from start to end and reduces everything that happens in it to a hash, so two versions of the game can be
// compared exactly. Shared by same.js (against another commit), and golden.js and engines.js (against the hashes in golden.json).
// The last of these runs it inside a browser, so nothing here may need Node.

const STEPS_PER_SECOND = 30;
const STEP_SECONDS = 1 / STEPS_PER_SECOND;
const FINGERPRINT_EVERY = STEPS_PER_SECOND;
const WHOLE_STATE_EVERY = 10 * STEPS_PER_SECOND;
const CHECKPOINT_EVERY = 30 * STEPS_PER_SECOND;
const CHECKPOINT_SECONDS = CHECKPOINT_EVERY / STEPS_PER_SECOND;
const PLAYER_ORDERS_EVERY = 3 * STEPS_PER_SECOND;
const MISSION_LIMIT = 5000;
const WAR_LIMIT = 30000;

const isPlainObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

// The keys in order, without those that are empty: a field that is there from the start instead of from its first use is
// no difference.
function sortedWithoutEmpty(object) {
  const keys = Object.keys(object).filter((key) => object[key]);
  return Object.fromEntries(keys.sort().map((key) => [key, object[key]]));
}

const wholeState = (state) =>
  JSON.stringify(state, (_, value) => (isPlainObject(value) ? sortedWithoutEmpty(value) : value));

// Chance for the orders of the pretend player. It is kept apart from the game's own, which it must not disturb.
function dice(seed) {
  let number = seed;
  return () => {
    number = (number * 16807) % 2147483647;
    return number / 2147483647;
  };
}

// A mission needs somebody in seat 0. This one takes the first card and sends most of the idle troops to a random place.
function pretendToPlay(Sim, state, roll) {
  if (state.players[0].offer) Sim.choose(state, 0, 0);
  if (state.n % PLAYER_ORDERS_EVERY !== 0) return;
  const target = state.structs[Math.floor(roll() * state.structs.length)];
  const troops = state.troops.filter((troop) => troop.o === 0 && !troop.moving && roll() < 0.7);
  Sim.order(
    state,
    0,
    troops.map((troop) => troop.id),
    target.x,
    target.y,
  );
}

function begin({ Sim, Campaign }, war) {
  if (war.mission) {
    return Campaign.build(war.mission, { seed: war.seed, form: war.form, done: war.done });
  }
  return Sim.create({ players: war.players, seed: war.seed, human: false, teams: war.teams || null });
}

// game: the modules { Sim, AI, Campaign }. hash: an empty one, as crypto.createHash('sha256') gives.
// war: { seed, level } with either { players, teams } or { mission, form, done }. `form` and `done` are explained in
// campaign.ts, and may be left out.
// The answer has a hash of all that happened, and one of all that had happened by every 30 seconds of the war.
function replay(game, war, hash) {
  const { Sim, AI, Campaign } = game;
  const roll = dice(war.seed);
  const state = begin(game, war);
  const limit = war.mission ? MISSION_LIMIT : WAR_LIMIT;
  const checkpoints = [];
  let events = 0;

  while (state.over === null && state.n < limit) {
    Sim.step(state, STEP_SECONDS);
    AI.step(state, STEP_SECONDS, war.level);
    if (war.mission) {
      Campaign.step(state, STEP_SECONDS);
      pretendToPlay(Sim, state, roll);
    }

    for (const event of state.ev) hash.update(JSON.stringify(event));
    events += state.ev.length;
    state.ev.length = 0;

    if (state.n % FINGERPRINT_EVERY === 0) hash.update(String(Sim.mark(state)));
    if (state.n % WHOLE_STATE_EVERY === 0) hash.update(wholeState(state));
    if (state.n % CHECKPOINT_EVERY === 0) checkpoints.push(hash.copy().digest('hex'));
  }

  hash.update(wholeState(state));
  return { steps: state.n, events, hash: hash.digest('hex'), checkpoints };
}

export { replay, CHECKPOINT_SECONDS };
