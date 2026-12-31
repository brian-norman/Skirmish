// A thread that plays wars. war-store.ts starts as many as there are cores, and gives each one war after the other.
import { parentPort } from 'node:worker_threads';
import { playJob, type TableJob, type WarJob } from './play-war.ts';

parentPort?.on('message', (job: WarJob | TableJob) => parentPort?.postMessage(playJob(job)));
