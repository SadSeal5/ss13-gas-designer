// What to fill into the rigs of rigs.js for every gas, and the stages that a target needs in each of the three setups.
import { DATA } from './data.js';
import { TICK_SECONDS } from './reactions.js';
import {
  biggest,
  biggestInPipes,
  CANISTER,
  feedVolume,
  GAS_R,
  heatOf,
  MELTS,
  MIXER_LIMIT,
  MIXER_PORT,
  playRig,
  PORT,
  ROOM,
  rigOf,
  totalMoles,
} from './rigs.js';
import { thermomachine } from './stages.js';

const REACTION = DATA.reactions;
const totalOf = (moles) => Object.values(moles).reduce((a, b) => a + b, 0);

/** What `id` needs so that the biggest part of the rig still has enough for the reaction. */
const least = (rig, gas, reaction, share = biggest(rig)) =>
  Math.max(1, (REACTION[reaction].needs[gas] * 1.05) / share);

const PATIENCE = 240;
/** It is over with enough of the product, or after some ticks without another 0.1% of it. */
function settled(gas, enough, waited) {
  let best = 0;
  let since = 0;
  return (state) => {
    const made = state.made(gas);
    if (made > best * 1.001 + 0.001) {
      best = made;
      since = state.ticks;
    }
    if (made >= enough) return true;
    if (best === 0 || state.ticks - since <= PATIENCE) return false;
    waited();
    return true;
  };
}

/**
 * docks(want, rig): the gases for canister A, B, C and D and their moles.
 * phases(ring): what the player does after filling. The product is taken out after the last one.
 * still: in a chamber the gas stays in the pipes until it is done.
 */
export const RECIPES = {
  bz: {
    tier: 1,
    docks: (want, rig) => [
      ['n2o', 0.4 * want + least(rig, 'n2o', 'bzformation')],
      ['plasma', 0.8 * want + least(rig, 'plasma', 'bzformation')],
    ],
    phases: () => [{ id: 'cool', heat: 1 }],
  },
  pluoxium: {
    still: true,
    tier: 1,
    // The gases react while they are filled in. Oxygen comes last, too much of it does no harm.
    docks: (want) => [
      ['co2', want * 1.01 + 1],
      ['tritium', want * 0.0205 + 1],
      ['o2', want * 0.51 + 1],
    ],
    phases: () => [{ id: 'cool', heat: 80 }],
  },
  hypernoblium: {
    tier: 3,
    // Only the thin pipes get below 15 K fast enough.
    still: true,
    docks(want, rig) {
      const share = biggestInPipes(rig);
      const bz = 2 * want;
      // Every mole made uses 5t/(t+bz) tritium.
      const end = least(rig, 'tritium', 'nobformation', share);
      let start = end;
      while (start - end + bz * Math.log(start / end) < 5 * want) start += 0.5;
      return [
        // More nitrogen carries the heat away faster.
        ['n2', 10 * want + 200 + least(rig, 'n2', 'nobformation', share)],
        ['tritium', start * 1.03],
        ['bz', bz],
      ];
    },
    phases: () => [{ id: 'freeze', heat: 1 }],
  },
  nitrium: {
    tier: 1,
    docks(want, rig, extra = 1) {
      const gas = (id) => least(rig, id, 'nitrium_formation');
      const nitrogen = want + gas('n2');
      const bz = 0.05 * want + gas('bz');
      const capacity =
        (want + gas('tritium')) * heatOf('tritium') +
        nitrogen * heatOf('n2') +
        bz * heatOf('bz');
      // Burning tritium pays for the heat: 100 kJ a mole of nitrium and the way up to 4000 K.
      const o2 = (extra * (want * 1e5 + capacity * 3000)) / 5.6e6;
      return [
        ['tritium', want + gas('tritium') + 2 * o2],
        ['n2', nitrogen],
        ['bz', bz],
        ['o2', o2],
      ];
    },
    phases: (ring) => [
      {
        id: ring ? 'spark' : 'light',
        heat: ring ? undefined : 'max',
        spark: ring,
        ticks: 2400,
        until: (s) => s.temperature > 700,
      },
      { id: 'burn' },
      { id: 'settle', heat: 400, until: (s) => s.temperature < 450 },
    ],
  },
  freon: {
    still: true,
    tier: 1,
    docks: (want) => [
      ['plasma', 0.6 * want * 1.02 + 1],
      ['co2', 0.3 * want * 1.02 + 1],
      ['bz', 0.1 * want * 1.02 + 1],
    ],
    phases: () => [{ id: 'heat', heat: 573 }],
  },
  healium: {
    still: true,
    tier: 1,
    docks: (want) => [
      ['freon', (2.75 / 3) * want * 1.01 + 1],
      ['bz', (0.25 / 3) * want * 1.01 + 1],
    ],
    phases: () => [{ id: 'cool', heat: 80 }],
  },
};

