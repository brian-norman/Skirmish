// The files of the game at any commit, and the short name of some of them (tools/lab/versions.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { hashOf, load, NOW, passOn, put, sourcesOf } from '../../../tools/lab/versions.ts';

/** The hash of a tree, as the lab makes it. */
const hashOfTree = (files: { file: string; text: string }[]) => hashOf(JSON.stringify(files));

describe('the hash of a tree', () => {
  const files = [
    { file: 'sim.ts', text: 'export const RULES = {};' },
    { file: 'sim/rules.ts', text: '' },
  ];

  test('is the same for the same files', () => {
    expect(hashOfTree(structuredClone(files))).toBe(hashOfTree(files));
  });

  test.each([
    { what: 'a letter', other: [{ ...files[0], text: 'export const RULES = [];' }, files[1]] },
    { what: 'the name of a file', other: [files[0], { ...files[1], file: 'sim/rule.ts' }] },
    { what: 'a file more', other: [...files, { file: 'ai.ts', text: '' }] },
    { what: 'a file less', other: files.slice(1) },
  ])('changes with $what', ({ other }) => {
    expect(hashOfTree(other)).not.toBe(hashOfTree(files));
  });

  test('is short, and knows where one text ends and the next begins', () => {
    expect.soft(hashOf('a')).toMatch(/^[0-9a-f]{12}$/);
    expect.soft(hashOf('ab', 'c')).not.toBe(hashOf('a', 'bc'));
    expect.soft(hashOf(1)).toBe(hashOf('1'));
  });
});

describe('the files of now', () => {
  test('are all of src/, in order, wherever a module is divided', () => {
    const files = sourcesOf();
    const names = files.map(({ file }) => file);

    expect.soft(names).toContain('sim.ts');
    expect.soft(names).toContain('sim/types.ts');
    expect.soft(names).toEqual(names.toSorted());
    const { text } = files.find(({ file }) => file === 'sim.ts')!;
    expect.soft(text).toBe(fs.readFileSync(path.join(NOW, 'sim.ts'), 'utf8'));
  });
});

describe('a folder with a version', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'versions-'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true }));

  test.each([
    { layout: 'modules', file: 'sim.ts', text: 'export const RULES: object = { daySeconds: 1 };' },
    { layout: 'scripts', file: 'sim.js', text: 'module.exports = { RULES: { daySeconds: 1 } };' },
  ])('can be loaded when it holds $layout', ({ file, text }) => {
    put([{ file, text }], folder);

    expect(load(folder, 'sim').RULES).toEqual({ daySeconds: 1 });
  });

  test('can have a module of another version in place of its own', () => {
    const [before, after] = ['before', 'after'].map((name) => path.join(folder, name));
    put([{ file: 'sim.js', text: 'module.exports = { RULES: { daySeconds: 1 } };' }], before);
    put([{ file: 'sim.ts', text: 'export const RULES = { daySeconds: 2 };' }], after);

    passOn(path.join(before, 'sim.js'), path.join(after, 'sim.ts'));

    expect(load(after, 'sim').RULES).toEqual({ daySeconds: 1 });
  });
});
