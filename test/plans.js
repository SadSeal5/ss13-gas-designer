// Shared by the planner tests: plays a whole plan in the simulator and adds up the gas.
import assert from 'node:assert/strict';
import { DATA } from '../src/data.js';
import { plan, replay } from '../src/planner.js';

export const STOCK = Object.fromEntries(
  Object.entries(DATA.tankMoles).map(([gas, moles]) => [gas, moles * 7]),
);
export const ENV = {
  tier: 1,
  machines: 2,
  tiles: 9,
  scrubbers: 1,
  hfr: false,
  supermatter: false,
};

function inventory(made, env) {
  const have = { ...made.raw };
  const steps = [...made.starters.flatMap((s) => s.steps), ...made.steps];
  for (const step of steps) {
    const { net, batches } = replay(step, env);
    for (const gas in net) have[gas] = (have[gas] ?? 0) + net[gas] * batches;
  }
  return { have, steps };
}

export function checkPlan(made, stock, env, name) {
  const { have, steps } = inventory(made, env);
  const size = Object.values(made.demand).reduce((a, b) => a + b, 0);
  for (const gas in made.demand)
    assert.ok(
      have[gas] >= made.demand[gas] * 0.98,
      `${name}: ${have[gas]} of ${made.demand[gas]} ${gas}`,
    );
  for (const gas in have)
    assert.ok(
      have[gas] >= -0.005 * Math.max(size, 100),
      `${name}: ${have[gas]} ${gas} at the end`,
    );
  for (const gas in made.raw)
    assert.ok(made.raw[gas] <= stock[gas] * 1.01, `${name}: too much ${gas}`);
  const known = new Set(Object.keys(made.raw));
  for (const step of steps)
    for (const gas in step.column.net)
      if (step.column.net[gas] > 0) known.add(gas);
  for (const step of steps)
    for (const gas in step.column.start)
      assert.ok(known.has(gas), `${name}: nothing gives ${gas}`);
}

/** Plans it and checks the plan and its alternatives. */
export function planAndCheck(
  target,
  objective = 'raw',
  extra = {},
  stock = STOCK,
) {
  const env = { ...ENV, ...extra };
  const name = `${JSON.stringify(target)} ${objective} ${JSON.stringify(extra)}`;
  const result = plan({ target, objective, stock, env });
  if (result.main)
    for (const made of [result.main, ...result.alternatives])
      checkPlan(made, stock, env, name);
  return { ...result, name };
}
