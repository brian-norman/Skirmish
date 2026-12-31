import * as AI from './ai.ts';
import * as Campaign from './campaign.ts';
import type { CharacterId, Mood, Speech } from './campaign/state.ts';
import * as Coach from './coach.ts';
import type { NoteId, SlipKind } from './coach/types.ts';
import { expose } from './debug.ts';
import * as Faces from './faces.ts';
import * as Guide from './guide.ts';
import type { Elements } from './main/elements.ts';
import type {
  CardOnScreen,
  CoachOnScreen,
  Drawing,
  Fling,
  Intro,
  Joint,
  LessonOnScreen,
  MapPress,
  OnlineView,
  Pinch,
  Prefs,
  Press,
  SavedLesson,
  SavedLodge,
  SavedMission,
  SavedTicket,
  SavedWar,
  Saves,
  WheelZoom,
  Won,
} from './main/types.ts';
import { Music } from './music.ts';
import { Net } from './net.ts';
import type { Why } from './net.ts';
import type { Level, Mode, SeatRow } from './protocol.ts';
import * as Render from './render.ts';
import type { Camera, Mark, PieceGhost, PlannedWall, View, WallGhost } from './render/types.ts';
import type { SeenEvent } from './seen.ts';
import * as Sim from './sim.ts';
import type {
  CoachedWar,
  Command,
  DropKind,
  MissionWar,
  Obstacle,
  Piece,
  PlayerId,
  Point,
  Rubble,
  SavedState,
  Segment,
  State,
  Troop,
  TroopId,
  Wall,
} from './sim/types.ts';
import { Stats } from './stats.ts';
import type { War } from './stats.ts';
import * as Lesson from './tutorial.ts';

declare global {
  /** The script `freshness` in index.html puts it there. */
  var gameStarted: (() => void) | undefined;
}

// An element of the page by its id. `as`: all of these are there, as main/elements.ts says, and a test looks whether it is right.
const $ = <Id extends keyof Elements>(id: Id) => document.getElementById(id) as unknown as Elements[Id];
const { RULES } = Sim;
const { LINES } = Render;
const cv = $('map');
const g = cv.getContext('2d')!;
const STEP = 1 / 30;
const SAVE = 'skirmish.v1';
const PREF = 'skirmish.prefs';
const MSAVE = 'skirmish.mission';
const WON = 'skirmish.campaign';
const LSAVE = 'skirmish.lesson';
const FSAVE = 'skirmish.first';
const RSAVE = 'skirmish.room';
const HSAVE = 'skirmish.host';
// the game used to be called Terminus: bring along wars and settings saved under that name
try {
  for (const k of ['v1', 'prefs']) {
    const was = localStorage.getItem('terminus.' + k);
    if (was === null) continue;
    if (localStorage.getItem('skirmish.' + k) === null) localStorage.setItem('skirmish.' + k, was);
    localStorage.removeItem('terminus.' + k);
  }
} catch {}
const store = {
  // Taken at its word: only what an older version may have left out is looked at, where it is used. Null when there is nothing.
  get<Key extends keyof Saves>(k: Key): Saves[Key] | null {
    try {
      return JSON.parse(localStorage.getItem(k)!); // null is read as null
    } catch {
      return null;
    }
  },
  set<Key extends keyof Saves>(k: Key, v: Saves[Key] | null) {
    try {
      v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};
const prefs = { color: 0, rivals: 3, level: 'normal', tips: 0, sound: true, ...store.get(PREF) } as Prefs; // the lines that say `prefs.… ??=` add the rest
prefs.learnt ??= 0; // 1 after the basics of the first war, 2 after the practice map
prefs.wars ??= prefs.tips || store.get(SAVE) || store.get(WON) ? 9 : 0; // wars started: the first is easy, the first few open with the goal

const KIT: Record<Piece, { name: string; about: string }> = {
  barracks: { name: 'Barracks', about: `Trains a troop every ${RULES.barracks.spawnHours} hours` },
  castle: { name: 'Castle', about: 'Nearby troops roll an extra die and keep the best' },
  wall: { name: 'Walls', about: 'Your troops walk through. Rivals must break them' },
  strike: { name: 'Airstrike', about: 'Hits half of everyone in the ring, yours too. Flattens walls' },
};
// A short buzz, on phones that have one. Never more than one at a time.
let buzzed = 0;
const buzz = (p: number | number[]) => {
  const t = performance.now();
  if (demo || view.calm || t - buzzed < 45) return;
  buzzed = t;
  try {
    navigator.vibrate?.(p);
  } catch {}
};
const { icon } = Render;
// Rows of choices, asked in the menu and again in a room: colours, and names or numbers along a line
const inks = (id: 'inks' | 'frInks', name: string, tag: string) =>
  ($(id).innerHTML = LINES.map(
    (l, i) =>
      `<input type="radio" name="${name}" id="${tag}${i}" value="${i}" style="--c:${l.c};--t:${l.on}" aria-label="${l.name}">`,
  ).join(''));
type Stop = [value: string | number, label: string | number];
const stops = (id: 'rivals' | 'levels' | 'frBots' | 'frLevels' | 'frModes', name: string, list: Stop[]) =>
  ($(id).innerHTML = list
    .map(([v, t]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}">${t}</label>`)
    .join(''));
const HOW: Stop[] = [
  ['easy', 'Easy'],
  ['normal', 'Normal'],
  ['hard', 'Hard'],
];

/** The practice map, while it is played. */
let lesson: LessonOnScreen | null = null;
/** The first war, while it is played. Then `s.coach` is there, and `s` a `CoachedWar`. */
let coach: CoachOnScreen | null = null;
/** Where the camera glides to by itself. */
let glide: Camera | null = null;
/** The war on the screen. `toMenu` puts the first one here before anything but `resize` needs it. */
let s: State;
let level: Level = 'normal';
/** The menu is up, and the war is only there to look at. */
let demo = true;
let speed = 1;
let acc = 0;
let endShown = false;
let ended = false;
let W = 0;
let H = 0;
let dpr = 1;
const cam: Camera = { x: 0, y: 0, z: 1 };
/** Who we are in `s.players`. */
let ME: PlayerId = 0;
/** The online war, while there is one. */
let net: OnlineView | null = null;
/** What stats.ts is told about this one. Null when it is not counted. */
let war: War | null = null;
const view: View = {
  cam,
  sel: new Set(),
  pings: [],
  me: null,
  gather: null,
  ghost: null,
  night: false,
  lerp: 1,
  now: 0,
  calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
};

// ---- camera ------------------------------------------------------------------
const wx = (x: number) => (x - W / 2) / cam.z + cam.x;
const wy = (y: number) => (y - H / 2) / cam.z + cam.y;
const fitZ = () => Math.min(W / (s.w + 60), H / (s.h + 60));
function clampCam() {
  cam.z = Math.max(fitZ() * 0.85, Math.min(2.6, cam.z));
  cam.x = Math.max(0, Math.min(s.w, cam.x));
  cam.y = Math.max(0, Math.min(s.h, cam.y));
}
const looked = () => {
  intro = null;
  if (coach && ++coach.way > 7) coach.looked = true;
};
let fling: Fling | null = null;
let wheel: WheelZoom | null = null; // the map keeps some speed when let go; the wheel zooms in smoothly
function zoomAt(x: number, y: number, k: number) {
  glide = fling = null;
  looked();
  const a = wx(x);
  const b = wy(y);
  cam.z *= k;
  clampCam();
  cam.x = a - (x - W / 2) / cam.z;
  cam.y = b - (y - H / 2) / cam.z;
  clampCam();
}
function resize() {
  W = innerWidth;
  H = innerHeight;
  view.top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 0;
  dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = W * dpr;
  cv.height = H * dpr;
  if (s) demo ? frameDemo() : intro && !intro.from ? overview() : clampCam();
}
function frameDemo() {
  // keep the live battle, or the mission's map, clear of the menu panel
  const tall = W <= 640;
  const mw = tall ? 0 : Math.min(430, W * 0.46);
  const mh = tall
    ? Math.min(
        H * 0.86,
        $('menu').offsetHeight ||
          $('friends').offsetHeight ||
          $('rules').offsetHeight ||
          $('campaign').offsetHeight,
      )
    : 0;
  if (s.mission) {
    // a map to look over before playing it: all of it, in the space that is left
    const top = view.top || 0;
    cam.z = Math.min((W - mw) / (s.w + 60), (H - mh - top) / (s.h + 60));
    cam.x = s.w / 2 - mw / 2 / cam.z;
    cam.y = s.h / 2 + (mh - top) / 2 / cam.z;
    return;
  }
  cam.z = tall ? Math.max(0.5, (H - mh) / s.h) : Math.max((W - mw) / s.w, H / s.h);
  cam.x = s.w / 2 - mw / 2 / cam.z;
  cam.y = s.h / 2 + mh / 2 / cam.z;
}
// A new war opens on the whole map, then flies home. Moving the map yourself ends that; giving an order only puts it off.
let intro: Intro | null = null;
let hush: (() => void)[] | null = null; // big words that would cover the whole map, kept until the look at it is over
const later = (f: () => void) => {
  if (hush) hush.push(f);
  else f();
};
function overview() {
  cam.z = fitZ();
  cam.x = s.w / 2;
  cam.y = s.h / 2;
  clampCam();
}
function survey() {
  overview();
  intro = { till: view.now + 2.2, from: null, at: 0 };
  hush = [];
  tip();
}
function flyHome(dt: number) {
  // only while there is an `intro`
  if (press || pinch || tool || view.ghost || view.sel.size) {
    intro = { till: Math.max(intro!.till, view.now + 0.8), from: null, at: 0 };
    return;
  }
  if (view.now < intro!.till) return;
  const a = (intro!.from ||= { ...cam });
  intro!.at = view.calm ? 1 : Math.min(1, intro!.at + dt / 1.5);
  goHome();
  const b = { ...cam };
  const k = intro!.at * intro!.at * (3 - 2 * intro!.at);
  if (intro!.at === 1) {
    intro = null;
    return;
  }
  cam.z = a.z * Math.pow(b.z / a.z, k); // an even zoom, and one spot on the screen stays put while the rest grows away from it
  const left = Math.abs(b.z / a.z - 1) < 0.05 ? 1 - k : (1 / cam.z - 1 / b.z) / (1 / a.z - 1 / b.z);
  cam.x = b.x + (a.x - b.x) * left;
  cam.y = b.y + (a.y - b.y) * left;
}
function goHome() {
  const b = s.structs.find((b) => b.k === 'base' && b.o === ME);
  cam.z = Math.max(fitZ(), Math.min(1.15, Math.max(0.62, Math.min(W, H) / 760)));
  if (b) {
    cam.x = b.x;
    cam.y = b.y;
  }
  clampCam();
}

// ---- starting and stopping -----------------------------------------------------
function palette(mine: number, n: number) {
  return [mine, ...LINES.map((_, i) => i).filter((i) => i !== mine)].slice(0, n);
}
function tint(c: number) {
  document.documentElement.style.setProperty('--me', LINES[c].c);
  document.documentElement.style.setProperty('--on', LINES[c].on);
  $('menu').toggleAttribute('data-dark-on', LINES[c].on !== '#fff');
  $('inkName').textContent = LINES[c].name;
}
const seed = () => Math.floor(Math.random() * 1e9);
function reset() {
  $('endNote').textContent = '';
  more(false);
  $('rules').hidden = true;
  notes = [];
  intro = hush = null;
  fling = wheel = null;
  view.trail = view.goal = view.touch = view.duel = view.names = null;
  lesson = coach = null;
  $('finger').hidden = true;
  $('lessonSkip').classList.remove('next');
  $('paused').hidden = $('away').hidden = true;
  view.marks = [];
  glide = null;
  $('lesson').hidden = true;
  nudge();
  view.sel = new Set();
  view.pings = [];
  view.gather = view.ghost = null;
  tool = null;
  acc = 0;
  endShown = ended = false;
  Render.clear();
}
function toMenu() {
  if (!demo) save();
  if (net) {
    net = null;
    Net.close();
  }
  ME = 0;
  demo = true;
  view.me = null;
  speed = 1;
  s = Sim.create({ players: 4, seed: seed(), human: false, colors: palette(prefs.color, 4) });
  for (let i = 0; i < 30 * 40; i++) {
    Sim.step(s, STEP);
    AI.step(s, STEP, 'hard');
    s.ev.length = 0;
  }
  reset();
  $('hud').hidden = $('dawn').hidden = $('end').hidden = true;
  $('friends').hidden = $('campaign').hidden = true;
  $('menu').hidden = false;
  tint(prefs.color);
  home();
}
// The menu leads with one thing: whatever was left behind, else the first war, else the campaign. The rest is smaller, and what a war needs to know is asked only once you want one.
function home() {
  type Offered = [name: string, more: string, offered: unknown];
  type Choice = 'rejoin' | 'resume' | 'firstBtn' | 'learn' | 'campaignBtn' | 'soloBtn' | 'friendsBtn';
  const mine = hosted();
  const room = mine || away();
  const old = store.get(SAVE);
  const begun = store.get(FSAVE);
  const left = halfway();
  const done = won();
  const on = under();
  const next = Campaign.MISSIONS.find((m) => !done[m.id]);
  const tried = !!on || !!done[Campaign.MISSIONS[0].id];
  const novice = !prefs.learnt && prefs.wars <= 3 && !tried;
  const lead: Choice = room
    ? 'rejoin'
    : old
      ? 'resume'
      : begun
        ? 'firstBtn'
        : left
          ? 'learn'
          : novice
            ? 'firstBtn'
            : on || next
              ? 'campaignBtn'
              : 'soloBtn';
  const all: Record<string, Offered> = {
    // what it says, a line below it when it leads, and whether it is a choice at all or only a link at the foot
    rejoin: [
      `${mine ? 'Back to' : 'Rejoin'} room ${room?.code}`,
      mine ? 'You are the host' : 'Take your colour back',
      room,
    ],
    resume: ['Resume war', `You left on day ${(old?.s.day as number) + 1}`, old], // without one nobody sees it
    firstBtn: [
      begun ? 'Resume first war' : 'Learn to play',
      begun ? `You left on day ${begun.s.day + 1}` : 'A real war, with a little help',
      begun || novice,
    ],
    learn: [
      left ? 'Resume practice' : 'Practice tactics',
      left ? 'Pick up where you left off' : 'Forests, hills, crates and more',
      left || prefs.learnt === 1,
    ],
    campaignBtn: [
      'Campaign',
      on
        ? `Continue “${Campaign.of(on.s).name}”`
        : tried && next
          ? `Next: “${next.name}”`
          : `A story in ${Campaign.MISSIONS.length} missions`,
      true,
    ],
    soloBtn: ['Single war', 'Pick your rivals and go', true],
    friendsBtn: ['Play with friends', '', true],
  } satisfies Record<Choice, Offered>;
  const ids = [lead, ...Object.keys(all).filter((k) => k !== lead && all[k][2])];
  const el = Object.fromEntries(
    [...Object.keys(all), 'relearn', 'guideBtn'].map((k): [string, HTMLButtonElement] => [
      k,
      $(k as Choice | 'relearn' | 'guideBtn'),
    ]),
  ); // looked up first: moving one group takes the other off the page for a moment
  for (const k in all) {
    const b = el[k];
    const [name, more] = all[k];
    b.hidden = !all[k][2] && (k !== 'learn' || novice) && k !== 'firstBtn';
    b.className = k === lead ? 'go' : ids.includes(k) ? 'pill' : '';
    if (!b.hidden) b.replaceChildren(tag('b', name), ...(k === lead ? [tag('small', more)] : []));
  }
  el.relearn.hidden = !left;
  $('choices').replaceChildren(...ids.map((k) => el[k]));
  $('links').replaceChildren(
    ...Object.keys(el)
      .filter((k) => !ids.includes(k))
      .map((k) => el[k]),
  ); // moved, not only restyled, so the keyboard meets them in the same order
  $('setupSay').textContent = old
    ? `This replaces the war you left on day ${old.s.day + 1}.`
    : 'Every rival is out for themselves.';
  setup(false);
}
function setup(on: boolean) {
  $('home').hidden = on;
  $('setup').hidden = !on;
  $('menu').scrollTop = 0;
  frameDemo();
}
function begin(state: SavedState, lv: Level, sp = 1) {
  s = Sim.fit(state);
  s.ev = [];
  $('news').replaceChildren();
  level = lv;
  demo = false;
  war = null;
  if (!net) ME = 0;
  view.me = ME;
  reset();
  view.names = net?.names || null;
  if (s.coach) coach = { way: 0, on: null };
  tint(s.players[ME].color);
  setSpeed(sp);
  document.body.toggleAttribute('data-teams', !!s.teams);
  $('speed').hidden = !!net;
  $('netNote').hidden = true;
  $('friends').hidden = $('campaign').hidden = $('menu').hidden = $('dawn').hidden = $('end').hidden = true;
  $('hud').hidden = false;
  goHome();
  Music.accent('begin');
  $('goal').hidden = !s.mission;
  hud(true);
  tip();
}
const resume = (o: SavedWar) => {
  begin(o.s, o.level);
  war = o.war || null;
}; // a war saved by an older version is not counted
const packed = (): SavedWar => ({ s: { ...s, ev: [] }, level, war });
function counted(mode: War['mode'], people = 1, id?: string | null) {
  war = Stats.start({
    mode,
    people,
    rivals: s.players.length - 1,
    level: people < s.players.length && !s.mission ? level : null,
    mission: s.mission?.id ?? null,
    ...(id && { war: id }),
  });
  save();
} // saved at once, so a war resumed after a crash is still the same one
// An online war is kept too: the way back into the room, and the war itself in case nobody is left there.
const away = () => {
  const o = store.get(RSAVE);
  return o?.go && o.code && Date.now() - o.saved < 6 * 36e5 ? o : null;
};
// And so is a room whose war has not begun, for its host.
const hosted = () => {
  const o = store.get(HSAVE);
  return o?.code && o.key && Date.now() - o.saved < 3 * 36e5 ? o : null;
};
function saveRoom() {
  if (net!.cut) return;
  if (s.over !== null || (!s.players[ME].alive && !s.teams)) return store.set(RSAVE, null);
  const t = Net.ticket;
  if (t) store.set(RSAVE, { ...t, war, saved: Date.now() });
}
const slot = () => (lesson ? LSAVE : s.mission ? MSAVE : s.coach ? FSAVE : SAVE);
function save() {
  if (lesson) saveLesson();
  else if (net) saveRoom();
  else if (!demo) store.set(slot(), s.over === null && s.players[ME].alive ? packed() : null);
}

// ---- heads-up display ------------------------------------------------------------
{
  const a = (RULES.evening / 24) * Math.PI * 2;
  $('dusk').setAttribute(
    'd',
    `M50 50L${50 + 41.5 * Math.sin(a)} ${50 - 41.5 * Math.cos(a)}A41.5 41.5 0 0 1 50 8.5Z`,
  );
} // the hours of night, up to the new day
$('ticks').innerHTML = Array.from(
  { length: 12 },
  (_, i) =>
    `<line class="tick" x1="50" y1="${i % 3 ? 14 : 12}" x2="50" y2="${i % 3 ? 16 : 20}" transform="rotate(${i * 30} 50 50)"/>`,
).join('');
$('tray').innerHTML = (Object.keys(KIT) as Piece[]) // it has no others
  .map(
    (k) =>
      `<button type="button" data-k="${k}" id="t-${k}">${icon(k)}<span>${KIT[k].name}</span><b>0</b></button>`,
  )
  .join('');
let last = '';
let hand = '';
// Every computer in an ordinary war has a way of its own (TEMPERS in ai.ts). Few enough to remember are introduced at the start; tapping a colour at the top tells you again.
const nature = (i: PlayerId) => {
  const p = s.players[i];
  return (p.ai && !Sim.tale(s) && !s.coach && !lesson && AI.TEMPERS[p.temper!]) || null;
};
function meetRivals() {
  AI.meet(s);
  const all = s.players.filter((p) => nature(p.id));
  const say = all.map((p) => `${called(p.id)} is ${nature(p.id)!.is}`).join('. ');
  if (all.length && all.length < 4) later(() => news(say));
} // worked out now: by the time it is said, somebody may have taken a seat back
const mate = (i: PlayerId) => i !== ME && Sim.ally(s, i, ME); // on your team, but not you
function hud(force?: boolean) {
  const turn = `rotate(${Math.round(((s.t / RULES.daySeconds) % 1) * 720) / 2} 50 50)`;
  if (turn !== hand) $('hand').setAttribute('transform', (hand = turn)); // finer steps cannot be seen, and each costs the page a repaint
  const n = s.players.map(() => 0);
  for (const t of s.troops) n[t.o]++;
  const me = s.players[ME];
  const k = [
    n,
    s.day,
    me.inv.barracks,
    me.inv.castle,
    me.inv.wall,
    me.inv.strike,
    view.sel.size,
    tool,
    s.crown,
    s.players.map((p) => [p.alive, p.stand, Sim.sieging(s, p.id)]),
    s.final !== null,
    coach && Object.values(Coach.screen(s as CoachedWar)),
  ].join();
  if (k === last && !force) return;
  last = k;
  $('dayName').textContent = Sim.DAYS[s.day % 7];
  $('dayNo').textContent = `Day ${s.day + 1}`;
  if ($('powers').childElementCount !== s.players.length || force) {
    $('powers').innerHTML = s.players
      .map(
        (p) =>
          `<button type="button" data-p="${p.id}" style="--c:${LINES[p.color].c}"><i></i><em></em><span></span></button>`,
      )
      .join('');
  }
  $('powers').classList.toggle('named', !!net);
  $('powers').classList.toggle('many', s.players.length > (s.mission ? 2 : 5)); // the goal needs the room
  s.players.forEach((p, i) => {
    const b = $('powers').children[i];
    b.className =
      (p.alive ? '' : 'out ') +
      (i === ME ? 'me ' : mate(i) ? 'mate ' : '') +
      (s.crown === i ? 'crown ' : '') +
      (p.stand ? 'stand' : '');
    b.children[1].textContent = (i !== ME && (net?.names[i] || p.short)) || '';
    b.lastChild!.textContent = i === ME ? `${n[i]}/${Sim.housing(s, ME)}` : String(n[i]);
    b.classList.toggle('siege', Sim.sieging(s, i));
    b.setAttribute(
      'aria-label',
      `${net?.names[i] || p.name ? (net?.names[i] || p.name) + ', ' : ''}${LINES[p.color].name}${i === ME ? ', you' : mate(i) ? ', on your team' : ''}${nature(i) ? ', ' + nature(i)!.is : ''}: ${p.alive ? n[i] + ' troops' : 'defeated'}${s.crown === i ? ', wears the crown' : ''}${p.stand ? ', last stand' : ''}${Sim.sieging(s, i) ? ', siege power' : ''}`,
    );
  });
  const has: Partial<Coach.Screen> = coach ? Coach.screen(s as CoachedWar) : {};
  $('powers').classList.toggle('later', has.powers === false);
  $('hud')
    .querySelector('.date')!
    .classList.toggle('later', has.date === false);
  $('allBtn').classList.toggle('later', has.all === false);
  $('concede').hidden = s.final === null || !me.alive || s.over !== null || !!lesson;
  for (const b of $('tray').children) {
    const q = me.inv[b.dataset.k];
    if (q > +b.lastChild!.textContent!) {
      const c = b.lastChild as HTMLElement; // the <b> with the number
      c.classList.remove('up');
      void c.offsetWidth;
      c.classList.add('up');
    }
    b.lastChild!.textContent = String(q);
    b.disabled = !q;
    b.hidden = b.dataset.k === 'strike' ? !q : has[b.dataset.k] === false;
    b.setAttribute('aria-pressed', String(tool === b.dataset.k));
    b.setAttribute('aria-label', `${KIT[b.dataset.k].name}, ${q} left`);
  }
  $('selChip').hidden = !view.sel.size;
  $('selChip').textContent = `${view.sel.size} selected ×`;
  $('selChip').setAttribute('aria-label', `${view.sel.size} selected, clear`);
  $('allBtn').hidden = !!view.sel.size;
}
let before = 1; // the speed to go back to after a pause
function setSpeed(v: number) {
  speed = v;
  if (v) before = v;
  for (const b of $('speed').children) {
    const on = +b.dataset.v! === v;
    b.setAttribute('aria-pressed', String(on));
    if (on) {
      $('pace').hidden = v === 1;
      $('pace').innerHTML = b.firstElementChild!.outerHTML;
      $('moreBtn').setAttribute(
        'aria-label',
        'Menu, speed and sound' + (v === 1 ? '' : `, now on ${b.textContent.trim().toLowerCase()}`),
      );
    } // folded away, a war standing still must say why
  }
}
const pace = (v: number) => {
  if (v !== speed) Music.touch(!v ? 'halt' : v > speed ? 'faster' : 'slower');
  setSpeed(v);
};
const togglePause = () => {
  if (net) return;
  pace(speed ? 0 : before);
};
// Here and below, `e.target as Element`: these events only come from elements.
$('speed').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (b) pace(+b.dataset.v!);
};
$('powers').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  const q = s.structs.find((x) => x.k === 'base' && x.o === +b.dataset.p!);
  if (q) {
    fling = intro = null;
    glide = { x: q.x, y: q.y, z: cam.z };
  }
  const who = +b.dataset.p!;
  const way = s.players[who].alive && nature(who);
  if (way) news(`${called(who)} is ${way.is}. ${way.way}`, who);
};
const release = () => {
  if (view.sel.size) Music.touch('release');
  view.sel = new Set();
};
$('selChip').onclick = release;
const selectAll = () => {
  tool = null;
  const all = s.troops.filter((t) => t.o === ME);
  view.sel = new Set(all.map((t) => t.id));
  Render.hop(all, view.now);
  Music.touch('gather', 7);
  buzz(10);
  did(0);
};
// The rules, over the menu or over a war. Alone, the war waits; online it goes on, so anything that needs an answer closes them.
let opener: HTMLElement | null = null;
function rules(on: boolean) {
  if ($('rules').hidden === !on) return;
  $('rules').hidden = !on;
  if (demo) $('menu').hidden = on;
  if (on) {
    opener = demo ? $('guideBtn') : $('moreBtn');
    more(false);
    if (!demo) {
      press = null;
      ptrs.clear();
      pinch = null;
      tool = null;
      view.gather = view.ghost = null;
      keys.clear();
    }
    if (!$('guide').firstChild) Guide.fill($('guide'));
    $('rulesBack').textContent = demo ? 'Back' : 'Close';
    $('rules').scrollTop = 0;
    $('rules').focus({ preventScroll: true });
  } else opener!.focus({ preventScroll: true });
}
$('guideBtn').onclick = $('rulesBtn').onclick = () => rules(true);
$('rulesBack').onclick = () => rules(false);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('rules').hidden) {
    e.stopImmediatePropagation();
    rules(false);
  }
});
$('allBtn').onclick = selectAll;
$('menuBtn').onclick = toMenu;
const sure = (on: boolean) => {
  $('concede').classList.toggle('sure', on);
  $('concede').textContent = on ? 'Tap again to concede' : 'Concede';
};
const more = (on: boolean) => {
  sure(false);
  $('more').hidden = !on;
  $('moreBtn').setAttribute('aria-expanded', String(on));
};
$('moreBtn').onclick = () => more($('more').hidden as boolean); // nothing here is hidden "until found", which DOM allows too
// Giving up takes two taps, and is only offered in the endgame
$('concede').onclick = () => {
  if (!$('concede').classList.contains('sure')) return sure(true);
  if (act(['yield'])) more(false);
};
addEventListener(
  'pointerdown',
  (e) => {
    if (!$('more').hidden && !(e.target as Element).closest('#more,#moreBtn')) more(false);
  },
  true,
); // any touch elsewhere folds it away

