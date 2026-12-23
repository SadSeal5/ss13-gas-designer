import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkMix, safeTemperature, solve } from '../src/planner.js';
import { batchColumns, crystallizer } from '../src/stages.js';
import { ENV, planAndCheck } from './plans.js';

const rows = (...lists) => lists.map((list) => Float64Array.from(list));

test('the solver agrees with programs solved by hand', () => {
  // Cheapest feed with at least 8 of one thing and 6 of another: 2 and 2, for 14.
  const { x } = solve([3, 4], rows([2, 2], [1, 2]), [8, 6]);
  assert.ok(Math.abs(x[0] - 2) < 1e-6 && Math.abs(x[1] - 2) < 1e-6);
  // A limit makes it use the expensive one too.
  const limited = solve([1, 5], rows([1, 1], [-1, 0]), [10, -4]);
  assert.ok(
    Math.abs(limited.x[0] - 4) < 1e-6 && Math.abs(limited.x[1] - 6) < 1e-6,
  );
  assert.equal(solve([1], rows([1], [-1]), [10, -4]).x, undefined);
});

test('stages give what the reactions say', () => {
  const last = (id, params) => batchColumns(id, params, ENV).at(-1).net;
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-3 * b, `${a} ≠ ${b}`);
  const bz = last('bz', { T: 100, n: 30, r: 1 });
  close(-bz.n2o / bz.bz, 0.4);
  close(-bz.plasma / bz.bz, 0.8);
  const healium = last('healium', { T: 150, n: 50 });
  close(-healium.freon / healium.healium, 2.75 / 3);
  close(-healium.bz / healium.healium, 0.25 / 3);
  const halon = last('halon', { T: 293, n: 50 });
  close(-halon.bz / halon.halon, 0.5);
  assert.equal(crystallizer('diamond').used.toFixed(2), '0.15');
  assert.equal(crystallizer('fuel_basic').used, 1);
});

test('mixes that react are found', () => {
  const burning = checkMix({ o2: 50, plasma: 50 }, 600, 101);
  assert.deepEqual(
    [burning.stable, burning.reactions[0]],
    [false, 'plasmafire'],
  );
  assert.ok(checkMix({ o2: 21, n2: 79 }, 293.15, 101).stable);
  assert.ok(safeTemperature({ o2: 50, plasma: 50 }, 600, 101) < 373);
  // Hyper-Noblium keeps anything quiet.
  assert.ok(
    checkMix({ o2: 45, plasma: 45, hypernoblium: 10 }, 600, 101).stable,
  );
});

test('what cannot be made says why', () => {
  const miasma = planAndCheck({ type: 'gas', gas: 'miasma', moles: 100 });
  assert.equal(miasma.failed, 'unreachable');
  assert.deepEqual(miasma.unlocks, [{ hfr: true }]);
  const anti = planAndCheck({ type: 'gas', gas: 'antinoblium', moles: 100 });
  assert.deepEqual(anti.unlocks, [{ hfr: true }, { supermatter: true }]);
  const little = { n2o: 100, plasma: 100, o2: 100, n2: 100 };
  const target = { type: 'gas', gas: 'bz', moles: 1000 };
  const short = planAndCheck(target, 'raw', {}, little);
  assert.equal(short.failed, 'stock');
  assert.ok(short.share > 0.02 && short.share < 0.13, short.share);
});

test('mixtures', () => {
  const { main } = planAndCheck({
    type: 'mix',
    parts: { healium: 20, o2: 60, halon: 20 },
    moles: 2000,
    temperature: 293,
    kpa: 1000,
  });
  assert.deepEqual(main.demand, { healium: 400, o2: 1200, halon: 400 });
});