/** A ring is filled in its pipes, for tritium the oxygen goes right into the chamber. */
const molesPerKpa = (rig) => rigOf(rig).net / (GAS_R * ROOM);
const molesInRoom = (rig) => rigOf(rig).volume / (GAS_R * ROOM);

/** The pressures and percentages a player can type in, and the moles that come out of them. */
function program(docks, rig) {
  const steps = [];
  const fill = {};
  let kpa = 0;
  const add = (id, gases) => {
    const moles = gases.reduce((sum, [, amount]) => sum + amount, 0);
    const from = kpa;
    kpa = Math.max(from + 1, Math.round(from + moles / molesPerKpa(rig)));
    const percent = gases.map(([, amount]) =>
      Math.min(99, Math.max(1, Math.round((100 * amount) / moles))),
    );
    if (gases.length > 1) percent[1] = 100 - percent[0];
    else percent[0] = 100;
    const all = (kpa - from) * molesPerKpa(rig);
    gases.forEach(([gas], i) => {
      fill[gas] = (fill[gas] ?? 0) + (all * percent[i]) / 100;
    });
    steps.push({ dock: id, gases: gases.map(([gas]) => gas), percent, kpa });
  };
  add('AB', docks.slice(0, 2));
  docks.slice(2).forEach((dock, i) => add('CD'[i], [dock]));
  return { steps, fill, kpa };
}

/** What stays in a rig when the product is out. */
const leftIn = ({ net, tiles }) =>
  [net, ...tiles].reduce((sum, mix) => sum + totalMoles(mix), 0);

function play(gas, rig, want, tier, extra) {
  const recipe = RECIPES[gas];
  const { steps, fill, kpa } = program(recipe.docks(want, rig, extra), rig);
  const others = Object.keys(DATA.gases).filter((id) => id !== gas);
  const { ring } = rigOf(rig);
  const plan = recipe.phases(ring);
  let patience = 0;
  const waited = () => {
    patience = PATIENCE * TICK_SECONDS;
  };
  const ends = plan.findLastIndex((phase) => !phase.until);
  const phases = plan.map((phase, i) => ({
    ...phase,
    until: phase.until ?? (i === ends ? settled(gas, 1.1 * want, waited) : undefined),
    inject: ring && !recipe.still,
    siphon: ring && !recipe.still,
  }));
  // The injector empties the pipes before the scrubber goes for the product.
  if (ring)
    phases.push({
      id: 'blow',
      heat: phases.at(-1).heat,
      inject: true,
      ticks: 600,
      until: (s) => s.pressure < 0.5,
    });
  const last = phases.at(-1);
  const state = playRig(
    rig,
    fill,
    [
      ...phases,
      {
        id: 'empty',
        heat: last.heat,
        scrub: { product: [gas], waste: others },
        ticks: 1200,
        until: (s) =>
          (ring ? s.inRoom(gas) : s.inside(gas)) < 0.005 * want,
      },
    ],
    tier,
  );
  // The patience of `settled` is not part of the recipe.
  state.seconds[ends] = Math.max(1, state.seconds[ends] - patience);
  return { state, steps, fill, kpa, phases };
}

const FILL_SECONDS = 30;
/** To carry a Portable Pipe Scrubber to the bench and back. */
const CARRY_SECONDS = 30;
const MIX_SECONDS = 120;
/** To suck the leftovers out of a chamber into an empty canister. */
const CLEAR_SECONDS = 60;
/** The last port before a canister keeps its share of the product. */
const KEPT = CANISTER / (CANISTER + PORT);
/** To clean one connector with a Portable Pipe Scrubber. */
const RINSE_SECONDS = 20;
/** The mixer is off, the rest of the pipe behind it still burns. */
const DRAIN_SECONDS = 30;
/** A canister at the pressure of a mixer. */
export const CANISTER_MOLES = (MIXER_LIMIT * 2000) / (GAS_R * ROOM);
const cache = new Map();