// Tips move on when you do the thing.
const TIPS = [
  'Press and hold near your troops to gather them',
  'Now tap anywhere on the map to send them',
  'Drag a barracks from the tray onto open ground',
  'Grey posts belong to no one. Keep troops beside one until its dial fills',
  'Take a rival base the same way. Break their gate first',
  'A run-up or a hit from behind rolls an extra die. Attack from two sides',
];
// Notes explain a thing the first time you meet it, in whatever order that happens. Each is shown once ever.
const NOTES: Record<NoteId, string> = {
  wood: 'Forest: rivals cannot see your troops in here until they are close',
  hill: 'Hill: whoever stands on a higher ring rolls an extra die, and climbing is slow',
  river: 'River: slow to wade, and no extra die in the water. Troops use a bridge when that is quicker',
  lake: 'Deep water: nobody can cross a lake or the sea. Troops walk round by themselves, so narrow ground between shores is worth holding',
  wagon:
    'Too heavy to open here. Stand by the wagon and your troops walk it home, unless rivals rob them on the way',
  bar: "A wall holds your wagon up until its troops break through. It works on rivals' wagons too",
  crate: 'A supply crate is falling. Keep troops inside its ring, and rivals out, until it opens',
  crown: 'The crown marks the strongest player. Take one of their buildings and fresh troops join you',
  behind: 'You are behind, so your buildings train a little faster until you catch up',
  final:
    'The endgame has begun. Takeovers are twice as fast, and even walls round a base crumble. You can concede from the menu under the clock',
  siege: `Whoever holds the siege crate's ring gets ${RULES.final.troops} troops and a day of siege power: walls fall much faster`,
  dice: 'Every fight is a roll of the dice, and the higher number lives. An extra die means the best of two rolls counts',
  twice:
    'A golden die: your troops had two reasons for an extra die, like a castle and a hill, so they win ties too',
  walls: 'Your troops are breaking a rival wall. The more of them, the faster it falls',
  team: "Teammates share castles and what they see, walk through each other's walls and help each other's troops nearby. Those edged in your colour are on your team",
  full: `No room for more troops. Each barracks makes room for ${RULES.barracks.houses} more`,
};
prefs.seen ??= prefs.tips >= 11 ? Object.keys(NOTES) : [];
let notes: NoteId[] = [];
let lookAt = 0;
const seen = (k: NoteId | undefined) => {
  if (NOTES[k!] && !prefs.seen.includes(k!)) {
    prefs.seen.push(k!); // nobody has a line for undefined
    store.set(PREF, prefs);
  }
};
const note = (k: NoteId) => {
  if (
    coach &&
    (Coach.learning(s) || Coach.CUES.some((c) => c.note === k && s.coach!.told[c.id] === undefined))
  ) {
    return;
  }
  if (!prefs.seen.includes(k) && !notes.includes(k)) {
    notes.splice(
      k === 'crate' || k === 'siege' || k === 'wagon' || k === 'bar' || k === 'twice' ? 1 : notes.length,
      0,
      k,
    );
    if (notes.length === 1) tip();
  }
}; // a crate does not wait, nor does a golden die, so their lines go next
function meet() {
  // what are your troops standing on?
  for (const t of s.troops) {
    if (t.o === ME) {
      if (t.land === Sim.WOOD) note('wood');
      if (t.high) note('hill');
      if (Sim.inWater(s, t.x, t.y) || Sim.onBridge(s, t.x, t.y)) note('river');
      if ((s.lakes.length || s.coast.length) && Sim.shoreDist(s, t.x, t.y) < 34) note('lake');
    }
  }
  if (s.drops.some((d) => d.bar && d.capBy === ME)) note('bar');
  if (Sim.troopCount(s, ME) >= Sim.housing(s, ME)) note('full');
  if (s.players[ME].spur >= RULES.behind.most) note('behind');
}
let tipAt = 0;
function tip() {
  if (coach && !$('lesson').hidden) {
    $('hint').hidden = true;
    return;
  }
  const say = NOTES[notes[0]] || (!coach && TIPS[prefs.tips]);
  if (notes[0]) seen(notes[0]);
  $('hint').hidden = !say || !!hush;
  if (say) $('hintText').textContent = say;
  tipAt = view.now;
}
function did(i: number) {
  if (demo || lesson || coach || prefs.tips !== i) return;
  prefs.tips++;
  store.set(PREF, prefs);
  tip();
}
$('hintX').onclick = () => {
  prefs.tips = 99;
  prefs.seen = Object.keys(NOTES);
  notes = [];
  store.set(PREF, prefs);
  tip();
};

