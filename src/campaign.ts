// The campaign: one story in twenty missions, played in order, with six characters who turn out to be friends or enemies.
// A mission is an ordinary solo war on a hand-made map with s.mission set. Its progress lives there as plain data, so
// saving works; the functions here are found again by its id. Players: you, the foe, then any friends (`pals`) on your team, or others out for themselves (`rivals`).
import type { CharacterId, Mission, MissionId, Mood, Speech } from './campaign/state.ts';
import type {
  Acquaintance,
  AnyMission,
  BuildOptions,
  Character,
  Costume,
  Exchange,
  FlockOptions,
  Goal,
  HeistOptions,
  March,
  Mark,
  MissionDefinition,
  RaidOptions,
  Site,
  Spot,
  Tricks,
  Wearer,
  Wins,
} from './campaign/types.ts';
import type { SeenWar } from './seen.ts';
import * as Sim from './sim.ts';
import type {
  Circle,
  Drop,
  DropKind,
  MissionWar,
  Outline,
  PlayerId,
  Point,
  ScriptJob,
  ScriptNotes,
  Segment,
  State,
  Struct,
  Troop,
  TroopId,
} from './sim/types.ts';

const { RULES, ally, sin, cos, atan2 } = Sim;
const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);
const TAU = Math.PI * 2;
const DAY = RULES.daySeconds;
const ME = 0;
const FOE = 1;

// color: whoever's colour the player has taken wears SPARE. trait: a rule of their own. temper: how they play when a mission is `real`, one of TEMPERS in
// ai.ts each, so whoever has played the campaign knows six of the seven kinds of rival of an ordinary war. lore: what people say about them, from the
// start or once a mission is won, and where they stand. Everyone knew each other before you came:
//   The Duchess is lovely to everyone, and means it. She invited everybody, every week, for six years, and nobody came. The Magpie, her
//   maid, took the invitations to the post, and kept the stamps, because they were shiny. The Postmaster sent them all back. So she drops
//   crates, which do bring people out, and has made up her mind to have the whole valley: then nobody can stay away.
//   The Magpie had your house before you, and the chair at tea, and the guard, until the Duchess wanted the house back. They each wear
//   one of the same pair of earrings, and the Magpie has the medal the Duchess once pinned on the Major.
//   The Mason built her palace and was never paid. She had them wall the orchard in two as well, and the Beekeeper, their twin (same nose),
//   has not spoken to them since. The Major has led her army for thirty years, for a pension that is always coming.
// Her favours all clear the way for that army, and that is what brings each of them into the story: the Mason's tower would have seen it (`hill`), it needs
// the Mason's bridge (`stones`), the Beekeeper has heard its boots (`honey`), the Postmaster knows her wax (`parcels`), and the Major leads it (`bridge`).
// The Beekeeper cannot warn the Mason, as they do not speak, until the fair (`king`): too late, as you take the bridge for her.
const SPARE = 7;
const CAST: Record<CharacterId, Character> = {
  duchess: {
    name: 'The Duchess',
    short: 'Duchess',
    color: 5,
    trait: { mends: true },
    temper: 'engineer',
    lore: [
      ['', 'friend', 'Lent you a house, and left a cake. Asks for very little, so far.'],
      ['tea', 'friend', 'Keeps a chair for you. Says the invitations all went out.'],
      ['hill', 'friend', 'Owes the Mason for one palace. Changes the subject beautifully.'],
      ['king', 'friend', 'Was last to leave her own fair. You helped her tidy up.'],
      ['bridge', 'foe', 'Smiled the whole time. Wants the whole valley under her roof.'],
      ['mail', 'foe', 'Wrote to everybody, every week, for six years. Thinks nobody answered.'],
      ['masterpiece', 'neighbour', 'Rents a room above the bakery. Complains about the walls.'],
      ['friday', 'friend', 'Has visitors. Complains about the crumbs.'],
    ],
  },
  magpie: {
    name: 'The Magpie',
    short: 'Magpie',
    color: 4,
    trait: { quick: true },
    temper: 'raider',
    lore: [
      ['', 'foe', 'Steals anything that shines. That is not her earring.'],
      ['posts', 'foe', "Was the Duchess's maid. Had your house before you did."],
      ['tea', 'foe', 'Had your chair, too. Left the party with the teapot.'],
      ['parcels', 'foe', 'Says it goes: the chair, the guard, the door.'],
      ['bridge', 'foe', 'Was right about the guard.'],
      ['siege', 'friend', 'Was put out of the same house as you. Went back for it.'],
      ['mail', 'friend', 'Used to take the palace letters to the post. Went very quiet.'],
      ['medal', 'friend', 'Gave the medal back. Kept the ribbon.'],
      ['masterpiece', 'friend', 'Returned the stamps, and every spoon but one.'],
    ],
  },
  mason: {
    name: 'The Mason',
    short: 'Mason',
    color: 6,
    trait: { mends: true },
    temper: 'warden',
    lore: [
      ['', 'foe', "Built the Duchess's palace. Has never once been late, or paid."],
      ['stones', 'neighbour', 'Was promised the money for one more bridge. Shook your hand. It still hurts.'],
      ['honey', 'neighbour', 'Has a twin over the wall. Built the wall.'],
      ['king', 'neighbour', 'Has heard who the bridge is for. Went to fetch a hammer.'],
      ['bridge', 'foe', 'Tried to pull it down in time. You were in the way.'],
      ['tower', 'friend', 'Forgave you for the hill. Is still scraping off the jam.'],
      ['orchard', 'friend', 'Speaks to their twin again. Mostly about walls.'],
      ['hammer', 'friend', 'Was locked in for a week. Fixed the draught.'],
      ['masterpiece', 'friend', 'Is making a table. It seats five.'],
      ['friday', 'friend', 'Made the table longer. It seats seven.'],
    ],
  },
  bees: {
    name: 'The Beekeeper',
    short: 'Bees',
    color: 2,
    trait: { pace: 1.5 },
    temper: 'builder',
    lore: [
      ['', 'foe', "The Mason's twin. The bees hear everything, and tell them."],
      ['honey', 'neighbour', 'Heard boots behind the palace. Cannot tell the Mason: they do not speak.'],
      ['king', 'neighbour', 'Told the Mason about the boots. First words in years.'],
      ['orchard', 'friend', 'Has the Mason over on Sundays. Hides the good chairs.'],
      ['masterpiece', 'friend', "Put a hive on the Mason's roof. It was a present."],
    ],
  },
  post: {
    name: 'The Postmaster',
    short: 'Post',
    color: 1,
    trait: { hauls: true },
    temper: 'looter',
    lore: [
      ['', 'neighbour', "Sends the Duchess's letters back every week. No stamp, no post."],
      ['parcels', 'neighbour', 'Knows whose wax that is. Reads only the outside.'],
      ['siege', 'neighbour', 'Brought your eviction. Was sorry. It did have a stamp.'],
      ['mail', 'friend', 'Sent back six years of invitations. Never asked where the stamps went.'],
      ['masterpiece', 'friend', 'Has bought one stamp. It took a while to choose.'],
      ['friday', 'friend', 'Wrote back to the Duchess. Said yes.'],
    ],
  },
  major: {
    name: 'The Major',
    short: 'Major',
    color: 3,
    trait: {},
    temper: 'warlord',
    lore: [
      ['', 'friend', 'Thirty years in her army. Has lost one medal and every map.'],
      ['bridge', 'foe', 'Is evicting you. Keeps getting the wrong house.'],
      ['parade', 'foe', 'Was sacked by the Duchess. By letter.'],
      ['medal', 'friend', 'Found the medal. Lost the map again.'],
      ['masterpiece', 'friend', 'Leads a parade every Tuesday. It goes round and round.'],
    ],
  },
};
// What any two of them say to each other when they meet on a map: one exchange a mission, drawn by chance, so another go may bring
// another. The names are in alphabetical order. Rare pairs are the fun of it.
const BANTER: Record<string, Exchange[]> = {
  'bees+duchess': [
    [
      ['duchess', 'Your honey is far too dear.'],
      ['bees', 'The bees set the price.'],
    ],
    [
      ['bees', 'The bees dislike your perfume.'],
      ['duchess', 'It is your honey, dear.', 'glad'],
    ],
    [
      ['duchess', 'You used to bring me honey cake.'],
      ['bees', 'You used to ask.'],
    ],
  ],
  'bees+magpie': [
    [
      ['magpie', 'Why are they staring at me?'],
      ['bees', 'They like shiny things too.', 'glad'],
    ],
    [
      ['bees', 'The bees know what you took.'],
      ['magpie', 'Which time?', 'glad'],
    ],
    [
      ['bees', 'The bees liked you in that house.'],
      ['magpie', 'They were my only visitors.'],
    ],
  ],
  'bees+major': [
    [
      ['major', 'How many troops, Beekeeper?'],
      ['bees', 'Forty thousand.'],
    ],
    [
      ['bees', 'One is on your hat.'],
      ['major', 'Then give it a rank!', 'glad'],
    ],
    [
      ['bees', 'Your boots woke the bees.'],
      ['major', 'Those were secret boots!', 'cross'],
    ],
  ],
  'bees+mason': [
    [
      ['bees', 'You look thin.'],
      ['mason', 'I am four bricks wide.'],
    ],
    [
      ['mason', 'Your fence leans.'],
      ['bees', 'So do you.', 'glad'],
    ],
    [
      ['bees', 'Mother would have liked this.'],
      ['mason', 'She would have moved it left.', 'glad'],
    ],
  ],
  'bees+post': [
    [
      ['post', 'One parcel. It is humming.'],
      ['bees', 'That is my cousin.', 'glad'],
    ],
    [
      ['bees', 'The bees read your letters.'],
      ['post', 'Only the outside, I hope.', 'cross'],
    ],
    [
      ['bees', 'Anything from my twin?'],
      ['post', 'They asked me the same.', 'glad'],
    ],
  ],
  'duchess+magpie': [
    [
      ['duchess', 'You have my earring.', 'cross'],
      ['magpie', 'You have the other one.', 'glad'],
    ],
    [
      ['magpie', 'Your silver wants polishing.'],
      ['duchess', 'You took the polish.', 'cross'],
    ],
    [
      ['magpie', 'Who dusts now?', 'glad'],
      ['duchess', 'Nobody does it like you, dear.'],
    ],
  ],
  'duchess+major': [
    [
      ['duchess', 'Not that way, Major.', 'cross'],
      ['major', 'Quite right! Which way?'],
    ],
    [
      ['major', 'About my pension…'],
      ['duchess', 'After the war, dear.', 'glad'],
    ],
    [
      ['major', 'Thirty years in your service!', 'glad'],
      ['duchess', 'Is it? You never said, dear.', 'glad'],
    ],
  ],
  'duchess+mason': [
    [
      ['mason', 'About my bill.'],
      ['duchess', 'What bill, dear?', 'glad'],
    ],
    [
      ['duchess', 'Your stairs creak.', 'cross'],
      ['mason', 'They are waiting to be paid.'],
    ],
    [
      ['duchess', 'It is a beautiful palace, you know.', 'glad'],
      ['mason', 'I know. I was there.'],
    ],
  ],
  'duchess+post': [
    [
      ['duchess', 'Any replies today?'],
      ['post', 'None, Your Grace.'],
    ],
    [
      ['post', 'You still owe me postage.'],
      ['duchess', "Put it with the Mason's bill.", 'glad'],
    ],
    [
      ['duchess', 'Did nobody open even one?'],
      ['post', 'They never got that far.'],
    ],
  ],
  'magpie+major': [
    [
      ['major', 'Have we met?'],
      ['magpie', 'Often. Nice watch.', 'glad'],
    ],
    [
      ['magpie', 'What time is it, Major?', 'glad'],
      ['major', 'I had a watch this morning!', 'cross'],
    ],
    [
      ['major', 'You used to bring my tea!', 'glad'],
      ['magpie', 'You used to have a medal.', 'glad'],
    ],
  ],
  'magpie+mason': [
    [
      ['mason', 'That is my trowel.', 'cross'],
      ['magpie', 'It looked lonely.', 'glad'],
    ],
    [
      ['magpie', 'Nice wall. Any windows?'],
      ['mason', 'Not for you.'],
    ],
    [
      ['mason', 'You left by my best window.'],
      ['magpie', 'Lovely window. Very wide.', 'glad'],
    ],
  ],
  'magpie+post': [
    [
      ['post', 'Somebody has been peeling off stamps.', 'cross'],
      ['magpie', 'How awful. The gold ones?'],
    ],
    [
      ['magpie', 'Anything valuable in that bag?', 'glad'],
      ['post', 'Words.'],
    ],
    [
      ['post', 'You used to bring the palace letters.'],
      ['magpie', 'Did I? Long time ago.'],
    ],
  ],
  'major+mason': [
    [
      ['major', 'Splendid wall!', 'glad'],
      ['mason', 'That is a door.'],
    ],
    [
      ['mason', 'You are standing in wet cement.'],
      ['major', 'So that is why we hold!', 'glad'],
    ],
    [
      ['major', 'You built my barracks!', 'glad'],
      ['mason', 'You marched out through the wall.'],
    ],
  ],
  'major+post': [
    [
      ['major', 'A letter for me? Splendid!', 'glad'],
      ['post', 'It is a bill.'],
    ],
    [
      ['post', 'This address is wrong, Major.'],
      ['major', 'I live there on Thursdays!'],
    ],
    [
      ['post', 'Same pension letter as last year.'],
      ['major', 'Any day now, then!', 'glad'],
    ],
  ],
  'mason+post': [
    [
      ['post', 'Your letter box is bricked up.'],
      ['mason', 'I know.'],
    ],
    [
      ['mason', 'From the Duchess? Is it a cheque?'],
      ['post', 'It is a calendar.'],
    ],
    [
      ['mason', 'I wrote to my twin once.'],
      ['post', 'You sent a brick. It arrived.'],
    ],
  ],
};
/** The colour a character wears, `mine` being the player's. */
const hue = (who: CharacterId, mine: number): number => (CAST[who].color === mine ? SPARE : CAST[who].color);
// What friends teach you, from the mission after the one that wins them over
const GIFTS: Record<string, Tricks> = {
  siege: { quick: true },
  tower: { mends: true },
  orchard: { pace: 1.15 },
  mail: { hauls: true },
  medal: { drill: true },
};
// There is no difficulty to choose. `push` is how many the foe starts with and sends, how fast they train more and how sharp they are.
// Each mission has its own, so that the story gets harder step by step (tools/lab/missions.js measures it), and `form`, how the player has been
// doing, moves it a little: every loss takes a step off the next try, every win puts half a step back or on top.
const STEP = 0.08;
const LOW = -3;
const HIGH = 1.5;
/** How the player has been doing, after one more mission won or lost. `now` is how it was, missing before the first. */
const form = (now: number | undefined, won: boolean): number =>
  Math.max(LOW, Math.min(HIGH, (now || 0) + (won ? 0.5 : -1)));

// ---- laying out a map ---------------------------------------------------------
const crowd = (s: State, o: PlayerId, n: number, x: number, y: number) => {
  for (let i = 0; i < n; i++) {
    const r = 14 + Math.sqrt(i) * 11;
    const a = i * 2.39996;
    Sim.addTroop(
      s,
      o,
      Math.max(12, Math.min(s.w - 12, x + cos(a) * r)),
      Math.max(12, Math.min(s.h - 12, y + sin(a) * r)),
    );
  }
};
// Wall pieces along part of a circle. Angles in degrees: 0 is east, 90 is south.
function arc(cx: number, cy: number, r: number, from: number, to: number): Segment[] {
  const n = Math.round((((to - from) / 360) * TAU * r) / 39);
  const at = (i: number): Point => {
    const a = ((from + ((to - from) * i) / n) * TAU) / 360;
    return [cx + cos(a) * r, cy + sin(a) * r];
  };
  return Array.from({ length: n }, (_, i) => {
    const [x1, y1] = at(i);
    const [x2, y2] = at(i + 1);
    return { x1, y1, x2, y2 };
  });
}
// ---- water ---------------------------------------------------------------------
// A shore through these points, rounded off
function shore(P: Outline): Outline {
  const out: Outline = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]];
    const n = Math.max(1, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / 26));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      out.push(
        [0, 1].map((j) =>
          Math.round(
            0.5 *
              (2 * b[j] +
                (c[j] - a[j]) * u +
                (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u +
                (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u),
          ),
        ) as Point, // one number for each of the two
      );
    }
  }
  return [...out, P[P.length - 1]];
}
const round = (x: number, y: number, r: number): Outline =>
  Array.from({ length: 24 }, (_, i) => [
    Math.round(x + cos((i * TAU) / 24) * r * (1 + 0.05 * cos((i * TAU) / 8))),
    Math.round(y - sin((i * TAU) / 24) * r * 0.86),
  ]); // a pond
const wall = (s: State, o: PlayerId, segs: Segment[]) => {
  for (const w of segs) Sim.addWall(s, o, w.x1, w.y1, w.x2, w.y2);
};
const grove = (x: number, y: number, r: number): Circle[] =>
  [
    [x, y, r],
    [x + r * 0.9, y + r * 0.35, r * 0.75],
    [x - r * 0.85, y + r * 0.45, r * 0.7],
    [x + r * 0.1, y - r * 0.85, r * 0.65],
  ].map((c) => c.map(Math.round) as Circle); // still three numbers