/** One batch of a stage that makes at least `want`, or null if the rig cannot. */
function batch(gas, rig, want, tier) {
  const key = [gas, rig, want.toPrecision(5), tier].join();
  if (cache.has(key)) return cache.get(key);
  let ask = want;
  // A chamber takes more heat to light all of its gas.
  let extra = rigOf(rig).ring ? 1.6 : 1;
  let found = null;
  for (let tries = 0; tries < 12; tries++) {
    const run = play(gas, rig, ask, tier, extra);
    if (run.kpa > MIXER_LIMIT) break;
    const got = (run.state.out[gas] ?? 0) * KEPT;
    const hot = run.state.maxTemperature > 0.95 * MELTS;
    if (got >= want * 0.999 && !hot) {
      found = { ...run, got };
      break;
    }
    if (gas === 'nitrium' && hot) extra *= 0.9;
    else if (gas === 'nitrium' && got < want * 0.9) extra *= 1.12;
    else ask *= Math.min(2, Math.max(1.004, (want / Math.max(got, 1)) * 1.002));
  }
  cache.set(key, found);
  return found;
}

function stage(gas, setup, want, tier) {
  const { docks } = RECIPES[gas];
  const rig = {
    ghetto: 'ghetto',
    expert: 'chamber3',
    // BZ likes a lot of room, everything else is fine in pipes.
    pro: gas === 'bz' ? 'chamber9' : `line${docks(1, 'ghetto').length}`,
  }[setup];
  const parts = Math.max(tier, RECIPES[gas].tier);
  for (const batches of [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50]) {
    const one = batch(gas, rig, want / batches, parts);
    if (!one) continue;
    const { ring } = rigOf(rig);
    const seconds = [
      FILL_SECONDS + (ring ? CLEAR_SECONDS : 0),
      ...one.state.seconds,
    ];
    return {
      gas,
      rig,
      tier: parts,
      batches,
      made: one.got * batches,
      used: Object.fromEntries(
        Object.entries(one.fill).map(([id, n]) => [id, n * batches]),
      ),
      fill: one.steps,
      kpa: one.kpa,
      heat: heatText(one.phases, parts),
      phases: [...one.phases.map(({ id }) => id), 'empty'],
      seconds: seconds.slice(1),
      time:
        seconds.reduce((sum, s) => sum + s, 0) * batches +
        (ring ? (batches - 1) * RINSE_SECONDS : 0),
      maxTemperature: one.state.maxTemperature,
      maxPressure: one.state.maxPressure,
      left: ring ? leftIn(one.state) * batches : 0,
      goesRound: ring && !RECIPES[gas].still,
    };
  }
  return null;
}

const heatText = (phases, tier) => {
  const machine = thermomachine(tier);
  return phases.map(({ heat }) =>
    heat === undefined
      ? null
      : heat === 'max'
        ? machine.max
        : Math.min(machine.max, Math.max(machine.min, heat)),
  );
};

/* ---------- tritium ---------- */

/** Oxygen first, then a thin mix of plasma and oxygen for as long as it takes. */
const EXHAUST = ['water_vapor', 'co2'];
export const BURNS = {
  ghetto: { rig: 'ghettoBurn', o2: 900, feed: 0.8, waste: EXHAUST },
  expert: { rig: 'chamber3', o2: 4000, feed: 9, waste: [] },
  pro: { rig: 'burn9', o2: 6000, feed: 9, waste: EXHAUST },
};
const OXYGEN = 45;
const LIT = 520;
/** Without a scrubber for the exhaust the chamber has to be emptied after this. */
const LONGEST = 20 * 60 * 2;

/**
 * Mixer pressure and pump speed that give this many moles a tick. The mixer only passes on what its 300 L are short of
 * the pressure. A fast pump at a low pressure leaves less gas in the pipe when it is over.
 */