// ---- news: big moments, in words -----------------------------------------------------------
const PRIZE: Record<DropKind, string> = {
  wagon: 'Wagon',
  siege: 'Siege power',
  reinforce: 'Reinforcements',
  strike: 'Airstrike',
  rush: 'Double time',
  turncoat: 'Turncoats',
};
const sideOf = (o: PlayerId) => {
  const q = s.players
    .filter((p) => Sim.ally(s, p.id, o))
    .sort((a, b) => +(b.id === ME) - +(a.id === ME) || a.id - b.id)
    .map((p) => called(p.id));
  return q.length > 1 ? q.slice(0, -1).join(', ') + ' and ' + q[q.length - 1] : q[0];
}; // everyone on a team, in words
const called = (i: PlayerId): string =>
  i === ME ? 'You' : net?.names[i] || s.players[i]?.name || LINES[s.players[i]?.color]?.name || 'Nobody';
function news(
  text: string,
  o: PlayerId = -1,
  big = false,
  said = false,
  mood: Mood | null = null,
  who: CharacterId | null = null,
) {
  // who: somebody in the campaign is speaking, on the map or not, so show their face
  const p = document.createElement('p');
  p.textContent = text;
  p.className = big ? 'big' : said ? 'say' : '';
  if (o >= 0) {
    const l = LINES[s.players[o].color];
    p.style.setProperty('--c', l.c);
    p.style.setProperty('--o', l.on);
  }
  if (who) {
    const f = document.createElement('span');
    const l = LINES[Campaign.hue(who, s.players[ME].color)];
    f.className = 'face';
    f.innerHTML = face(who, mood, true, s.players[ME].color);
    p.prepend(f);
    p.style.setProperty('--c', l.c);
    p.style.setProperty('--o', l.on);
  }
  $('news').append(p);
  while ($('news').childElementCount > 3) $('news').firstChild!.remove();
  setTimeout(() => p.remove(), said ? 5000 : big ? 3600 : 3000);
}
function report() {
  for (const e of s.ev) {
    if (e.k === 'crown' && e.o >= 0) note('crown');
    else if (e.k === 'duel' && (e.a[0] === ME || e.b[0] === ME)) {
      note('dice');
      if (e.trump && (e.w ? e.b : e.a)[0] === ME) note('twice');
    } else if (e.k === 'hit' && e.o !== ME && s.troops.some((t) => t.id === e.by && t.o === ME)) {
      note('walls');
    }
    if (e.k === 'say') news(e.text, e.o, e.big, !e.big, e.mood, s.mission && e.who);
    else if (e.k === 'join' || e.k === 'betray') {
      if (e.k === 'join') note('team');
      if (e.x !== undefined && !press && !pinch && !intro) {
        fling = null;
        glide = { x: e.x, y: e.y!, z: Math.min(cam.z, Math.max(fitZ(), 0.62)) };
      }
    } // somebody changes sides: look there
    else if (e.k === 'mend') {
      news(
        e.o === ME
          ? `Dawn. ${e.n} of your walls stand again`
          : `Dawn. ${called(e.o)} has rebuilt ${e.n} ${e.n === 1 ? 'wall' : 'walls'}`,
        e.o,
      );
    } else if (e.k === 'final') {
      news('The endgame', -1, true);
      news('Faster takeovers, and no wall lasts');
      note('final');
    } else if (e.k === 'spent') {
      news(e.o === ME ? 'Your siege power is spent' : `${called(e.o)}'s siege power is spent`, e.o);
    } else if (e.k === 'drop' && e.kind === 'siege') {
      news('Siege crate coming!', -1, true);
      note('siege');
    } else if (e.k === 'open' && e.kind === 'siege') {
      news(e.o === ME ? 'Siege power!' : `${called(e.o)} has siege power`, e.o, true);
      news(
        e.o === ME
          ? 'Attack now! Walls fall fast for a day'
          : mate(e.o)
            ? 'Attack together while it lasts'
            : 'Guard your bases for a day',
        e.o,
      );
    } else if (e.k === 'drop' && e.kind === 'wagon') {
      news('A wagon is falling. Bring it home');
      note('wagon');
    } else if (e.k === 'haul') {
      if (e.was === ME && !mate(e.o)) news(`${called(e.o)} took the wagon off you!`, e.o, true);
      else if (e.o === ME) {
        news(
          e.was >= 0 && !mate(e.was)
            ? 'The wagon is yours now! It is going home'
            : 'Your troops are walking the wagon home',
          ME,
        );
      } else news(`${called(e.o)} is walking a wagon home`, e.o);
    } else if (e.k === 'open' && e.kind === 'wagon') {
      news(
        e.o === ME ? `The wagon is home! ${e.n} troops climb out` : `${called(e.o)} got a wagon home`,
        e.o,
      );
    } else if (e.k === 'drop') {
      if (!coach || s.coach!.told.crate !== undefined) news(`Supply drop: ${PRIZE[e.kind].toLowerCase()}`);
      note('crate');
    } else if (e.k === 'open' && e.o === ME) {
      // a wagon and a siege crate have been dealt with above
      news(
        (
          {
            reinforce: `${e.n} reinforcements join you`,
            strike: 'Airstrike ready. Drag it from the tray',
            rush: 'Double time! Your troops are faster and charge sooner',
            turncoat: `${e.n} of ${called(e.from)}'s troops join you`,
          } as Partial<Record<DropKind, string>>
        )[e.kind]!,
        ME,
      );
    } else if (e.k === 'open' && e.from === ME && e.n) {
      news(`${called(e.o)} turned ${e.n} of your troops`, e.o);
    } else if (e.k === 'crown' && e.o >= 0 && !coach) {
      news(
        e.o === ME
          ? 'You wear the crown. Watch your back'
          : `${called(e.o)} wears the crown. ${mate(e.o) ? 'Help guard it' : 'Rob them for troops'}`,
        e.o,
      );
    } else if (e.k === 'stand' && e.on && e.o === ME) {
      news('Last stand!', ME, true);
      news('Extra die for troops near your base', ME);
    } else if (e.k === 'stand' && e.on && mate(e.o)) {
      news(`${called(e.o)} is making a last stand. Send help`, e.o);
    }
    if (e.k === 'take' && e.prize && e.o === ME) news(`${e.prize} troops join you for robbing the crown`, ME);
    if (e.k === 'take' && e.b === 'base' && e.was >= 0 && s.players[e.was].alive) {
      if (e.o === ME) news(`You took a base from ${called(e.was)}`, ME);
      else if (e.was === ME) news(`${called(e.o)} took one of your bases`, e.o);
      else if (mate(e.o)) news(`${called(e.o)} took a base from ${called(e.was)}`, e.o);
      else if (mate(e.was)) news(`${called(e.o)} took a base from ${called(e.was)}`, e.o);
    } else if (e.k === 'out' && e.who !== ME && s.over === null) {
      news(`${called(e.who)} ${e.gave ? 'concedes' : 'is out'}`, e.who, true);
    }
  }
}

