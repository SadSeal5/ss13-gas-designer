// Finds the chain of stages that makes a target out of the raw gases.
//
// A linear program picks how many runs of which column to do so that no gas ends below zero. What it
// cannot see on its own are one-time costs: the gas that stays in a chamber at the end, and batches
// that take as long half full. Those are spread over the runs of the previous answer, and it is solved
// again until the answer stays the same.
import { DATA } from './data.js';
import { createMix, D, heatCapacity, pressure, react } from './reactions.js';
import {
  allColumns,
  crystallizerColumn,
  FLOW_SECONDS,
  heatLoad,
  heatPower,
  hfrColumns,
  METHODS,
  neighbours,
  playBatch,
  playTritium,
  TURNAROUND_SECONDS,
} from './stages.js';

const TINY = 1e-9;
const ROUNDS = 10;
/** Conditions of one method that stay in the running between looks at all of them. */
const SHORTLIST = 14;
/** How many HFR setups are looked at more closely. */
const SETUPS = 6;
/** How many ways without one of the methods are worked out. */
const ALTERNATIVES = 5;
const REFINEMENTS = [0.35, 0.15, 0.06];
/** Fewest minutes a tile of a burn chamber should be running, before it takes more tiles. */
const FLOW_MINUTES = 5;

/**
 * Minimises cost·x with rows·x >= demand and x >= 0, for costs that are not negative.
 * `rows` are Float64Arrays. Returns x, or the index of a row that cannot be met.
 */
export function solve(cost, rows, demand) {
  const n = cost.length;
  const m = rows.length;
  // The dual simplex method: all slacks is a start that is optimal, but not yet possible.
  const width = n + m + 1;
  const table = rows.map((row, i) => {
    const line = new Float64Array(width);
    for (let j = 0; j < n; j++) line[j] = -row[j];
    line[n + i] = 1;
    line[width - 1] = -demand[i];
    return line;
  });
  const reduced = new Float64Array(width);
  // Different costs for everything, so that it cannot go around in circles.
  for (let j = 0; j < n; j++) reduced[j] = cost[j] + 1e-10 * (1 + (j % 97));
  const basis = rows.map((_, i) => n + i);
  const tolerance = 1e-7;
  for (let step = 0; step < 2000; step++) {
    let leaving = -1;
    let worst = 0;
    for (let i = 0; i < m; i++) {
      const lack = -table[i][width - 1] / (1 + Math.abs(demand[i]));
      if (lack > tolerance && lack > worst) {
        worst = lack;
        leaving = i;
      }
    }
    if (leaving < 0) {
      const x = new Float64Array(n);
      for (let i = 0; i < m; i++)
        if (basis[i] < n) x[basis[i]] = Math.max(table[i][width - 1], 0);
      // What one more of each demand would cost.
      return { x, reduced, prices: reduced.slice(n, n + m) };
    }
    const line = table[leaving];
    let entering = -1;
    let least = Infinity;
    for (let j = 0; j < width - 1; j++) {
      if (line[j] >= -1e-9) continue;
      const ratio = reduced[j] / -line[j];
      if (
        ratio < least - 1e-13 ||
        (ratio < least + 1e-13 && line[j] < line[entering])
      ) {
        least = ratio;
        entering = j;
      }
    }
    if (entering < 0) return { impossible: leaving };
    const pivot = line[entering];
    for (let j = 0; j < width; j++) line[j] /= pivot;
    for (let i = 0; i < m; i++) {
      const factor = i === leaving ? 0 : table[i][entering];
      if (factor)
        for (let j = 0; j < width; j++) table[i][j] -= factor * line[j];
    }
    const factor = reduced[entering];
    if (factor)
      for (let j = 0; j < width - 1; j++)
        reduced[j] = Math.max(reduced[j] - factor * line[j], 0);
    basis[leaving] = entering;
  }
  return { impossible: -1 };
}

const sum = (values) => Object.values(values).reduce((a, b) => a + b, 0);

/** How `runs` of a column are split into batches on tiles. */
export function arrange(column, runs, env) {
  const most = column.slots === 'one' ? 1 : (column.tiles ?? env.tiles);
  if (column.flow) {
    const tiles = Math.min(most, Math.max(1, Math.ceil(runs / FLOW_MINUTES)));
    return { tiles, batches: 1, scale: runs / tiles, runs };
  }
  if (column.whole)
    return {
      tiles: 1,
      batches: Math.ceil(runs - 1e-6),
      scale: 1,
      runs: Math.ceil(runs - 1e-6),
    };
  const real = Math.max(runs, column.smallest);
  const batches = Math.max(1, Math.ceil(real / most - 1e-6));
  let best = null;
  // Full tiles are closest to what was calculated.
  for (let b = batches; b <= batches + 2; b++) {
    const tiles = Math.max(1, Math.ceil(real / b - 1e-6));
    const scale = real / (b * tiles);
    if (!best || scale > best.scale + 0.03) best = { tiles, batches: b, scale };
  }
  // A run that is too small would not react to the end, then make a bit more.
  best.scale = Math.min(Math.max(best.scale, column.smallest), 1);
  return { ...best, runs: best.tiles * best.batches * best.scale };
}