function flow(moles) {
  for (const rate of [100, 50, 20, 10]) {
    const each = GAS_R * ROOM * (1 / rate + 1 / MIXER_PORT);
    const kpa = Math.round(moles * each);
    if (kpa >= 100) return { rate, kpa, moles: kpa / each, inPipe: kpa / each / rate };
  }
  return null;
}
/** The mixer while the injector fills a chamber with oxygen at 200 L/s. */
const OXYGEN_KPA = 1000;

export function burn(setup, want, tier = 1) {
  const key = ['burn', setup, want.toPrecision(5), tier].join();
  if (cache.has(key)) return cache.get(key);
  const { rig, o2, feed, waste } = BURNS[setup];
  const percent = OXYGEN;
  const chamber = Boolean(rigOf(rig).room);
  const { rate, kpa: mixer, moles, inPipe } = flow(feed);
  const fits = chamber ? molesInRoom(rig) : molesPerKpa(rig);
  const kpa = Math.round(o2 / fits);
  const mix = {
    o2: (moles * percent) / 100,
    plasma: (moles * (100 - percent)) / 100,
  };
  const scrub = { product: ['tritium'], waste };
  const run = (need) =>
    playRig(
      rig,
      { o2: kpa * fits },
      [
        ...(chamber
          ? []
          : [
              {
                id: 'preheat',
                heat: 'max',
                until: (s) => s.temperature > LIT,
              },
            ]),
        {
          id: 'ignite',
          heat: 'max',
          spark: true,
          feed: mix,
          scrub,
          until: (s) => s.temperature > 1600,
          ticks: 400,
        },
        {
          id: 'feed',
          heat: ROOM,
          feed: mix,
          scrub,
          ticks: waste.length ? 14400 : LONGEST,
          until: (s) => (s.out.tritium ?? 0) >= need,
        },
      ],
      tier,
    );
  let runs = 1;
  const ask = want / KEPT;
  let state = run(ask * 1.005);
  if (state.out.tritium < ask) {
    runs = Math.min(99, Math.ceil(ask / state.out.tritium));
    state = run(ask / runs);
  }
  const made = state.out.tritium * runs * KEPT;
  const seconds = state.seconds;
  const { ring } = rigOf(rig);
  // What is in the pipe behind the mixer burns at the end without making much.
  const rest = inPipe * feedVolume(rig);
  const lost = {
    o2:
      (rest * percent) / 100 +
      (chamber
        ? (OXYGEN_KPA / (GAS_R * ROOM * (1 + 200 / MIXER_PORT))) * feedVolume(rig)
        : 0),
    plasma: (rest * (100 - percent)) / 100,
  };
  const filling = chamber
    ? (o2 * GAS_R * ROOM * (1 / 200 + 1 / MIXER_PORT) * TICK_SECONDS) / OXYGEN_KPA
    : 0;
  const found = {
    gas: 'tritium',
    rig,
    tier,
    batches: runs,
    made,
    used: {
      o2: (state.used.o2 + lost.o2) * runs,
      plasma: (state.used.plasma + lost.plasma) * runs,
    },
    fill: [{ dock: 'AB', gases: ['o2', 'plasma'], percent: [100, 0], kpa }],
    kpa,
    flow: { mixer, rate, percent: [percent, 100 - percent], fill: OXYGEN_KPA },
    phases: chamber ? ['ignite', 'feed'] : ['preheat', 'ignite', 'feed'],
    heat: chamber
      ? [null, null]
      : [thermomachine(tier).max, thermomachine(tier).max, ROOM],
    swaps: state.swaps * runs,
    seconds,
    left: ring ? leftIn(state) * runs : 0,
    time:
      (FILL_SECONDS +
        filling +
        DRAIN_SECONDS +
        (ring ? 2 : 1) * CLEAR_SECONDS +
        CARRY_SECONDS * state.swaps +
        seconds.reduce((sum, s) => sum + s, 0)) *
        runs +
      (runs - 1) * RINSE_SECONDS,
    rate: state.out.tritium / ((seconds.at(-1) + seconds.at(-2)) / 60),
    maxTemperature: state.maxTemperature,
    maxPressure: state.maxPressure,
    outTemperature: state.outHeat / state.outCapacity,
    works: made >= want,
    /** Canisters full of exhaust. */
    exhaust: waste.length && chamber ? Math.ceil(((state.out.water_vapor ?? 0) + (state.out.co2 ?? 0)) / CANISTER_MOLES) : 0,
    state,
  };
  cache.set(key, found);
  return found;
}