// ---- the first war: a real one, with a coach (coach.ts) ----------------------------------
// on: elements, or anything else to be passed over
function nudge(...on: unknown[]) {
  for (const el of [...$('tray').children, $('allBtn')]) el.classList.toggle('nudge', on.includes(el));
}
function first(again = false) {
  // after a loss, straight to the war: they know how to move troops by now
  begin(Coach.build({ portrait: H > W, colors: palette(prefs.color, 2), seed: seed(), again }), 'easy');
  counted('first');
  advise(true);
}
// The card of the first war and the practice map (l: coach or lesson). An instruction goes as soon as it is followed, but words that only explain (plain) stay until there was time to read them.
const PAUSED = 'Paused. Open the menu under the clock and press play to carry on.';
const toRead = (say: string) => 2 + 0.35 * say.split(' ').length; // seconds, with a moment to look at the map as well
const unread = (l: CardOnScreen) => !!l.plain && l.had! < toRead(l.said!); // `tell` sets all three
const reading = (l: CardOnScreen) => {
  if (speed) l.had = (l.had || 0) + Math.min(0.1, view.now - (l.clock ?? view.now));
  l.clock = view.now;
};
// While a card asks for something the war stands still (waits), from when it is asked until the player gives an order, right or wrong. asks: undefined leaves it as it is.
const tell = (l: CardOnScreen, say: string, plain: boolean | number, asks: boolean | undefined) => {
  if (asks !== undefined) {
    l.waits = asks && (l.waits || !l.asked);
    l.asked = asks;
  }
  if (say !== l.said) {
    $('lessonText').textContent = l.said = say;
    l.plain = plain;
    l.had = 0;
  }
};
const touchy = () => matchMedia('(pointer: coarse)').matches;
const aside = () => (H <= 480 && W > H ? Math.min(290, W * 0.36) + 24 : 0); // the room the card takes at the left, on a phone on its side
const out = (q: Mark) => {
  const pts = q.at ? [q.at] : q.line;
  const left = aside();
  const foot = left ? H - 172 : $('lesson').getBoundingClientRect().top - 12;
  return pts.some(([x, y]) => {
    const X = (x - cam.x) * cam.z + W / 2;
    const Y = (y - cam.y) * cam.z + H / 2;
    return X < left + 20 || X > W - 20 || Y < (left ? 20 : 90) || Y > foot;
  });
}; // is this mark off the screen, or behind the card and the buttons?
// Only in the first war, so there is a `coach`, and `s.coach` with it.
function advise(jump?: boolean) {
  if (!$('dawn').hidden || !$('rules').hidden || endShown) return;
  reading(coach!);
  const foe = LINES[s.players[1].color].name;
  const e: Coach.CoachView = {
    s: s as CoachedWar,
    sel: view.sel.size,
    unread: unread(coach!),
    busy: !!press || !!view.ghost,
    looked: coach!.looked!, // set below, as soon as there is a card
    touch: touchy(),
    foe,
    wait: view.now - coach!.since!, // likewise
  };
  const st = Coach.next(s as CoachedWar, e);
  const basic = Coach.learning(s);
  if (st?.id !== coach!.on) {
    // something new to say, or nothing any more
    coach!.on = st?.id;
    coach!.said = '';
    coach!.plain = coach!.asked = coach!.waits = false;
    coach!.since = view.now;
    coach!.looked = false;
    coach!.way = 0;
    coach!.slip = coach!.shown = null;
    $('lesson').hidden = !st;
    $('route').dataset.step = st?.id || '';
    if (st) {
      if (!jump) Music.accent('learn');
      if (st.note) seen(st.note);
      $('route').innerHTML = basic
        ? Coach.BASICS.map(
            (_, i) => `<i class="${i < s.coach!.i ? 'on' : i === s.coach!.i ? 'now' : ''}"></i>`,
          ).join('')
        : '';
      $('route').hidden = !basic;
      if (basic) {
        $('route').setAttribute('role', 'img');
        $('route').setAttribute('aria-label', `Basics, step ${s.coach!.i + 1} of ${Coach.BASICS.length}`);
      }
      if (st.view) {
        frameOn(st.view(s as CoachedWar));
        if (jump) {
          Object.assign(cam, glide);
          glide = null;
        }
      }
    }
    tip();
  }
  if (!st) {
    view.marks = [];
    $('finger').hidden = true;
    nudge();
    return;
  }
  const oops =
    coach!.slip && view.now < coach!.slip.till && Coach.slip(coach!.slip.k, e, st, coach!.slip.why);
  if (!speed || oops || !unread(coach!)) {
    view.marks = st.mark ? st.mark(e) : [];
    const asks = view.marks!.length > 0 || !!st.tray || !!st.still || !!st.next;
    tell(
      coach!,
      speed ? oops || st.say(e) : PAUSED,
      speed && !oops && !asks && !st.now,
      speed && !oops ? asks : undefined,
    );
  }
  coach!.far = !basic && !st.next && view.marks!.length > 0 && out(view.marks![0]);
  if (coach!.far && st.look && !coach!.shown && !press && !view.sel.size) {
    coach!.shown = true;
    show();
  }
  const b = st.next ? 'Next' : basic ? 'Skip the basics' : coach!.far ? 'Show me' : 'Got it';
  if ($('lessonSkip').textContent !== b) $('lessonSkip').textContent = b;
  $('lessonSkip').classList.toggle('next', !!st.next);
  nudge(
    st.tray && !tool && !view.ghost && $(`t-${st.tray}`),
    st.all && !view.sel.size && !view.goal && view.marks!.length && $('allBtn'),
    st.next && $('lessonSkip'),
  );
  point(st, basic);
}
// A finger shows the next move, over and over, until the learner makes one of their own: at once in the basics, afterwards only to somebody who has not moved for a while.
function point(st: Coach.Card, basic: boolean) {
  const f = $('finger');
  const since = view.now - Math.max(coach!.since!, coach!.touched || 0);
  const m = view.marks![0];
  const mid = (el: Element): Point => {
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const on = ([x, y]: Point): Point => [(x - cam.x) * cam.z + W / 2, (y - cam.y) * cam.z + H / 2];
  if (press || view.ghost || glide || !speed) coach!.touched = view.now;
  let from: Point | null = null;
  let to: Point | null = null;
  if (!st.next && !coach!.far && since > (basic ? 1 : 5)) {
    if (st.hand === 'pan') {
      from = [W * 0.65, H * 0.35];
      to = [W * 0.35, H * 0.42];
    } else if (st.tray && tool !== st.tray) {
      from = mid($(`t-${st.tray}`));
      to = m?.at ? on(m.at) : from;
    } else if (m?.line) [from, to] = m.line.map(on);
    else if (m) {
      from = to = st.all && !view.sel.size && !view.goal ? mid($('allBtn')) : view.goal ? null : on(m.at);
    }
  }
  f.hidden = !from || !to;
  if (f.hidden) return;
  const u = view.calm ? 0.2 : (view.now * 0.4) % 1;
  const k = Math.max(0, Math.min(1, (u - 0.25) / 0.5));
  const q = k * k * (3 - 2 * k);
  const down = u > 0.12 && u < (st.hand === 'hold' || from !== to ? 0.82 : 0.4);
  const up = down ? 0 : 10;
  f.classList.toggle('down', down);
  f.style.transform = `translate(${from![0] + (to![0] - from![0]) * q}px,${from![1] + (to![1] - from![1]) * q + up}px)`; // hidden without either
}
const show = () => {
  fling = null;
  frameOn(
    view.marks!.flatMap((m) =>
      (m.line || [m.at]).flatMap(([x, y]): Point[] => [
        [x - 160, y - 160],
        [x + 160, y + 160],
      ]),
    ),
  );
};
function ready(told: boolean) {
  // enough to play with: from here on it is a war like any other. told: the last card said how to win
  prefs.learnt = Math.max(prefs.learnt, 1);
  prefs.tips = Math.max(prefs.tips, 4);
  store.set(PREF, prefs);
  frameOn(Coach.BASICS[0].view!(s as CoachedWar));
  if (!told) {
    news(`Build an army, then take ${LINES[s.players[1].color].name}'s base to win`, -1, true);
    Music.accent('win');
  }
}
$('firstBtn').onclick = () => {
  const o = store.get(FSAVE);
  if (o) {
    resume(o);
    advise(true);
  } else first();
};
$('lessonSkip').onclick = () => {
  if (lesson) {
    if (!lesson.done) Lesson.STEPS[lesson.i].skip?.(s);
    nextStep();
    teach();
  } else if (coach!.far) show();
  else {
    const was = Coach.learning(s);
    const told = s.coach!.well;
    Coach.skip(s as CoachedWar);
    if (was && !Coach.learning(s)) ready(told);
  }
};

// ---- practice: its own little map, one tactic at a time ---------------------------------
// A lesson left halfway is kept, map and all, until it is finished or started over.
function saveLesson() {
  const st = Lesson.STEPS[lesson!.i];
  const begun = lesson!.i > 0;
  store.set(LSAVE, begun && s.over === null ? { ...packed(), step: st.id } : null);
}
function halfway() {
  const o = store.get(LSAVE);
  return o?.s && Lesson.STEPS.some((q) => q.id === o.step) ? o : null;
} // an update may have dropped the step
function relearn(o: SavedLesson) {
  Lesson.lay(o.s.h > o.s.w);
  begin(o.s, o.level);
  if (s.duel) s.duel.t = s.duel.last = 0; // play this round again: `last` is from a clock which may have restarted
  lesson = { i: Lesson.STEPS.findIndex((q) => q.id === o.step) - 1 };
  $('hint').hidden = true;
  $('lesson').hidden = false;
  nextStep(true, true);
}
function learn() {
  begin(Lesson.build(H > W, palette(prefs.color, 2)), 'easy');
  lesson = { i: -1 };
  $('hint').hidden = true;
  $('lesson').hidden = false;
  nextStep(true);
}
const slip = (k: SlipKind, why?: string) => {
  const l = lesson || coach;
  if (l) l.slip = { k, why, till: view.now + 9 };
};
// As in `teach`, there is a `lesson`.
function nextStep(jump?: boolean, back?: boolean) {
  // back: this step had already begun, so leave the map as it is
  const st = Lesson.STEPS[++lesson!.i];
  const at = lesson!.i;
  const of = Lesson.STEPS.length;
  lesson!.slip = null;
  lesson!.since = view.now;
  lesson!.done = lesson!.plain = lesson!.asked = lesson!.waits = false;
  lesson!.halt = !!st.halt;
  if (!back) s.duel = null;
  view.duel = null;
  $('route').dataset.step = st.id;
  if (!jump) Music.accent('learn');
  tool = null;
  press = null;
  view.gather = view.ghost = null;
  lesson!.said = '';
  if (st.all) view.sel = new Set();
  $('route').innerHTML = Array.from(
    { length: of },
    (_, i) => `<i class="${i < at ? 'on' : i === at ? 'now' : ''}"></i>`,
  ).join('');
  $('route').hidden = false;
  $('lessonSkip').textContent = 'Skip step';
  $('lessonSkip').hidden = at === of - 1;
  $('route').setAttribute('aria-label', `Tactics, step ${at + 1} of ${of}`);
  $('route').setAttribute('role', 'img');
  if (!back) st.enter?.(s);
  const from = back
    ? Lesson.STEPS.slice(0, lesson!.i + 1)
        .reverse()
        .find((q) => q.view)! // the first has one
    : st; // some steps keep the view of the one before
  if (from.view) {
    frameOn(from.view(s));
    if (jump) {
      Object.assign(cam, glide);
      glide = null;
    }
  }
}
function frameOn(pts: Point[]) {
  // fit these points into the space between the clock and the tutorial card
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const side = aside();
  const top = side ? 24 : Math.min(152, H * 0.2);
  const bot = Math.min(288, H * 0.45);
  const z = Math.max(fitZ() * 0.85, Math.min(1.25, (W - side - 40) / (x1 - x0), (H - top - bot) / (y1 - y0)));
  glide = { z, x: (x0 + x1) / 2 - side / 2 / z, y: (y0 + y1) / 2 + (bot - top) / 2 / z };
}
function teach() {
  if (!$('rules').hidden) return;
  const st = Lesson.STEPS[lesson!.i];
  const e: Lesson.LessonView = {
    s,
    sel: view.sel.size,
    busy: !!press,
    touch: touchy(),
    foe: LINES[s.players[1].color].name,
    wait: view.now - lesson!.since!, // `nextStep` has set it
    now: view.now,
    paused: !speed,
  };
  reading(lesson!);
  if (!lesson!.done && st.done(e)) {
    lesson!.done = true;
    [st.note].flat().forEach(seen);
  }
  if (lesson!.done) {
    // the next step waits until this one's last words are read, or for the button
    if (!unread(lesson!)) {
      nextStep();
      return teach();
    }
    if ($('lessonSkip').textContent !== 'Next') $('lessonSkip').textContent = 'Next';
    view.marks = [];
    nudge();
    Lesson.care(s, lesson!.i);
    return;
  }
  if (st.tick?.(s, e) === 'roll') Music.touch('dice');
  view.duel = s.duel;
  Lesson.care(s, lesson!.i);
  const oops =
    lesson!.slip && view.now < lesson!.slip.till && Coach.slip(lesson!.slip.k, e, st, lesson!.slip.why);
  if (!speed || oops || !unread(lesson!)) {
    view.marks = st.mark ? st.mark(e) : [];
    const asks = view.marks!.length > 0;
    tell(
      lesson!,
      speed ? oops || st.say(e) : PAUSED,
      speed && !oops && !asks,
      speed && !oops ? asks : undefined,
    );
  }
  if (speed) lesson!.halt &&= unread(lesson!);
  nudge(
    st.tray && !tool && !view.ghost && $(`t-${st.tray}`),
    st.all && !view.sel.size && !view.goal && view.marks!.length && $('allBtn'),
  );
}
$('learn').onclick = () => {
  const o = halfway();
  if (o) relearn(o);
  else learn();
};
$('relearn').onclick = learn;

// ---- campaign: one line of missions, a word from whoever asks, go ---------------------------
const won = (): Won => store.get(WON) || {};
const under = (): SavedMission | null => {
  const o = store.get(MSAVE);
  return o?.s?.mission &&
    Campaign.find(o.s.mission.id) &&
    o.s.structs.every((b) => RULES[b.k]) &&
    o.s.players.every((p) => !p.mind || Campaign.CAST[p.mind as CharacterId]) // none, if it is no more
    ? (o as SavedMission) // its mission is there
    : null;
}; // an update may have dropped the mission, or somebody or a building in it
const face = (who: CharacterId, mood: Mood | null, near?: boolean, mine = prefs.color) =>
  Faces.svg(who, LINES[Campaign.hue(who, mine)].c, mood!, near); // null is drawn like calm
const tag = <Tag extends keyof HTMLElementTagNameMap>(name: Tag, text: string): HTMLElementTagNameMap[Tag] =>
  Object.assign(document.createElement(name), { textContent: text });
/** The mission being looked at, and the character: their ids. */
let pick: string | null = null;
let friend: string | null = null;
function campaign(id?: string) {
  toMenu();
  $('menu').hidden = true;
  $('campaign').hidden = false;
  $('campaign').scrollTop = 0;
  const done = won();
  const old = under();
  pick = id || old?.s.mission.id || (Campaign.MISSIONS.find((m) => !done[m.id]) || Campaign.MISSIONS[0]).id;
  friend = null;
  brief();
}
function brief() {
  const done = won();
  const old = under();
  const M = Campaign.find(pick!)!; // `campaign` has picked one that is there
  const on = old?.s.mission.id === pick;
  const d = (done as Record<string, Won[keyof Won]>)[pick!]; // undefined for anything that is not won
  $('cpList').replaceChildren(
    ...Campaign.MISSIONS.map((m, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const can = Campaign.open(m.id, done);
      const f = document.createElement('i');
      b.type = 'button';
      b.dataset.id = m.id;
      b.disabled = !can;
      b.className = done[m.id] ? 'done' : '';
      b.setAttribute('aria-pressed', String(m.id === pick));
      b.setAttribute(
        'aria-label',
        `Mission ${i + 1}${can ? `, ${m.name}${done[m.id] ? ', won' : ''}` : ', locked'}`,
      );
      b.style.setProperty('--c', LINES[Campaign.hue(m.star || m.foe, prefs.color)].c);
      if (can) f.innerHTML = face(m.star || m.foe, 'calm', true);
      else f.textContent = String(i + 1);
      b.append(f);
      li.append(b);
      return li;
    }),
  );
  const line = $('cpList');
  const at = line.children[Campaign.index(pick!)] as HTMLElement; // an <li> for each mission
  line.scrollLeft = at.offsetLeft - line.offsetLeft - (line.clientWidth - at.offsetWidth) / 2; // on a phone the line slides
  $('cpNo').textContent =
    `${Campaign.chapter(pick!)}, ${Campaign.index(pick!) + 1} of ${Campaign.MISSIONS.length}`;
  $('cpTitle').textContent = M.name;
  $('cpQuote').textContent = M.quote;
  $('cpWho').textContent = Campaign.CAST[M.from].name;
  $('cpFace').innerHTML = face(M.from, 'calm');
  const task = tag('b', M.task);
  if (M.piece) task.insertAdjacentHTML('afterbegin', icon(M.piece));
  $('cpBrief').replaceChildren(task, tag('p', M.how), ...(d ? [tag('p', `Won on day ${d.day}`)] : []));
  $('cpGo').textContent = on ? `Continue day ${old!.s.day + 1}` : d ? 'Play again' : 'Start';
  $('cpOver').hidden = !on;
  folk();
  preview();
}
// Behind the briefing lies the map of that mission as you will find it: at its start, or where you left it. It stands still: `demo` with an `s.mission` is this.
function preview() {
  const old = under();
  s = Sim.fit(
    old?.s.mission.id === pick
      ? old.s
      : Campaign.build(pick!, { color: prefs.color, done: won(), form: prefs.form }),
  );
  s.ev = [];
  acc = 0;
  view.me = ME;
  view.marks = Campaign.marks(s as MissionWar);
  Render.clear();
  frameDemo();
}
function folk() {
  // everyone met so far. Tap a face for a word about them
  const all = Campaign.people(won());
  const who = all.find((c) => c.id === friend);
  $('cpCast').replaceChildren(
    ...all.map((c) => {
      const b = document.createElement('button');
      const f = document.createElement('i');
      b.type = 'button';
      b.dataset.id = c.id;
      b.setAttribute('aria-pressed', String(c.id === friend));
      b.setAttribute('aria-label', `${c.name}, ${c.side}`);
      b.style.setProperty('--c', LINES[Campaign.hue(c.id, prefs.color)].c);
      f.innerHTML = face(c.id, c.side === 'foe' ? 'cross' : c.side === 'friend' ? 'glad' : 'calm', true);
      b.append(f, tag('span', c.side));
      return b;
    }),
  );
  $('cpLore').hidden = !who;
  if (who) $('cpLore').replaceChildren(tag('b', who.name), ' ' + who.text);
}
function mission(id: string) {
  prefs.wars ||= 1;
  store.set(PREF, prefs);
  const st = Campaign.build(id, { color: prefs.color, seed: seed(), done: won(), form: prefs.form });
  begin(st, 'normal');
  survey();
  counted('campaign');
}
// Only in a mission.
function goal() {
  const q = Campaign.goal(s as MissionWar);
  const M = Campaign.of(s as MissionWar);
  if ($('goalPic').dataset.k !== (M.piece || '')) {
    $('goalPic').dataset.k = M.piece || '';
    $('goalPic').innerHTML = M.piece ? icon(M.piece) : '';
  }
  $('goal').style.setProperty('--foe', LINES[s.players[1].color].c);
  if ($('goalText').textContent !== q.text) $('goalText').textContent = q.text;
  if ($('goalFoe').textContent !== q.foeText) $('goalFoe').textContent = q.foeText;
  $('goalBar').style.transform = `scaleX(${Math.max(0, Math.min(1, q.k))})`;
  $('goalFoeBar').style.transform = `scaleX(${Math.max(0, Math.min(1, q.foe))})`;
  view.marks = s.over === null ? Campaign.marks(s as MissionWar) : [];
}
$('campaignBtn').onclick = () => campaign();
$('cpBack').onclick = toMenu;
$('cpList').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (b && !b.disabled) {
    pick = b.dataset.id!;
    brief();
    $('cpList').querySelector<HTMLElement>('[aria-pressed=true]')!.focus({ preventScroll: true });
  }
};
$('cpCast').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b) return;
  friend = friend === b.dataset.id ? null : b.dataset.id!;
  folk();
  $('cpCast').querySelector<HTMLElement>(`[data-id=${b.dataset.id}]`)!.focus({ preventScroll: true });
  if (friend) $('cpLore').scrollIntoView({ block: 'nearest' });
};
$('cpGo').onclick = () => {
  const o = under();
  if (o?.s.mission.id === pick) resume(o);
  else mission(pick!);
};
$('cpOver').onclick = () => mission(pick!);