/** Seconds, and the gas that is left in the chamber, for a number of runs. */
function totals(column, runs, env) {
  const plan = arrange(column, runs, env);
  const load = heatLoad(column);
  const heat = (load.reaction + load.warming) * plan.runs;
  const power = heatPower(column, heat, plan.tiles, env);
  const reacting = column.flow
    ? (plan.runs / plan.tiles) * 60
    : plan.batches * column.ticks * 0.5;
  const moving = power ? Math.abs(heat) / power : 0;
  const pauses = column.flow
    ? (column.startup ?? 0)
    : plan.batches * TURNAROUND_SECONDS;
  const left = {};
  const share = column.flow ? plan.tiles : plan.tiles * plan.scale;
  for (const gas in column.start) {
    const kept = Math.min(column.start[gas], column.end[gas] ?? 0) * share;
    if (kept > TINY) left[gas] = kept;
  }
  return {
    ...plan,
    left,
    heat,
    power,
    seconds: Math.max(reacting, moving) + pauses,
    heatLimited: moving > reacting * 1.05,
  };
}

/** Which gases can be had at all, starting from the stock. */
function reachable(columns, stock) {
  const known = new Set(Object.keys(stock).filter((gas) => stock[gas] > 0));
  let waiting = columns;
  for (;;) {
    const ready = [];
    const rest = [];
    for (const column of waiting)
      (Object.keys(column.start).every((gas) => known.has(gas))
        ? ready
        : rest
      ).push(column);
    if (!ready.length)
      return { known, usable: columns.filter((c) => !rest.includes(c)) };
    // Reachable is about kinds of gas, columns of one method share them.
    for (const column of ready)
      for (const gas in column.net) if (column.net[gas] > 0) known.add(gas);
    waiting = rest;
  }
}

/** The conditions of every method that are closest to being worth it, and what was chosen. */
function shortlist(columns, chosen, reduced) {
  const methods = new Map();
  columns.forEach((column, j) => {
    if (!methods.has(column.id)) methods.set(column.id, []);
    methods
      .get(column.id)
      .push({ column, rank: chosen.has(column) ? -1 : reduced[j] });
  });
  return [...methods.values()].flatMap((all) =>
    all
      .sort((a, b) => a.rank - b.rank)
      .slice(0, SHORTLIST)
      .map(({ column }) => column),
  );
}

