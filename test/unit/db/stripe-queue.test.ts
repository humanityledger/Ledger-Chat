/** The queue of Stripe on a copy of the shared client (lib/queues/bullmq.ts): it waits for work for longer than any call, and gets it. */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { Queue, Worker } from 'bullmq';

const PORT = 6498;
const real = spawnSync('redis-server', ['--version']).status === 0;
let server: ChildProcess | undefined;
beforeAll(() => { if (real) server = spawn('redis-server', ['--port', String(PORT), '--save', ''], { stdio: 'ignore' }); });
afterAll(() => { server?.kill(); vi.unstubAllEnvs(); });

it.skipIf(!real)('a job that arrives after a quiet while is done', async () => {
  vi.stubEnv('REDIS_URL', `redis://127.0.0.1:${PORT}`); vi.stubEnv('NODE_ENV', 'production'); vi.resetModules();
  const { redisClient } = await import('@/lib/redis/client');
  expect((redisClient as { __isMock?: boolean }).__isMock).toBeUndefined();
  const copy = () => redisClient.duplicate({ maxRetriesPerRequest: null, enableOfflineQueue: true });
  const errors: string[] = []; const done: string[] = []; const [a, b] = [copy(), copy()];
  for (const c of [a, b]) c.on('error', () => undefined);
  const worker = new Worker('quiet', async (job) => { done.push(job.name); }, { connection: a });
  worker.on('error', (e) => { errors.push(e.message); });
  await worker.waitUntilReady();
  const queue = new Queue('quiet', { connection: b });
  for (const [name, after] of [['first', 0], ['second', 3_500]] as const) { await new Promise((k) => setTimeout(k, after)); await queue.add(name, {}); }
  await vi.waitFor(() => expect(done).toEqual(['first', 'second']), { timeout: 4_000 });
  expect(errors).toEqual([]);
  await worker.close(true); await queue.close(); for (const c of [a, b, redisClient]) c.disconnect();
}, 20_000);