// ---- friends: host a room, share its code, or type one in --------------------------------
const WHY: Record<Exclude<Why, 'left' | 'none'> | 'wait' | 'nowhere', string> & Partial<Record<Why, string>> =
  {
    over: 'That war is over.',
    nobody: 'No room has that code right now. Check it with the host.',
    wait: 'No room has that code right now. Check it, or wait here: you join as soon as the host is back.',
    started: 'That war has already started.',
    full: 'That room is full.',
    host: 'The host closed the room.',
    gone: 'The connection to the room was lost.',
    busy: 'Could not find a free code. Try again.',
    server:
      "The game server did not answer. Try again in a moment. If this keeps happening, it may have used up today's free limit.",
    moved: 'You are in this room in another tab.',
    taken: 'Somebody else has that room now. Host a new one.',
    drift: 'This device kept falling out of step with the others.',
    version:
      'That room is running another version of the game. Reload this page, and ask the host to do the same.',
    nowhere: 'This copy of the game has no server behind it, so it can only be played solo.',
  };
const link = () => `${location.origin}${location.pathname}#${Net.code}`; // fills in the code
const who = () => ({ name: prefs.name || '', color: prefs.color });
let invite = '';
function friends(say = '') {
  toMenu();
  $('menu').hidden = true;
  $('friends').hidden = false;
  $('friends').scrollTop = 0;
  Net.open();
  room(say);
}
// Back to the room everyone is in, for the same war once more. Without a connection to it, a new one has to do.
function rematch() {
  const ok = Net.rematch(who());
  if (ok) {
    net = null;
    demo = true;
  }
  friends();
} // demo: the war is over, so there is nothing left to save
function asked() {
  const all = Net.asking;
  const say = all.length
    ? `${all.length > 1 ? all.slice(0, -1).join(', ') + ' and ' + all.at(-1) + ' want' : all[0] + ' wants'} a rematch`
    : '';
  if ($('endNote').textContent === say) return;
  if (say) Music.touch('join');
  $('endNote').textContent = say;
}
let doing = '';
let waiting = false;
let seated = 0; // waiting: at the door of a room without a host, so another code may be tried as well
function room(say?: string) {
  const here = (Net.phase === 'lobby' && Net.view?.seats.length) || 0;
  if (here !== seated) {
    if (!$('friends').hidden && (here || seated)) Music.touch(here > seated ? 'join' : 'leave');
    seated = here;
  }
  if ($('friends').hidden) return;
  const live = Net.status === 'ready';
  const inside = Net.phase === 'lobby';
  const v = Net.view;
  if (say !== undefined) $('frSay').textContent = say;
  if (!live && !inside) {
    $('frSay').textContent =
      Net.status === 'none' ? WHY.nowhere : Net.status === 'down' ? WHY.server : 'Connecting…';
  } else if ($('frSay').textContent === 'Connecting…') {
    $('frSay').textContent = invite || doing;
    invite = '';
  }
  $('frDoor').hidden = inside;
  $('frRoom').hidden = !inside;
  $('frHost').disabled = !live || !!doing;
  $('frGo').disabled = !live || (!!doing && !waiting);
  $('frName').value !== (prefs.name || '') && ($('frName').value = prefs.name || '');
  if (!inside || !v) return frameDemo();
  $('frShown').textContent = Net.code;
  if (!copied) $('frCopy').textContent = 'Copy link';
  $('frOpts').hidden = $('frStart').hidden = !Net.host;
  const fair = Net.fair(v);
  $('frStart').disabled = !fair;
  $('frSay').textContent = Net.host
    ? v.stale
      ? `${v.stale} has an old copy of the game open, and has to reload the page to join.`
      : !fair
        ? v.mode === 'coop'
          ? 'The room is full, so there is no seat for a computer to fight.'
          : 'Everyone is on the same team. Someone has to switch, or add a computer.'
        : v.seats.length < 2
          ? Net.again
            ? 'The others can join from their end screen.'
            : 'Send this code to your friends.'
          : 'Start when everyone is here.'
    : `Waiting for ${v.seats[0]?.[2] || 'the host'} to ${Net.hostAway ? 'come back' : 'start'}.`;
  const li = ([id, c, name]: SeatRow, i: number) => {
    const li = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.setProperty('--c', LINES[c].c);
    li.append(
      dot,
      Object.assign(document.createElement('span'), {
        textContent: name + (id === Net.me ? ' (you)' : i ? '' : ' (host)'),
      }),
    );
    return li;
  };
  const teams = Net.teams(v);
  const mine = v.seats.findIndex((x) => x[0] === Net.me);
  const text = (t: string) => Object.assign(document.createElement('li'), { textContent: t });
  const ps = (n: number) => (n ? [text(`${n} computer${n > 1 ? 's' : ''}`)] : []);
  $('frSides').hidden = !teams;
  $('frSeats').hidden = !!teams;
  $('frSeats').classList.toggle('many', v.seats.length > 4);
  if (!teams) {
    $('frSeats').replaceChildren(
      ...v.seats.map(li),
      ...(v.bots ? [text(`and ${v.bots} computer ${v.bots > 1 ? 'rivals' : 'rival'}`)] : []),
    );
  } else {
    for (const k of [0, 1] as const) {
      const box = $(`frSide${k}`);
      const on = teams[mine] === k;
      box.classList.toggle('on', on);
      box.querySelector('b')!.textContent = v.mode === 'coop' ? ['Your team', 'Rivals'][k] : `Team ${k + 1}`;
      box.querySelector('ul')!.replaceChildren(
        ...(v.seats.map((x, i) => (teams[i] === k ? li(x, i) : null)).filter(Boolean) as HTMLLIElement[]), // null is gone
        ...ps(teams.slice(v.seats.length).filter((t) => t === k).length),
      );
      box.querySelector('button')!.hidden = v.mode === 'coop' || on;
    }
  }
  const my = v.seats.find((x) => x[0] === Net.me);
  if (my) {
    tint(my[1]);
    $(`frC${my[1]}`).checked = true;
  }
  for (const r of $('frInks').children) {
    r.disabled = v.seats.some((x) => x[0] !== Net.me && x[1] === +r.value);
  }
  for (const r of $('frBots').querySelectorAll('input')) {
    r.checked = +r.value === v.bots;
    r.disabled = +r.value + v.seats.length > Net.SEATS || (v.seats.length < 2 && r.value === '0');
  }
  if (v.mode === 'coop') $('frBot-0').disabled = true;
  for (const r of $('frLevels').querySelectorAll('input')) r.checked = r.value === v.level;
  for (const r of $('frModes').querySelectorAll('input')) r.checked = r.value === v.mode;
  frameDemo();
}
const REJOIN = 'Getting you back into the war…';
const REOPEN = 'Getting you back into your room…';
function rejoin(t: SavedLodge | SavedTicket | null) {
  friends();
  if (!t) return room(WHY.over);
  $('frCode').value = t.code;
  if (t.go) tryRoom(() => Net.resume(t), REJOIN);
  else tryRoom(() => Net.reopen(t, who()), REOPEN);
}
$('rejoin').onclick = () => rejoin(hosted() || away());
async function tryRoom(f: () => Promise<unknown>, label: string) {
  if (waiting) {
    Net.close();
    doing = '';
  }
  if (doing) return;
  waiting = false;
  doing = label;
  room(label);
  try {
    await f();
    doing = '';
    waiting = false;
    room('');
  } catch (e) {
    if ((e as Error).message === 'left') return; // net.ts throws nothing else
    doing = '';
    waiting = false;
    let why = (e as Error).message as Why; // or that of a fault, which has no line in `WHY`
    if (why === 'nobody' && label === REJOIN) {
      store.set(RSAVE, null);
      why = 'over';
    }
    if (why === 'taken') store.set(HSAVE, null);
    Net.close();
    room(WHY[why] || 'That did not work. Try again in a moment.');
  }
}
$('friendsBtn').onclick = () => friends();
$('frBack').onclick = () => {
  if (Net.phase === 'lobby' || doing) {
    if (Net.host) store.set(HSAVE, null);
    Net.close();
    doing = '';
    waiting = false;
    room('');
  } else toMenu();
};
$('frName').oninput = () => {
  prefs.name = $('frName').value;
  store.set(PREF, prefs);
  Net.profile(who());
};
$('frHost').onclick = () => tryRoom(() => Net.create(who()), 'Opening a room…');
$('frCode').oninput = () => {
  $('frCode').value = $('frCode')
    .value.toUpperCase()
    .replace(/[^A-Z]/g, '');
};
$('frJoin').onsubmit = (e) => {
  e.preventDefault();
  const c = $('frCode').value;
  if (c.length !== 4) return room('Codes are four letters.');
  $('frCode').blur();
  const back = [hosted(), away()].find((t) => t?.code === c);
  if (back) return rejoin(back);
  tryRoom(() => Net.join(c, who()), 'Looking for the room…');
};
let copied = 0;
$('frCopy').onclick = async () => {
  let ok = true;
  try {
    await navigator.clipboard.writeText(link());
  } catch {
    ok = false;
  }
  $('frCopy').textContent = ok ? 'Copied' : 'Select it';
  clearTimeout(copied);
  copied = setTimeout(() => {
    copied = 0;
    room();
  }, 1500);
};
$('frStart').onclick = () => Net.start();
inks('frInks', 'frColor', 'frC');
stops(
  'frBots',
  'frBot',
  [0, 1, 2, 3, 4, 5, 6, 7].map((n): Stop => [n, n]),
);
stops('frLevels', 'frLevel', HOW);
$('frInks').onchange = (e) => {
  prefs.color = +(e.target as HTMLInputElement).value;
  store.set(PREF, prefs);
  $('menu').elements.color.value = String(prefs.color);
  Net.profile(who());
};
stops('frModes', 'frMode', [
  ['free', 'Free for all'],
  ['sides', 'Two teams'],
  ['coop', 'Us against computers'],
]);
$('frModes').onchange = (e) => Net.setup({ mode: (e.target as HTMLInputElement).value as Mode });
for (const k of [0, 1] as const) $(`frSide${k}`).querySelector('button')!.onclick = () => Net.pick(k);
$('frBots').onchange = (e) => Net.setup({ bots: +(e.target as HTMLInputElement).value });
$('frLevels').onchange = (e) => Net.setup({ level: (e.target as HTMLInputElement).value as Level });
Net.cb.change = () => {
  const t = Net.lodge;
  if (t) store.set(HSAVE, { ...t, saved: Date.now() });
  else if (Net.phase === 'lobby') store.set(HSAVE, null);
  room();
};
Net.cb.wait = () => {
  waiting = true;
  room(WHY.wait);
};
Net.cb.start = ({ seat, seed, level: lv, bots, teams, seats }) => {
  const used = seats.map((x) => x.color);
  const colors = [...used, ...LINES.map((_, i) => i).filter((i) => !used.includes(i))].slice(
    0,
    seats.length + bots,
  );
  const st = Sim.create({ players: colors.length, seed, colors, human: false, teams });
  seats.forEach((_, i) => {
    st.players[i].ai = false;
  });
  store.set(HSAVE, null);
  net = { names: seats.map((x) => x.name) };
  ME = seat;
  begin(st, lv);
  survey();
  news(Sim.country(s));
  meetRivals();
  counted(teams ? 'teams' : 'online', seats.length, Net.warId);
  if (teams) {
    note('team');
    const all = s.players.filter((p) => Sim.ally(s, p.id, ME)).length;
    if (all > 1) {
      later(() =>
        news(`${sideOf(ME)} against ${sideOf(s.players.find((p) => !Sim.ally(s, p.id, ME))!.id)}`, -1, true),
      );
    }
  }
};
Net.cb.lost = (why, was) => {
  if (was === 'lobby') return room(WHY[why] || WHY.gone);
  endShown = true;
  tool = null;
  view.gather = view.ghost = null;
  press = null;
  $('end').dataset.net = '1';
  $('again').textContent = why === 'moved' ? 'Play here' : 'Rejoin';
  $('endTitle').textContent = why === 'moved' ? 'You left this tab' : 'You were cut off';
  $('away').hidden = true;
  $('endText').textContent = WHY[why] || WHY.gone;
  $('rank').hidden = $('watch').hidden = true;
  $('dawn').hidden = true;
  $('end').hidden = false;
  net!.cut = true;
};
// The war as it stands now, after being out of touch or after coming back to the page.
Net.cb.back = ({ state, seat, level: lv, seats, cold }) => {
  if (cold) {
    const t = away();
    net = { names: seats.map((x) => x.name) };
    ME = seat;
    begin(state, lv);
    war = t?.war || null;
    save();
    return news('Welcome back', ME, true);
  }
  s = state;
  view.sel = new Set();
  view.trail = view.goal = view.gather = view.ghost = null;
  press = tool = null;
  Render.clear();
  $('dawn').hidden = true;
  hud(true); // online() shows the morning again if it is still to come
};
// Somebody else lost touch or came back. The war goes on either way, so a line says it.
Net.cb.seat = (i, away) => {
  if (net && !net.cut && s.players[i]?.alive && s.over === null) {
    news(away ? `A computer plays for ${called(i)}` : `${called(i)} is back`, i);
  }
};
/** How many seconds were left to choose when `online` last looked. Undefined before the first morning. */
let leftToChoose: number | undefined;
function online() {
  // things only an online war needs on screen
  if (ended) asked();
  const lost = s.over === null && $('end').hidden ? Net.away : 0; // for a moment a line says so, after that a page
  if (lost > 5 === $('away').hidden) {
    $('away').hidden = lost <= 5;
    if (lost > 5) {
      rules(false);
      press = null;
      view.gather = view.ghost = null;
    } else if (!lost && s.players[ME].alive) news('You are back in the war', ME);
  }
  const p = s.players[ME];
  const wait = s.players.some((q) => !q.ai && q.alive && q.offer);
  const left = Math.max(0, Math.ceil(Net.CHOOSE - (s.hold || 0)));
  if (p.offer && p.alive && $('dawn').hidden && $('end').hidden) {
    dawn();
    acc = 0;
  }
  if (!$('dawn').hidden) {
    if (!p.offer) {
      $('dawn').hidden = true;
      hud(true);
    } else {
      if (left < 6 && left !== leftToChoose && !$('cards').inert) Music.touch('clock');
      leftToChoose = left;
    }
    if (p.offer) {
      $('dawnWait').textContent = $('cards').inert ? 'Sending your choice…' : `${left} seconds to choose`;
    }
  }
  const note = lost > 1.5 ? 'Reconnecting…' : wait && !p.offer ? 'Waiting for the others to choose…' : '';
  $('netNote').hidden = !note || !$('end').hidden;
  if ($('netNote').textContent !== note) $('netNote').textContent = note;
}

