// Real Workers with a throwaway database, for stats.test.ts, and the ways to send them a report and to look at what they stored.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  experimental_readRawConfig as readSettings,
  getPlatformProxy,
  type Unstable_RawConfig,
} from 'wrangler';
import type { Row } from '../../../../worker/stat-table.ts';
import { startWorker, type RunningWorker } from '../../../support/worker.ts';

export const root = path.join(import.meta.dirname, '../../../..');
const inRoot = (file: string) => path.join(root, file);

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const DATABASE: Unstable_RawConfig = {
  d1_databases: [{ binding: 'STATS', database_name: 'skirmish-stats', database_id: 'test' }],
};

// The database, as far as this test asks it.
interface Database {
  prepare(sql: string): { all<Found>(): Promise<{ results: Found[] }> };
}

// The settings of wrangler.jsonc for a file in another folder, without its database.
function settingsFrom(more: Unstable_RawConfig): Unstable_RawConfig {
  const { previews, $schema, d1_databases, ...rest } = readSettings({
    config: inRoot('wrangler.jsonc'),
  }).rawConfig;
  const { build, assets, main } = rest;
  return {
    ...rest,
    main: inRoot(main!),
    build: { ...build, watch_dir: [build!.watch_dir!].flat().map(inRoot) },
    assets: { ...assets, directory: inRoot(assets!.directory!) },
    ...more,
  };
}

// They all live in one folder, which goes when they stop.
export class Servers {
  readonly dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-stats-'));
  private readonly running: RunningWorker[] = [];
  private database: Database | undefined;
  private closeDatabase: (() => Promise<void>) | undefined;

  // Starts a Worker with the real settings and a few others, and says its address. `data` is where it keeps its database.
  async start(file: string, more: Unstable_RawConfig = {}, data?: string) {
    const settings = path.join(this.dir, file);
    fs.writeFileSync(settings, JSON.stringify(settingsFrom(more)));
    const worker = await startWorker({ file: settings, dir: data });
    this.running.push(worker);
    return worker.site;
  }

  // Opens the database that the Workers with `dir` for their data share. Wrangler is asked for it once, since it takes seconds to start.
  async openDatabase() {
    const file = path.join(this.dir, 'db.json');
    fs.writeFileSync(file, JSON.stringify({ name: 'look', compatibility_date: '2025-01-01', ...DATABASE }));
    const { env, dispose } = await getPlatformProxy<{ STATS: Database }>({
      configPath: file,
      persist: { path: path.join(this.dir, 'v3') },
    });
    this.database = env.STATS;
    this.closeDatabase = dispose;
  }

  async ask<Found = Row>(sql: string, tries = 9): Promise<Found[]> {
    try {
      return (await this.database!.prepare(sql).all<Found>()).results;
    } catch (error) {
      // The Worker was writing.
      const isBusy = error instanceof Error && /SQLITE_BUSY|locked/.test(error.message);
      if (!isBusy || !tries) throw error;
      await pause(200);
      return this.ask(sql, tries - 1);
    }
  }

  async stop() {
    await Promise.all([this.closeDatabase?.(), ...this.running.map((worker) => worker.stop())]);
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

// Sends reports to a Worker, as if from a page of `origin`. Each resolves with the status of the answer.
export const reportsTo =
  (site: string) =>
  async (report: unknown, origin = site) => {
    const body = typeof report === 'string' ? report : JSON.stringify(report);
    const { status } = await fetch(`${site}/stat`, { method: 'POST', headers: { origin }, body });
    return status;
  };
export type SendReport = ReturnType<typeof reportsTo>;