/** One answer for a set of columns and what raw gas and time are worth. */
function optimise(problem, columns, weights, start) {
  const { demand, stock, env, limit = stock, rough = false } = problem;
  const gases = [
    ...new Set([...Object.keys(DATA.gases), ...Object.keys(demand)]),
  ];
  const raws = Object.keys(stock).filter((gas) => stock[gas] > 0);
  // What makes more of a gas that it needs itself to start: the first of it has to come from elsewhere.
  const grows = (column, gas) => gas in column.start && column.net[gas] > 0;
  const seeds = new Map();
  for (const column of columns)
    for (const gas in column.start)
      if (grows(column, gas) && !seeds.has(gas)) seeds.set(gas, seeds.size);
  const target = Math.max(...Object.values(demand));
  const everything = columns;
  let flow = start?.flow ?? {};
  let best = null;
  let runsBefore = start?.chosen ?? new Map();
  const extra = {};
  for (let round = 0; round < ROUNDS; round++) {
    const n = columns.length + raws.length;
    const rows = gases.map(() => new Float64Array(n));
    const row = Object.fromEntries(gases.map((gas, i) => [gas, rows[i]]));
    const cost = new Float64Array(n);
    const scales = new Float64Array(n);
    const seedRows = [...seeds].map(() => new Float64Array(n));
    columns.forEach((column, j) => {
      // How many runs there would be, to know how one-time costs spread.
      const main =
        column.makes && column.net[column.makes] > 0 ? column.makes : null;
      const gives = main ? column.net[main] : 0;
      const expected =
        runsBefore.get(column) ??
        (gives ? (flow[main] ?? target) / gives : column.flow ? 10 : 1);
      const runs = Math.max(expected, TINY);
      const all = totals(column, runs, env);
      const share = all.runs / runs;
      const unit = gives ? 1 / gives : 1 / Math.max(sum(column.start), 1);
      scales[j] = unit;
      for (const gas in column.net)
        row[gas][j] =
          column.net[gas] * unit * (column.net[gas] < 0 ? share : 1);
      for (const gas in all.left) row[gas][j] -= (all.left[gas] / runs) * unit;
      for (const gas in column.net) {
        if (!(column.net[gas] > 0) || !seeds.has(gas)) continue;
        const filled = all.tiles * (column.flow ? 1 : all.scale);
        seedRows[seeds.get(gas)][j] = grows(column, gas)
          ? ((-column.start[gas] * filled) / runs) * unit
          : column.net[gas] * unit;
      }
      cost[j] =
        ((weights.time * all.seconds + (weights.step ?? 0)) / runs) * unit;
    });
    raws.forEach((gas, i) => {
      const j = columns.length + i;
      scales[j] = 1;
      row[gas][j] = 1;
      cost[j] = weights.raw / stock[gas];
      const most = new Float64Array(n);
      most[j] = -1;
      rows.push(most);
      if (seeds.has(gas)) seedRows[seeds.get(gas)][j] = 1;
    });
    rows.push(...seedRows);
    // Costs around one keep the tolerances of the solver meaningful.
    const top = Math.max(...cost.filter((c) => c > 0), TINY);
    const answer = solve(
      cost.map((c) => c / top),
      rows,
      [
        ...gases.map((gas) => (demand[gas] ?? 0) + (extra[gas] ?? 0)),
        ...raws.map((gas) => -limit[gas]),
        ...seedRows.map(() => 0),
      ],
    );
    if (!answer.x) {
      if (best) break;
      if (columns !== everything) {
        columns = everything;
        continue;
      }
      // Residue may be what makes it impossible, the next round knows better how much there is.
      return {
        impossible:
          gases[answer.impossible] ??
          raws[answer.impossible - gases.length] ??
          null,
      };
    }
    const chosen = new Map();
    flow = {};
    columns.forEach((column, j) => {
      const runs = answer.x[j] * scales[j];
      if (runs <= 1e-7) return;
      chosen.set(column, runs);
      for (const gas in column.net)
        if (column.net[gas] > 0)
          flow[gas] = (flow[gas] ?? 0) + column.net[gas] * runs;
    });
    const result = assess(problem, chosen);
    result.value =
      weights.raw * result.rawShare +
      weights.time * result.seconds +
      (weights.step ?? 0) * result.stages.length;
    result.flow = flow;
    result.prices = Object.fromEntries(
      gases.map((gas, i) => [gas, answer.prices[i] * top]),
    );
    const same =
      runsBefore.size === chosen.size &&
      [...chosen].every(
        ([column, runs]) =>
          Math.abs((runsBefore.get(column) ?? 0) - runs) < 0.01 * runs,
      );
    if (result.short < 1e-3 && (!best || result.value < best.value - 1e-12))
      best = result;
    runsBefore = chosen;
    const settled = same && result.short < 1e-3;
    if (columns === everything) {
      if (settled) break;
      if (rough) columns = shortlist(columns, chosen, answer.reduced);
    } else if (settled) columns = everything;
    // More stays behind than it looked like, so make more.
    for (const gas in result.lacking)
      extra[gas] = (extra[gas] ?? 0) + result.lacking[gas] * 1.02;
  }
  return best ?? { impossible: null };
}

/** What a choice of runs really takes and lasts. */
function assess({ demand, stock, env, limit = stock }, chosen) {
  const balance = {};
  const add = (gas, moles) => {
    balance[gas] = (balance[gas] ?? 0) + moles;
  };
  let seconds = 0;
  const stages = [];
  for (const [column, runs] of chosen) {
    const all = totals(column, runs, env);
    for (const gas in column.net) add(gas, column.net[gas] * all.runs);
    for (const gas in all.left) add(gas, -all.left[gas]);
    seconds += all.seconds;
    stages.push({ column, asked: runs, ...all });
  }
  for (const gas in demand) add(gas, -demand[gas]);
  const raw = {};
  let short = 0;
  let rawShare = 0;
  const surplus = {};
  const lacking = {};
  for (const gas in balance) {
    if (balance[gas] < -1e-6) {
      if (stock[gas] > 0) {
        raw[gas] = -balance[gas];
        rawShare += raw[gas] / stock[gas];
        short = Math.max(short, raw[gas] / limit[gas] - 1);
      } else {
        lacking[gas] = -balance[gas];
        short = Math.max(short, -balance[gas] / Math.max(sum(demand), 1));
      }
    } else if (balance[gas] > 1e-3) surplus[gas] = balance[gas];
  }
  return { chosen, stages, raw, rawShare, seconds, surplus, lacking, short };
}