// ---- sound ---------------------------------------------------------------------------------
function sound(v: boolean) {
  prefs.sound = v;
  store.set(PREF, prefs);
  Music.set(v);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sound]')) {
    b.setAttribute('aria-pressed', String(v));
    b.setAttribute('aria-label', 'Sound');
    b.title = v ? 'Sound on' : 'Sound off';
  }
}
for (const b of document.querySelectorAll<HTMLElement>('[data-sound]')) b.onclick = () => sound(!prefs.sound);
for (const k of ['pointerup', 'touchend', 'click', 'keydown']) {
  addEventListener(
    k,
    () => {
      if (prefs.sound) Music.wake();
    },
    true,
  );
}

// ---- morning and the end ------------------------------------------------------------
function dawn() {
  rules(false);
  const p = s.players[ME];
  Music.accent('dawn');
  tool = null;
  view.gather = view.ghost = null;
  press = null;
  $('dawnTitle').textContent = Sim.DAYS[s.day % 7];
  const now = s.final !== null && s.final >= s.day * RULES.daySeconds; // it began with this very morning, after the walls were handed out
  const wait = Sim.tale(s) || !RULES.final.on ? -1 : now ? 0 : RULES.final.late - s.day; // the endgame comes on this day at the latest
  $('gift').textContent =
    s.final !== null && !now
      ? 'The endgame: no free walls, and those standing crumble.'
      : wait === 0 || wait === 1
        ? `You receive ${RULES.dailyWalls} walls. The endgame begins ${wait ? 'tomorrow: walls will crumble and takeovers go twice as fast.' : 'today.'}`
        : `You receive ${RULES.dailyWalls} walls.${!Sim.tale(s) && s.walls.some((w) => w.o === ME && !Sim.rings(s, w)) ? ' Walls away from a base lose a third of their strength.' : ''}`;
  $('cards').innerHTML = p
    .offer! // there is one, or it would be no morning
    .map(
      (k, i) =>
        `<button type="button" data-i="${i}"><span>${icon(k)}</span><b>${k === 'wall' ? RULES.wallBundle + ' walls' : KIT[k].name}</b><small>${KIT[k].about}</small></button>`,
    )
    .join('');
  $('morrow').hidden = !s.morrow;
  if (s.morrow) {
    $('morrow').innerHTML =
      'Tomorrow' +
      s.morrow
        .map((k) => `<span role="img" aria-label="${KIT[k].name}" title="${KIT[k].name}">${icon(k)}</span>`)
        .join('');
  }
  $('cards').inert = false;
  $('dawnWait').textContent = '';
  $('dawn').hidden = false;
  ($('cards').firstChild as HTMLElement).focus({ preventScroll: true });
}
$('cards').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (!b || !s.players[ME].offer) return;
  Music.touch('card', +b.dataset.i!);
  const i = +b.dataset.i! as 0 | 1; // `dawn` made two
  const two = s.players[ME].offer!;
  const took = () => Stats.pick(war, two[i], two[1 - i]);
  if (net) {
    if (act(['pick', i])) {
      $('cards').inert = true;
      took();
    }
    return;
  }
  act(['pick', i]);
  took();
  $('dawn').hidden = true;
  hud(true);
  save();
};
const victory = () => s.over !== null && Sim.ally(s, s.over, ME);
function finish(victory: boolean) {
  rules(false);
  $('end').dataset.net = net ? '1' : '';
  endShown = true;
  ended = s.over !== null;
  const p = s.players[ME];
  if (ended || !s.teams) {
    Stats.end(war, { won: victory, days: s.day + 1, kills: p.kills, taken: p.taken, gave: !!p.gave }, s);
  }
  if (net) saveRoom();
  else store.set(slot(), null);
  Music.accent(victory ? 'win' : 'lose');
  tool = null;
  view.gather = view.ghost = null;
  press = null;
  $('endTitle').textContent = victory ? 'Last colour standing' : 'End of the line';
  $('endText').textContent = victory ? 'Every base on the map is yours.' : 'Your last base has been taken.';
  const quit = s.players.find((q) => q.gave && !Sim.ally(s, q.id, ME)); // a rival who gave up instead of being beaten
  if (victory && quit && s.players.filter((q) => !Sim.ally(s, q.id, ME)).every((q) => !q.alive)) {
    $('endText').textContent = `${called(quit.id)} conceded. The map is yours.`;
  }
  const place = victory ? 1 : p.place; // only where it says more than won or lost
  $('rank').hidden = !place || !!lesson || !!s.teams || !!s.mission || s.players.length < 3;
  $('rank').innerHTML = `<b>${['1st', '2nd', '3rd'][place! - 1] || place + 'th'}</b> of ${s.players.length}`;
  $('again').textContent = lesson ? 'Play for real' : 'Play again';
  if (net) {
    $('again').textContent = ended ? 'Rematch' : 'New room';
    if (!victory) {
      $('endText').textContent =
        s.over !== null
          ? `${net.names[s.over] || LINES[s.players[s.over].color].name} took the whole map.`
          : s.teams
            ? 'Your last base has been taken. Your team fights on, and can still win it for you.'
            : 'Your last base has been taken. The others fight on.';
    }
  }
  if (s.teams) {
    if (ended) {
      $('endTitle').textContent = victory ? 'Your team wins' : 'Your team is beaten';
      $('endText').textContent = victory
        ? p.alive
          ? 'Every base on the map is in your hands.'
          : 'You fell, but your team took every base on the map.'
        : `${sideOf(s.over!)} took the whole map.`;
    } else $('endTitle').textContent = 'You are out';
  }
  if (p.gave && !victory) {
    $('endTitle').textContent = 'You conceded';
    if (!ended) {
      $('endText').textContent = s.teams
        ? 'Your team fights on, and can still win it for you.'
        : 'The others fight on.';
    } else if (!s.teams) $('endText').textContent = `The map goes to ${called(s.over!)}.`;
  }
  if (lesson) {
    prefs.tips = 99;
    prefs.learnt = 2;
    store.set(PREF, prefs);
    $('endTitle').textContent = 'You are ready';
    $('endText').textContent =
      'You have used every trick in the game. Now try them on somebody who fights back.';
    if (!prefs.wars) $('again').textContent = 'Play an easy war';
  }
  if (s.coach) {
    if (victory) {
      $('endTitle').textContent = 'You won your first war';
      if (!prefs.wars) {
        prefs.wars = 1;
        prefs.rivals = 2;
        prefs.level = 'easy';
        showPrefs();
        store.set(PREF, prefs);
        $('again').textContent = 'Play two easy rivals';
      } else $('again').textContent = 'Play a single war';
    } else $('again').textContent = 'Try again';
  }
  $('endFace').hidden = !s.mission;
  $('endPrize').textContent =
    s.coach && !victory
      ? 'More buildings train more troops. Take the grey ones early, and go for their base once you have twice as many troops as they do.'
      : '';
  if (Campaign.isMissionWar(s)) {
    const M = Campaign.of(s);
    const done = won();
    const next = Campaign.next(M.id);
    const [who, line, mood]: Speech = victory ? M.won : [M.foe, '', 'glad'];
    if (!done[M.id]) {
      prefs.form = Campaign.form(prefs.form, victory);
      store.set(PREF, prefs);
    } // going back to an old mission does not count
    if (victory) {
      done[M.id] = { day: s.day + 1 };
      store.set(WON, done);
    }
    $('endTitle').textContent = victory ? M.name : 'Not this time';
    $('endText').textContent = victory
      ? Campaign.quote(who, line)
      : s.mission.why || 'Your last base has been taken.';
    $('endPrize').textContent = victory ? M.prize || '' : M.tip;
    $('endFace').innerHTML = face(who, mood || 'calm', false, p.color);
    $('again').textContent = !victory ? 'Try again' : next ? 'Next mission' : 'Campaign';
  }
  // Who took your last base, in their colour. It replaces the plain words, and goes before what became of the others.
  if (!victory && !p.alive && p.by >= 0 && !s.mission?.why) {
    const b = tag('b', called(p.by));
    const l = LINES[s.players[p.by].color];
    const rest = $('endText').textContent.replace('Your last base has been taken.', '').trim();
    b.className = 'by';
    b.style.setProperty('--c', l.c);
    b.style.setProperty('--o', l.on);
    $('endText').replaceChildren(
      b,
      s.over === p.by && !s.teams && s.players.length > 2
        ? ' took your last base, and with it the whole map.'
        : ` took your last base. ${rest}`.trimEnd(),
    );
  }
  $('watch').hidden = s.over !== null;
  $('dawn').hidden = true;
  $('end').hidden = false;
  $('again').focus({ preventScroll: true });
}
const showPrefs = () => {
  for (const k of ['rivals', 'level'] as const) $('menu').elements[k].value = String(prefs[k]);
  howLong();
};
const fresh = (first?: boolean) => {
  // someone who has only had the basics meets one easy rival
  if (!prefs.wars && prefs.learnt && !first) {
    prefs.rivals = 1;
    prefs.level = 'easy';
    showPrefs();
  }
  prefs.wars++;
  store.set(PREF, prefs);
  begin(
    Sim.create({ players: prefs.rivals + 1, seed: seed(), colors: palette(prefs.color, prefs.rivals + 1) }),
    prefs.level,
  );
  survey();
  counted('solo');
  news(Sim.country(s));
  meetRivals();
  if (prefs.wars <= 3) later(() => news('Take every rival base to win', -1, true));
};
$('again').onclick = () => {
  if (s.mission) {
    const id = s.mission.id;
    if (!victory()) mission(id);
    else campaign(Campaign.next(id)?.id || id);
  } else if (s.coach && !victory()) first(true);
  else if (net?.cut) rejoin(away());
  else if (net && s.over !== null) rematch();
  else if (net || $('end').dataset.net) friends();
  else fresh();
};
$('toMenu').onclick = toMenu;
$('watch').onclick = () => {
  $('end').hidden = true;
};

// ---- menu ----------------------------------------------------------------------------
inks('inks', 'color', 'c');
stops(
  'rivals',
  'rivals',
  [1, 2, 3, 4, 5, 6, 7].map((n): Stop => [n, n]),
);
stops('levels', 'level', HOW);
for (const k of ['color', 'rivals', 'level'] as const) $('menu').elements[k].value = String(prefs[k]);
// More rivals mean a bigger map and a longer war. No minutes: difficulty and the player change those too much.
const howLong = () => {
  const n = prefs.rivals;
  $('howLong').textContent =
    n < 3 ? 'Small map, quick war' : n < 6 ? 'Medium map, longer war' : 'Big map, long war';
};
howLong();
$('menu').onchange = () => {
  const f = $('menu').elements;
  prefs.color = +f.color.value;
  prefs.rivals = +f.rivals.value;
  prefs.level = f.level.value as Level; // HOW has no others
  store.set(PREF, prefs);
  tint(prefs.color);
  howLong();
  if (demo) {
    palette(prefs.color, s.players.length).forEach((c, i) => {
      s.players[i].color = c;
    });
  }
};
$('soloBtn').onclick = () => {
  setup(true);
  $('play').focus({ preventScroll: true });
};
$('setupBack').onclick = () => {
  setup(false);
  $('soloBtn').focus({ preventScroll: true });
};
$('menu').onsubmit = (e) => {
  e.preventDefault();
  if (!$('setup').hidden) fresh(true);
}; // from the menu, what it shows is what you get
$('resume').onclick = () => {
  const o = store.get(SAVE);
  if (o) resume(o);
};

// Every command goes through here: straight into the game, or out to the room first.
const r1 = (v: number) => Math.round(v * 10) / 10;
const act = (cmd: Command) => {
  const l = lesson || coach;
  const done = net ? Net.send(cmd) : Sim.apply(s, ME, cmd);
  if (l && done) l.waits = false;
  return done;
};
// ---- building --------------------------------------------------------------------------
/** What is in hand to be put on the map. */
let tool: Piece | null = null;
/** The finger or button that is down on the map, or the walls being dragged out of the tray. */
let press: Press | null = null;
let carried = false; // carried: a piece is being dragged out of the tray
// Only with a piece in hand, and not for walls.
function ghostAt(x: number, y: number, touch?: boolean) {
  // fingers hide what is under them, so lift the piece above the touch
  const sy = y - (touch ? 56 : 0);
  const X = wx(x);
  const Y = wy(sy);
  view.ghost = {
    k: tool as PieceGhost['k'],
    x: X,
    y: Y,
    sx: x,
    sy,
    why: Sim.blockedAt(s, ME, tool as PieceGhost['k'], X, Y),
  };
}
function drop() {
  const G = view.ghost;
  view.ghost = null;
  if (G && G.k !== 'wall' && !G.why && act(['put', G.k, r1(G.x), r1(G.y)])) {
    Music.touch('place', G.k);
    buzz(22);
    if (G.k === 'barracks') did(2);
    tool = null;
  } else if (G?.why) {
    slip('spot', G.why);
    Music.touch('no');
    buzz([10, 40, 10]);
  }
}
const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const shared = () => s.walls.filter((w) => Sim.ally(s, w.o, ME)); // walls that are as good as yours
const loose = (walls: Wall[], w: Wall, x: number, y: number) =>
  !walls.some(
    (v) =>
      v !== w &&
      Math.abs(v.x1 - x) < 60 &&
      Math.abs(v.y1 - y) < 60 &&
      Sim.segDist(x, y, v.x1, v.y1, v.x2, v.y2) < 12,
  );
