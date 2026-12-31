// Renders the score offline and measures it: whole scenes, then every piece quiet and loud, then every single sound by itself. Nothing
// may be broken, clipped or silent, and no piece much louder than the others. How it measures is in music/measure.ts.
// To listen to what it renders:  WAV=/tmp/wavs npx playwright test music
import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import type { AccentName, NoiseName, TouchName } from '../../src/music/types.ts';
import type { SongName } from '../../src/songs.ts';
import { expect, test as base } from '../support/game-page.ts';
import { installMeasure, installRender, type Reading, type Rendered, type Scene } from './music/measure.ts';

const WAV_FOLDER = process.env.WAV;
const SOURCES = path.join(import.meta.dirname, '../../src');
// Rendering uses more than one core for each piece.
const LANES = 3;

// ---- the report --------------------------------------------------------------

// pcm: the samples as `measure` gives them.
function saveWav(folder: string, name: string, pcm: string) {
  const samples = Buffer.from(pcm, 'base64');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(44100, 24);
  header.writeUInt32LE(176400, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples.length, 40);
  fs.writeFileSync(path.join(folder, `${name}.wav`), Buffer.concat([header, samples]));
}

const describe = (name: string, seconds: number, reading: Reading) =>
  [
    `${name.padEnd(15)} peak ${reading.peak.toFixed(2)}`,
    `loudness ${reading.loudness.toFixed(1)} dB`,
    `clipped ${reading.clipped}`,
    `bad ${reading.bad}`,
    `dc ${reading.offset.toFixed(4)}`,
    `stereo ${reading.width.toFixed(3)}`,
    `longest silence ${reading.silence}s`,
    `${seconds}s rendered in ${Math.floor(reading.took)}ms`,
    reading.songs.join(' '),
  ].join(' | ');

const measure = (page: Page, what: Rendered, seconds: number) =>
  page.evaluate(([scene, length, withSamples]) => self.measure(scene, length, withSamples), [
    what,
    seconds,
    Boolean(WAV_FOLDER),
  ] as const);

interface Listener {
  page: Page;
  // Measures so many seconds of a scene, checks that they are sound, and writes them into the report.
  hear: (name: string, scene: Scene, seconds: number) => Promise<Reading>;
  // Adds a line to the report.
  note: (line: string) => void;
}

const test = base.extend<{ music: Listener }>({
  music: async ({ browser, site }, use, testInfo) => {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(site);
    await page.evaluate(installRender);
    await page.evaluate(installMeasure);
    const lines: string[] = [];
    const hear: Listener['hear'] = async (name, scene, seconds) => {
      const reading = await measure(page, scene, seconds);
      const line = describe(name, seconds, reading);
      lines.push(line);
      const { bad, clipped, peak, silence } = reading;
      expect
        .soft(bad || clipped || peak < 0.05 || silence > 2, `not broken, clipped or silent: ${line}`)
        .toBeFalsy();
      if (WAV_FOLDER) saveWav(WAV_FOLDER, name, reading.pcm);
      return reading;
    };
    await use({ page, hear, note: (line) => lines.push(line) });
    expect.soft(errors, 'no script errors').toEqual([]);
    if (lines.length) await testInfo.attach('readings', { body: lines.join('\n') });
    await page.close();
  },
});

// Several at a time, on the one page.
async function inLanes<Item>(items: Item[], work: (item: Item) => Promise<void>) {
  const waiting = items.values();
  const lane = async () => {
    for (const item of waiting) await work(item);
  };
  await Promise.all(Array.from({ length: LANES }, lane));
}

// ---- the music ---------------------------------------------------------------

const SCENES: Record<string, Scene> = {
  quiet: { size: 0.15, heat: 0, day: 0 },
  busy: { size: 0.7, heat: 0.35, day: 2, march: 0.6, water: 1 },
  battle: { size: 1, heat: 1, day: 4, accents: true },
  'end of war': { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'win' },
  defeat: { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'lose' },
  paused: { size: 0.5, heat: 0.5, day: 1, calm: true },
  'night in woods': { size: 0.3, heat: 0, day: 1, night: 1, wood: 1 },
};

test('whole scenes', async ({ music }) => {
  await inLanes(Object.entries(SCENES), async ([name, scene]) => {
    await music.hear(name, scene, 30);
  });
});

