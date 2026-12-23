// Every gas and every crystal, for every objective. Split over workers, there are a lot of them.
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { test } from 'node:test';
import {
  isMainThread,
  parentPort,
  Worker,
  workerData,
} from 'node:worker_threads';
import { DATA } from '../src/data.js';
import { planAndCheck } from './plans.js';

const jobs = [];
for (const objective of ['raw', 'time', 'balanced']) {
  for (const gas in DATA.gases)
    for (const moles of [30, 1000])
      jobs.push([{ type: 'gas', gas, moles }, objective, {}]);
  for (const recipe in DATA.recipes)
    jobs.push([
      { type: 'crystal', recipe, count: 3 },
      objective,
      { supermatter: true, tier: 4 },
    ]);
}
for (const gas in DATA.gases)
  jobs.push([{ type: 'gas', gas, moles: 1000 }, 'raw', { hfr: true }]);

function run([target, objective, extra]) {
  try {
    const { failed, missing } = planAndCheck(target, objective, extra);
    if (!failed) return null;
    const expected =
      failed === 'unreachable' &&
      !extra.hfr &&
      missing.every((gas) => gas === 'miasma' || gas === 'antinoblium');
    return expected
      ? null
      : `${JSON.stringify(target)} ${objective} ${JSON.stringify(extra)}: ${failed}`;
  } catch (error) {
    return error.message;
  }
}

if (isMainThread)
  test('every target gets a plan that works', async () => {
    const count = Math.max(1, Math.min(8, availableParallelism() - 2));
    const wrong = await Promise.all(
      Array.from({ length: count }, (_, i) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { i, count },
        });
        return new Promise((resolve, reject) => {
          worker.once('message', resolve);
          worker.once('error', reject);
        });
      }),
    );
    assert.deepEqual(wrong.flat(), []);
  });
else {
  const { i, count } = workerData;
  parentPort.postMessage(
    jobs
      .filter((_, n) => n % count === i)
      .map(run)
      .filter(Boolean),
  );
}