/* ---------- the whole chain ---------- */

export const SETUPS = ['ghetto', 'expert', 'pro'];
/** Every stage comes after the ones that use its product, so that the demand is known. */
const ORDER = [
  'healium',
  'freon',
  'hypernoblium',
  'nitrium',
  'pluoxium',
  'tritium',
  'bz',
];
export const RAW = ['o2', 'n2', 'co2', 'plasma', 'n2o'];
export const TARGETS = [...ORDER];

/** One mixer after another, the first has the two biggest amounts. */
export function mixOf(wanted) {
  const gases = Object.entries(wanted).sort((a, b) => b[1] - a[1]);
  if (gases.length < 2) return null;
  const mixers = [];
  let before = gases[0][1];
  for (const [, moles] of gases.slice(1)) {
    const all = before + moles;
    const percent = Math.min(99, Math.max(1, Math.round((100 * before) / all)));
    mixers.push([percent, 100 - percent]);
    before = all;
  }
  return {
    gas: 'mix',
    rig: `mixing${gases.length}`,
    gases: gases.map(([gas]) => gas),
    mixers,
    made: before,
    // One canister holds the mix, the pressure of the last mixer decides how much of it.
    batches: Math.ceil(before / CANISTER_MOLES),
    kpa: MIXER_LIMIT,
    used: {},
    time: MIX_SECONDS * Math.ceil(before / CANISTER_MOLES),
    tier: 1,
  };
}

/**
 * A canister that is taken off its connector leaves gas in the port behind it, and the next canister would get that.
 * In a rig for several gases every stage starts with cleaning the connectors on which the gas changes.
 */
function addRinses(stages) {
  const last = {};
  let product = null;
  for (const stage of stages) {
    const docks = [];
    stage.fill
      .flatMap(({ gases }) => gases)
      .forEach((gas, i) => {
        const dock = 'ABCD'[i];
        if (last[dock] && last[dock] !== gas) docks.push({ dock, gas: last[dock] });
        last[dock] = gas;
      });
    if (product) {
      stage.rinse = { docks, product };
      // Two Pipe Scrubbers hold the last product in the ghetto rig.
      const more = stage.rig.startsWith('ghetto') ? 2 : 1;
      stage.time += (docks.length + more) * RINSE_SECONDS;
    }
    product = stage.gas;
  }
}

/** `wanted`: gas -> moles. The stages come back in the order in which they are done. */
export function design(setup, wanted, tier = 1) {
  const need = { ...wanted };
  const stages = [];
  for (const gas of ORDER) {
    if (!need[gas]) continue;
    const done =
      gas === 'tritium'
        ? burn(setup, need[gas], tier)
        : stage(gas, setup, need[gas], tier);
    if (!done || done.works === false) return { setup, failed: gas };
    stages.unshift({ ...done });
    // The canister goes on to the next stage without the gas in the port.
    for (const id in done.used)
      need[id] = done.used[id] + ((need[id] ?? 0) * (CANISTER + PORT)) / CANISTER;
  }
  if (setup !== 'pro') addRinses(stages);
  const raw = {};
  for (const gas of RAW) if (need[gas]) raw[gas] = need[gas];
  // A stage can start when the gases it uses are there. In the pro setup every stage has a station of its own.
  const ready = {};
  let end = 0;
  for (const done of stages) {
    const inputs = Math.max(
      0,
      ...Object.keys(done.used).map((gas) => ready[gas] ?? 0),
    );
    done.start = setup === 'pro' ? inputs : end;
    ready[done.gas] = done.start + done.time;
    end = Math.max(end, ready[done.gas]);
  }
  const mix = mixOf(wanted);
  if (mix) {
    mix.start = end;
    end += mix.time;
    stages.push(mix);
  }
  return {
    setup,
    wanted,
    stages,
    raw,
    time: end,
    base: tier,
    tier: Math.max(tier, ...stages.map((done) => done.tier)),
    made: Object.fromEntries(stages.map((done) => [done.gas, done.made])),
  };
}

export { totalOf };