/** Methods that are the same thing to a player: one title, or one reactor setup. */
const family = (id) =>
  METHODS[id]?.title[1] ?? id.split(':').slice(0, 3).join(':');
const families = (result) =>
  new Set(result.stages.map(({ column }) => family(column.id)));

/** Solves, then looks around the chosen conditions for better ones. */
function refine(problem, columns, weights) {
  let best = optimise(problem, columns, weights);
  // Where it ends depends on where it starts, because one-time costs are only guessed at first.
  for (const start of problem.starts ?? []) {
    if (!start.stages?.every(({ column }) => columns.includes(column)))
      continue;
    const next = optimise(problem, columns, weights, start);
    if (next.stages && (!best.stages || next.value < best.value)) best = next;
  }
  if (!best.stages) return best;
  let all = columns;
  for (const step of REFINEMENTS) {
    const extra = best.stages.flatMap(({ column }) => {
      const near = neighbours(column, problem.env, step);
      const { tiles, id } = column;
      const kept = tiles ? near.map((c) => ({ ...c, tiles })) : near;
      if (column.slots === 'one' || !METHODS[id]) return kept;
      const sizes = [1, 2, Math.ceil(problem.env.tiles / 3), problem.env.tiles];
      return [
        ...kept,
        ...sizes
          .filter((size) => size !== tiles && size <= problem.env.tiles)
          .map((size) => ({ ...column, tiles: size })),
      ];
    });
    all = [...all, ...extra];
    const next = optimise(problem, all, weights, best);
    if (next.stages && next.value < best.value) best = next;
  }
  return best;
}

/** What a batch of a stage takes at first, and changes. */
function batchOf({ column, tiles, batches, scale, runs }) {
  // Flowing stages are looked at in parts, to see what has to run side by side.
  const parts = column.flow ? 10 : batches;
  const first = {};
  const net = {};
  for (const gas in column.start)
    first[gas] = column.start[gas] * (column.flow ? tiles : tiles * scale);
  for (const gas in column.net) net[gas] = (column.net[gas] * runs) / parts;
  if (column.flow)
    for (const gas in net)
      if (net[gas] < 0) first[gas] = (first[gas] ?? 0) - net[gas];
  return { parts, first, net };
}

const starterCache = new WeakMap();
/** The least work to have some of a gas without having any before. A bit more of it, to ask less. */
function starter(problem, columns, gas, wanted) {
  const moles = 1.2 ** Math.ceil(Math.log(wanted) / Math.log(1.2));
  if (!starterCache.has(columns)) starterCache.set(columns, new Map());
  const known = starterCache.get(columns);
  const key = `${gas} ${moles}`;
  if (!known.has(key))
    known.set(key, findStarter(problem, columns, gas, moles));
  return { ...known.get(key), moles };
}

function findStarter(problem, columns, gas, moles) {
  const without = columns.filter(
    (column) => !(gas in column.start) && !column.whole,
  );
  const { stock, env } = problem;
  const small = { stock, env, demand: { [gas]: moles }, rough: true };
  // Nobody starts a reactor for a handful of gas if there is another way.
  for (const allowed of [without.filter((c) => METHODS[c.id]), without]) {
    const made = optimise(small, allowed, { raw: 1, time: 1e-6, step: 1e-4 });
    if (made.stages) return { ...made, problem: small, columns: allowed };
  }
  return { rawShare: Infinity };
}

/**
 * Puts the stages in an order in which each has its gas when it starts. When everything waits for
 * something else, a loop needs a starter: from the stock, or made in another way first.
 */