function start<Id extends MissionId>(
  id: Id,
  w: number,
  h: number,
  color: number,
  seed: number,
  push: number,
): MissionWar<Id> {
  const M = find(id)!;
  const cast = [M.foe, ...(M.pals || M.rivals || [])];
  const s = Sim.blank({
    players: 1 + cast.length,
    w,
    h,
    seed,
    colors: [color, ...cast.map((c) => hue(c, color))],
  });
  s.scripted = true;
  s.nextDrop = 1e9;
  // The notes that this mission starts with are still missing: its `build` puts them there before anyone looks.
  s.mission = { id, said: [] } as Mission;
  if (M.pals) s.teams = true;
  return enlist(s as MissionWar<Id>, M, cast, push); // just made so, by the same id
}
function enlist<War extends MissionWar>(
  s: War,
  M: MissionDefinition,
  cast: CharacterId[],
  push: number,
): War {
  cast.forEach((c, i) => {
    const p = s.players[i + 1];
    const C = CAST[c];
    Object.assign(p, C.trait, {
      mind: c,
      sharp: i && M.pals ? 1 : push,
      name: C.name,
      short: C.short,
      pace: (C.trait.pace || 1) * (i && M.pals ? 1 : push),
      team: i && M.pals ? ME : i + 1,
    });
    if (M.real) p.temper = C.temper;
  });
  if (M.real) s.mission.real = true;
  return s;
}
const base = (s: State, o: PlayerId, x: number, y: number, n: number) => {
  Sim.addStruct(s, 'base', o, x, y);
  wall(s, o, arc(x, y, RULES.gate.radius, 0, 360));
  crowd(s, o, n, x, y);
};
const posts = (s: State, o: PlayerId, spots: Point[], n = 0) => {
  for (const [x, y] of spots) {
    Sim.addStruct(s, 'barracks', o, x, y);
    crowd(s, o, n, x, y);
  }
};

// ---- what characters say and do by the script -----------------------------------
const hour = (s: State) => ((s.t / DAY) % 1) * 24;
const count = (s: State, o: PlayerId, x: number, y: number, r: number) =>
  s.troops.reduce((n, t) => n + +(t.o === o && hyp(t.x - x, t.y - y) < r), 0);
const home = (s: State, o: PlayerId = FOE) => s.structs.find((b) => b.k === 'base' && b.o === o);
const say = (s: State, text: string, o: PlayerId = FOE, big = false) => s.ev.push({ k: 'say', text, o, big });
// Somebody speaks, on the map or not, with a face to match: calm, glad or cross. Nobody gets more than eight words or so.
/** What somebody says, with their name, as it is written on the page. */
const quote = (who: CharacterId, line: string): string => `${CAST[who].name.replace('The ', '')}: “${line}”`;
const speak = (s: State, who: CharacterId, line: string, mood: Mood = 'calm') =>
  s.ev.push({ k: 'say', text: quote(who, line), who, o: s.players.findIndex((p) => p.mind === who), mood });
const once = (s: MissionWar, key: string, f: () => void) => {
  const M = s.mission;
  if (!M.said.includes(key)) {
    M.said.push(key);
    f();
  }
};
const tell = (s: MissionWar, key: string, ...a: Speech) => once(s, key, () => speak(s, ...a));
// Notes a script keeps for one player. The foe's are on the mission itself.
const own = (s: MissionWar, o: PlayerId): ScriptNotes =>
  o === FOE ? s.mission : ((s.mission.pals ||= {})[o] ||= {});
// A march that keeps hours: gather at `at`, set off at `go`. `where` says how many, where to and where to meet, or nothing today.
function raid(
  s: MissionWar,
  where: () => March | false | undefined,
  { o = FOE, at = 9, go = 12, M = own(s, o) }: RaidOptions = {},
) {
  // M: where it keeps its notes, for a second march a day
  const h = hour(s);
  if (h >= at && h < go && M.muster !== s.day) {
    M.muster = s.day;
    const w = where();
    M.band = [];
    if (!w) return;
    const h0 = home(s, o);
    if (!h0) return;
    const idle = s.troops
      .filter(
        (t) =>
          t.o === o &&
          !t.moving &&
          hyp(t.x - w.x, t.y - w.y) > 170 &&
          !(w.keep || []).some(([x, y, r]) => hyp(t.x - x, t.y - y) < r),
      )
      .sort((a, b) => hyp(a.x - h0.x, a.y - h0.y) - hyp(b.x - h0.x, b.y - h0.y) || a.id - b.id);
    M.band = idle
      .slice(0, Math.max(0, Math.min(Math.round(w.n), idle.length - (w.home || 6))))
      .map((t) => t.id); // someone always stays at home
    if (M.band.length) {
      Sim.order(s, o, M.band, ...w.meet);
      M.off = [w.x, w.y, w.x2 ?? w.x, w.y2 ?? w.y];
    }
  }
  if (h >= go && M.band?.length && M.muster === s.day) {
    const [x, y, x2, y2] = M.off!;
    const half = x2 === x && y2 === y ? M.band.length : Math.ceil(M.band.length * 0.6);
    Sim.order(s, o, M.band.slice(0, half), x, y);
    Sim.order(s, o, M.band.slice(half), x2, y2);
    M.band = [];
  }
}
// The Major never counts and never looks round: a fresh column forms up, and two hours later goes straight at its goal.
// `list` has the times in days. Returns the ids that have just set off.
function column(
  s: MissionWar,
  list: number[],
  form: (i: number) => [n: number, x: number, y: number],
): TroopId[] | null {
  const M = s.mission;
  const i = M.sent || 0;
  if (i >= list.length) return null;
  const left = list[i] - s.t / DAY;
  if (!M.band?.length && left < 2 / 24) {
    const [n, x, y] = form(i);
    const from = s.next;
    crowd(s, FOE, n, x, y);
    M.band = s.troops.filter((t) => t.id >= from && t.o === FOE).map((t) => t.id);
  }
  if (left > 0 || !M.band) return null;
  const ids = M.band;
  M.band = [];
  M.sent = i + 1;
  return ids;
}
// A quick grab: whoever is free and nearest home goes straight for a spot, leaving `keep` behind
function pounce(s: State, o: PlayerId, n: number, x: number, y: number, keep = 6) {
  const h = home(s, o);
  if (!h) return;
  const far = (t: Troop) => hyp(t.x - h.x, t.y - h.y);
  const idle = s.troops
    .filter((t) => t.o === o && !t.moving)
    .sort((a, b) => far(a) - far(b) || a.id - b.id)
    .slice(keep);
  Sim.order(
    s,
    o,
    idle.slice(0, Math.round(n)).map((t) => t.id),
    x,
    y,
  );
}
// Two people on the map get talking, once a mission, some time after the first night. The answer comes a moment later.
function chat(s: MissionWar) {
  const M = s.mission;
  if (M.reply && s.t > M.reply.at) {
    const [w, l, m] = M.reply.line;
    M.reply = null;
    speak(s, w, l, m);
  }
  if (M.chat || s.t < DAY * 1.55) return;
  M.chat = 1;
  const here = s.players
    .filter((p) => p.alive && p.mind)
    .map((p) => p.mind)
    .sort();
  const all = here.flatMap((a, i) => here.slice(i + 1).map((b) => a + '+' + b)).filter((k) => BANTER[k]);
  if (!all.length) return;
  const list = BANTER[all[Math.floor(Sim.rnd(s) * all.length)]];
  const [a, b] = list[Math.floor(Sim.rnd(s) * list.length)];
  speak(s, ...a);
  M.reply = { at: s.t + 3, line: b };
}
// The Beekeeper's troops come out by day, all at once, to whatever needs them most, and go home to bed at night.
const awake = (s: State) => hour(s) < RULES.evening; // asleep for as long as the map is dark
function swarm(s: MissionWar, o: PlayerId, spots: Point[], keep: number) {
  if (s.n % 30) return;
  const M = own(s, o);
  const hive = home(s, o);
  if (!hive) return;
  const foes = (p: Point) =>
    s.troops.some((t) => !ally(s, t.o, o) && hyp(t.x - p[0], t.y - p[1]) < 200 && !Sim.hidden(s, t, o));
  const lost = (p: Point) => s.structs.some((b) => b.x === p[0] && b.y === p[1] && !ally(s, b.o, o));
  const to = awake(s)
    ? spots
        .filter((p) => foes(p) || lost(p))
        .sort((a, b) => hyp(a[0] - hive.x, a[1] - hive.y) - hyp(b[0] - hive.x, b[1] - hive.y))[0]
    : null;
  const all = s.troops.filter((t) => t.o === o);
  const out = all.filter((t) => M.out?.includes(t.id));
  if (!to) {
    if (out.length) Sim.order(s, o, M.out!, hive.x, hive.y);
    M.out = [];
    M.to = null;
    return;
  }
  const more = all
    .filter((t) => !t.moving && !out.includes(t) && hyp(t.x - hive.x, t.y - hive.y) < 170)
    .sort((a, b) => a.id - b.id)
    .slice(keep);
  const ids = [...out, ...more].map((t) => t.id);
  if (M.to !== to.join() ? ids.length > 5 : more.length > 5) {
    Sim.order(s, o, M.to === to.join() ? more.map((t) => t.id) : ids, ...to);
    M.out = ids;
    M.to = to.join();
  }
}
// One piece of wall a second, while the ground is theirs
function raise(s: State, segs: Segment[]) {
  if (s.n % 30) return;
  const p = s.players[FOE];
  const had = p.inv.wall;
  for (const w of segs) {
    p.inv.wall = 1;
    if (Sim.placeWall(s, FOE, w)) break;
  }
  p.inv.wall = had;
}
const end = (s: MissionWar, won: boolean, why?: string) => {
  if (s.over !== null) return;
  s.mission.why = why;
  s.over = won ? ME : FOE;
  s.ev.push({ k: 'over', who: s.over });
};
const owns = (s: State, o: PlayerId, [x, y]: Spot) =>
  s.structs.some((b) => b.o === o && b.x === x && b.y === y);
// A crate at a chosen spot. `own` makes it part of somebody's hoard, already on the ground.
// (Without `own`, `undefined >= 0` is false, which is what is meant.)
function drop(s: State, k: DropKind, [x, y]: Spot, own?: PlayerId): Drop {
  const d: Drop = { id: s.next++, k, x, y, at: own! >= 0 ? s.t : s.t + RULES.supply.fall, capBy: -1, cap: 0 };
  if (own! >= 0) d.own = own;
  else s.ev.push({ k: 'drop', x, y, kind: k });
  s.drops.push(d);
  return d;
}
// A band runs off with part of the hoard, round and round these places until somebody catches them.
function carry(s: State, d: Drop, lap: Point[], n: number) {
  const all = s.troops.filter((t) => t.o === FOE);
  if (!d.band) {
    d.band = all
      .filter((t) => hyp(t.x - d.x, t.y - d.y) < 330)
      .sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y) || a.id - b.id)
      .slice(0, n)
      .map((t) => t.id);
    d.leg = lap.reduce(
      (m, p, i) => (hyp(p[0] - d.x, p[1] - d.y) < hyp(lap[m][0] - d.x, lap[m][1] - d.y) ? i : m),
      0,
    );
  }
  const band = all.filter((t) => d.band!.includes(t.id));
  if (!band.length) {
    d.band = [];
    return false;
  }
  const x = band.reduce((m, t) => m + t.x, 0) / band.length;
  const y = band.reduce((m, t) => m + t.y, 0) / band.length;
  const k = Math.min(1, 2 / (hyp(x - d.x, y - d.y) || 1));
  d.x += (x - d.x) * k;
  d.y += (y - d.y) * k;
  if (hyp(x - lap[d.leg!][0], y - lap[d.leg!][1]) < 70) {
    d.leg = (d.leg! + 1) % lap.length;
    d.set = s.t;
  } // and a short breather
  if (s.t > (d.set || 0) + 3) {
    d.set = s.t;
    Sim.order(s, FOE, d.band, ...lap[d.leg!]);
  }
  return true;
}
// Wagons: a band goes for any that nobody of theirs is walking home, to where it will be by the time they get there, but only if they would outnumber whoever is with it
function heist(
  s: State,
  o: PlayerId,
  push: number,
  { keep = 6, cap = 14 + s.day * 5, edge = 1.35 }: HeistOptions = {},
) {
  if (s.n % 45) return;
  const h = home(s, o);
  if (!h) return;
  const far = (t: Pick<Troop, 'x' | 'y'>, q: Pick<Troop, 'x' | 'y'>) => hyp(t.x - q.x, t.y - q.y);
  for (const d of s.drops) {
    if (d.k !== 'wagon' || s.t < d.at - 5) continue;
    const idle = s.troops
      .filter((t) => t.o === o && !t.moving && !s.drops.some((q) => far(t, q) < RULES.supply.r))
      .sort((a, b) => far(a, h) - far(b, h) || a.id - b.id)
      .slice(Math.round(keep));
    if (!idle.length) continue;
    let q: { x: number; y: number } = d;
    for (let i = 0; i < 3; i++) {
      q = Sim.whither(d, idle.reduce((m, t) => Math.min(m, far(t, q)), 1e9) / RULES.troop.speed);
    }
    const us = d.capBy >= 0 && s.t >= d.at && ally(s, d.capBy, o);
    const foes = s.troops.filter(
      (t) =>
        !ally(s, t.o, o) &&
        !Sim.hidden(s, t, o) &&
        (far(t, d) < 170 || (t.moving && hyp(t.tx - q.x, t.ty - q.y) < 90)),
    ).length;
    const there = s.troops.filter(
      (t) => ally(s, t.o, o) && (far(t, d) < 80 || (t.moving && hyp(t.tx - q.x, t.ty - q.y) < 110)),
    ).length;
    const need = Math.ceil(foes * edge) + (us ? 3 : 6) - there;
    if (need > 0 && idle.length >= need && need <= cap * push) {
      Sim.order(
        s,
        o,
        idle
          .sort((a, b) => far(a, q) - far(b, q) || a.id - b.id)
          .slice(0, need + 1)
          .map((t) => t.id),
        q.x,
        q.y,
      );
    }
  }
}
// The Magpie works in small bands. Each has one job: a crate, or a building nobody is watching. They only come when they
// would outnumber whoever they can see there, wait in the trees first if there are any, and scatter once outnumbered.
// Troops hidden in a forest fool them. Bands grow by the day, but it is never an army.
function flock(
  s: MissionWar,
  push: number,
  {
    o = FOE,
    from = 0,
    most = 1,
    keep = 6,
    bold = false,
    cap = 11 + s.day * 4,
    edge = 1.5,
  }: FlockOptions = {},
) {
  const nest = home(s, o);
  const M = own(s, o);
  if (!nest || s.n % Math.round(45 / push / push)) return;
  M.jobs ||= [];
  const all = new Map(s.troops.filter((t) => t.o === o).map((t) => [t.id, t]));
  const seen = s.troops.filter((t) => !ally(s, t.o, o) && !Sim.hidden(s, t, o));
  const foes = (x: number, y: number, r = 150) => seen.reduce((n, t) => n + +(hyp(t.x - x, t.y - y) < r), 0);
  const coming = (x: number, y: number) =>
    seen.reduce((n, t) => n + +(hyp(t.x - x, t.y - y) < 150 || hyp(t.tx - x, t.ty - y) < 70), 0);
  const fly = (ids: TroopId[]) => Sim.order(s, o, ids, nest.x + 50, nest.y + 50);
  M.jobs = M.jobs.filter((j) => {
    j.ids = j.ids.filter((i) => all.has(i));
    if (!j.ids.length) return false;
    const band = j.ids.map((i) => all.get(i)!);
    const x = band.reduce((n, t) => n + t.x, 0) / band.length;
    const y = band.reduce((n, t) => n + t.y, 0) / band.length;
    const done =
      j.k === 'crate'
        ? !s.drops.some((d) => d.id === j.id)
        : !s.structs.some((b) => b.id === j.id && !ally(s, b.o, o)) &&
          !foes(j.x, j.y, 400) &&
          s.t > j.at + 40;
    const scared =
      foes(x, y) > band.filter((t) => hyp(t.x - x, t.y - y) < 150).length * 1.25 + 1 ||
      foes(j.x, j.y) > band.length * 1.25 + 1;
    if (done || scared) {
      fly(j.ids);
      if (scared) {
        if (s.players[o].mind === 'magpie') tell(s, 'fled', 'magpie', 'I was just leaving.');
      }
      return false;
    }
    if (j.via && hyp(x - j.via[0], y - j.via[1]) < 60) {
      j.via = null;
      Sim.order(s, o, j.ids, j.x, j.y);
    }
    return true;
  });
  const busy = new Set(M.jobs.flatMap((j) => j.ids));
  const far = (t: Pick<Troop, 'x' | 'y'>, b: Pick<Troop, 'x' | 'y'>) => hyp(t.x - b.x, t.y - b.y);
  const idle = [...all.values()]
    .filter((t) => !t.moving && !busy.has(t.id) && !s.drops.some((d) => d.own === o && far(t, d) < 100))
    .sort((a, b) => far(a, nest) - far(b, nest) || a.id - b.id)
    .slice(Math.round(keep * push));
  const send = (k: ScriptJob['k'], id: ScriptJob['id'], x: number, y: number, n: number, via?: Point) => {
    if (idle.length < n || n > Math.round(cap * push)) return false;
    idle.sort((a, b) => far(a, { x, y }) - far(b, { x, y }) || a.id - b.id);
    const ids = idle.splice(0, n).map((t) => t.id);
    M.jobs!.push({ k, id, x, y, ids, via, at: s.t });
    Sim.order(s, o, ids, ...(via || [x, y]));
    return true;
  };
  // On easy they only set out for a crate once it has landed
  for (const d of s.drops) {
    if (
      !(d.own! >= 0) && // in nobody's hoard, and undefined is not either
      (push >= 1 || s.t >= d.at) &&
      !M.jobs.some((j) => j.id === d.id) &&
      !s.troops.some((t) => t.o !== o && ally(s, t.o, o) && hyp(t.tx - d.x, t.ty - d.y) < 60)
    ) {
      send('crate', d.id, d.x, d.y, Math.max(5, Math.ceil(coming(d.x, d.y) * 1.4) + 1));
    }
  }
  if (s.t < from * DAY) return;
  const den = s.structs.filter((b) => b.k === 'base' && b.o >= 0 && !ally(s, b.o, o));
  const easy = s.structs
    .filter(
      (b) =>
        b.o >= 0 &&
        !ally(s, b.o, o) &&
        (b.k === 'base' ? bold : !den.some((q) => hyp(q.x - b.x, q.y - b.y) < 230)) &&
        !M.jobs!.some((j) => j.id === b.id),
    )
    .map((b) => ({ b, n: coming(b.x, b.y) }))
    .sort((a, b) => a.n - b.n || far(a.b, nest) - far(b.b, nest));
  for (const { b, n } of easy) {
    if (M.jobs.filter((j) => j.k === 'post').length < most) {
      const wood = s.woods
        .filter((w) => w[2] > 40 && hyp(w[0] - b.x, w[1] - b.y) < 260)
        .sort((u, v) => hyp(u[0] - b.x, u[1] - b.y) - hyp(v[0] - b.x, v[1] - b.y))[0];
      send('post', b.id, b.x, b.y, Math.max(6, Math.ceil(n * edge) + 2), wood && [wood[0], wood[1]]);
    }
  }
}
// What a mission calls by a name of its own also looks like it: these are pieces in render.ts, worn by whatever stands on these spots.
// `named` writes the name on the roof for the first day, until the place is yours; `looks` is for a mission's `look`.
const looks =
  (...list: [costume: Costume, spots: Spot[]][]) =>
  (s: State, b: Wearer) =>
    b.k && list.find(([, spots]) => spots.some(([x, y]) => b.x === x && b.y === y))?.[0];