test('a week has several pieces', async ({ music }) => {
  const { songs } = await music.hear('a week', { size: 0.5, heat: 0.2, days: 22 }, 154);
  expect(songs.length, `pieces in a week: ${songs.join(' ')}`).toBeGreaterThanOrEqual(5);
});

test('every piece, quiet and loud', async ({ music }) => {
  const songs = await music.page.evaluate(() => Object.keys(Songs.SONGS) as SongName[]);
  const loudnessOf: Record<string, number> = {};
  const tasks = songs.flatMap((song) => [
    { song, loud: false },
    { song, loud: true },
  ]);
  await inLanes(tasks, async ({ song, loud }) => {
    const scene = loud ? { size: 0.9, heat: 0.7, day: 0, song } : { size: 0.2, heat: 0, day: 0, song };
    const reading = await music.hear(`${song}, ${loud ? 'loud' : 'quiet'}`, scene, 24);
    if (loud) loudnessOf[song] = reading.loudness;
  });
  const all = Object.values(loudnessOf);
  expect(
    Math.max(...all) - Math.min(...all),
    `no piece is much louder than the others: ${JSON.stringify(loudnessOf)}`,
  ).toBeLessThanOrEqual(5);
});

// ---- the sounds --------------------------------------------------------------

// The names of all sounds, by kind.
const soundNames = (page: Page) =>
  page.evaluate(() => Music.engine(new OfflineAudioContext(2, 100, 44100), 1).names);

interface Sound {
  kind: 'touch' | 'fx' | 'accent';
  name: string;
  what: Rendered;
  // How long to listen, in seconds.
  seconds: number;
}

// An accent rides on the music, so it is judged by what it adds.
const accent = (name: AccentName, detail: Scene['detail'] = 5): Sound => ({
  kind: 'accent',
  name,
  what: { size: 0.3, heat: 0, day: 0, air: 0, calm: true, alone: true, only: name, at: 8, detail },
  seconds: 8,
});

async function everySound(page: Page): Promise<Sound[]> {
  const names = await soundNames(page);
  const accents = names.accent as AccentName[];
  return [
    ...accents.map((name) => accent(name, name === 'open' ? 'turncoat' : undefined)),
    ...names.touch.map((name): Sound => ({
      kind: 'touch',
      name,
      what: { touch: name as TouchName },
      seconds: 3,
    })),
    ...names.fx.map((name): Sound => ({ kind: 'fx', name, what: { fx: name as NoiseName }, seconds: 3 })),
    accent('open', 'siege'),
  ];
}

test('every sound by itself', async ({ music: { page, note } }) => {
  const heard: Record<Sound['kind'], string[]> = { touch: [], fx: [], accent: [] };
  await inLanes(await everySound(page), async ({ kind, name, what, seconds }) => {
    const { bad, clipped, loudest } = await page.evaluate(([sound, length]) => self.measure(sound, length), [
      what,
      seconds,
    ] as const);
    heard[kind].push(`${name} ${loudest.toFixed(0)}`);
    expect.soft(bad || clipped, `${kind} ${name}: not broken or clipped`).toBeFalsy();
    expect.soft(loudest, `${kind} ${name}: loud enough to hear, in dB`).toBeGreaterThanOrEqual(-62);
  });
  for (const [kind, list] of Object.entries(heard)) {
    note(`loudest tenth of a second, dB, ${kind}: ${list.sort().join(', ')}`);
  }
});

// The game keeps no list of the sounds it asks for, so they are looked up in its sources, wherever in src/ they are.
function soundsAskedFor() {
  const files = fs
    .readdirSync(SOURCES, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'));
  const text = files.map((name) => fs.readFileSync(path.join(SOURCES, name), 'utf8')).join('\n');
  const ask = /(?:Music\.(?:touch|accent)\(|play(?:Touch|Accent)\(|hear\(\s*frame,\s*)'([a-z]+)'/g;
  return [...text.matchAll(ask)].map((match) => match[1]);
}

test('every sound the game asks for exists', async ({ music }) => {
  const known = Object.values(await soundNames(music.page)).flat();
  const asked = soundsAskedFor();
  expect(asked.length, 'places that ask for a sound').toBeGreaterThan(50);
  expect(
    asked.filter((name) => !known.includes(name)),
    'asked for, but not a sound',
  ).toEqual([]);
});