function schedule(problem, columns, result, depth = 0) {
  const have = { ...result.raw };
  const waiting = result.stages.map((stage) => ({
    stage,
    ...batchOf(stage),
    done: 0,
  }));
  const steps = [];
  const starters = [];
  const borrowed = {};
  const enough = (gas, moles) => (have[gas] ?? 0) >= moles * 0.99 - 1e-2;
  const needs = (item) => {
    if (!item.done) return item.first;
    const more = {};
    for (const gas in item.net)
      if (item.net[gas] < 0) more[gas] = -item.net[gas];
    return more;
  };
  for (;;) {
    let moved = false;
    for (const item of waiting) {
      while (item.done < item.parts) {
        const wanted = needs(item);
        if (!Object.keys(wanted).every((gas) => enough(gas, wanted[gas])))
          break;
        if (!item.done) {
          item.held = {};
          for (const gas in item.first) {
            // What the batch does not use stays in the chamber for the next one.
            const kept = item.first[gas] + Math.min(item.net[gas] ?? 0, 0);
            item.held[gas] = Math.max(kept, 0);
            have[gas] = (have[gas] ?? 0) - item.held[gas];
          }
          steps.push(item);
        } else if (steps.at(-1) !== item && item.last !== steps.length)
          item.interleaved = true;
        for (const gas in item.net)
          have[gas] = (have[gas] ?? 0) + item.net[gas];
        item.done++;
        item.last = steps.length;
        moved = true;
      }
    }
    const stuck = waiting.filter((item) => item.done < item.parts);
    if (!stuck.length) break;
    if (moved) continue;
    // The cheapest thing that gets something going again.
    const { stock } = problem;
    let choice = null;
    for (const item of stuck) {
      const wanted = needs(item);
      const lack = [];
      let price = 0;
      for (const gas in wanted) {
        if (enough(gas, wanted[gas])) continue;
        const times = starters.filter((starter) => starter.gas === gas).length;
        // Asking for the same again and again is a sign to take more at once.
        let moles =
          (wanted[gas] - Math.max(have[gas] ?? 0, 0)) * (times * 4 + 1.001) +
          1e-3;
        const start =
          stock[gas] > 0 ? null : starter(problem, columns, gas, moles);
        if (start) moles = start.moles;
        lack.push({ gas, moles, start });
        price += start ? start.rawShare : moles / stock[gas];
      }
      if (!choice || price < choice.price) choice = { lack, price };
    }
    if (!(choice.price < Infinity) || depth > 3) return null;
    for (const { gas, moles, start } of choice.lack) {
      if (start) {
        const order = schedule(start.problem, start.columns, start, depth + 1);
        if (!order) return null;
        starters.push({ gas, moles, result: start, order });
      } else borrowed[gas] = (borrowed[gas] ?? 0) + moles;
      have[gas] = (have[gas] ?? 0) + moles;
    }
  }
  return {
    steps: steps.map(({ stage, interleaved }) => ({
      ...stage,
      interleaved: Boolean(interleaved),
    })),
    starters,
    borrowed,
  };
}

/** Plays a stage in the simulator. Returns what one batch, or the whole flow, changed. */
export function replay(stage, env, watch = () => {}) {
  const { column, runs, tiles, scale } = stage;
  const net = {};
  if (column.id === 'tritium' || !METHODS[column.id]) {
    if (column.id === 'tritium') playTritium(column.params, env, watch);
    for (const gas in column.net) net[gas] = column.net[gas] * runs;
    return { net, batches: 1 };
  }
  const mix = playBatch(
    column.id,
    column.params,
    env,
    scale,
    column.ticks,
    (tick, now, heat) => {
      watch(tick, now, heat);
      return tick >= column.ticks;
    },
  );
  for (const gas of new Set([
    ...Object.keys(mix.moles),
    ...Object.keys(column.start),
  ]))
    net[gas] =
      ((mix.moles[gas] ?? 0) - (column.start[gas] ?? 0) * scale) * tiles;
  return { net, batches: stage.batches };
}

/** How far each gas ends from what was planned, when every stage is played. */
export function replayAll(result, env) {
  const off = {};
  for (const stage of result.stages) {
    const { net, batches } = replay(stage, env);
    for (const gas of new Set([
      ...Object.keys(net),
      ...Object.keys(stage.column.net),
    ]))
      off[gas] =
        (off[gas] ?? 0) +
        (net[gas] ?? 0) * batches -
        (stage.column.net[gas] ?? 0) * stage.runs;
  }
  return off;
}

const WEIGHTS = { raw: [1, 0.05], time: [0.05, 1], balanced: [1, 1] };

/** A batch that is not quite full can end a bit differently, this makes up for that. */
function correct(problem, result, weights) {
  const demand = { ...problem.demand };
  for (let i = 0; i < 6; i++) {
    const off = replayAll(result, problem.env);
    let missing = false;
    for (const gas in off) {
      if (problem.stock[gas] > 0) continue;
      const spare = result.surplus[gas] ?? 0;
      const allowed = Math.max(
        2e-3 * (problem.demand[gas] ?? 0),
        5e-3 * (result.flow[gas] ?? 0),
        0.05,
      );
      // The surplus also has what was added here before.
      const extra = (demand[gas] ?? 0) - (problem.demand[gas] ?? 0);
      if (off[gas] + spare + extra > -allowed) continue;
      demand[gas] =
        (problem.demand[gas] ?? 0) + Math.max(extra * 1.1, -off[gas] * 1.1);
      missing = true;
    }
    if (!missing) {
      // Raw gas has no such problem, there just goes a bit more or less of it in.
      const raw = { ...result.raw };
      const surplus = { ...result.surplus };
      for (const gas in off) {
        if (!(problem.stock[gas] > 0)) continue;
        const spare = (surplus[gas] ?? 0) - (raw[gas] ?? 0) + off[gas];
        delete surplus[gas];
        delete raw[gas];
        if (spare < 0) raw[gas] = -spare;
        else surplus[gas] = spare;
      }
      return { ...result, raw, surplus };
    }
    const chosen = [...result.chosen.keys()];
    const next = optimise({ ...problem, demand }, chosen, weights, result);
    if (!next.stages) return null;
    result = next;
  }
  return null;
}