const looseEnds = () => {
  const walls = shared();
  return walls.flatMap((w) =>
    (
      [
        [w.x1, w.y1],
        [w.x2, w.y2],
      ] satisfies Point[]
    ).filter((q) => loose(walls, w, ...q)),
  );
};
// Where a line would join a wall near the pointer. Loose ends reach furthest: a second row beside a finished one must not be drawn into it. `line` is what has been drawn so far
function joint(X: number, Y: number, touch: boolean, line: Point[] = []): Joint | null {
  const walls = shared();
  const young = line.length < 4;
  const reach = Math.max(28, Math.min(48, (touch ? 30 : 20) / cam.z));
  let best: Joint | null = null;
  let least = reach;
  const offer = (d: number, x: number, y: number, w?: Wall) => {
    if (d < least) {
      least = d;
      best = [x, y];
      best.w = w;
    }
  };
  if (!young) offer(apart(line[0], [X, Y]), ...line[0]); // round to its own beginning
  for (const w of walls) {
    if (
      Sim.segDist(X, Y, w.x1, w.y1, w.x2, w.y2) >= reach ||
      (line.length && young && Sim.segDist(...line[0], w.x1, w.y1, w.x2, w.y2) < 12)
    ) {
      continue;
    } // not straight back to where it set out from
    for (const [x, y] of [
      [w.x1, w.y1],
      [w.x2, w.y2],
    ]) {
      offer(apart([x, y], [X, Y]) * (loose(walls, w, x, y) ? 1 : 1.8), x, y, w);
    }
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const k = Math.max(0, Math.min(1, ((X - w.x1) * dx + (Y - w.y1) * dy) / (dx * dx + dy * dy || 1)));
    const x = w.x1 + dx * k;
    const y = w.y1 + dy * k;
    offer(apart([x, y], [X, Y]) * 2, x, y, w);
  }
  return best;
}
// The rules want a little room between walls that meet at a sharp angle or halfway along, so a piece that joins one may stop just short. Nobody fits through what is left
function fitted(w: Segment, laid: Segment[], start: unknown, end: unknown): Segment | null {
  const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
  const u = (w.x2 - w.x1) / l;
  const v = (w.y2 - w.y1) / l;
  for (let sum = 3; sum <= 24; sum += 3) {
    for (let a = 0; a <= sum; a += 3) {
      const b = sum - a;
      if (a > 12 || b > 12 || (a && !start) || (b && !end) || l - sum < 10) continue;
      const q = { x1: r1(w.x1 + u * a), y1: r1(w.y1 + v * a), x2: r1(w.x2 - u * b), y2: r1(w.y2 - v * b) };
      if (!Sim.wallBlockedAt(s, ME, q, laid)) return q;
    }
  }
  return null;
}
// start, end: the walls it joins, or null
function planWalls(nodes: Point[], start: Joint | null, end: Joint | null): PlannedWall[] {
  let left = s.players[ME].inv.wall;
  const laid: Segment[] = [];
  return nodes.slice(1).map((n, i) => {
    let w: PlannedWall = { x1: r1(nodes[i][0]), y1: r1(nodes[i][1]), x2: r1(n[0]), y2: r1(n[1]) };
    let why: Obstacle = Sim.wallBlockedAt(s, ME, w, laid);
    const first = start && !i;
    const last = end && i === nodes.length - 2;
    if (why && (first || last)) {
      const q = fitted(w, laid, first, last);
      if (q) {
        w = q;
        why = '';
      }
    }
    w.why = why || (left-- > 0 ? '' : 'Out of walls');
    if (!w.why) laid.push(w);
    return w;
  });
}
function setOut(x: number, y: number, touch: boolean): Drawing {
  const raw: Point = [wx(x), wy(y)];
  const start = joint(...raw, touch);
  return { nodes: [start || raw], raw, start, touch };
}
// Takes a line on to the pointer, like a metro line; pull back to undo. The last piece swings with the pointer, and joins a wall that is near unless that puts it in the way
function trace(nodes: Point[], start: Joint | null, at: Point, touch: boolean) {
  const N = [...nodes];
  const L = RULES.wall.length;
  for (let i = 0; i < 40; i++) {
    const a = N[N.length - 1];
    const b = N[N.length - 2];
    if (b && apart(b, at) < L * 0.6) {
      N.pop();
      continue;
    }
    const d = apart(a, at);
    if (d < L) break;
    N.push([a[0] + ((at[0] - a[0]) / d) * L, a[1] + ((at[1] - a[1]) / d) * L]);
  }
  const end = joint(...at, touch, N);
  const tip = N[N.length - 1];
  const far = apart(tip, at);
  const free: Point[] =
    far > L / 2 ? [...N, [tip[0] + ((at[0] - tip[0]) / far) * L, tip[1] + ((at[1] - tip[1]) / far) * L]] : N;
  if (end) {
    const base = N.length > 1 && apart(tip, end) < L / 2 ? N.slice(0, -1) : N;
    const a = base[base.length - 1];
    const d = apart(a, end);
    const n = Math.ceil(d / (L * 1.08));
    if (d >= L / 2 && (base.length > 1 || apart(end, at) < apart(a, at))) {
      const plan = planWalls(
        [
          ...base,
          ...Array.from({ length: n }, (_, i): Point => [
            a[0] + ((end[0] - a[0]) * (i + 1)) / n,
            a[1] + ((end[1] - a[1]) * (i + 1)) / n,
          ]),
        ],
        start,
        end,
      );
      if (!plan.slice(base.length - 1).some((w) => w.why)) return { N, plan, end };
    }
  }
  return { N, plan: planWalls(free, start, null), end: null };
}
// Only while a line is being drawn, so there is a `press` with all of `Drawing`.
function extend(x: number, y: number) {
  const at: Point = [wx(x), wy(y)];
  const ghost = {
    k: 'wall',
    plan: [],
    joins: press!.start ? [press!.start] : [],
    why: '',
    sx: x,
    sy: y,
  } satisfies WallGhost;
  if (!press!.tray && !press!.drew && Math.hypot(x - press!.sx, y - press!.sy) < 12) {
    view.ghost = ghost;
    return;
  } // still a tap
  let way = trace(press!.nodes!, press!.start!, at, press!.touch);
  let start: Joint | null = press!.start!; // it can be null, but is there
  press!.nodes = way.N;
  if (start && way.plan[0]?.why) {
    const own = trace([press!.raw!], null, at, press!.touch); // along a wall rather than away from it: then it is a line of its own
    if (own.plan.length && !own.plan[0].why) {
      way = own;
      start = null;
      if (own.N.length > 2) {
        press!.nodes = own.N;
        press!.start = null;
      }
    }
  }
  const { plan, end } = way;
  const n = plan.length * 2 + (end ? 1 : 0);
  if (plan.length) press!.drew = true;
  if (press!.n !== n) {
    if (press!.n) {
      Music.touch('button');
      buzz(end ? 14 : 5);
    }
    press!.n = n;
  }
  view.ghost = {
    ...ghost,
    plan,
    joins: [start, end].filter(Boolean) as Joint[], // null is gone
    why: plan.length ? plan[plan.length - 1].why! : '', // `planWalls` tells it of each
  };
}
function hoverWall(x: number, y: number) {
  // in hand under the mouse: a loose piece, or one that carries on from the wall it would join
  const X = wx(x);
  const Y = wy(y);
  const L = RULES.wall.length;
  const J = joint(X, Y, false);
  let plan = [{ x1: X - L / 2, y1: Y, x2: X + L / 2, y2: Y }];
  if (J) {
    const w = J.w!; // no line has begun, so it is a wall
    const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const u = (w.x2 - w.x1) / l;
    const v = (w.y2 - w.y1) / l;
    const side = (X - J[0]) * -v + (Y - J[1]) * u < 0 ? -1 : 1;
    const [a, b] =
      apart(J, [w.x1, w.y1]) < 1 ? [-u, -v] : apart(J, [w.x2, w.y2]) < 1 ? [u, v] : [-v * side, u * side];
    plan = [{ x1: J[0], y1: J[1], x2: J[0] + a * L, y2: J[1] + b * L }];
  }
  view.ghost = { k: 'wall', plan, joins: J ? [J] : [] };
}
function layWalls() {
  // one line, and the tray lets go, as it does after a building, so that nobody draws walls who means to pick up troops
  const plan = (view.ghost as WallGhost | null)?.plan || []; // with walls in hand it is no other
  const ok = plan.filter((w) => !w.why).map((w) => [w.x1, w.y1, w.x2, w.y2].map(r1) as Rubble); // still four numbers
  view.ghost = null;
  if (!ok.length) {
    if (plan.length) {
      slip('spot', plan[0].why);
      Music.touch('no');
      buzz([10, 40, 10]);
    }
    return;
  } // refused, or pulled back to nothing: try again
  Music.touch('bricks', ok.length);
  buzz(18);
  tool = null;
  for (let i = 0; i < ok.length; i += 20) act(['wall', ok.slice(i, i + 20)]);
}

for (const b of $('tray').children) {
  // drag from the tray, or tap to arm and then use the map
  let from: Point | null = null;
  let out = false;
  const k = b.dataset.k;
  b.onpointerdown = (e) => {
    if (b.disabled) return;
    b.setPointerCapture(e.pointerId);
    from = [e.clientX, e.clientY];
    out = false;
  };
  b.onpointermove = (e) => {
    if (!from) return;
    if (!out && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 14) {
      out = carried = true;
      tool = k;
      buzz(8);
      Music.touch('button');
    }
    if (!out) return;
    const over = b.getBoundingClientRect().top > e.clientY;
    if (k !== 'wall') {
      over ? ghostAt(e.clientX, e.clientY, e.pointerType === 'touch') : (view.ghost = null);
      return;
    }
    if (over && !press) {
      press = { wall: true, tray: true, ...setOut(e.clientX, e.clientY, e.pointerType === 'touch') };
    }
    if (press) extend(e.clientX, e.clientY);
  };
  b.onpointerup = () => {
    if (!from) return;
    from = null;
    carried = false;
    if (!out) {
      tool = tool === k ? null : k;
      return;
    }
    if (k === 'wall') {
      if (press) layWalls();
      press = null;
    } else drop();
    tool = null;
  };
  b.onpointercancel = () => {
    from = null;
    carried = false;
    press = null;
    view.ghost = null;
    tool = null;
  };
  b.onclick = (e) => {
    if (e.detail === 0 && !b.disabled) tool = tool === k ? null : k;
  };
}

// ---- the map: hold to gather, tap to send, drag to pan, pinch or wheel to zoom ---------------
const HOLD = 0.17;
/** The fingers on the map, by `pointerId`. */
const ptrs = new Map<number, { x: number; y: number }>();
let pinch: Pinch | null = null;
const frozen = () =>
  demo || !$('rules').hidden || !$('paused').hidden || !$('dawn').hidden || !$('end').hidden;
cv.oncontextmenu = (e) => {
  e.preventDefault();
  if (view.sel.size) slip('free');
  release();
  tool = null;
};
cv.onpointerdown = (e) => {
  if (!demo && !$('rules').hidden) return rules(false); // the map beside them is a way back to it
  if (frozen()) return;
  glide = fling = null;
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) {
    press = null;
    view.gather = view.ghost = null;
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return;
  }
  if (ptrs.size > 1 || e.button === 2) return;
  press = {
    x: e.clientX,
    y: e.clientY,
    sx: e.clientX,
    sy: e.clientY,
    t: performance.now() / 1000,
    mode: e.button === 1 ? 'pan' : tool ? 'build' : 'wait',
    touch: e.pointerType === 'touch',
  };
  if (press.mode === 'build' && s.players[ME].alive) {
    if (tool === 'wall') {
      Object.assign(press, setOut(e.clientX, e.clientY, press.touch));
      extend(e.clientX, e.clientY);
    } else ghostAt(e.clientX, e.clientY, press.touch);
  }
};
cv.onpointermove = (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) {
    if (!tool || e.pointerType !== 'mouse' || frozen()) return;
    return tool === 'wall' ? hoverWall(e.clientX, e.clientY) : ghostAt(e.clientX, e.clientY);
  } // a piece in hand shows under the mouse, walls too
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pinch && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    cam.x -= (x - pinch.x) / cam.z;
    cam.y -= (y - pinch.y) / cam.z;
    zoomAt(x, y, d / (pinch.d || 1));
    pinch = { d, x, y };
    return;
  }
  if (!press) return;
  press.x = e.clientX;
  press.y = e.clientY;
  if (press.mode === 'wait' && Math.hypot(press.x - press.sx, press.y - press.sy) > (press.touch ? 11 : 6)) {
    press.mode = 'pan';
    slip('drag');
    cv.classList.add('pan');
    cam.x -= (press.x - press.sx - dx) / cam.z;
    cam.y -= (press.y - press.sy - dy) / cam.z;
  }
  if (press.mode === 'pan') {
    cam.x -= dx / cam.z;
    cam.y -= dy / cam.z;
    clampCam();
    looked();
    const t = performance.now() / 1000;
    const d = Math.max(0.004, t - (press.at || t - 0.016));
    const k = Math.min(1, d * 18);
    press.vx = (press.vx || 0) * (1 - k) + (dx / d) * k;
    press.vy = (press.vy || 0) * (1 - k) + (dy / d) * k;
    press.at = t;
  } else if (press.mode === 'build' && tool) {
    tool === 'wall' ? extend(press.x, press.y) : ghostAt(press.x, press.y, press.touch);
  }
};
function lift(e: PointerEvent, cancelled?: boolean) {
  if (!ptrs.delete(e.pointerId)) return;
  cv.classList.remove('pan');
  if (pinch) {
    pinch = null; // lifting one finger of two carries on as a drag
    if (ptrs.size === 1) {
      const [q] = ptrs.values();
      press = { x: q.x, y: q.y, sx: q.x, sy: q.y, t: performance.now() / 1000, mode: 'pan', touch: true };
      cv.classList.add('pan');
    } else ptrs.clear();
    return;
  }
  const p = press;
  press = null;
  if (!p) return;
  if (cancelled) {
    view.gather = view.ghost = null;
    return;
  }
  if (p.mode === 'build' && tool === 'wall' && !p.drew) {
    // a tap draws nothing, so with troops to send or to pick up it was meant for them
    view.ghost = null;
    if (view.sel.size || touched(p).length) {
      tool = null;
      p.mode = 'wait';
    } else return news('Drag to draw a wall');
  }
  if (p.mode === 'build' && tool) tool === 'wall' ? layWalls() : drop();
  else if (p.mode === 'pan') {
    if (p.at && performance.now() / 1000 - p.at < 0.07 && Math.hypot(p.vx!, p.vy!) > 90 && !view.calm) {
      const v = Math.min(1, 3200 / Math.hypot(p.vx!, p.vy!));
      fling = { x: p.vx! * v, y: p.vy! * v }; // set together with `at`
    }
  } else if (p.mode === 'gather') {
    view.gather = null;
    if (view.sel.size) did(0);
  } else if (p.mode === 'wait' && lesson && Lesson.STEPS[lesson.i].still) {
    // a staged fight plays by itself
  } else if (p.mode === 'wait') view.sel.size ? send(p) : touchTroops(p);
}
function send(p: MapPress) {
  const x = r1(wx(p.x));
  const y = r1(wy(p.y));
  if (Sim.offMap(s, x, y)) {
    slip('off');
    Music.touch('no');
    buzz([10, 40, 10]);
    return;
  } // they stay selected, for another try
  const b = Sim.structAt(s, x, y);
  const dry = Sim.ashore(s, x, y);
  const at = b || { x: dry[0], y: dry[1] };
  const go = s.troops.filter((t) => view.sel.has(t.id));
  const n = go.length || 1;
  if (!act(['go', x, y, n === Sim.troopCount(s, ME) ? '*' : Sim.pack(view.sel)])) return;
  view.pings.push({ x: at.x, y: at.y, t: view.now });
  view.trail = {
    x0: go.reduce((q, t) => q + t.x, 0) / n,
    y0: go.reduce((q, t) => q + t.y, 0) / n,
    x: at.x,
    y: at.y,
    t: view.now,
  };
  view.goal = {
    x: at.x,
    y: at.y,
    r: Math.max(16, b ? RULES[b.k].r + 14 : Math.sqrt(n * 58) + 10),
    t: view.now,
    ids: view.sel,
  };
  view.sel = new Set(); // an order lets go of the troops, so the next tap starts afresh
  Render.hop(go, view.now);
  Music.touch('send', go.length);
  buzz(14);
  Music.accent('send', go.length);
  did(1);
}
// A quick tap on your own troops picks up the bunch around the finger. On empty ground it points at Select all.
const touched = (p: MapPress) => {
  const X = wx(p.x);
  const Y = wy(p.y);
  return s.troops.filter((t) => t.o === ME && Math.hypot(t.x - X, t.y - Y) < (p.touch ? 26 : 14) / cam.z);
};
function touchTroops(p: MapPress) {
  const mine = s.troops.filter((t) => t.o === ME);
  const hit = touched(p);
  if (!hit.length) {
    if (!mine.length) return;
    if (!view.goal) slip('tap');
    Music.touch('no');
    const b = $('allBtn');
    b.classList.remove('wiggle');
    void b.offsetWidth;
    b.classList.add('wiggle');
    return;
  }
  const got = new Set(hit);
  const todo = [...hit];
  while (todo.length) {
    const a = todo.pop()!;
    for (const t of mine) {
      if (!got.has(t) && Math.hypot(t.x - a.x, t.y - a.y) < 34) {
        got.add(t);
        todo.push(t);
      }
    }
  }
  view.sel = new Set([...got].map((t) => t.id));
  Render.hop([...got], view.now);
  Music.touch('gather', 4);
  buzz(10);
  did(0);
}
cv.onpointerup = (e) => lift(e);
cv.onpointercancel = (e) => lift(e, true);
cv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (frozen()) return;
    const k = -e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016);
    if (view.calm || e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(k));
    else wheel = { x: e.clientX, y: e.clientY, k: (wheel?.k || 0) + k };
  },
  { passive: false },
);