const named = (s: State, spots: Spot[], tag: string, roof = 32, mine = (p: Spot) => ours(s, p)): Mark[] =>
  s.t < DAY ? spots.filter((p) => !mine(p)).map(([x, y]) => ({ at: [x, y], tag, roof })) : [];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const left = (d: number) => (d < 1 ? 'less than a day' : plural(Math.ceil(d), 'day'));

const ours = (s: State, [x, y]: Spot) => s.structs.some((b) => b.x === x && b.y === y && ally(s, b.o, ME));

// ---- the missions ---------------------------------------------------------------
// star: whose face stands for it on the line, if not the foe's. from: who asks. how: the one or two rules it turns on. tip: how to play it better, shown after a loss. won: who speaks at the end, and in what mood. Keep all of it short: people come to play.
// piece: the place or thing it is about, as a picture beside the task and the goal. look: which piece a building or crate wears, if not its own. site: a tower going up.
const PAL = 2; // the first friend's number
const HILL: Point = [800, 550];
const HOLD = 4;
const TOWER = 3;
const top = arc(...HILL, 128, 115, 245);
const NEAR: Point = [700, 525];
const FAR: Point = [1015, 525];
const DAWN = 6;
const KEEP: Point = [1480, 540];
const JOINT = 4;
const GUARD = 3;
const MENDED = 6;
const HER = PAL + 1;
const CROSS = 22;
const AMBUSH: Point[] = [
  [1040, 230],
  [1230, 960],
]; // the Duchess in `bridge`, how many seconds she takes to turn on you, and where her army waits
const RACE = 7;
const FAIR: Point[] = [
  [620, 420],
  [890, 640],
  [560, 690],
  [960, 400],
  [760, 300],
  [745, 760],
  [1080, 590],
  [420, 470],
];
// The valley where you live, in 'posts' and again in 'siege'
const HOUSE: Point = [850, 600];
const NEST: Point = [1500, 1040];
const DOORS: Point[] = [
  [490, 330],
  [1240, 390],
  [830, 1010],
];
const YARD: Point = [965, 940];
const STAND: Point = [955, 635];
const LOOT = 16;
const SHUT = 5;
const SACK = 1.7;
const FRIDAY = 4;
const CHARGES = [16, 32, 40, 56, 64, 80, 88].map((h) => h / 24);
function valley(s: State) {
  s.river = [
    [-120, 770],
    [160, 800],
    [420, 835],
    [650, 840],
    [840, 825],
    [1050, 845],
    [1300, 880],
    [1520, 860],
    [1820, 890],
  ];
  s.bridges = [
    [840, 825, 0, 1],
    [330, 823, 0, 1],
  ];
  s.hills = [
    [1090, 620, 80],
    [610, 560, 80],
  ];
  s.woods = [
    ...grove(330, 440, 55),
    ...grove(1390, 300, 55),
    ...grove(1010, 1080, 52),
    ...grove(620, 1070, 45),
  ];
}
// The river in flood, in 'stones' and again in 'bridge'
function flood(s: State) {
  s.wade = 0.1;
  s.river = [
    [835, -80],
    [850, 60],
    [862, 200],
    [872, 360],
    [860, 525],
    [846, 690],
    [862, 860],
    [880, 1000],
    [890, 1140],
  ];
  s.bridges = [
    [860, 525, 1, 0],
    [854, 105, 1, 0],
  ];
  s.hills = [
    [1090, 790, 95],
    [420, 520, 80],
  ];
  s.woods = [...grove(1040, 230, 58), ...grove(620, 760, 50)];
}
// The hill the Mason wants, in 'hill' and again in 'tower'
const ridge = (s: State) => {
  s.hills = [
    [...HILL, 168],
    [905, 625, 105],
  ];
  s.woods = [...grove(600, 270, 50), ...grove(990, 860, 50)];
};
// The twins' orchard, in 'honey' and again in 'orchard': the Mason's house to the west, the Beekeeper's to the east, and the wall between them
const LODGE: Point = [240, 930];
const APIARY: Point = [1180, 440];
const HIVE: Point[] = [
  [930, 230],
  [930, 650],
  [1240, 790],
  [1510, 600],
  [1450, 230],
];
const HIVES = 4;
const BREAKFAST = 5;
const CAMPS: [x: number, y: number, facing: number][] = [
  [560, 620, 135],
  [1120, 830, 150],
  [1500, 330, 120],
];
const oldWall = (): Segment[] =>
  [
    [80, 330],
    [400, 720],
  ].flatMap(([a, b]) =>
    Array.from({ length: Math.round((b - a) / 40) }, (_, i) => ({
      x1: 730,
      y1: a + i * 40,
      x2: 730,
      y2: a + 40 + i * 40,
    })),
  );