/** A whole plan. Starters are not in the program, so it may need another try with less stock. */
function answer(problem, columns, weights) {
  const limit = { ...problem.stock };
  for (let i = 0; i < 4; i++) {
    const made = attempt({ ...problem, limit }, columns, weights);
    if (!made.steps) return made;
    const over = Object.keys(made.raw).filter(
      (gas) => made.raw[gas] > problem.stock[gas],
    );
    if (!over.length) return made;
    for (const gas of over)
      limit[gas] -= (made.raw[gas] - problem.stock[gas]) * 1.05;
    if (over.some((gas) => limit[gas] <= 0)) break;
  }
  return { impossible: null };
}

function attempt(problem, columns, weights) {
  let result = refine(problem, columns, weights);
  if (!result.stages) return result;
  const finished = (from) => {
    const exact = correct(problem, from, weights);
    const order = exact && schedule(problem, columns, exact);
    return order && present(problem, exact, order, weights);
  };
  let plan = finished(result);
  // What had to be borrowed can make a stage pointless that would have made it.
  for (const { column } of result.stages) {
    if (!result.chosen.has(column) || result.chosen.size < 2) continue;
    const others = [...result.chosen.keys()].filter((c) => c !== column);
    const next = optimise(problem, others, weights, result);
    const shorter = next.stages && finished(next);
    if (!shorter || (plan && shorter.value > plan.value)) continue;
    plan = shorter;
    result = next;
  }
  return plan ?? { impossible: null };
}

function present({ demand, stock }, result, order, weights) {
  const raw = { ...result.raw };
  let { seconds } = result;
  const add = (from) => {
    for (const gas in from) raw[gas] = (raw[gas] ?? 0) + from[gas];
  };
  add(order.borrowed);
  const starters = [];
  const collect = ({ gas, moles, result: made, order: inner }) => {
    for (const deeper of inner.starters) collect(deeper);
    add(made.raw);
    add(inner.borrowed);
    seconds += made.seconds;
    starters.push({ gas, moles, steps: inner.steps });
  };
  for (const starter of order.starters) collect(starter);
  // What is still there at the end and can be filtered out.
  const left = { ...result.surplus };
  for (const stage of result.stages)
    for (const gas in stage.left)
      left[gas] = (left[gas] ?? 0) + stage.left[gas];
  for (const gas in order.borrowed)
    left[gas] = (left[gas] ?? 0) + order.borrowed[gas];
  for (const { gas, moles } of starters) left[gas] = (left[gas] ?? 0) + moles;
  const rawShare = Object.keys(raw).reduce(
    (total, gas) => total + raw[gas] / stock[gas],
    0,
  );
  const count = starters.reduce(
    (n, s) => n + s.steps.length,
    order.steps.length,
  );
  return {
    demand,
    raw,
    rawShare,
    seconds,
    value:
      weights.raw * rawShare + weights.time * seconds + weights.step * count,
    left,
    starters,
    borrowed: order.borrowed,
    steps: order.steps,
    families: families(result),
  };
}

// --- Targets --------------------------------------------------------------------------------------

/** Whether a mix stays as it is. Returns the reactions and how much of it changes. */
export function checkMix(parts, temperature, kpa) {
  const total = sum(parts);
  const moles = {};
  const all = (kpa * D.CELL_VOLUME) / (D.R_IDEAL_GAS_EQUATION * temperature);
  for (const gas in parts)
    if (parts[gas] > 0) moles[gas] = (all * parts[gas]) / total;
  const mix = createMix(moles, temperature);
  const reactions = new Set();
  for (let tick = 0; tick < 600; tick++) {
    const happened = react(mix);
    if (!happened.length) break;
    for (const id of happened) reactions.add(id);
  }
  let changed = 0;
  for (const gas of new Set([...Object.keys(moles), ...Object.keys(mix.moles)]))
    changed += Math.abs((mix.moles[gas] ?? 0) - (moles[gas] ?? 0)) / 2 / all;
  return {
    reactions: [...reactions],
    changed,
    stable: changed < 0.001,
    temperature: mix.temperature,
    pressure: pressure(mix),
    capacity: heatCapacity(mix),
  };
}