const keys = new Set<string>();
const panKeys = new Set(['arrowup', 'arrowleft', 'arrowdown', 'arrowright', 'w', 'a', 's', 'd']);
addEventListener('keydown', (e) => {
  if (frozen() || e.metaKey || e.ctrlKey || (e.target as Element).tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (panKeys.has(k)) {
    keys.add(k);
    e.preventDefault();
  } else if (k === ' ' && (e.target as Element).tagName !== 'BUTTON') {
    togglePause();
    e.preventDefault();
  } else if (k === 'escape') {
    tool = null;
    view.ghost = null;
    release();
  } else if (k === 'q') selectAll();
  else if (k === 'm') sound(!prefs.sound);
  else if (k === '0' && !net) pace(0.5);
  else if (k === '1' && !net) pace(1);
  else if (k === '2' && !net) pace(2.5);
  else if (k === '=' || k === '+') zoomAt(W / 2, H / 2, 1.2);
  else if (k === '-') zoomAt(W / 2, H / 2, 1 / 1.2);
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// Carrying a building to the edge of the screen moves the map along.
/** Since when it has been there, or 0. */
let edgeSince = 0;
function edge(dt: number) {
  const G = view.ghost;
  if (!G || G.sx === undefined || (!ptrs.size && !carried)) {
    edgeSince = 0;
    return;
  }
  const M = 46;
  const y0 = view.top! + 70;
  const v = (520 * dt) / cam.z;
  const x = G.sx;
  const y = G.sy;
  const H1 = H - 150;
  const dx = x < M ? -1 : x > W - M ? 1 : 0;
  const dy = y < y0 ? -1 : y > H1 && G.k !== 'wall' && !carried ? 1 : 0;
  if (!dx && !dy) {
    edgeSince = 0;
    return;
  }
  if (!edgeSince) edgeSince = view.now;
  if (view.now - edgeSince < 0.25) return; // passing by is not asking
  cam.x += dx * v;
  cam.y += dy * v;
  clampCam();
  if (G.k !== 'wall') {
    const X = wx(x);
    const Y = wy(y);
    view.ghost = { ...G, x: X, y: Y, why: Sim.blockedAt(s, ME, G.k, X, Y) };
  } else if (press?.nodes) extend(x, y);
}
function gather(dt: number) {
  if (!press || press.wall) return;
  if (press.mode === 'wait' && view.now - press.t > 0.05) view.touch = { x: press.x, y: press.y, t: press.t };
  if (press.mode === 'wait' && view.now - press.t > HOLD && !(lesson && Lesson.STEPS[lesson.i].still)) {
    press.mode = 'gather';
    press.r = 16;
  }
  if (press.mode !== 'gather') return;
  press.r = Math.min(Math.max(W, H) * 0.7, press.r! + (90 + press.r! * 1.1) * dt); // 16 since it became a ring
  view.gather = { sx: press.x, sy: press.y, r: press.r };
  const X = wx(press.x);
  const Y = wy(press.y);
  const R = press.r / cam.z;
  const had = (press.got ||= new Set());
  const fresh: Troop[] = [];
  view.sel = new Set();
  for (const t of s.troops) {
    if (t.o === ME && Math.hypot(t.x - X, t.y - Y) < R) {
      view.sel.add(t.id);
      if (!had.has(t.id)) {
        had.add(t.id);
        fresh.push(t);
      }
    }
  }
  if (fresh.length) {
    Render.hop(fresh, view.now);
    press.pop = view.now;
    if (view.now - (press.tick || 0) > 0.055) {
      press.tick = view.now;
      Music.touch('gather', (press.count = (press.count ?? -1) + 1));
      buzz(6);
    }
  }
  view.gather.t = press.pop;
}

// Buttons answer the moment they are touched. (Safari only shows :active if something listens for touches.)
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('pointerdown', (e) => {
  fling = wheel = null;
  const b = (e.target as Element).closest?.<HTMLButtonElement>('button,label'); // a label has no `disabled`
  if (b && !b.disabled) {
    Music.touch('button');
    buzz(6);
  }
});
document.addEventListener('gesturestart', (e) => {
  if (!demo) e.preventDefault();
}); // no page zoom in the middle of a war

// ---- main loop --------------------------------------------------------------------------------
const dark = matchMedia('(prefers-color-scheme: dark)');
let prev = 0;
let saveAt = 0;
let slowTill = 0;
// Big moments land in the hand too, and solo wars hold their breath for a blink.
function weigh() {
  for (const e of s.ev as SeenEvent[]) {
    const mine = e.o === ME || e.was === ME || e.by === ME;
    if (e.k === 'out' || (e.k === 'take' && e.b === 'base' && mine)) {
      buzz(e.was === ME ? [50, 50, 90] : [30, 40, 60]);
      if (!net && !view.calm && !lesson) slowTill = view.now + 0.4;
    } else if (e.k === 'boom') {
      if (Math.hypot(e.x - cam.x, e.y - cam.y) * cam.z < Math.max(W, H)) buzz(45);
    } else if (e.k === 'take' && mine) buzz(e.o === ME ? 25 : [20, 40, 20]);
    else if (e.k === 'open' && e.o === ME) buzz([15, 40, 25]);
    else if (e.k === 'betray' || (e.k === 'join' && e.x !== undefined)) {
      buzz([30, 50, 90]);
      if (!view.calm) slowTill = view.now + 0.4;
    } else if (e.k === 'final' || (e.k === 'drop' && e.kind === 'siege')) buzz([30, 50, 30]);
    else if (e.k === 'stand' && e.on && e.o === ME) buzz([40, 60, 40, 60, 40]);
  }
}
// Keep the phone awake while a war is on.
let awake: WakeLockSentinel | null = null;
let waking = false;
/** How many times that was refused. */
let refused = 0;
async function stayAwake() {
  const want = !demo && !document.hidden && $('paused').hidden && $('end').hidden && (net || speed > 0);
  if (waking || !navigator.wakeLock || want === !!awake) return;
  waking = true;
  try {
    if (want) {
      awake = await navigator.wakeLock.request('screen');
      awake.addEventListener('release', () => {
        awake = null;
      });
    } else {
      await awake!.release();
      awake = null;
    }
  } catch {
    awake = null;
    refused++;
  }
  waking = false;
}
function frame() {
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, now - prev);
  prev = now;
  view.now = now;
  view.night = dark.matches;
  if (net) {
    if (!net.cut) {
      view.lerp = Net.drive(s, dt, () => {
        if (s.ev.some((e) => e.k === 'take' && e.o === ME)) did(3);
      });
      if (net && !net.cut) online();
    }
  } else if (!frozen() || (demo && !s.mission) || ($('end').hidden === false && s.over === null)) {
    acc +=
      dt *
      (demo || (endShown && !speed) ? 1 : speed) *
      (now < slowTill ? 0.22 : 1) *
      ((lesson || coach)?.waits || lesson?.halt
        ? 0
        : lesson
          ? Lesson.STEPS[lesson.i].pace || 1
          : coach
            ? Coach.pace(s as CoachedWar)
            : 1);
    while (acc >= STEP) {
      acc -= STEP;
      if (lesson) s.players[ME].offer = null; // no mornings here
      Sim.step(s, STEP);
      AI.step(s, STEP, demo ? 'hard' : level);
      if (s.mission) Campaign.step(s, STEP);
      if (s.coach) Coach.step(s);
      if (!demo) {
        if (s.ev.some((e) => e.k === 'take' && e.o === ME)) did(3);
        if (s.players[ME].offer && !lesson) {
          dawn();
          acc = 0;
          break;
        }
      }
      if (s.over !== null) {
        acc = 0;
        break;
      }
    }
  }
  if (!net) view.lerp = Math.min(1, acc / STEP);
  if (!demo && !lesson) {
    Stats.watch(war, s, ME, $('paused').hidden && (net || (speed && $('rules').hidden)) ? dt : 0);
  }
  if (demo) {
    if (!s.mission && (s.over !== null || s.day > 25) && $('rules').hidden) toMenu();
  } else {
    if (view.sel.size) {
      const live = new Set<TroopId>();
      for (const t of s.troops) if (view.sel.has(t.id)) live.add(t.id);
      view.sel = live;
    }
    if (!$('dawn').hidden || !$('end').hidden) keys.clear();
    if (keys.size) {
      glide = fling = null;
      looked();
    }
    if (fling) {
      cam.x -= (fling.x * dt) / cam.z;
      cam.y -= (fling.y * dt) / cam.z;
      const k = Math.exp(-dt * 4.4);
      fling.x *= k;
      fling.y *= k;
      const x = cam.x;
      const y = cam.y;
      clampCam();
      if (cam.x !== x) fling.x = 0;
      if (cam.y !== y) fling.y = 0;
      if (Math.hypot(fling.x, fling.y) < 14) fling = null;
    }
    if (wheel) {
      const w = wheel;
      const k = w.k * (1 - Math.exp(-dt * 16));
      zoomAt(w.x, w.y, Math.exp(k));
      w.k -= k;
      wheel = Math.abs(w.k) < 0.002 ? null : w;
    }
    edge(dt);
    view.ends = tool === 'wall' ? looseEnds() : null;
    view.touch = null;
    if (
      view.goal &&
      (now - view.goal.t > 45 ||
        (now - view.goal.t > 0.6 &&
          s.troops.reduce((n, t) => n + +(t.moving && view.goal!.ids.has(t.id)), 0) <=
            view.goal.ids.size * 0.15))
    ) {
      view.goal = null;
    }
    if (keys.size) {
      const v = (700 * dt) / cam.z;
      if (keys.has('w') || keys.has('arrowup')) cam.y -= v;
      if (keys.has('a') || keys.has('arrowleft')) cam.x -= v;
      if (keys.has('s') || keys.has('arrowdown')) cam.y += v;
      if (keys.has('d') || keys.has('arrowright')) cam.x += v;
      clampCam();
    }
    if (glide) {
      const k = view.calm ? 1 : 1 - Math.exp(-dt * 5);
      for (const c of ['x', 'y', 'z'] as const) cam[c] += (glide[c] - cam[c]) * k;
      if (Math.abs(glide.x - cam.x) + Math.abs(glide.y - cam.y) < 1 && Math.abs(glide.z - cam.z) < 0.004) {
        glide = null;
      }
    }
    if (intro) flyHome(dt);
    if (hush && !(intro && !intro.from)) {
      const all = hush;
      hush = null;
      tip();
      all.forEach((f) => f());
    }
    gather(dt);
    hud();
    if (s.mission) goal();
    if (s.over !== null) $('lesson').hidden = true;
    else if (lesson) teach();
    else if (coach) advise();
    if (tool && !s.players[ME].inv[tool]) tool = null;
    if (!tool && !press) view.ghost = null;
    if (!lesson && !endShown && now > lookAt) {
      lookAt = now + 0.4;
      meet();
    }
    if (coach && !$('lesson').hidden) tipAt = now;
    else if (notes.length) {
      if (now - tipAt > 11) {
        notes.shift();
        tip();
      }
    } else if (prefs.tips >= 4 && now - tipAt > 14) did(prefs.tips);
    if (!endShown && !net?.cut && (!s.players[ME].alive || s.over !== null)) finish(victory());
    else if (endShown && s.over !== null && ($('end').hidden || ((net || s.teams) && !ended)) && !net?.cut) {
      finish(victory());
    }
    if (now - saveAt > 5) {
      saveAt = now;
      save();
    }
    if (s.ev.length) weigh();
  }
  if (refused < 3) stayAwake();
  view.pings = view.pings.filter((p) => now - p.t < 0.7);
  if (!demo && !lesson && s.ev.length) report();
  Music.feed(s, view.me, {
    dt,
    cam,
    W,
    H,
    speed: net ? 1 : speed,
    calm: demo
      ? !!s.mission
      : (!net && (!speed || !$('rules').hidden)) || !$('dawn').hidden || !$('end').hidden,
  });
  Render.draw(g, s, { ...view, W, H, dpr });
  s.ev.length = 0;
  requestAnimationFrame(frame);
}
addEventListener('resize', resize);
// Leaving the page pauses a solo war, and says so when you come back. The morning and end screens already wait.
function hold() {
  press = null;
  ptrs.clear();
  pinch = null;
  view.gather = view.ghost = null;
  keys.clear();
  setSpeed(0);
  $('paused').hidden = false;
  $('unpause').focus({ preventScroll: true });
}
$('awayMenu').onclick = toMenu;
$('unpause').onclick = () => {
  $('paused').hidden = true;
  setSpeed(before);
};
$('pausedMenu').onclick = toMenu;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || demo) return;
  Stats.away(war, s);
  save();
  if (speed && !net && !frozen()) hold();
});

function invited() {
  // someone opened a friend's link
  const c = location.hash.slice(1).toUpperCase();
  if (!/^[A-HJ-NP-Z]{4}$/.test(c) || !demo || Net.phase !== 'idle') return;
  friends();
  invite = `You are invited to room ${c}. Add your name and join.`;
  $('frCode').value = c;
  room(Net.status === 'ready' ? invite : undefined);
}
sound(prefs.sound);
resize();
toMenu();
invited();
addEventListener('hashchange', invited);
prev = performance.now() / 1000;
requestAnimationFrame(frame);
expose({
  get me() {
    return ME;
  },
  get s() {
    return s;
  },
  get opening() {
    return !!intro;
  },
  cam,
  view,
  begin,
  dawn,
});
globalThis.gameStarted?.(); // index.html waits for this, and loads the page again without it