function grove2(s: State) {
  s.hills = [
    [1230, 610, 80],
    [420, 640, 85],
  ];
  s.woods = [
    ...grove(820, 860, 50),
    ...grove(1060, 210, 42),
    ...grove(1390, 420, 45),
    ...grove(1420, 930, 50),
    ...grove(560, 440, 42),
  ];
}
const CACHE: Point[] = [
  [1250, 330],
  [1180, 830],
  [1330, 560],
  [1480, 1040],
  [1690, 250],
  [1790, 860],
];
const FLIT = 7;
const LAP: Point[] = [
  [1250, 170],
  [1000, 420],
  [1010, 740],
  [1060, 1200],
  [1590, 1200],
  [1820, 700],
  [1560, 130],
];
// How much of a column takes the north bridge. Less of it after every loss: whoever loses the parade loses it there, however small the columns are.
const north = (push: number) => Math.max(0.1, Math.min(0.4, 0.4 - (1.3 - push) * 0.6));
const PASS = 40;
const EXIT: Point = [20, 540];
const COLUMNS = [18, 32, 46, 60, 74, 88].map((h) => h / 24);
const TROLLEY: Point = [420, 760];
const TEA: Point[] = [
  [620, 590],
  [860, 690],
  [1080, 520],
  [1330, 350],
];
const COLD = 4;
const QUARRY: Point[] = [
  [450, 480],
  [1120, 800],
  [1210, 290],
];
const STONE = 8;
const MARKET = 5; // quarry-days for a bridge
const PARCELS = 4;
const DROPS: Point[] = [
  [610, 570],
  [1010, 560],
  [520, 250],
  [1010, 900],
  [660, 900],
  [1000, 230],
];
const REIGN = 2; // days with the paper crown
const COACHES = [12, 23, 34, 45, 56, 67, 78, 89, 100, 111].map((h) => h / 24);
const DEPOTS: Point[] = [
  [80, 330],
  [700, 80],
  [1240, 1210],
];
const ROBBED = 5;
const SAFE = 4;
const MANOR: Point[] = [
  [540, 830],
  [500, 560],
  [860, 900],
  [800, 590],
  [640, 250],
  [1210, 700],
  [1040, 330],
  [1260, 1010],
  [1580, 760],
];
const MANORS = 6;
const SUNDAY = 6;
const LOCKS: Point[] = [
  [1180, 575],
  [1180, 245],
  [1180, 905],
];
const RUST = 7;
const SPIRE = 3;
const RAZE = 2.5;
const STORM = [16, 32, 40, 56, 64, 80, 88, 104, 112, 128, 136, 152, 160].map((h) => h / 24);
const SQUAD = 20;
const ROAD: Point[] = [
  [1500, 330],
  [1230, 420],
  [950, 300],
  [700, 520],
  [480, 760],
  [240, 850],
];
const HUNT = [58, 68, 80, 94, 108, 122, 136, 150, 164, 178].map((h) => h / 24);
// The end of `bridge`. The war is won, and for these few seconds you can only watch what you won it for.
function crossing(s: MissionWar<'bridge'>) {
  const M = s.mission;
  const t = s.t - M.turned!;
  tell(s, 'done', 'duchess', 'Both ends! Oh, well done, dear!', 'glad');
  if (t > 4) tell(s, 'late', 'mason', 'Too late, then. Look behind me.');
  if (t > 6.5) {
    once(s, 'army', () => {
      // the boots the bees heard, out of the trees on the far side
      s.players[HER].team = s.players[PAL].team = HER;
      M.tune = 'duchess';
      s.ev.push({ k: 'betray', o: HER, x: (NEAR[0] + FAR[0]) / 2 + 60, y: 420 });
      say(s, 'Her army is crossing your bridge', HER, true);
      AMBUSH.forEach((p, i) => {
        const from = s.next;
        crowd(s, HER, 40, ...p);
        Sim.order(
          s,
          HER,
          s.troops.filter((q) => q.id >= from).map((q) => q.id),
          ...(i ? FAR : NEAR),
        );
      });
    });
  }
  if (t > 10) {
    once(s, 'back', () => {
      // and the twelve she lent you go back to her, where they stand
      const all = s.troops
        .filter((q) => q.o === ME)
        .sort((a, b) => hyp(a.x - FAR[0], a.y - FAR[1]) - hyp(b.x - FAR[0], b.y - FAR[1]) || a.id - b.id);
      for (const q of all.slice(0, Math.min(12, all.length >> 1))) {
        Object.assign(q, { o: HER, moving: false, wp: null, tx: q.x, ty: q.y, run: 0 });
        s.ev.push({ k: 'turn', x: q.x, y: q.y, o: HER });
      }
      speak(s, 'duchess', 'I will have my guard back now, dear.', 'glad');
    });
  }
  if (t > 14) {
    once(s, 'orders', () => {
      speak(s, 'major', 'Orders, I am afraid. Which house is yours?');
      Sim.order(
        s,
        PAL,
        s.troops.filter((q) => q.o === PAL).map((q) => q.id),
        470,
        900,
      );
    });
  } // not that one
  if (t > 18) tell(s, 'house', 'duchess', 'And my house, dear.', 'glad');
  if (t > CROSS) end(s, true);
}
const MISSIONS: AnyMission[] = [
  {
    id: 'crates',
    push: 0.6,
    from: 'duchess',
    foe: 'magpie',
    name: 'Finders keepers',
    task: `Open ${RACE} crates before the Magpie`,
    quote:
      'Welcome, my dear! The house is yours, for as long as you like. Would you fetch me those crates, before that bird does?',
    how: 'Stand in the ring until the dial fills. Set off while the crate is still in the air.',
    tip: 'Only the crate matters. Send everyone near it at once, and be there when it lands.',
    build(color, seed, push) {
      const s = start('crates', 1500, 1050, color, seed, push);
      s.hills = [[750, 525, 105]];
      s.woods = [...grove(500, 215, 50), ...grove(1010, 850, 50), ...grove(330, 900, 42)];
      base(s, ME, 210, 600, 16);
      base(s, FOE, 1290, 450, 16 * push);
      for (const [x, y] of [
        [330, 250],
        [560, 900],
        [1170, 800],
        [940, 170],
      ]) {
        Sim.addStruct(s, 'barracks', -1, x, y);
      }
      Object.assign(s.mission, { n: 0, at: 6 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const got = s.players.map((p) => p.opened || 0);
      if (s.t >= M.at && s.drops.length < 2) {
        // the first few always fall in the same places, two at a time later on
        const free = FAIR.filter(
          ([x, y]) =>
            !s.drops.some((d) => hyp(d.x - x, d.y - y) < 330) && (x !== M.last?.[0] || y !== M.last?.[1]),
        );
        const spot = M.n < 3 ? FAIR[M.n] : free[Math.floor(Sim.rnd(s) * free.length)];
        drop(s, (['reinforce', 'rush', 'strike', 'reinforce', 'turncoat', 'rush'] as const)[M.n % 6], spot);
        M.last = spot;
        M.n++;
        M.at = s.t + (M.n > 3 && M.n % 2 ? 3 : 19);
      }
      if (s.t > 3) tell(s, 'cake', 'duchess', 'There is a cake on your doorstep, dear.', 'glad');
      if (s.t > 40) tell(s, 'stair', 'magpie', 'Nice house. Does the stair still squeak?');
      if (got[FOE]) tell(s, 'first', 'magpie', 'Finders keepers.', 'glad');
      if (got[ME] >= 2) tell(s, 'two', 'duchess', 'Oh, beautifully done, dear!', 'glad');
      if (got[ME] >= 3) tell(s, 'three', 'magpie', 'You are meant to let me have some.', 'cross');
      if (got[ME] >= 5) tell(s, 'five', 'duchess', 'I do love watching you all share.', 'glad');
      if (got[FOE] === RACE - 1) once(s, 'close', () => say(s, 'The Magpie needs one more crate', FOE, true));
      flock(s, push, { from: 2 });
      if (got[ME] >= RACE) end(s, true);
      else if (got[FOE] >= RACE) end(s, false, 'The Magpie skips off with the last crate.');
    },
    goal: (s) => {
      const [a, b] = s.players.map((p) => p.opened || 0);
      return {
        text: `Open ${RACE} crates: ${a} of ${RACE}`,
        k: a / RACE,
        foe: b / RACE,
        foeText: `Magpie: ${b} of ${RACE}`,
      };
    },
    marks: () => [],
    won: ['magpie', "I didn't want it anyway. Ever wonder who drops them?", 'cross'],
  },

  {
    id: 'posts',
    push: 0.7,
    from: 'duchess',
    foe: 'magpie',
    name: 'Three doors',
    task: 'Guard three posts until Saturday',
    piece: 'post',
    look: looks(['post', DOORS]),
    quote:
      'You have been so good to me, dear. Would you mind my three posts? I trust nobody else with the spoons.',
    how: 'The Magpie strips any post she holds, and you lose once her sack is full. She cannot see troops hidden in woods.',
    tip: 'Keep a guard at every door, and send help as soon as the Magpie sets out.',
    build(color, seed, push) {
      const s = start('posts', 1700, 1200, color, seed, push);
      valley(s);
      base(s, ME, ...HOUSE, 10);
      base(s, FOE, ...NEST, 16 * push);
      posts(s, ME, DOORS, 5);
      posts(
        s,
        FOE,
        [
          [170, 200],
          [1540, 560],
          [200, 1050],
        ],
        7 * push,
      );
      Object.assign(s.mission, { sack: 0 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const lost = DOORS.filter((p) => owns(s, FOE, p)).length;
      M.sack += (lost * dt) / DAY;
      if (s.t > 4) tell(s, 'soup', 'duchess', 'I sent soup, dear. You looked tired.', 'glad');
      if (lost) tell(s, 'lost', 'magpie', "You weren't using it.", 'glad');
      if (M.sack > SACK * 0.6) {
        once(s, 'sack', () => say(s, "The Magpie's sack is more than half full", FOE, true));
      }
      if (s.day === 2) tell(s, 'maid', 'magpie', 'I dusted those spoons for six years.');
      if (s.day === SHUT - 1) once(s, 'last', () => say(s, 'Friday. One more night', ME, true));
      flock(s, push, { from: 0.25, most: 1 + s.day, cap: 34 + s.day * 8, edge: 1.3 });
      if (M.sack >= SACK) end(s, false, 'The sack is full. The Magpie even took the doors.');
      else if (s.day >= SHUT) end(s, true);
    },
    goal: (s) => {
      const n = DOORS.filter((p) => owns(s, ME, p)).length;
      const d = SHUT - s.t / DAY;
      return {
        text: `Guard the posts: ${n} of 3, ${left(d)} to go`,
        k: 1 - d / SHUT,
        foe: s.mission.sack / SACK,
        foeText: "Magpie's sack",
      };
    },
    marks: (s) => [
      ...DOORS.filter((p) => s.t < 8 || !owns(s, ME, p)).map((p) => ({ at: p, r: 46 })),
      ...named(s, DOORS, 'Post', 34, () => s.t > 14),
    ],
    won: ['magpie', 'She was this sweet to me, once. Same house, too.'],
  },

  {
    id: 'tea',
    push: 1,
    star: 'duchess',
    from: 'duchess',
    foe: 'magpie',
    pals: ['duchess'],
    name: 'Tea at four',
    task: 'Bring the tea trolley to the Duchess by Friday',
    piece: 'trolley',
    look: (s, b) => b.id === s.mission.cart && 'trolley',
    quote: 'I am giving a party, dear, and I want you there most of all. Would you bring the trolley?',
    how: 'Troops beside the trolley walk it along. Never leave it alone with the Magpie.',
    tip: 'Walk with a crowd, not four. A few troops ahead see trouble coming.',
    build(color, seed, push) {
      const s = start('tea', 1700, 1100, color, seed, push);
      s.hills = [
        [860, 470, 85],
        [1130, 760, 85],
      ];
      s.woods = [
        ...grove(700, 820, 52),
        ...grove(980, 330, 48),
        ...grove(1290, 610, 52),
        ...grove(420, 380, 50),
      ];
      base(s, ME, 220, 860, 22);
      base(s, FOE, 1430, 940, 22 * push);
      base(s, PAL, 1460, 230, 14);
      posts(s, -1, [
        [560, 960],
        [300, 560],
        [640, 180],
      ]);
      posts(s, FOE, [[1010, 960]], 6 * push);
      const d = drop(s, 'reinforce', TROLLEY, ME);
      Object.assign(s.mission, { cart: d.id, leg: 0, went: 0, next: DAY * 0.9 });
      crowd(s, ME, 3, ...TROLLEY);
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const d = s.drops.find((d) => d.id === M.cart);
      const lid = s.day >= COLD;
      tell(s, 'hello', 'duchess', 'Did your invitation not come? How odd, dear.');
      if (!d) return end(s, false, 'The Magpie has the trolley, the teapot and most of the scones.');
      if (d.capBy >= 0 && ally(s, d.capBy, ME)) {
        d.capBy = -1;
        d.cap = 0;
      }
      if (d.capBy === FOE) tell(s, 'hands', 'magpie', 'Ooh, scones.', 'glad');
      const by = s.troops.filter((t) => hyp(t.x - d.x, t.y - d.y) < RULES.supply.r);
      const crew = by.filter((t) => t.o === ME && !t.moving);
      if (crew.length > 3 && by.every((t) => ally(s, t.o, ME))) {
        // off it goes, and whoever stands by it goes along
        const [x, y] = TEA[M.leg];
        const k = hyp(x - d.x, y - d.y);
        const v = Math.min(k, 11 * dt);
        const dx = ((x - d.x) / (k || 1)) * v;
        const dy = ((y - d.y) / (k || 1)) * v;
        d.x += dx;
        d.y += dy;
        M.went += v;
        for (const t of crew) {
          t.tx += dx;
          t.ty += dy;
        }
        if (k < 4) M.leg++;
      }
      if (M.leg > 0) tell(s, 'place', 'duchess', 'I am laying your place, next to mine.', 'glad');
      if (M.leg > 1) tell(s, 'half', 'magpie', 'One lump or two? I took both.', 'glad');
      if (M.leg > 2) tell(s, 'near', 'duchess', 'I can hear the cups!', 'glad');
      if (s.day === COLD - 1) once(s, 'last', () => say(s, 'Thursday. The tea is getting cold', ME, true));
      if (s.t >= M.next) {
        M.next = s.t + DAY * 0.42;
        pounce(s, FOE, (5 + s.day * 3) * push, d.x, d.y);
      }
      flock(s, push, { from: 1 });
      if (M.leg >= TEA.length) end(s, true);
      else if (lid) end(s, false, 'Friday. The tea is cold, and so is the Duchess.');
    },
    goal: (s) => {
      const M = s.mission;
      const d = COLD - s.t / DAY;
      const all = TEA.reduce((n, p, i) => {
        const q = TEA[i - 1] || TROLLEY;
        return n + hyp(p[0] - q[0], p[1] - q[1]);
      }, 0);
      return {
        text: 'Walk the trolley to the Duchess',
        k: M.went / all,
        foe: 1 - d / COLD,
        foeText: `Tea is cold in ${left(d)}`,
      };
    },
    marks: (s) => {
      const d = s.drops.find((d) => d.id === s.mission.cart);
      const p = TEA[s.mission.leg];
      return [
        ...(d
          ? ([
              { at: [d.x, d.y], r: 66 },
              ...named(s, [[d.x, d.y]], 'Tea trolley', 40, () => s.t > 14),
            ] satisfies Mark[])
          : []),
        ...(p ? [{ at: p, r: 30 }] : []),
      ];
    },
    won: ['duchess', 'You came! Nobody ever does. That is your chair now, dear, always.', 'glad'],
  },

  {
    id: 'hill',
    push: 1.2,
    from: 'duchess',
    foe: 'mason',
    name: 'The high ground',
    task: `Hold the hilltop for ${HOLD} days`,
    piece: 'tower',
    look: (s, b) => b.o === FOE && b.x === HILL[0] && b.y === HILL[1] && 'tower',
    site: (s) => ({ at: HILL, o: FOE, k: 0.25 + (0.75 * s.mission.built) / TOWER }),
    quote:
      'The Mason built my palace, dear, and now a tower to peer over my wall. I should hate us to be watched at tea.',
    how: `Their wall only faces you, so walk round it. If they get ${TOWER} clear days up there, the tower stands.`,
    tip: 'Gather to one side of the wall first. Then climb together, not in dribs and drabs.',
    build(color, seed, push) {
      const s = start('hill', 1600, 1100, color, seed, push);
      ridge(s);
      base(s, ME, 240, 640, 14);
      base(s, FOE, 1370, 440, 16 * push);
      crowd(s, FOE, 9 * push, ...HILL);
      wall(s, FOE, top.slice(0, -2));
      for (const [o, x, y] of [
        [-1, 440, 280],
        [-1, 520, 890],
        [FOE, 1130, 230],
        [FOE, 1160, 800],
      ]) {
        Sim.addStruct(s, 'barracks', o, x, y);
      }
      Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILL[0], y: HILL[1], r: 92 } });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const z = M.zone;
      const mine = count(s, ME, z.x, z.y, z.r);
      const theirs = count(s, FOE, z.x, z.y, z.r);
      const was = M.held;
      z.who = mine && !theirs ? ME : theirs && !mine ? FOE : -1;
      z.mixed = mine > 0 && theirs > 0;
      if (z.who === ME) M.held += dt / DAY;
      else if (z.who === FOE) {
        M.built += dt / DAY;
        raise(s, top);
      }
      z.k = z.who === FOE ? M.built / TOWER : M.held / HOLD;
      if (z.who === ME) {
        once(s, 'taken', () => {
          say(s, 'The top is yours. Now keep it', ME);
          speak(s, 'mason', 'I will be back at noon. Sharp.');
        });
      }
      if (M.held > 0.7) tell(s, 'safe', 'duchess', 'I feel safe with you up there, dear.', 'glad');
      if (M.held > 1.3) tell(s, 'bill', 'mason', 'Ask her about my bill.', 'cross');
      if (M.held >= HOLD / 2 && was < HOLD / 2) speak(s, 'mason', 'Two sides to every hill.', 'cross');
      if (M.built > TOWER * 0.6) {
        once(s, 'tower', () => {
          speak(s, 'duchess', 'I can see it from the bath, dear.', 'cross');
          say(s, 'The tower is more than half built', FOE, true);
        });
      }
      if (s.day === 3 && hour(s) > 4) once(s, 'crate', () => drop(s, 'reinforce', [640, 830]));
      // Later marches split, and the second half comes up the other side
      raid(s, () => ({
        n: (8 + s.day * 8) * push,
        x: z.x,
        y: z.y,
        x2: s.day > 2 ? 520 : z.x,
        y2: s.day > 2 ? 890 : z.y,
        meet: [1150, 540],
      }));
      if (M.held >= HOLD) end(s, true);
      else if (M.built >= TOWER) {
        Sim.addStruct(s, 'castle', FOE, ...HILL);
        end(s, false, 'The tower is finished. The Mason can see everything you do.');
      }
    },
    goal: (s) => ({
      text: `Hold the hilltop: ${Math.min(HOLD, s.mission.held).toFixed(1)} of ${HOLD} days`,
      k: s.mission.held / HOLD,
      foe: s.mission.built / TOWER,
      foeText: "Mason's tower",
    }),
    marks: (s) => (s.mission.said.includes('taken') ? [] : [{ at: HILL, r: 92 }]),
    won: ['mason', 'It was to keep watch. Not on you.', 'cross'],
  },

  {
    id: 'stones',
    push: 1.4,
    star: 'mason',
    from: 'mason',
    foe: 'magpie',
    pals: ['mason'],
    name: 'A hand with the stones',
    task: 'Hold the quarries until the bridge is built',
    piece: 'quarry',
    look: looks(['quarry', QUARRY]),
    quote:
      'The Duchess will pay me at last, for one more bridge. For picnics, she says. The Magpie wants my stones. Give me a hand?',
    how: 'Each quarry you hold sends stone, so take all three. Be done by Saturday.',
    tip: 'Three quarries, three guards. Move whoever stands idle at home.',
    build(color, seed, push) {
      const s = start('stones', 1700, 1050, color, seed, push);
      flood(s);
      s.bridges = s.bridges.slice(1);
      base(s, ME, 210, 720, 20);
      base(s, FOE, 500, 150, 18 * push);
      base(s, PAL, 1490, 540, 16);
      posts(s, -1, QUARRY);
      posts(s, -1, [[470, 900]]);
      s.mission.stone = 0;
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const n = QUARRY.filter((p) => ours(s, p)).length;
      M.stone += (n * dt) / DAY;
      tell(s, 'hello', 'mason', "Nine o'clock. We begin.");
      if (n === 3) tell(s, 'three', 'mason', 'Three quarries. You are quick.', 'glad');
      if (QUARRY.some((p) => owns(s, FOE, p))) {
        tell(s, 'lost', 'magpie', 'It is only a rock. Or forty.', 'glad');
      }
      if (M.stone > STONE / 4) tell(s, 'quarter', 'mason', 'Measure twice. Get wet once.');
      if (M.stone > STONE / 2) tell(s, 'half', 'mason', 'Half a bridge is a pier.', 'glad');
      if (M.stone > STONE * 0.75) tell(s, 'twin', 'mason', 'My twin keeps bees. I keep walls.');
      if (s.t > DAY) tell(s, 'chair', 'magpie', 'Got the chair yet? I had that chair.');
      if (s.day === MARKET - 1) {
        once(s, 'last', () => say(s, 'Friday. The Duchess wants her bridge at dawn', FOE, true));
      }
      flock(s, push, { from: 0.5, most: 1 + (s.day >> 1), cap: 13 + s.day * 5, edge: 1.3 });
      if (M.stone >= STONE) {
        s.bridges = [[860, 525, 1, 0], ...s.bridges];
        end(s, true);
      } else if (s.day >= MARKET) end(s, false, 'Saturday, and it is still a pier.');
    },
    goal: (s) => {
      const n = QUARRY.filter((p) => ours(s, p)).length;
      const d = MARKET - s.t / DAY;
      return {
        text: `Hold the quarries: ${n} of 3`,
        k: s.mission.stone / STONE,
        foe: 1 - d / MARKET,
        foeText: `Bridge is due in ${left(d)}`,
      };
    },
    marks: (s) => [
      ...QUARRY.filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 46 })),
      ...named(s, QUARRY, 'Quarry'),
    ],
    won: ['mason', 'That will stand a hundred years. Good hands, you have.', 'glad'],
  },

  {
    id: 'honey',
    push: 1.2,
    from: 'duchess',
    foe: 'bees',
    name: 'Bedtime for bees',
    task: `Hold ${HIVES} of the 5 hives at once`,
    piece: 'hive',
    look: looks(['hive', HIVE]),
    quote:
      "The Mason's twin will sell me no more honey, dear, and tells such stories about me! Would you fetch it? All of it?",
    how: 'By day the whole swarm flies out at you. By night it sleeps. Be done before Saturday.',
    tip: 'Gather beside a hive at dusk, strike in the dark, and leave a few behind.',
    build(color, seed, push) {
      const s = start('honey', 1700, 1200, color, seed, push);
      grove2(s);
      wall(s, FOE, oldWall());
      base(s, ME, ...LODGE, 24);
      base(s, FOE, ...APIARY, 36 * push);
      posts(s, FOE, HIVE, 6 * push);
      posts(s, -1, [
        [380, 330],
        [640, 1090],
      ]);
      return s; // the first is the Mason's house, with nobody in
    },
    step(s, dt, push) {
      const M = s.mission;
      const n = HIVE.filter((p) => ours(s, p)).length;
      const up = awake(s);
      tell(s, 'hello', 'bees', 'The bees heard you coming.');
      if (!up && s.t > DAY * 0.5 && M.night !== s.day) {
        M.night = s.day;
        if (hour(s) > 12) {
          M.said.includes('shh')
            ? say(s, 'Dusk. The swarm goes to sleep')
            : tell(s, 'shh', 'bees', 'Shh. Bedtime.');
        }
      }
      if (n) tell(s, 'one', 'bees', 'That one was called Gerald.', 'cross');
      if (n === HIVES - 1) tell(s, 'most', 'duchess', 'I am cutting your toast, dear!', 'glad');
      if (s.t > DAY * 0.4) tell(s, 'jars', 'bees', 'Forty jars a week. For one lady?');
      if (s.t > DAY * 1.2) tell(s, 'boots', 'bees', 'The bees hear boots behind the palace.');
      if (count(s, ME, 730, 420, 90) > 3) tell(s, 'wall', 'bees', "My twin built that wall. We don't talk.");
      if (s.day === BREAKFAST - 1) {
        once(s, 'last', () => say(s, 'Friday. The honey is sold at dawn', FOE, true));
      }
      swarm(s, FOE, HIVE, Math.round(6 * push));
      if (n >= HIVES) end(s, true);
      else if (s.day >= BREAKFAST) end(s, false, 'Saturday. The honey is sold, and the bees look smug.');
    },
    goal: (s) => {
      const n = HIVE.filter((p) => ours(s, p)).length;
      const d = BREAKFAST - s.t / DAY;
      return {
        text: `Hold the hives: ${n} of ${HIVES}`,
        k: n / HIVES,
        foe: 1 - d / BREAKFAST,
        foeText: `Swarm ${awake(s) ? 'awake' : 'asleep'}, ${left(d)} to go`,
      };
    },
    marks: (s) => [...(s.t < 8 ? HIVE.map((p) => ({ at: p, r: 46 })) : []), ...named(s, HIVE, 'Hive', 35)],
    won: ['bees', 'Take it, then. But who is that bridge for? I would ask my twin, if we spoke.'],
  },

  {
    id: 'parcels',
    push: 1,
    star: 'post',
    from: 'post',
    foe: 'magpie',
    tune: 'post',
    name: 'Sign here',
    task: `Get ${PARCELS} wagons home before the Magpie does`,
    piece: 'wagon',
    quote: 'You know the Duchess? I send her letters back. No stamps. Now parcels are falling. Sign?',
    how: 'Too heavy to open. Stand by a wagon and your troops walk it home. Chase off a crew, and it is yours.',
    tip: 'Let the Magpie do the work: wait by the dots, and rob them near your side.',
    build(color, seed, push) {
      const s = start('parcels', 1600, 1150, color, seed, push);
      s.river = [
        [800, -90],
        [790, 80],
        [812, 250],
        [790, 420],
        [806, 600],
        [826, 780],
        [800, 950],
        [806, 1240],
      ];
      s.bridges = [
        [809, 330, 1, 0],
        [818, 800, 1, 0],
      ];
      s.hills = [
        [430, 420, 85],
        [1180, 740, 85],
      ];
      s.woods = [
        ...grove(600, 740, 45),
        ...grove(1010, 390, 45),
        ...grove(300, 1010, 45),
        ...grove(1320, 160, 45),
      ];
      base(s, ME, 220, 720, 18);
      base(s, FOE, 1390, 430, 18 * push);
      posts(s, -1, [
        [250, 240],
        [560, 1030],
        [1060, 1050],
        [1090, 120],
      ]);
      posts(s, FOE, [[1420, 900]], 4 * push);
      Object.assign(s.mission, { n: 0, at: 5 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const got = s.players.map((p) => p.opened || 0);
      const wagons = s.drops.length;
      if (s.t >= M.at && wagons < 2) {
        const free = DROPS.filter(
          (p) =>
            !s.drops.some((d) => hyp(d.x - p[0], d.y - p[1]) < 330) &&
            (p[0] !== M.last?.[0] || p[1] !== M.last?.[1]),
        );
        const spot = M.n < 2 ? DROPS[M.n] : free[Math.floor(Sim.rnd(s) * free.length)];
        drop(s, 'wagon', spot);
        M.last = spot;
        M.n++;
        M.at = s.t + (M.n % 2 ? 14 : 24);
      }
      for (const d of s.drops) if (d.capBy < 0 && s.t > d.at) d.left = s.t; // nobody loses the Postmaster's parcels
      if (s.t > 3) tell(s, 'hello', 'post', 'Fragile. That means do not.');
      if (s.drops.some((d) => d.had === FOE)) tell(s, 'horse', 'magpie', 'I am only minding it.', 'glad');
      if (s.drops.some((d) => d.capBy === ME && d.cap >= 1)) {
        tell(s, 'sign', 'post', 'Sign here. And here. And here.');
      }
      if (got[ME] > 1) tell(s, 'nice', 'post', 'A whole sack, every week. Rules are rules.');
      if (got[ME] > 2) tell(s, 'any', 'duchess', 'Any letters for me, dear? No? Never mind.');
      if (s.t > DAY) tell(s, 'next', 'magpie', 'First the chair. Then her guard. Then the door.');
      if (got[FOE] > 1) tell(s, 'loss', 'post', 'That one was not addressed to you.', 'cross');
      if (got[FOE] === PARCELS - 1) {
        once(s, 'close', () => say(s, 'The Magpie needs one more wagon', FOE, true));
      }
      heist(s, FOE, push);
      flock(s, push, { from: 1.5, most: 1, cap: 8 + s.day * 3 });
      if (got[ME] >= PARCELS) end(s, true);
      else if (got[FOE] >= PARCELS) end(s, false, 'The Magpie signs for the last one. With your name.');
    },
    goal: (s) => {
      const [a, b] = s.players.map((p) => p.opened || 0);
      return {
        text: `Bring wagons home: ${a} of ${PARCELS}`,
        k: a / PARCELS,
        foe: b / PARCELS,
        foeText: `Magpie: ${b} of ${PARCELS}`,
      };
    },
    marks: () => [],
    won: ['post', 'All signed for. Funny, though. That is the wax on her letters.'],
  },

  {
    id: 'king',
    push: 0.5,
    star: 'duchess',
    real: true,
    tune: 'duchess',
    from: 'duchess',
    foe: 'magpie',
    rivals: ['mason', 'bees', 'post'],
    name: 'King of the fair',
    task: `Wear the paper crown for ${REIGN} days in all`,
    piece: 'crown',
    quote:
      'A summer fair, dear! They never come for tea, but they will come for a crown. I do hope you win it.',
    how: 'Everyone for themselves. Take a building from whoever wears the crown, and troops join you at once.',
    tip: 'Take the grey posts early. Rob the crown when it is close, and guard your posts once it is yours.',
    build(color, seed, push) {
      const s = start('king', 1800, 1300, color, seed, push);
      s.scripted = false;
      s.nextDrop = 12;
      s.lakes = [round(900, 650, 135)];
      s.hills = [
        [620, 520, 80],
        [1190, 520, 80],
        [900, 890, 80],
      ];
      s.woods = [
        ...grove(900, 130, 48),
        ...grove(160, 480, 45),
        ...grove(1640, 480, 45),
        ...grove(560, 1150, 48),
        ...grove(1240, 1150, 48),
      ];
      for (const [o, x, y] of [
        [ME, 900, 1100],
        [FOE, 1540, 830],
        [4, 1330, 260],
        [2, 470, 260],
        [3, 260, 830],
      ]) {
        base(s, o, x, y, o ? 13 * push : 16);
      }
      posts(s, -1, [
        [1200, 960],
        [1420, 560],
        [900, 330],
        [380, 560],
        [600, 960],
      ]);
      s.mission.worn = [0, 0, 0, 0, 0];
      return s;
    },
    step(s, dt) {
      const M = s.mission;
      const w = M.worn;
      const o = s.crown;
      if (s.t > 4) tell(s, 'hello', 'duchess', 'Do play nicely!', 'glad');
      if (s.t > 11) tell(s, 'round', 'post', 'Your letters came back again, Your Grace.');
      if (s.t > 15) tell(s, 'round2', 'duchess', 'All of them? They must be so busy.');
      if (s.t > 27) tell(s, 'twin', 'bees', 'Tell my twin: boots, behind the palace.', 'cross');
      if (s.t > 31) tell(s, 'twin2', 'mason', 'Boots? Then what did I build?', 'cross');
      if (o >= 0) {
        w[o] += dt / DAY;
        if (o === ME) tell(s, 'mine', 'duchess', 'It suits you, dear. Mine will be gold.', 'glad');
        else {
          tell(
            s,
            'theirs' + o,
            s.players[o].mind as CharacterId, // everybody here but the player is one
            {
              magpie: 'It is not even real gold!',
              mason: 'It is not level.',
              bees: 'The bees think it is a flower.',
              post: 'Nobody signed for this.',
            }[s.players[o].mind as 'magpie' | 'mason' | 'bees' | 'post'], // whom this mission has
          );
        }
      }
      const top = w.indexOf(Math.max(...w));
      if (w[top] > REIGN * 0.75) {
        once(s, 'close' + top, () =>
          say(
            s,
            top === ME
              ? 'Half a day more, and the fair is yours'
              : `${s.players[top].name} is nearly king of the fair`,
            top,
            true,
          ),
        );
      }
      if (w[top] >= REIGN) {
        end(s, top === ME, `${s.players[top].name} is king of the fair, and waves at you. For an hour.`);
      }
    },
    goal: (s) => {
      const w = s.mission.worn;
      const b = w.slice(1).reduce((m, v, i, a) => (v > a[m] ? i : m), 0) + 1;
      return {
        text: `Wear the crown: ${Math.min(REIGN, w[ME]).toFixed(1)} of ${REIGN} days`,
        k: w[ME] / REIGN,
        foe: w[b] / REIGN,
        foeText: w[b] ? `${s.players[b].short}: ${w[b].toFixed(1)} days` : 'Nobody else has worn it yet',
      };
    },
    marks: () => [],
    won: ['duchess', 'They came for the crown, and then they all went home. Only you stayed, dear.'],
  },

  {
    id: 'bridge',
    push: 1.1,
    from: 'duchess',
    foe: 'mason',
    pals: ['major', 'duchess'],
    name: 'Before dawn',
    task: 'Take both ends of the bridge before Sunday',
    quote: 'The Mason wants our bridge down, dear! Take my Major, and twelve of my own guard.',
    how: 'Hold both ends at the same time. There is an old footbridge up north. Nobody can wade the flood.',
    tip: 'Gather a big party for each end. Leave guards behind on the first.',
    build(color, seed, push) {
      const s = start('bridge', 1700, 1050, color, seed, push);
      flood(s);
      base(s, PAL, 200, 330, 16);
      base(s, ME, 210, 720, 26);
      base(s, FOE, 1490, 540, 10 * push);
      Sim.addStruct(s, 'barracks', FOE, ...NEAR);
      Sim.addStruct(s, 'castle', FOE, ...FAR);
      for (const [o, x, y] of [
        [-1, 520, 220],
        [-1, 470, 900],
      ]) {
        Sim.addStruct(s, 'barracks', o, x, y);
      }
      wall(s, FOE, arc(...NEAR, 92, 105, 255));
      wall(s, FOE, arc(...FAR, 84, 115, 245));
      crowd(s, FOE, 8 * push, ...NEAR);
      crowd(s, FOE, 11 * push, ...FAR);
      crowd(s, FOE, 3, 955, 105);
      s.players[HER].ai = false;
      return s; // on your side, with nobody on the map: hers are among yours
    },
    step(s, dt, push) {
      if (s.mission.turned) return crossing(s);
      const near = ours(s, NEAR);
      const far = ours(s, FAR);
      tell(s, 'hello', 'major', 'The Major, at your service! Who are we fighting?', 'glad');
      if (s.t > 8) tell(s, 'sorry', 'mason', 'You. Of all people.', 'cross');
      raid(
        s,
        () => ({ n: 9 + s.day * 2, x: s.day ? NEAR[0] : 620, y: s.day ? NEAR[1] : 760, meet: [330, 400] }),
        { o: PAL },
      );
      if (s.t > 16) tell(s, 'pension', 'major', 'Thirty years with the Duchess! Pension any day.', 'glad');
      if (s.t > DAY * 0.7) tell(s, 'wood', 'major', 'We have taken the wood! Was it the wood?', 'glad');
      if (near) tell(s, 'near', 'mason', 'Half a bridge is a pier.', 'cross');
      if (far) tell(s, 'far', 'mason', 'Who left the footbridge standing?', 'cross');
      if (s.t > DAY) tell(s, 'guard', 'magpie', 'Is that her guard? Oh dear.');
      if (s.t > DAY * 1.3) tell(s, 'picnics', 'mason', 'She told me it was for picnics.', 'cross');
      if (s.day === 2) tell(s, 'why', 'mason', 'Ask her who wants to cross it.');
      if (s.day === DAWN - 1) {
        once(s, 'last', () => say(s, 'Saturday. The bridge comes down at dawn', FOE, true));
      }
      raid(s, () => {
        const [x, y] = near ? NEAR : FAR;
        return {
          n: (6 + s.day * 3) * push,
          x,
          y,
          meet: [1230, 540],
          keep:
            near || far
              ? []
              : [
                  [...NEAR, 150],
                  [...FAR, 150],
                ],
        };
      });
      if (near && far) {
        if (!s.players[HER]) return end(s, true);
        Object.assign(s.mission, { turned: s.t, chat: 1, reply: null });
      } else if (s.day >= DAWN) {
        s.bridges.shift();
        end(s, false, 'Dawn on Sunday. The Mason takes out one stone, and the bridge follows it.');
      }
    },
    goal: (s) => {
      if (s.mission.turned) {
        return {
          text: 'Both ends are yours',
          k: 1,
          foe: (s.t - s.mission.turned) / CROSS,
          foeText: s.mission.said.includes('army') ? 'The Duchess is crossing' : 'It is very quiet',
        };
      }
      const n = +ours(s, NEAR) + +ours(s, FAR);
      const d = DAWN - s.t / DAY;
      return {
        text: `Take both ends of the bridge: ${n} of 2`,
        k: n / 2,
        foe: 1 - d / DAWN,
        foeText: `Bridge falls in ${left(d)}`,
      };
    },
    marks: (s) =>
      s.mission.turned ? [] : [NEAR, FAR].filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 42 })),
    won: [
      'duchess',
      'Once the whole valley is mine, nobody can stay away. Do pack your things, dear.',
      'glad',
    ],
    prize: 'First the chair. Then her guard. Somebody did say what comes next.',
  },

  {
    id: 'siege',
    push: 1.35,
    from: 'major',
    foe: 'major',
    pals: ['magpie'],
    name: 'Notice to quit',
    task: 'Keep your base until Friday',
    look: looks(['post', DOORS]),
    quote: 'You are evicted, by order of the Duchess! Whoever you are.',
    how: 'The Major charges at eight and at four. Far outnumbered, you make a last stand: an extra die near your base.',
    tip: 'Bring everyone home before eight and four. A castle beside the base helps them most.',
    build(color, seed, push) {
      const s = start('siege', 1700, 1200, color, seed, push);
      valley(s);
      s.players[PAL].team = PAL; // the Magpie has yet to pick a side
      base(s, ME, ...HOUSE, 16);
      base(s, FOE, 1560, 170, 14 * push);
      base(s, PAL, ...NEST, 20);
      posts(s, ME, DOORS, 4);
      posts(s, FOE, [[1540, 560]], 6 * push);
      Object.assign(s.players[ME].inv, { castle: 1, wall: 12 });
      return s;
    },
    step(s, dt, push) {
      const h = home(s, ME);
      const n = CHARGES.length;
      tell(s, 'hello', 'major', 'Chaaarge! Is this the right house?');
      if (s.t > 14) tell(s, 'dear', 'duchess', 'I did so love having you, dear.', 'glad');
      const ids = column(s, CHARGES, (i) => [(16 + i * 10) * push, 1640, 400]);
      if (ids && h) {
        Sim.order(s, FOE, ids, h.x, h.y);
        say(
          s,
          s.mission.sent! < n ? 'The Major charges' : "The Major's last charge",
          FOE,
          s.mission.sent === n,
        );
      }
      if (s.t > 22) tell(s, 'sign', 'post', 'An eviction. I am sorry. She stamped this one.');
      s.scripted = s.day < 1; // from now on whoever is far outnumbered at home makes a last stand
      // The Magpie seems to come for what is left, and waits across the river, out of reach. Then the Major charges, and she goes for him instead
      const P = own(s, PAL);
      const turn = CHARGES[1] * DAY + 4;
      if (s.t > DAY * 0.8) {
        once(s, 'door', () => {
          const from = s.next;
          crowd(s, PAL, LOOT, ...NEST);
          P.band = s.troops.filter((t) => t.id >= from).map((t) => t.id);
          Sim.order(s, PAL, P.band, ...YARD);
          speak(s, 'magpie', 'Evicted? Then I am having the doors.', 'glad');
          say(s, 'The Magpie is coming to your back door', PAL, true);
        });
      }
      if (s.t > turn) {
        once(s, 'join', () => {
          s.players[PAL].team = ME;
          Object.assign(s.mission, { tune: 'magpie', chat: 1 });
          s.ev.push({ k: 'join', o: PAL, x: 960, y: 720 });
          say(s, 'The Magpie turns on the Major!', PAL, true);
          speak(s, 'magpie', 'She did this to me. Same house!', 'cross');
          Sim.order(s, PAL, P.band || [], ...STAND);
        });
      }
      if (s.t > turn + 5) tell(s, 'budge', 'magpie', 'Not this time. Budge up.', 'glad');
      if (s.day === 2) tell(s, 'cold', 'duchess', 'Do give up, dear. Your soup is cold.', 'glad');
      if (s.t > DAY * 1.9) tell(s, 'medal', 'major', 'You! Thief! Where is my medal?', 'cross');
      if (s.t > DAY * 1.9 + 6) tell(s, 'which', 'magpie', 'Which one?', 'glad');
      if (s.day === 3) tell(s, 'pension', 'major', 'I was promised a pension for this.');
      if (ally(s, PAL, ME)) flock(s, 1, { o: PAL, keep: 8 });
      if (s.day >= FRIDAY) end(s, true);
    },
    goal: (s) => {
      const d = FRIDAY - s.t / DAY;
      const i = s.mission.sent || 0;
      const b = home(s, ME);
      const q = CHARGES[i];
      return {
        text: `Keep your base: ${left(d)} to go`,
        k: 1 - d / FRIDAY,
        foe: b?.cap || (q ? 1 - Math.min(1, (q - s.t / DAY) * 2) : 0),
        foeText: b?.cap
          ? 'They are in your base!'
          : q
            ? `Next charge at ${q % 1 < 0.5 ? 'eight' : 'four'}`
            : 'No more charges',
      };
    },
    marks: () => [],
    won: ['magpie', 'The chair, the guard, the door. Nobody stayed for me. Shall we rob her pantry?', 'glad'],
    prize: 'The Magpie joins you. Crates now open twice as fast for you.',
  },

  {
    id: 'pantry',
    push: 1.6,
    star: 'magpie',
    from: 'magpie',
    foe: 'major',
    pals: ['magpie'],
    name: 'The pantry',
    task: "Empty the Duchess's pantry before Monday",
    piece: 'jar',
    look: (s, d) => d.own === FOE && (d.id === s.mission.run ? 'cart' : 'jar'),
    quote: 'I used to dust in there. There is one door she never let me open.',
    how: `Open all ${CACHE.length} stashes. The Major marches out at noon, which is a good time to call.`,
    tip: 'One stash at a time, with everyone. Walk round to the side with no wall.',
    build(color, seed, push) {
      const s = start('pantry', 1900, 1300, color, seed, push);
      s.river = [
        [830, -90],
        [850, 120],
        [900, 330],
        [880, 560],
        [830, 790],
        [860, 1010],
        [910, 1200],
        [930, 1400],
      ];
      s.bridges = [
        [890, 440, 1, 0],
        [845, 900, 1, 0],
      ];
      s.hills = [
        [1090, 560, 90],
        [430, 800, 85],
      ];
      s.woods = [
        ...grove(1130, 230, 55),
        ...grove(1330, 760, 55),
        ...grove(1500, 340, 60),
        ...grove(1700, 800, 60),
        ...grove(1050, 1060, 50),
        ...grove(620, 330, 45),
      ];
      base(s, ME, 240, 620, 18);
      base(s, FOE, 1600, 600, 30 * push);
      base(s, PAL, 420, 1110, 14);
      CACHE.forEach((p, i) => {
        drop(s, (['reinforce', 'strike', 'rush', 'reinforce', 'turncoat', 'strike'] as const)[i], p, FOE);
        crowd(s, FOE, (13 + i * 2) * push, ...p);
        const a = Math.round((atan2(620 - p[1], 240 - p[0]) / TAU) * 360);
        wall(s, FOE, arc(...p, 92, a - 85, a + 85));
      });
      for (const [x, y] of [
        [1420, 480],
        [1640, 980],
      ]) {
        Sim.addStruct(s, 'castle', FOE, x, y);
      }
      posts(s, -1, [
        [300, 260],
        [660, 640],
        [690, 1010],
      ]);
      posts(s, FOE, [
        [1440, 200],
        [1740, 1120],
        [1800, 520],
      ]);
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const stash = s.drops.filter((d) => d.own === FOE);
      const n = stash.length;
      const mine = s.structs.filter((b) => ally(s, b.o, ME));
      const half = Math.floor((s.t / DAY) * 2 + 0.55);
      if (half > 1 && M.fell !== half) {
        M.fell = half;
        drop(
          s,
          (['rush', 'strike', 'reinforce'] as const)[half % 3],
          (
            [
              [700, 860],
              [740, 470],
              [960, 720],
              [700, 200],
              [1050, 420],
            ] as const
          )[half % 5],
        );
      } // just before dawn and just before dusk
      tell(s, 'hello', 'magpie', 'Mind the third step. It squeaks.', 'glad');
      if (n < CACHE.length) tell(s, 'open', 'duchess', 'That was for guests!', 'cross');
      if (n <= 2) tell(s, 'two', 'major', 'Not the marmalade!', 'cross');
      if (s.day === 2) tell(s, 'map', 'major', 'Has anyone seen my other map?');
      if (s.t > DAY * 2 + 6) tell(s, 'map2', 'magpie', 'No.', 'glad');
      if (n <= 3 && !M.run) {
        // the furthest from your troops
        const us = s.troops.filter((t) => t.o === ME);
        const gap = (d: Drop) => us.reduce((n, t) => Math.min(n, hyp(t.x - d.x, t.y - d.y)), 1e9);
        const d = [...stash].sort((a, b) => gap(b) - gap(a))[0];
        if (d) {
          M.run = d.id;
          say(s, 'They have loaded one on a cart. Head it off!', FOE, true);
        }
      }
      const run = stash.find((d) => d.id === M.run);
      if (run && !carry(s, run, LAP, 16 * push)) {
        tell(s, 'caught', 'major', 'Guard the cart! What cart?', 'cross');
      }
      if (s.day === FLIT - 1) once(s, 'last', () => say(s, 'Sunday. The pantry is moved at dawn', FOE, true));
      raid(s, () => {
        const [b] = [...mine].sort((a, c) => (a.x === c.x ? a.id - c.id : c.x - a.x));
        return (
          b &&
          s.day > 0 && {
            n: (8 + s.day * 4) * push,
            x: b.x,
            y: b.y,
            meet: [1180, 600],
            home: 10,
            keep: stash.map((d) => [d.x, d.y, 110]),
          }
        );
      });
      flock(s, 1, { o: PAL, from: 0.6 });
      if (!n) end(s, true);
      else if (s.day >= FLIT) end(s, false, 'Monday. The pantry is empty, and somebody has swept it.');
    },
    goal: (s) => {
      const n = s.drops.filter((d) => d.own === FOE).length;
      const d = FLIT - s.t / DAY;
      return {
        text: `Empty the pantry: ${plural(n, 'stash').replace(/hs$/, 'hes')} left`,
        k: 1 - n / CACHE.length,
        foe: 1 - d / FLIT,
        foeText: `It is moved in ${left(d)}`,
      };
    },
    marks: (s) =>
      s.t < 8
        ? [...CACHE.map((p) => ({ at: p, r: 66 })), ...named(s, CACHE, 'Stash', 37, () => false)]
        : s.drops.filter((d) => d.id === s.mission.run).map((d) => ({ at: [d.x, d.y], r: 66 })),
    won: ['magpie', 'Crates! So she drops them. To keep us all fighting.', 'cross'],
  },

  {
    id: 'tower',
    push: 1.9,
    star: 'mason',
    from: 'magpie',
    foe: 'major',
    pals: ['mason', 'magpie'],
    name: 'The high ground, again',
    task: 'Hold the hilltop while the Mason builds',
    piece: 'tower',
    look: (s, b) => b.o === PAL && b.x === HILL[0] && b.y === HILL[1] && 'tower',
    site: ({ mission: M }) => ({
      at: HILL,
      o: PAL,
      k: Math.max(0.12, 0.4 + (0.6 * M.held) / SPIRE - (0.4 * M.built) / RAZE),
    }),
    quote: 'The Mason is not speaking to you. I say we help them finish that tower.',
    how: `It takes ${SPIRE} days with nobody else up there. The Major charges the top at eight and at four.`,
    tip: 'Be on top, in numbers, before each charge. A castle up there helps.',
    build(color, seed, push) {
      const s = start('tower', 1600, 1100, color, seed, push);
      ridge(s);
      base(s, ME, 240, 640, 22);
      base(s, FOE, 1370, 440, 18 * push);
      base(s, PAL, 300, 220, 16);
      base(s, PAL + 1, 470, 960, 14);
      crowd(s, FOE, 12 * push, ...HILL);
      posts(s, -1, [
        [560, 480],
        [760, 900],
      ]);
      posts(
        s,
        FOE,
        [
          [1130, 230],
          [1160, 800],
        ],
        5 * push,
      );
      Object.assign(s.players[ME].inv, { castle: 1 });
      Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILL[0], y: HILL[1], r: 92 } });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const z = M.zone;
      const at = (f: (friendly: boolean) => boolean) =>
        s.troops.some((t) => f(ally(s, t.o, ME)) && hyp(t.x - z.x, t.y - z.y) < z.r);
      const us = at((v) => v);
      const them = at((v) => !v);
      z.who = us && !them ? ME : them && !us ? FOE : -1;
      z.mixed = us && them;
      if (z.who === ME) M.held += dt / DAY;
      else if (z.who === FOE) M.built += dt / DAY;
      z.k = z.who === FOE ? M.built / RAZE : M.held / SPIRE;
      tell(s, 'hello', 'mason', 'You took this hill from me once.', 'cross');
      if (s.t > 5) tell(s, 'jam', 'magpie', 'We brought your trowel back.', 'glad');
      if (s.t > 10) tell(s, 'jam2', 'mason', 'There is jam on it.');
      if (M.held > 0.8) tell(s, 'saw', 'mason', 'From here I would have seen her army.');
      if (M.held > SPIRE / 2) tell(s, 'half', 'mason', 'You hold a hill well.', 'glad');
      if (s.day === 2) tell(s, 'hill', 'major', 'Who keeps putting hills here?', 'cross');
      if (M.built > RAZE * 0.6) once(s, 'warn', () => say(s, 'The Major is pulling it down', FOE, true));
      const ids = column(s, STORM, (i) => [(10 + i * 4) * push, 1480, 560]);
      if (ids) {
        Sim.order(s, FOE, ids, ...HILL);
        say(s, 'The Major charges the hill');
      }
      if (M.held > 0.1 && s.n % 90 === 0) {
        const mason = s.troops.filter((t) => t.o === PAL && !t.moving);
        const up = mason.filter((t) => hyp(t.tx - z.x, t.ty - z.y) < z.r).length;
        if (z.who === ME && up < 6) pounce(s, PAL, 6, z.x, z.y, 10);
      } // the builders come up once it is safe
      flock(s, 1, { o: PAL + 1, from: 1 });
      if (M.held >= SPIRE) {
        Sim.addStruct(s, 'castle', PAL, ...HILL);
        end(s, true);
      } else if (M.built >= RAZE) {
        end(s, false, 'The Major has pulled the tower down, and is standing under it.');
      }
    },
    goal: (s) => ({
      text: `Guard the builders: ${Math.min(SPIRE, s.mission.held).toFixed(1)} of ${SPIRE} days`,
      k: s.mission.held / SPIRE,
      foe: s.mission.built / RAZE,
      foeText: 'Pulled down by the Major',
    }),
    marks: (s) => (s.mission.held > 0 ? [] : [{ at: HILL, r: 92 }]),
    won: ['mason', 'Now we can see her coming. All of us.', 'glad'],
    prize: 'The Mason joins you. Your broken walls now mend at dawn.',
  },

  {
    id: 'orchard',
    push: 1.75,
    star: 'bees',
    from: 'mason',
    foe: 'major',
    pals: ['mason', 'bees'],
    name: 'The orchard wall',
    task: "Take the Major's 3 camps before a twin falls",
    piece: 'tent',
    look: looks(['tent', CAMPS], ['hive', [HIVE[0], HIVE[3]]]),
    quote: "The Major is at my twin's door, and at mine. We are not speaking. Please hurry.",
    how: 'The camps attack the twins at noon, harder every day. A camp you take sends nobody.',
    tip: 'Go early: the camps grow every day. Walk round the wall and hit one with everyone.',
    build(color, seed, push) {
      const s = start('orchard', 1700, 1200, color, seed, push);
      const [MASON, BEES] = [PAL, PAL + 1];
      grove2(s);
      wall(s, MASON, oldWall());
      base(s, ME, ...LODGE, 24);
      base(s, MASON, 380, 330, 26);
      base(s, BEES, ...APIARY, 26);
      posts(s, MASON, [[190, 130]], 4);
      posts(s, BEES, [HIVE[0], HIVE[3]], 4);
      for (const [x, y, a] of CAMPS) {
        Sim.addStruct(s, 'barracks', FOE, x, y);
        Sim.addStruct(s, 'castle', FOE, x + 56, y + 40);
        crowd(s, FOE, 26 * push, x, y);
        wall(s, FOE, arc(x + 20, y + 15, 100, a - 80, a + 80));
      }
      posts(s, -1, [
        [640, 1090],
        [130, 640],
      ]);
      Object.assign(s.players[ME].inv, { barracks: 2, strike: 1 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const held = CAMPS.filter((p) => !ours(s, p));
      const n = CAMPS.length - held.length;
      const h = hour(s);
      const twin = [PAL, PAL + 1];
      tell(s, 'hello', 'bees', 'The bees say hello to my twin.');
      if (s.t > 6) tell(s, 'back', 'mason', 'Tell the bees I am busy.');
      if (n) tell(s, 'one', 'mason', 'Tidy work.');
      if (n > 1) tell(s, 'two', 'bees', 'The bees heard my twin say thank you.', 'glad');
      if (s.day === 2) tell(s, 'lost', 'major', 'Which twin is which?');
      if (s.t > DAY * 0.6) tell(s, 'wall', 'mason', 'She ordered that wall. I only built it.');
      if (s.t > DAY * 0.6 + 5) tell(s, 'wall2', 'bees', 'You could have said no.', 'cross');
      // Every camp gets fresh troops at nine, who set off at noon
      if (h >= 9 && M.muster !== s.day) {
        M.muster = s.day;
        const from = s.next;
        for (const [x, y] of held) crowd(s, FOE, (5 + s.day * 4 + s.day * s.day) * push, x, y - 30);
        M.band = s.troops.filter((t) => t.id >= from).map((t) => t.id);
      }
      if (h >= 12 && M.band?.length) {
        const band = s.troops.filter((t) => M.band!.includes(t.id) && t.o === FOE);
        const near = (t: Troop) => hyp(t.x - 380, t.y - 330) < hyp(t.x - APIARY[0], t.y - APIARY[1]);
        M.band = [];
        for (const o of twin) {
          const b = home(s, o);
          if (b) {
            Sim.order(
              s,
              FOE,
              band.filter((t) => near(t) === (o === PAL)).map((t) => t.id),
              b.x,
              b.y,
            );
          }
        }
      }
      const down = twin.find((o) => !s.players[o].alive);
      if (n === CAMPS.length) end(s, true);
      else if (down) end(s, false, `${s.players[down].name} has lost their home.`);
    },
    goal: (s) => {
      const n = CAMPS.filter((p) => ours(s, p)).length;
      const [a, b] = [PAL, PAL + 1].map((o) => s.troops.reduce((n, t) => n + +(t.o === o), 0));
      return {
        text: `Take the camps: ${n} of ${CAMPS.length}`,
        k: n / CAMPS.length,
        foe: 1 - Math.min(a, b, 40) / 40,
        foeText: `Holding out: Mason ${a}, Bees ${b}`,
      };
    },
    marks: (s) => [
      ...CAMPS.filter((p) => !ours(s, p)).map(([x, y]) => ({ at: [x, y] satisfies Point, r: 46 })),
      ...named(s, CAMPS, 'Camp', 41),
    ],
    won: ['mason', 'The wall can come down.” The Beekeeper nods. “Leave the bit with bees in.', 'glad'],
    prize: 'The Beekeeper joins you. Your troops now train faster.',
  },

  {
    id: 'mail',
    push: 1.95,
    star: 'post',
    from: 'post',
    foe: 'duchess',
    pals: ['post'],
    tune: 'post',
    name: 'Return to sender',
    task: `Rob ${ROBBED} mail coaches before ${SAFE} reach the Duchess`,
    piece: 'coach',
    look: (s, d) => d.k === 'wagon' && 'coach',
    quote: 'The Duchess opens every letter now, hoping for a reply. That is not done. Stop them.',
    how: 'The dots show where a coach is going. Beat its guard, stand by it, and it comes home with you instead.',
    tip: 'Hide in the trees beside the road, let them walk past, and hit them from behind.',
    build(color, seed, push) {
      const s = start('mail', 1900, 1300, color, seed, push);
      s.hills = [
        [1180, 640, 95],
        [430, 620, 80],
      ];
      s.woods = [
        ...grove(620, 250, 55),
        ...grove(1000, 400, 55),
        ...grove(1180, 130, 48),
        ...grove(1430, 930, 55),
        ...grove(1250, 820, 45),
        ...grove(820, 640, 45),
      ];
      base(s, ME, 270, 1010, 26);
      base(s, PAL, 860, 1090, 16);
      base(s, FOE, 1640, 330, 24 * push);
      posts(s, -1, [
        [560, 800],
        [250, 640],
        [930, 800],
        [860, 200],
      ]);
      posts(
        s,
        FOE,
        [
          [1420, 560],
          [1760, 700],
        ],
        7 * push,
      );
      Object.assign(s.players[ME].inv, { strike: 1 });
      Object.assign(s.mission, { sent: 0 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const i = M.sent;
      const us = s.players.reduce((n, p) => n + (ally(s, p.id, ME) ? p.opened || 0 : 0), 0);
      const them = s.players[FOE].opened || 0;
      const n = COACHES.length;
      tell(s, 'hello', 'post', 'Neither rain nor snow. This is worse.', 'cross');
      if (i < n && s.t / DAY >= COACHES[i]) {
        M.sent++;
        const [x, y] = DEPOTS[[0, 2, 1][i % 3]];
        const d = drop(s, 'wagon', [x, y], FOE);
        delete d.own;
        Object.assign(d, { capBy: FOE, cap: 1, had: FOE, v: 1 });
        crowd(s, FOE, (8 + i * 4) * push, x, y);
        say(s, `A coach sets out from the ${['west', 'south', 'north'][i % 3]}`);
      }
      for (const d of s.drops) if (d.capBy < 0) d.left = s.t; // they do not vanish
      if (us) tell(s, 'one', 'duchess', 'That was addressed to me! Well, to somebody.', 'cross');
      if (us > 1) tell(s, 'two', 'post', 'All of these have been steamed open.', 'cross');
      if (us > 2) tell(s, 'bag', 'post', 'What is in the old bag at the bottom?');
      if (us > 3) tell(s, 'please', 'duchess', 'Not that bag, dear. Please.');
      if (them === SAFE - 1) {
        once(s, 'close', () => say(s, 'One more coach, and the Duchess has them all', FOE, true));
      }
      heist(s, FOE, push, { keep: 12, cap: 10 + s.day * 5 });
      heist(s, PAL, 1, { keep: 7, cap: 9 + s.day * 3 });
      if (s.day > 1) {
        raid(s, () => {
          const [b] = s.structs.filter((b) => ally(s, b.o, ME)).sort((a, c) => c.x - a.x || a.id - c.id);
          return b && { n: (5 + s.day * 4) * push, x: b.x, y: b.y, meet: [1380, 460], home: 14 };
        });
      }
      if (us >= ROBBED) end(s, true);
      else if (them >= SAFE) {
        end(s, false, 'The last coach rolls in. The Duchess puts the kettle on, for the steam.');
      }
    },
    goal: (s) => {
      const us = s.players.reduce((n, p) => n + (ally(s, p.id, ME) ? p.opened || 0 : 0), 0);
      const them = s.players[FOE].opened || 0;
      return {
        text: `Rob the mail coaches: ${us} of ${ROBBED}`,
        k: us / ROBBED,
        foe: them / SAFE,
        foeText: `${them} of ${SAFE} got to the Duchess`,
      };
    },
    marks: (s) => s.drops.filter((d) => d.capBy === FOE).map((d) => ({ at: [d.x, d.y], r: 66 })),
    won: ['post', 'Six years of invitations! I sent them all back. They had no stamps.', 'cross'],
    prize: 'The Postmaster joins you. Wagons now come home twice as fast.',
  },

  {
    id: 'parade',
    push: 1.4,
    from: 'magpie',
    foe: 'major',
    pals: ['bees', 'magpie'],
    name: 'The parade',
    task: `Stop the parade: let fewer than ${PASS} through`,
    quote: 'The Major is marching the whole army to the palace. With drums.',
    how: 'They cross the bridges from east to west, and never look at the trees. Hide there and strike first.',
    tip: 'Put a crowd at each bridge, in the trees, before the drums start.',
    build(color, seed, push) {
      const s = start('parade', 1900, 1100, color, seed, push);
      s.wade = 0.15;
      s.river = [
        [1290, -90],
        [1270, 150],
        [1250, 380],
        [1260, 540],
        [1240, 760],
        [1100, 900],
        [1010, 1000],
        [990, 1200],
      ];
      s.bridges = [
        [1257, 540, 1, 0],
        [1262, 250, 1, 0],
        [1130, 872, 0.75, 0.66],
      ];
      s.hills = [
        [700, 690, 95],
        [1010, 330, 85],
      ];
      s.woods = [
        ...grove(1110, 470, 58),
        ...grove(1080, 650, 50),
        ...grove(560, 440, 60),
        ...grove(420, 670, 50),
        ...grove(1500, 300, 50),
      ];
      base(s, ME, 780, 940, 24);
      base(s, PAL, 720, 170, 20);
      base(s, PAL + 1, 240, 900, 12);
      posts(s, ME, [[500, 850]], 4);
      posts(s, PAL, [[980, 140]], 4);
      posts(s, -1, [
        [250, 300],
        [900, 640],
      ]);
      posts(
        s,
        FOE,
        [
          [1740, 330],
          [1740, 760],
        ],
        8 * push,
      );
      Sim.addStruct(s, 'castle', FOE, 1800, 540);
      crowd(s, FOE, 12 * push, 1800, 540);
      Object.assign(s.players[ME].inv, { castle: 1, strike: 1 });
      Object.assign(s.mission, { march: [], through: 0 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const n = COLUMNS.length;
      tell(s, 'hello', 'bees', 'The bees will help. Until bedtime.');
      const ids = column(s, COLUMNS, (i) => [(18 + i * 7) * push, 1660, 540]);
      if (ids) {
        M.march.push(...ids);
        const split = M.sent! > 2 ? Math.ceil(ids.length * (1 - north(push))) : ids.length;
        Sim.order(s, FOE, ids.slice(0, split), ...EXIT);
        if (split < ids.length) {
          Sim.order(s, FOE, ids.slice(split), 1130, 250);
          once(s, 'both', () => say(s, 'Now they use the north bridge too', FOE, true));
        }
        say(s, `Column ${M.sent} of ${n} sets off`, FOE, M.sent === n);
        if (M.sent === n) speak(s, 'major', 'I ride with this one! Where is my horse?');
      }
      if (M.sent) tell(s, 'left', 'major', 'Left! Left! The other left!');
      if (M.sent! > 2) tell(s, 'drum', 'magpie', 'I may have borrowed the drums.', 'glad');
      if (s.n % 15 === 0) {
        const on = s.troops.filter((t) => t.o === FOE && M.march.includes(t.id));
        const out = on.filter((t) => t.x < 60);
        M.march = on.filter((t) => t.x >= 60).map((t) => t.id);
        if (out.length) {
          M.through += out.length;
          s.troops = s.troops.filter((t) => !out.includes(t));
        }
        const idle = on.filter((t) => !t.moving && t.x >= 60).map((t) => t.id);
        if (idle.length) Sim.order(s, FOE, idle, ...EXIT);
      }
      flock(s, 1, { o: PAL + 1, from: 1, keep: 4 });
      if (M.through >= PASS / 2) once(s, 'half', () => say(s, 'Too many are getting through', FOE, true));
      swarm(
        s,
        PAL,
        [
          [720, 170],
          [980, 140],
          [720, 470],
        ],
        12,
      );
      if (M.through >= PASS) end(s, false, 'The parade reaches the palace. The Major salutes a lamp post.');
      else if (M.sent === n && !M.march.length) end(s, true);
    },
    goal: (s) => {
      const M = s.mission;
      const n = COLUMNS.length;
      return {
        text: `Stop the parade: column ${Math.min(n, (M.sent || 0) + 1)} of ${n}`,
        k: ((M.sent || 0) - (M.march.length ? 0.5 : 0)) / n,
        foe: M.through / PASS,
        foeText: `${M.through} of ${PASS} got through`,
      };
    },
    marks: (s) => (s.t < 10 ? s.bridges.slice(0, 2).map(([x, y]) => ({ at: [x, y], r: 66 })) : []),
    won: ['major', 'A tactical retreat! Which way is back?', 'cross'],
  },

  {
    id: 'medal',
    push: 1.3,
    star: 'major',
    from: 'major',
    foe: 'duchess',
    pals: ['magpie', 'major'],
    name: 'Walking the Major home',
    task: 'Bring the Major safely to your house',
    quote: 'Sacked! By letter! I am not lost, you know. Where is this?',
    how: 'The Major will not take a step while the road ahead is blocked. Clear it, and mind who follows.',
    tip: 'Clear the road well ahead of the Major, and keep a guard behind.',
    build(color, seed, push) {
      const s = start('medal', 1800, 1100, color, seed, push);
      const OLD = PAL + 1;
      s.hills = [
        [1010, 560, 95],
        [600, 330, 80],
      ];
      s.woods = [
        ...grove(1390, 520, 52),
        ...grove(830, 420, 48),
        ...grove(560, 620, 45),
        ...grove(1100, 200, 48),
      ];
      base(s, ME, ...ROAD[5], 24);
      base(s, PAL, 620, 960, 14);
      base(s, FOE, 1500, 930, 26 * push);
      posts(s, -1, [
        [230, 520],
        [420, 240],
        [860, 800],
      ]);
      for (const [i, [x, y]] of ROAD.slice(1, 4).entries()) {
        posts(s, FOE, [[x + 20, y - 70]], (12 - i * 2) * push);
      }
      crowd(s, OLD, SQUAD, 1690, 200);
      s.players[OLD].ai = false; // walks when told, and stays out of everyone else's war
      Object.assign(s.mission, { leg: 0 });
      Object.assign(s.players[ME].inv, { strike: 1 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const OLD = PAL + 1;
      const us = s.troops.filter((t) => t.o === OLD);
      const n = us.length;
      if (!n) return end(s, false, 'The Major has been arrested, and thinks it is a hotel.');
      const x = us.reduce((k, t) => k + t.x, 0) / n;
      const y = us.reduce((k, t) => k + t.y, 0) / n;
      const near = (px: number, py: number, r: number) =>
        s.troops.some((t) => t.o === FOE && hyp(t.x - px, t.y - py) < r) ||
        s.structs.some((b) => b.o === FOE && hyp(b.x - px, b.y - py) < 120);
      M.at = [Math.round(x), Math.round(y)];
      const to = ROAD[M.leg];
      if (hyp(x - to[0], y - to[1]) < 70 && M.leg < ROAD.length - 1) {
        M.leg++;
        M.wait = 1;
      }
      const clear = !near(...ROAD[M.leg], 190);
      if (s.n % 30 === 0 && clear) {
        if (M.wait) {
          M.wait = 0;
          if (M.leg > 1) say(s, 'The Major sets off again', OLD);
        }
        Sim.order(
          s,
          OLD,
          us
            .filter((t) => !t.moving && hyp(t.x - ROAD[M.leg][0], t.y - ROAD[M.leg][1]) > 60)
            .map((t) => t.id),
          ...ROAD[M.leg],
        );
      }
      if (M.leg && !clear) tell(s, 'wait', 'major', 'I am not hiding. This is tactics.');
      tell(s, 'hello', 'major', 'You! I evicted you! Well met!', 'glad');
      if (s.t > 6) tell(s, 'nose', 'magpie', 'Follow my voice, Major.', 'glad');
      if (s.t > 14) tell(s, 'letter', 'duchess', 'The Major still has my umbrella.', 'cross');
      if (s.t > 26) tell(s, 'stamp', 'post', 'It was a nasty letter. Properly stamped, though.');
      if (M.leg > 2) tell(s, 'gone', 'major', 'No one has walked me home before.');
      if (M.leg > 3) tell(s, 'pocket', 'magpie', 'Check your pocket, Major.');
      const i = M.sent || 0;
      if (i < HUNT.length && s.t / DAY >= HUNT[i]) {
        M.sent = i + 1;
        const from = s.next;
        crowd(s, FOE, (5 + i * 2) * Math.min(push, 1), 1740, 480);
        Sim.order(
          s,
          FOE,
          s.troops.filter((t) => t.id >= from).map((t) => t.id),
          x,
          y,
        );
        say(s, 'The Duchess sends someone after the Major', FOE, i === 0);
      }
      flock(s, 1, { o: PAL, from: 1 });
      if (hyp(x - ROAD[5][0], y - ROAD[5][1]) < 120) end(s, true);
    },
    goal: (s) => {
      const M = s.mission;
      const n = s.troops.reduce((k, t) => k + +(t.o === PAL + 1), 0);
      return {
        text: M.wait ? 'Clear the road for the Major' : 'Walk the Major home',
        k: M.leg / ROAD.length,
        foe: 1 - n / SQUAD,
        foeText: `${plural(n, 'troop')} left with the Major`,
      };
    },
    marks: (s) => [
      ...(s.mission.at ? [{ at: s.mission.at, r: 50 }] : []),
      { at: ROAD[s.mission.leg], r: 30 },
    ],
    won: ['major', 'My medal! It was in my pocket all along!', 'glad'],
    prize: 'The Major joins you. Your troops now need a shorter run-up to charge.',
  },

  {
    id: 'crowning',
    push: 0.75,
    star: 'duchess',
    from: 'major',
    foe: 'duchess',
    pals: ['magpie', 'major'],
    name: 'Long live the Duchess',
    task: `Hold ${MANORS} of her ${MANOR.length} manors before Sunday`,
    piece: 'manor',
    look: looks(['manor', MANOR]),
    quote: 'They crown her on Sunday, in real gold! I was to hold the cushion.',
    how: `She already wears it, so every manor you take brings ${RULES.crown.barracks} troops over to you. Her army comes to take one back each morning.`,
    tip: 'Begin with the nearest. Each brings you the troops for the next, so do not stop to rest.',
    build(color, seed, push) {
      const s = start('crowning', 1900, 1250, color, seed, push);
      s.crown = FOE;
      s.players[FOE].pace! *= 1.3;
      s.hills = [
        [1010, 740, 90],
        [1330, 470, 100],
      ];
      s.woods = [
        ...grove(700, 720, 48),
        ...grove(870, 420, 50),
        ...grove(1420, 860, 50),
        ...grove(330, 250, 45),
      ];
      base(s, ME, 230, 1010, 16);
      base(s, PAL, 230, 420, 10);
      base(s, PAL + 1, 640, 1090, 10);
      base(s, FOE, 1640, 300, 30 * push);
      MANOR.forEach((p, i) => {
        posts(s, FOE, [p], (4 + i * 1.6) * push);
        if (i > 2) {
          const a = Math.round((atan2(1010 - p[1], 230 - p[0]) / TAU) * 360);
          wall(s, FOE, arc(...p, 88, a - 75, a + 75));
        }
      });
      Sim.addStruct(s, 'castle', FOE, 1420, 640);
      Object.assign(s.players[ME].inv, { strike: 1 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const mine = MANOR.filter((p) => ours(s, p));
      const n = mine.length;
      const far = (p: Point) => hyp(p[0] - 1640, p[1] - 300);
      tell(s, 'hello', 'duchess', 'Do stand up straight, everyone.');
      if (n) tell(s, 'one', 'duchess', 'That was my summer house!', 'cross');
      if (n > 2) tell(s, 'three', 'magpie', 'Is the crown heavy? Asking for me.', 'glad');
      if (n > 4) tell(s, 'five', 'duchess', 'Who is going to clap? You used to, dear.');
      if (s.day === 2) tell(s, 'pillow', 'major', 'I still have the cushion.', 'glad');
      if (s.day === SUNDAY - 1) {
        once(s, 'last', () => say(s, 'Saturday. She is trying on the robe', FOE, true));
      }
      raid(
        s,
        () => {
          const [p] = [...mine].sort((a, b) => far(a) - far(b));
          const b = home(s, ME);
          const at = p || (s.day > 1 && b && [b.x, b.y]);
          return at && { n: (8 + s.day * 6) * push, x: at[0], y: at[1], meet: [1330, 560], home: 12 };
        },
        { at: 5, go: 8 },
      );
      raid(
        s,
        () => {
          const p = [...mine].sort((a, b) => far(a) - far(b))[1];
          return (
            p && s.day > 0 && { n: (4 + s.day * 5) * push, x: p[0], y: p[1], meet: [1330, 560], home: 12 }
          );
        },
        { at: 16, go: 19, M: (M.eve ||= {}) },
      );
      raid(
        s,
        () => {
          const h = home(s, PAL + 1);
          const [p] = MANOR.filter((p) => !ours(s, p)).sort(
            (a, b) => hyp(a[0] - 640, a[1] - 1090) - hyp(b[0] - 640, b[1] - 1090),
          );
          return h && p && s.day > 0 && { n: 8 + s.day * 3, x: p[0], y: p[1], meet: [720, 990] };
        },
        { o: PAL + 1 },
      );
      flock(s, 1, { o: PAL, from: 0.5 });
      if (n >= MANORS) end(s, true);
      else if (s.day >= SUNDAY) end(s, false, 'Sunday. The crown is on, and she can no longer hear you.');
    },
    goal: (s) => {
      const n = MANOR.filter((p) => ours(s, p)).length;
      const d = SUNDAY - s.t / DAY;
      return {
        text: `Hold the manors: ${n} of ${MANORS}`,
        k: n / MANORS,
        foe: 1 - d / SUNDAY,
        foeText: `The coronation is in ${left(d)}`,
      };
    },
    marks: (s) => [...(s.t < 8 ? MANOR.map((p) => ({ at: p, r: 46 })) : []), ...named(s, MANOR, 'Manor', 38)],
    won: ['duchess', 'It is only a hat, dears. Do give it back. No? Then I shall take your Mason.', 'cross'],
  },

  {
    id: 'hammer',
    push: 2.2,
    star: 'mason',
    from: 'bees',
    foe: 'duchess',
    pals: ['bees', 'major'],
    name: 'The big hammer',
    task: 'Take all 3 gatehouses before Monday',
    piece: 'gate',
    look: looks(['gate', LOCKS]),
    quote: 'She has locked my twin up, behind three gates. We had only just started speaking.',
    how: "The Mason's hammer falls at every dawn. Hold its ring, and for a day walls break four times as fast. Hers mend overnight.",
    tip: 'Be in the ring at dawn with everyone, then go straight for a gatehouse while the hammer lasts. Leave a guard in each.',
    build(color, seed, push) {
      const s = start('hammer', 1700, 1150, color, seed, push);
      s.scripted = false;
      s.final = 0;
      s.siegeAt = DAY;
      s.hills = [
        [760, 860, 95],
        [820, 240, 90],
      ];
      s.woods = [...grove(560, 420, 50), ...grove(930, 1050, 45), ...grove(1440, 170, 45)];
      base(s, ME, 240, 640, 26);
      base(s, PAL, 300, 230, 16);
      base(s, PAL + 1, 420, 990, 14);
      base(s, FOE, 1480, 575, 28 * push);
      posts(s, FOE, LOCKS, 14 * push);
      for (const q of LOCKS) for (const r of [78, 116, 154]) wall(s, FOE, arc(...q, r, 0, 360));
      Sim.addStruct(s, 'castle', FOE, 1290, 410);
      posts(
        s,
        FOE,
        [
          [950, 575],
          [1500, 950],
        ],
        6 * push,
      );
      posts(s, -1, [
        [560, 640],
        [560, 200],
        [700, 1060],
      ]);
      Object.assign(s.players[ME].inv, { castle: 1, barracks: 2 });
      return s;
    },
    step(s, dt, push) {
      for (const o of [PAL, PAL + 1]) {
        if (Sim.sieging(s, o)) s.players[ME].siege = Math.max(s.players[ME].siege || 0, s.players[o].siege!);
      } // whichever of you is there first, it is for you
      const M = s.mission;
      const d = s.drops.find((d) => d.k === 'siege');
      const mine = Sim.sieging(s, ME);
      const hers = Sim.sieging(s, FOE);
      const h = home(s, ME);
      tell(s, 'hello', 'mason', 'I built these locks. I am quite proud of them.');
      if (s.t > 7) tell(s, 'twin', 'bees', 'Of course you are.', 'glad');
      if (d) tell(s, 'post', 'post', 'One hammer. Express. Stand back.');
      if (mine) tell(s, 'mine', 'mason', 'Use both hands!', 'glad');
      if (hers) tell(s, 'hers', 'duchess', 'How does one hold it?', 'glad');
      if (s.day === 2) tell(s, 'draught', 'mason', 'There is a draught in here. I am fixing it.');
      if (s.day === RUST - 1) {
        once(s, 'last', () => say(s, 'Sunday. They are throwing away the key', FOE, true));
      }
      if (d && M.fetch !== d.id && s.t > d.at - 7) {
        M.fetch = d.id;
        pounce(s, FOE, (14 + s.day * 5) * push, d.x, d.y, 14);
        pounce(s, PAL, 6 + s.day * 3, d.x, d.y, 8);
        pounce(s, PAL + 1, 6 + s.day * 3, d.x, d.y, 8);
      }
      if (hers && M.swing !== s.players[FOE].siege && h) {
        M.swing = s.players[FOE].siege;
        const from = s.next;
        crowd(s, FOE, (6 + s.day * 5) * push, 1330, 700);
        Sim.order(
          s,
          FOE,
          s.troops
            .filter((t) => t.o === FOE && (t.id >= from || (!t.moving && d === undefined && t.x < 1000)))
            .map((t) => t.id),
          h.x,
          h.y,
        );
        say(s, 'The Duchess is coming with the hammer', FOE, true);
      }
      for (const o of [PAL, PAL + 1]) {
        raid(
          s,
          () => {
            const [b] = s.structs
              .filter(
                (b) =>
                  b.o === FOE &&
                  b.k === 'barracks' &&
                  (b.x !== LOCKS[0][0] || (mine && count(s, ME, b.x, b.y, 230) > 8)),
              )
              .sort(
                (a, b) =>
                  hyp(a.x - (o === PAL ? 300 : 420), a.y - (o === PAL ? 230 : 990)) -
                  hyp(b.x - (o === PAL ? 300 : 420), b.y - (o === PAL ? 230 : 990)),
              );
            return b && { n: 6 + s.day * 4, x: b.x, y: b.y, meet: o === PAL ? [700, 330] : [760, 960] };
          },
          { o },
        );
      }
      const n = LOCKS.filter((p) => ours(s, p)).length;
      if (n) tell(s, 'one', 'mason', 'That is one door. I can hear you swearing.', 'glad');
      if (n === 3) end(s, true);
      else if (s.day >= RUST) end(s, false, 'Monday. The Mason has put up shelves, and may stay.');
    },
    goal: (s) => {
      const d = RUST - s.t / DAY;
      const n = LOCKS.filter((p) => ours(s, p)).length;
      return {
        text: Sim.sieging(s, ME)
          ? `Break in, now! ${n} of 3 gatehouses`
          : `Free the Mason: ${n} of 3 gatehouses`,
        k: n / 3,
        foe: 1 - d / RUST,
        foeText: `The key goes in ${left(d)}`,
      };
    },
    marks: (s) => [
      ...LOCKS.filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 50 })),
      ...named(s, LOCKS, 'Gatehouse', 48),
    ],
    won: ['mason', 'You took your time. I put up a shelf.', 'glad'],
  },

  {
    id: 'masterpiece',
    push: 1.9,
    star: 'duchess',
    from: 'mason',
    foe: 'duchess',
    pals: ['magpie', 'mason', 'bees', 'major', 'post'],
    name: 'The masterpiece',
    task: "Take the Duchess's palace before Sunday",
    piece: 'palace',
    look: looks(['palace', [KEEP]]),
    quote: 'I built it. She never paid. So I left one weak joint. It gives on Friday.',
    how: 'Your friends march at noon: march with them. From Thursday her guard calls every morning. On Sunday the wall is mended.',
    tip: 'Meet her guard at home each morning. Then go for the palace with a full army, at noon.',
    build(color, seed, push) {
      const s = start('masterpiece', 2100, 1350, color, seed, push);
      s.nextDrop = DAY * 0.8;
      s.players[FOE].pace! *= 1.6;
      s.crown = FOE;
      s.lakes = [
        [
          ...shore([
            [1880, -60],
            [1880, 130],
            [1826, 290],
            [1880, 420],
            [1812, 560],
            [1880, 700],
            [1810, 840],
            [1730, 960],
            [1580, 1000],
            [1450, 1090],
            [1395, 1200],
            [1430, 1300],
            [1420, 1410],
          ]),
          [2500, 1800],
          [2500, -400],
        ],
      ]; // the sea behind the palace
      s.hills = [
        [...KEEP, 255],
        [1060, 850, 105],
      ];
      s.woods = [...grove(1130, 300, 60), ...grove(1330, 900, 50), ...grove(440, 640, 45)];
      base(s, ME, 240, 1080, 20);
      base(s, FOE, ...KEEP, 34 * push);
      base(s, PAL, 700, 1190, 12);
      base(s, PAL + 1, 240, 430, 14);
      base(s, PAL + 2, 660, 180, 14);
      base(s, PAL + 4, 690, 720, 12);
      const spot = (a: number, r: number): Point => [
        Math.round(KEEP[0] + cos((a * TAU) / 360) * r),
        Math.round(KEEP[1] + sin((a * TAU) / 360) * r),
      ];
      for (const a of [75, 180, 285]) {
        Sim.addStruct(s, 'castle', FOE, ...spot(a, 184));
        crowd(s, FOE, 8 * push, ...spot(a, 184));
      }
      posts(s, FOE, [spot(20, 184), spot(340, 184)]);
      wall(s, FOE, arc(...KEEP, 236, 0, 360));
      for (const [x, y, a] of [
        [960, 520, 180],
        [1610, 900, 135],
      ]) {
        posts(s, FOE, [[x, y]], 10 * push);
        wall(s, FOE, arc(x, y, 88, a - 70, a + 70));
      }
      posts(s, -1, [
        [420, 860],
        [470, 1230],
        [620, 460],
        [960, 1010],
      ]);
      Object.assign(s.players[ME].inv, { castle: 1, strike: 1 });
      return s;
    },
    step(s, dt, push) {
      const M = s.mission;
      const OLD = PAL + 3;
      const at = (b: Struct) => hyp(b.x - KEEP[0], b.y - KEEP[1]);
      const charge =
        s.troops.reduce((n, t) => n + +(t.o === ME && hyp(t.x - KEEP[0], t.y - KEEP[1]) < 560), 0) > 8; // friends go for the palace itself only beside you
      tell(s, 'hello', 'duchess', 'Visitors! Do wipe your feet, dears.', 'glad');
      if (s.day === 1) tell(s, 'key', 'magpie', 'I still have a key. Wrong door, though.');
      if (s.t > DAY * 2.2) tell(s, 'stamps', 'magpie', 'About those stamps. They were very shiny.');
      if (s.t > DAY * 2.2 + 4) tell(s, 'stamps2', 'duchess', 'You said they had all been posted!', 'cross');
      if (s.t > DAY * 2.2 + 8) tell(s, 'stamps3', 'post', 'I should have asked who they were from.');
      if (s.ev.some((e) => e.k === 'mend' && e.o === FOE)) {
        tell(s, 'mend', 'duchess', 'The Mason builds so well. I must pay them.', 'glad');
      }
      if (count(s, ME, ...KEEP, 128) > 5) {
        tell(s, 'inside', 'duchess', 'You might at least have knocked.', 'cross');
      }
      if (s.day >= 2 && hour(s) > 14) {
        once(s, 'major', () => {
          crowd(s, OLD, 18, 110, 760);
          speak(s, 'major', 'Reinforcements! Is this the palace?', 'glad');
        });
      }
      if (s.day >= 3) tell(s, 'right', 'duchess', 'Major! For once, the right house.', 'cross');
      if (s.n % 30 === 0 && hour(s) >= 12 && hour(s) < 13) {
        Sim.order(
          s,
          OLD,
          s.troops.filter((t) => t.o === OLD && !t.moving).map((t) => t.id),
          ...(charge ? KEEP : ([800, 860] satisfies Point)),
        );
      }
      if (s.day && hour(s) > 5) {
        once(s, 'parcel' + s.day, () => {
          drop(s, 'wagon', [860, 880]);
          tell(s, 'parcel', 'post', 'One wagon a day. No signature needed.', 'glad');
        });
      }
      if (s.day >= JOINT) {
        once(s, 'joint', () => {
          // three pieces of each ring, on your side, and nobody can mend them
          const weak = (x: number, y: number) => {
            const d = hyp(x - KEEP[0], y - KEEP[1]);
            const a = (atan2(y - KEEP[1], x - KEEP[0]) / TAU) * 360;
            return d < 245 && a > 145 && a < 172;
          };
          s.players[FOE].rubble = (s.players[FOE].rubble || []).filter(
            ([a, b, c, d]) => !weak((a + c) / 2, (b + d) / 2),
          );
          const gone = s.walls.filter((w) => w.o === FOE && weak((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2));
          s.walls = s.walls.filter((w) => !gone.includes(w));
          for (const w of gone) s.ev.push({ k: 'break', x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: FOE });
          speak(s, 'mason', 'There. The weak joint.', 'glad');
          say(s, 'A gap opens in the palace walls', ME, true);
        });
      }
      // From Thursday her guard marches on you every morning, more of them each time, so the war cannot be sat out
      if (s.day >= GUARD && hour(s) >= 5 && M.guard !== s.day) {
        M.guard = s.day;
        const from = s.next;
        const h = home(s, ME);
        crowd(
          s,
          FOE,
          (8 + (s.day - GUARD) * 14 + (s.day - GUARD) * (s.day - GUARD) * 4) * push,
          KEEP[0] - 290,
          KEEP[1] + 90,
        );
        if (h) {
          Sim.order(
            s,
            FOE,
            s.troops.filter((t) => t.id >= from && t.o === FOE).map((t) => t.id),
            h.x,
            h.y,
          );
        }
        say(s, 'The palace guard marches on your base', FOE, s.day === GUARD);
      }
      // And every dawn she has more people in, so that waiting costs something too
      if (s.day && hour(s) >= 4) {
        once(s, 'guests' + s.day, () => {
          crowd(s, FOE, (12 + s.day * 4) * push, ...KEEP);
          tell(s, 'guests', 'duchess', 'I have invited some guests of my own.', 'glad');
        });
      }
      // She sends a party out early. Your friends set off at noon, for whatever of hers is nearest them.
      raid(
        s,
        () => {
          const [b] = s.structs.filter((b) => ally(s, b.o, ME)).sort((a, c) => at(a) - at(c) || a.id - c.id);
          return (
            b &&
            s.day > 0 && {
              n: Math.min(40, 8 + s.day * 4) * push,
              x: b.x,
              y: b.y,
              meet: [KEEP[0] - 290, KEEP[1] + 90],
              home: 34,
            }
          );
        },
        { at: 5, go: 8 },
      );
      for (const o of [PAL + 1, PAL + 2, PAL + 4]) {
        raid(
          s,
          () => {
            const h = home(s, o); // without one nobody marches, so the order below does not matter then
            const [b] = s.structs
              .filter((b) => b.o === FOE && (charge || at(b) > 260))
              .sort(
                (a, c) =>
                  hyp(a.x - (h?.x as number), a.y - (h?.y as number)) -
                    hyp(c.x - (h?.x as number), c.y - (h?.y as number)) || a.id - c.id,
              );
            return (
              h &&
              b &&
              s.day > 0 && {
                n: 10 + Math.min(4, s.day) * 3,
                x: b.x,
                y: b.y,
                meet: [h.x + (KEEP[0] - h.x) * 0.3, h.y + (KEEP[1] - h.y) * 0.3],
                home: 6,
              }
            );
          },
          { o },
        );
      }
      flock(s, 1, { o: PAL, from: 1 });
      if (s.day === MENDED - 1) {
        once(s, 'last', () => say(s, 'Saturday. The builders come tomorrow', FOE, true));
      }
      if (s.day >= MENDED) {
        end(s, false, 'Sunday. The gap is bricked up, and everybody is sent home without cake.');
      }
    },
    goal: (s) => {
      const d = JOINT - s.t / DAY;
      const e = MENDED - s.t / DAY;
      return {
        text: "Take the Duchess's palace",
        k: s.structs.find((b) => b.x === KEEP[0] && b.y === KEEP[1])?.cap || 0,
        foe: 1 - e / MENDED,
        foeText: d > 0 ? `The weak joint gives in ${left(d)}` : `The gap is mended in ${left(e)}`,
      };
    },
    marks: (s) => named(s, [KEEP], 'Palace', 52),
    won: ['duchess', 'I only wanted everyone to visit. You were the only one who ever did, dear.'],
    prize: 'Nobody says anything. Then the Magpie turns out a pocket, and there are the stamps.',
  },
  {
    id: 'friday',
    push: 0.55,
    real: true,
    star: 'duchess',
    tune: 'duchess',
    from: 'duchess',
    foe: 'duchess',
    rivals: ['magpie', 'mason', 'bees', 'post', 'major'],
    name: 'Fridays at four',
    task: 'Be the last one standing',
    piece: 'trolley',
    quote: 'You are all invited, dears. In writing, with a stamp. Do bring your troops.',
    how: `Everyone for themselves, with everything there is: castles, wagons, the crown, and from Day ${RULES.final.late + 1} the hammer.`,
    tip: 'Let them wear each other out. Take grey posts, rob the crown, and be first at the hammer.',
    build(color, seed, push) {
      // a war like any other, on a map that is always the same
      const M = find('friday')!;
      const cast = [M.foe, ...M.rivals!];
      const s = Sim.create({
        players: 7,
        seed: 5,
        shape: 'mere',
        climate: 'mixed',
        colors: [color, ...cast.map((c) => hue(c, color))],
      });
      s.mission = { id: 'friday', said: [] };
      s.rng = seed | 0;
      return enlist(s as MissionWar<'friday'>, M, cast, push); // it has just become that mission
    },
    step(s) {
      const out = s.players.filter((p) => !p.alive).length;
      if (s.t > 4) tell(s, 'hello', 'duchess', 'You all came!', 'glad');
      if (s.t > 10) tell(s, 'jam', 'magpie', 'I brought back the teapot.', 'glad');
      if (s.t > 14) tell(s, 'chair', 'duchess', 'Same chair, dear. I kept it.', 'glad');
      if (s.t > 18) tell(s, 'lost', 'major', 'Is this the right house?');
      if (s.t > DAY) tell(s, 'letter', 'post', 'A letter for the Duchess. From me.');
      if (s.t > DAY + 4) tell(s, 'letter2', 'duchess', 'A reply! With a stamp!', 'glad');
      if (out > 1) tell(s, 'out', 'duchess', 'There is cake for whoever is out.', 'glad');
      if (s.final !== null) tell(s, 'final', 'mason', 'Mind the hammer. It is on loan.');
    },
    goal: (s) => {
      const all = s.players.slice(1);
      const on = all.filter((p) => p.alive);
      const top = [...on].sort((a, b) => Sim.strength(s, b.id) - Sim.strength(s, a.id))[0];
      const might = top ? Sim.strength(s, top.id) : 0;
      const sum = s.players.reduce((n, p) => n + (p.alive ? Sim.strength(s, p.id) : 0), 0);
      return {
        text: `Be the last one standing: ${on.length} to go`,
        k: 1 - on.length / all.length,
        foe: might / (sum || 1),
        foeText: top ? `Strongest rival: ${top.short}` : 'Nobody else is left',
      };
    },
    marks: () => [],
    won: ['duchess', 'Oh, well played! Same time next week?', 'glad'],
    prize: 'That is everything there is to know. Now try it on strangers: a single war, or your friends.',
  },
];

// The story comes in five chapters. Each starts with the mission named here.
const CHAPTERS: Partial<Record<MissionId, string>> = {
  crates: 'Small favours',
  honey: 'Good neighbours',
  siege: 'Notice to quit',
  mail: 'Old letters',
  masterpiece: 'At home',
};
/** The chapter that a mission belongs to. */
const chapter = (id: string): string =>
  MISSIONS.slice(0, index(id) + 1).reduce((c, m) => CHAPTERS[m.id] || c, '');
/** The mission with this id. None, if a save names one that is no more. */
const find = (id: string): MissionDefinition | undefined => MISSIONS.find((m) => m.id === id);
/** Whether this war is a mission. For the compiler: looking at `s.mission` by itself does not make a `State` a `MissionWar`. */
const isMissionWar = <War extends SeenWar>(s: War): s is War & { mission: Mission } => !!s.mission;
/** The mission being played, or saved. main.ts opens no save whose mission is no more. */
const of = (s: Pick<MissionWar, 'mission'>): MissionDefinition => find(s.mission.id)!;
/** The place of a mission in the story, from 0. */
const index = (id: string): number => MISSIONS.findIndex((m) => m.id === id);
/** Whether a mission can be played: it is won, or the one before it is. */
const open = (id: string, done: Wins): boolean => {
  const i = index(id);
  return !!done[id] || i === 0 || !!done[MISSIONS[i - 1].id];
};
/** The mission after this one, if there is one. */
const next = (id: string): MissionDefinition | undefined => MISSIONS[index(id) + 1];
// `people`: who the player has come across, in order, with what is said of them now and where they stand
function people(done: Wins): Acquaintance[] {
  const all: CharacterId[] = [];
  for (const m of MISSIONS) {
    if (open(m.id, done)) {
      for (const c of [m.from, m.foe, ...(m.pals || m.rivals || [])]) if (!all.includes(c)) all.push(c);
    }
  }
  return all.map((id) => {
    const [, side, text] = CAST[id].lore.filter(([m]) => !m || done[m]).pop()!;
    return { id, side, text, ...CAST[id] };
  });
}
/** A mission ready to play, with all that friends have taught the player by then. */
function build(
  id: string,
  { color = 0, seed = 1, done = {}, form = 0, push = find(id)!.push * (1 + form * STEP) }: BuildOptions = {},
): MissionWar {
  const s = find(id)!.build(color, seed, push);
  s.mission.push = push;
  for (const m in GIFTS) if (done[m] && index(m) < index(id)) Object.assign(s.players[ME], GIFTS[m]);
  return s;
}
/**
 * Goes on with the script by `dt` seconds. It comes after the steps of the computer players and of the simulation. Only for a war with a `mission`:
 * whoever calls it has looked, but TypeScript does not take a `State` for a `MissionWar` because of that, so it is not asked for here.
 */
function step(s: State, dt: number): void;
function step<War extends MissionWar>(s: War, dt: number): void {
  if (s.over !== null) return;
  const M = of(s);
  if (!s.players[ME].alive) return end(s, !!s.mission.turned); // friends do not fight on without you, but a bridge once taken is won
  if (M.pals && s.players[PAL].team === ME) once(s, 'join', () => s.ev.push({ k: 'join', o: PAL }));
  chat(s);
  if (M.foe === 'mason' && !s.mission.turned) leave(s);
  M.step(s, dt, s.mission.push || 1); // a mission saved before it had its own push
}
// The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home.
function leave(s: MissionWar) {
  const M = s.mission;
  M.own ||= s.structs.filter((b) => b.o === FOE).map((b) => b.id);
  for (const e of [...s.ev]) {
    if (e.k === 'take' && e.o === FOE && !M.own.includes(e.id)) {
      const b = s.structs.find((q) => q.id === e.id);
      if (b) {
        b.o = Sim.NOBODY;
        b.spawn = 0;
      }
      if (home(s)) {
        Sim.order(
          s,
          FOE,
          s.troops.filter((t) => t.o === FOE && hyp(t.x - e.x, t.y - e.y) < 130).map((t) => t.id),
          home(s)!.x,
          home(s)!.y + 60,
        );
      }
      tell(s, 'shoddy', 'mason', 'Shoddy work. Leave it.');
    }
  }
}
/** Whose set of music plays, a key of `SETS` in songs.ts. */
const tune = (s: MissionWar): CharacterId =>
  s.mission.tune || of(s).tune || (s.players[FOE].mind as CharacterId); // in a mission everybody but the player is a character
/** How the mission is going, for the panel at the top. */
const goal = (s: MissionWar): Goal => of(s).goal(s);
/** What a building or a crate looks like in this mission, if not like itself. */
const look = (s: MissionWar, b: Struct | Drop): Costume | false | undefined => of(s).look?.(s, b);
/** The tower that is going up, unless it stands already. */
const site = (s: MissionWar): Site | false | undefined =>
  !s.structs.some((b) => b.x === HILL[0] && b.y === HILL[1] && of(s).look?.(s, b)) && of(s).site?.(s);
/** What to point out on the map now. */
const marks = (s: MissionWar): Mark[] => of(s).marks(s);
export {
  chapter,
  tune,
  MISSIONS,
  CAST,
  BANTER,
  quote,
  form,
  build,
  step,
  find,
  isMissionWar,
  of,
  open,
  next,
  people,
  hue,
  index,
  goal,
  look,
  site,
  marks,
};