const SAFE_TEMPERATURES = [
  293.15, 280, 260, 240, 220, 200, 180, 150, 120, 100, 75, 50, 30, 19, 12, 5,
  310, 325, 345, 370, 400, 450, 500, 600, 800, 1000,
];

/** The temperature closest to the wanted one at which the mix stays as it is. */
export function safeTemperature(parts, temperature, kpa) {
  const safe = SAFE_TEMPERATURES.filter((t) => checkMix(parts, t, kpa).stable);
  safe.sort(
    (a, b) =>
      Math.abs(Math.log(a / temperature)) - Math.abs(Math.log(b / temperature)),
  );
  return safe[0] ?? null;
}

function demandOf(target) {
  if (target.type === 'crystal')
    return { [`item:${target.recipe}`]: target.count };
  if (target.type === 'gas') return { [target.gas]: target.moles };
  const total = sum(target.parts);
  return Object.fromEntries(
    Object.entries(target.parts)
      .filter(([, part]) => part > 0)
      .map(([gas, part]) => [gas, (part / total) * target.moles]),
  );
}

const cache = new Map();
function columnsFor(env) {
  const key = [env.tier, env.scrubbers, env.supermatter].join();
  if (!cache.has(key)) cache.set(key, allColumns(env));
  return cache.get(key);
}

/** What can be made. A plan has one HFR setup at most, so its fuel has to come from elsewhere. */
function survey(columns, stock, env) {
  const plain = reachable(columns, stock);
  const setups = env.hfr
    ? hfrColumns().filter((setup) =>
        Object.keys(setup.start).every((gas) => plain.known.has(gas)),
      )
    : [];
  const { known } = reachable([...columns, ...setups], stock);
  return { plain, setups, known };
}

/** Which equipment would make it possible. */
function unlocks(gases, stock, env) {
  const options = [
    { hfr: true },
    { supermatter: true },
    { hfr: true, supermatter: true },
  ].filter((extra) => {
    const changed = { ...env, ...extra };
    const { known } = survey(columnsFor(changed), stock, changed);
    return gases.every((gas) => known.has(gas));
  });
  // Both together only count if one of them is not enough.
  const single = options.filter((option) => Object.keys(option).length === 1);
  return single.length ? single : options;
}

/**
 * The sets of columns to choose from: without the HFR, and with each of the reactor setups that
 * look most useful at the prices the gases have without it.
 */
function choices(problem, columns, { plain, setups }, gases, weights) {
  const { demand, stock, env } = problem;
  const sets = gases.every((gas) => plain.known.has(gas)) ? [plain.usable] : [];
  if (!setups.length) return sets;
  const everything = {
    demand: Object.fromEntries([...plain.known].map((gas) => [gas, 1000])),
    stock: Object.fromEntries(
      Object.entries(stock).map(([gas, n]) => [gas, n * 1e4]),
    ),
    env,
    rough: true,
  };
  const market = optimise(everything, plain.usable, {
    raw: weights.raw * 1e4,
    time: weights.time,
  });
  const price = market.prices ?? {};
  const needs = { ...demand };
  const base = sets.length ? optimise(problem, plain.usable, weights) : market;
  for (const gas of gases) needs[gas] ??= 100;
  if (sets.length)
    for (const gas in base.flow)
      needs[gas] = Math.max(needs[gas] ?? 0, base.flow[gas]);
  const rated = setups.map((setup) => {
    let running = weights.time * FLOW_SECONDS;
    for (const gas in setup.net)
      if (setup.net[gas] < 0) running -= setup.net[gas] * (price[gas] ?? 0);
    let once = weights.time * setup.startup;
    for (const gas in setup.start) once += setup.start[gas] * (price[gas] ?? 0);
    let benefit = -Infinity;
    for (const gas in needs) {
      if (!(setup.net[gas] > 0)) continue;
      // Without the HFR there may be no way at all.
      const worth = plain.known.has(gas) ? needs[gas] * (price[gas] ?? 0) : 1e6;
      const cost = once + (running * needs[gas]) / setup.net[gas];
      benefit = Math.max(benefit, worth - cost);
    }
    return { setup, benefit };
  });
  rated.sort((a, b) => b.benefit - a.benefit);
  for (const { setup, benefit } of rated.slice(0, SETUPS)) {
    if (benefit === -Infinity) break;
    const { known, usable } = reachable([...columns, setup], stock);
    if (gases.every((gas) => known.has(gas))) sets.push(usable);
  }
  return sets;
}

/** The share of the target that the stock is enough for. */
function largest(problem, columns) {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 9; i++) {
    const middle = (low + high) / 2;
    const demand = {};
    for (const gas in problem.demand)
      demand[gas] = problem.demand[gas] * middle;
    const result = optimise({ ...problem, demand }, columns, {
      raw: 1,
      time: 0,
    });
    if (result.stages) low = middle;
    else high = middle;
  }
  return low;
}

/**
 * target: { type: 'gas', gas, moles } | { type: 'mix', parts, moles, temperature, kpa }
 *   | { type: 'crystal', recipe, count }
 * objective: 'raw' | 'time' | 'balanced', stock: moles of every gas there is,
 * env: { tier, machines, tiles, scrubbers, hfr, supermatter }
 */
export function plan({ target, objective, stock, env }) {
  const demand = demandOf(target);
  const columns = [...columnsFor(env)];
  if (target.type === 'crystal')
    columns.push(crystallizerColumn(target.recipe));
  const gases =
    target.type === 'crystal'
      ? Object.keys(DATA.recipes[target.recipe].needs)
      : Object.keys(demand);
  const found = survey(columns, stock, env);
  const missing = gases.filter((gas) => !found.known.has(gas));
  if (missing.length)
    return {
      failed: 'unreachable',
      missing,
      unlocks: unlocks(missing, stock, env),
    };
  const problem = { demand, stock, env };
  // To compare sets of columns it does not have to be exact.
  const draft = { ...problem, rough: true };
  const best = (weights) => {
    const sets = choices(draft, columns, found, gases, weights);
    const results = sets.map((set) => ({
      ...optimise(draft, set, weights),
      set,
    }));
    const possible = results.filter((result) => result.stages);
    possible.sort((a, b) => a.value - b.value);
    return possible[0] ?? { impossible: results[0]?.impossible, sets };
  };
  const cheapest = best({ raw: 1, time: 1e-6 });
  if (!cheapest.stages)
    return {
      failed: 'stock',
      gas: cheapest.impossible,
      share: largest(problem, cheapest.sets[0]),
    };
  const fastest = best({ raw: 1e-7, time: 1 });
  const [raw, time] = WEIGHTS[objective];
  const quickest = fastest.stages ? fastest : cheapest;
  // The lesser goal is measured against what the main one takes anyway, so it only settles ties.
  const weights = {
    raw:
      raw /
      Math.max((objective === 'time' ? quickest : cheapest).rawShare, 1e-9),
    time:
      time / Math.max((objective === 'raw' ? cheapest : quickest).seconds, 1),
    // A stage has to be worth building.
    step: 0.02,
  };
  const plans = [];
  const seen = new Set();
  const consider = ({ set, avoided = null, ...start }, worth = weights) => {
    const starts = [start, cheapest, fastest];
    const made = answer({ ...problem, starts }, set, worth);
    if (!made.steps) return;
    const key = [...made.families].sort().join();
    if (seen.has(key)) return;
    seen.add(key);
    plans.push({ ...made, avoided, set });
  };
  const compare = (sets) =>
    sets
      .map((item) => ({ ...item, ...optimise(draft, item.set, weights) }))
      .filter((result) => result.stages)
      .sort((a, b) => a.value - b.value);
  const sets = compare(
    choices(draft, columns, found, gases, weights).map((set) => ({ set })),
  );
  // The way without an HFR is always worth a closer look.
  sets.forEach((item, i) => {
    if (i < 2 || item.set === found.plain.usable) consider(item);
  });
  // Close to the end of the stock only the plan that needs the least may work.
  const frugal = { ...weights, time: weights.time * 1e-3 };
  if (!plans.length) consider(cheapest, frugal);
  if (!plans.length) {
    // The first gas of a loop is not in the program, so less than it says may be possible.
    for (const share of [0.9, 0.75, 0.6, 0.45, 0.3, 0.15, 0.05]) {
      const less = {};
      for (const gas in demand) less[gas] = demand[gas] * share;
      if (answer({ ...draft, demand: less }, cheapest.set, frugal).steps)
        return { failed: 'stock', gas: null, share };
    }
    return { failed: 'order' };
  }
  plans.sort((a, b) => a.value - b.value);
  const others = [];
  for (const avoided of plans[0].families) {
    if (avoided.startsWith('item:')) continue;
    const { known, usable } = reachable(
      plans[0].set.filter((column) => family(column.id) !== avoided),
      stock,
    );
    if (gases.every((gas) => known.has(gas)))
      others.push({ set: usable, avoided });
  }
  // With starters and corrections one of these can turn out better than the draft of it.
  for (const item of compare(others).slice(0, ALTERNATIVES)) consider(item);
  const [main, ...alternatives] = plans.sort((a, b) => a.value - b.value);
  // The columns are only for the search, they are too much to send around.
  for (const made of plans) delete made.set;
  return { main, alternatives: alternatives.slice(0, 2) };
}
