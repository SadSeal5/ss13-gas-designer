// The gas reactions of the game, rewritten from gas_mixture.dm, reactions.dm and electrolyzer_reactions.dm.
// Left out: radiation, hallucinations, foam, hot ice and everything else that does not change the mix.
import { DATA } from './data.js';

export const D = DATA.defines;
export const TICK_SECONDS = 0.5;

const E = Math.E;
const quantize = (x) =>
  Math.floor(x / D.MOLAR_ACCURACY + 0.5) * D.MOLAR_ACCURACY;

export const createMix = (
  moles = {},
  temperature = D.T20C,
  volume = D.CELL_VOLUME,
) => ({
  moles: { ...moles },
  temperature,
  volume,
});

export const totalMoles = (mix) =>
  Object.values(mix.moles).reduce((sum, moles) => sum + moles, 0);

export function heatCapacity(mix) {
  let sum = 0;
  for (const gas in mix.moles) sum += mix.moles[gas] * DATA.gases[gas].heat;
  return sum;
}

export const pressure = (mix) =>
  (totalMoles(mix) * D.R_IDEAL_GAS_EQUATION * mix.temperature) / mix.volume;

/** How many moles there are at a pressure. */
export const molesAt = (kpa, temperature, volume) =>
  (kpa * volume) / (D.R_IDEAL_GAS_EQUATION * temperature);

function collectGarbage(mix) {
  for (const gas in mix.moles)
    if (mix.moles[gas] <= D.MOLAR_ACCURACY) delete mix.moles[gas];
}

const add = (moles, gas, amount) => {
  moles[gas] = (moles[gas] ?? 0) + amount;
};

/** The temperature after the moles changed from what had `oldCapacity`. */
function settle(mix, temperature, oldCapacity, energy, floor = D.TCMB) {
  const capacity = heatCapacity(mix);
  if (capacity > D.MINIMUM_HEAT_CAPACITY)
    mix.temperature = Math.max(
      (temperature * oldCapacity + energy) / capacity,
      floor,
    );
}

const f = Math.fround;
/** How often `moles` has `share` in it, with the rounding of the game. */
const per = (moles, share) => f(f(moles) * f(1 / share));

/**
 * The game checks that a reaction does not use more than there is. Its 32 bit numbers can fail that
 * when a gas would be used up exactly, and then nothing reacts until something changes the mix.
 * That is up to the last digits of the moles, so it only counts with `strict`.
 */
const jams = (strict, moles, rate, uses) =>
  strict &&
  Object.entries(uses).some(
    ([gas, share]) => f(f(moles[gas]) - f(f(rate) * f(share))) < 0,
  );

/** Tritium and hydrogen burn the same way. */
function burnHydrogen(mix, fuel) {
  const m = mix.moles;
  const oldCapacity = heatCapacity(mix);
  const delta = D.FIRE_HYDROGEN_BURN_RATE_DELTA;
  const burned = Math.min(
    m[fuel] / delta,
    m.o2 / (delta * D.HYDROGEN_OXYGEN_FULLBURN),
    m[fuel],
    m.o2 * 2,
  );
  if (burned <= 0) return false;
  m[fuel] -= burned;
  m.o2 -= burned * 0.5;
  add(m, 'water_vapor', burned);
  settle(
    mix,
    mix.temperature,
    oldCapacity,
    D.FIRE_HYDROGEN_ENERGY_RELEASED * burned,
    0,
  );
  return true;
}

const REACT = {
  vapor(mix, { turf }) {
    // Another reaction may have heated it since the requirements were checked.
    const t = mix.temperature;
    if (
      !turf ||
      t <= D.WATER_VAPOR_DEPOSITION_POINT ||
      t > D.WATER_VAPOR_CONDENSATION_POINT
    )
      return false;
    mix.moles.water_vapor -= D.MOLES_GAS_VISIBLE;
    return true;
  },

  sterilization(mix) {
    const m = mix.moles;
    if (
      m.water_vapor &&
      m.water_vapor / totalMoles(mix) > D.MIASTER_STERILIZATION_MAX_HUMIDITY
    )
      return false;
    const cleaned = Math.min(
      m.miasma,
      D.MIASTER_STERILIZATION_RATE_BASE +
        (mix.temperature - D.MIASTER_STERILIZATION_TEMP) /
          D.MIASTER_STERILIZATION_RATE_SCALE,
    );
    m.miasma -= cleaned;
    add(m, 'o2', cleaned);
    mix.temperature += cleaned * D.MIASTER_STERILIZATION_ENERGY;
    return true;
  },

  plasmafire(mix) {
    const m = mix.moles;
    const t = mix.temperature;
    const low = D.PLASMA_MINIMUM_BURN_TEMPERATURE;
    const scale =
      t > D.PLASMA_UPPER_TEMPERATURE
        ? 1
        : (t - low) / (D.PLASMA_UPPER_TEMPERATURE - low);
    if (scale <= 0) return false;
    const oxygenRatio = D.OXYGEN_BURN_RATIO_BASE - scale;
    const { o2, plasma } = m;
    const saturated = o2 / plasma >= D.SUPER_SATURATION_THRESHOLD;
    const fuel =
      o2 / plasma >= D.PLASMA_OXYGEN_FULLBURN
        ? plasma
        : o2 / D.PLASMA_OXYGEN_FULLBURN;
    let burned = (fuel / D.PLASMA_BURN_RATE_DELTA) * scale;
    if (burned < D.MINIMUM_HEAT_CAPACITY) return false;
    const oldCapacity = heatCapacity(mix);
    burned = Math.min(burned, plasma, o2 / oxygenRatio);
    m.plasma = quantize(plasma - burned);
    m.o2 = quantize(o2 - burned * oxygenRatio);
    if (saturated) add(m, 'tritium', burned);
    else {
      add(m, 'co2', burned * 0.75);
      add(m, 'water_vapor', burned * 0.25);
    }
    settle(mix, t, oldCapacity, D.FIRE_PLASMA_ENERGY_RELEASED * burned, 0);
    return true;
  },

  h2fire: (mix) => burnHydrogen(mix, 'hydrogen'),
  tritfire: (mix) => burnHydrogen(mix, 'tritium'),

  freonfire(mix) {
    const m = mix.moles;
    const t = mix.temperature;
    const { freon, o2 } = m;
    const high = D.FREON_MAXIMUM_BURN_TEMPERATURE;
    let scale = (high - t) / (high - D.FREON_TERMINAL_TEMPERATURE);
    if (t < D.FREON_TERMINAL_TEMPERATURE) scale = 0;
    else if (t < D.FREON_LOWER_TEMPERATURE) scale = 0.5;
    if (scale <= 0) return false;
    const oxygenRatio = D.OXYGEN_BURN_RATIO_BASE - scale;
    const fuel = Math.min(freon, o2 / D.FREON_OXYGEN_FULLBURN);
    let burned = (fuel / D.FREON_BURN_RATE_DELTA) * scale;
    if (burned < D.MINIMUM_HEAT_CAPACITY) return false;
    const oldCapacity = heatCapacity(mix);
    burned = Math.min(burned, freon, o2 / oxygenRatio);
    m.freon = quantize(freon - burned);
    m.o2 = quantize(o2 - burned * oxygenRatio);
    add(m, 'co2', burned);
    settle(mix, t, oldCapacity, -D.FIRE_FREON_ENERGY_CONSUMED * burned);
    return true;
  },

  nitrousformation(mix) {
    const m = mix.moles;
    const formed = Math.min(m.o2 * 2, m.n2);
    const oldCapacity = heatCapacity(mix);
    m.o2 -= formed * 0.5;
    m.n2 -= formed;
    add(m, 'n2o', formed);
    settle(mix, mix.temperature, oldCapacity, formed * D.N2O_FORMATION_ENERGY);
    return true;
  },

  nitrous_decomp(mix) {
    const m = mix.moles;
    const t = mix.temperature;
    const burned =
      (m.n2o / D.N2O_DECOMPOSITION_RATE_DIVISOR) *
      (((t - D.N2O_DECOMPOSITION_MIN_SCALE_TEMP) *
        (t - D.N2O_DECOMPOSITION_MAX_SCALE_TEMP)) /
        D.N2O_DECOMPOSITION_SCALE_DIVISOR);
    if (burned <= 0) return false;
    const oldCapacity = heatCapacity(mix);
    m.n2o -= burned;
    add(m, 'n2', burned);
    add(m, 'o2', burned / 2);
    settle(mix, t, oldCapacity, D.N2O_DECOMPOSITION_ENERGY * burned, 0);
    return true;
  },

  bzformation(mix, { strict }) {
    const m = mix.moles;
    const { n2o, plasma } = m;
    const wasted = Math.max(4 * (plasma / (n2o + plasma) - 0.75), 0);
    const formed = Math.min(
      (0.01 * Math.min(n2o / plasma, 1) * mix.volume) / pressure(mix),
      per(n2o, 0.4),
      per(plasma, 0.8 * (1 - wasted)),
    );
    const uses = { n2o: 0.4, plasma: 0.8 * (1 - wasted) };
    if (formed <= 0 || jams(strict, m, formed, uses)) return false;
    const oldCapacity = heatCapacity(mix);
    if (wasted > 0) {
      const decomposed = 0.4 * formed * wasted;
      add(m, 'n2', decomposed);
      add(m, 'o2', 0.5 * decomposed);
    }
    add(m, 'bz', formed * (1 - wasted));
    m.n2o -= 0.4 * formed;
    m.plasma -= 0.8 * formed * (1 - wasted);
    const energy =
      D.BZ_FORMATION_ENERGY +
      wasted * (D.N2O_DECOMPOSITION_ENERGY - D.BZ_FORMATION_ENERGY);
    settle(mix, mix.temperature, oldCapacity, formed * energy);
    return true;
  },

  pluox_formation(mix, { strict }) {
    const m = mix.moles;
    const formed = Math.min(
      D.PLUOXIUM_FORMATION_MAX_RATE,
      m.co2,
      m.o2 * 2,
      per(m.tritium, 0.01),
    );
    if (formed <= 0 || jams(strict, m, formed, { tritium: 0.01 })) return false;
    const oldCapacity = heatCapacity(mix);
    m.co2 -= formed;
    m.o2 -= formed * 0.5;
    m.tritium -= formed * 0.01;
    add(m, 'pluoxium', formed);
    add(m, 'hydrogen', formed * 0.01);
    settle(
      mix,
      mix.temperature,
      oldCapacity,
      formed * D.PLUOXIUM_FORMATION_ENERGY,
    );
    return true;
  },

  nitrium_formation(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const formed = Math.min(
      t / D.NITRIUM_FORMATION_TEMP_DIVISOR,
      m.tritium,
      m.n2,
      per(m.bz, 0.05),
    );
    if (formed <= 0 || jams(strict, m, formed, { bz: 0.05 })) return false;
    const oldCapacity = heatCapacity(mix);
    m.tritium -= formed;
    m.n2 -= formed;
    m.bz -= formed * 0.05;
    add(m, 'nitrium', formed);
    settle(mix, t, oldCapacity, -formed * D.NITRIUM_FORMATION_ENERGY);
    return true;
  },

  nitrium_decomp(mix) {
    const m = mix.moles;
    const t = mix.temperature;
    const lost = Math.min(t / D.NITRIUM_DECOMPOSITION_TEMP_DIVISOR, m.nitrium);
    if (lost <= 0) return false;
    const oldCapacity = heatCapacity(mix);
    add(m, 'n2', 0);
    m.nitrium -= lost;
    add(m, 'hydrogen', lost);
    add(m, 'n2', lost);
    settle(mix, t, oldCapacity, lost * D.NITRIUM_DECOMPOSITION_ENERGY);
    return true;
  },

  freonformation(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const possible = Math.min(
      per(m.plasma, 0.6),
      per(m.bz, 0.1),
      per(m.co2, 0.3),
    );
    const heatFactor =
      E ** -(((t - 800) / 200) ** 2) + 3 / (1 + E ** (-0.001 * (t - 6000)));
    const formed = Math.min(heatFactor * possible * 0.05, possible);
    const uses = { plasma: 0.6, co2: 0.3, bz: 0.1 };
    if (formed <= 0 || jams(strict, m, formed, uses)) return false;
    const oldCapacity = heatCapacity(mix);
    m.plasma -= formed * 0.6;
    m.co2 -= formed * 0.3;
    m.bz -= formed * 0.1;
    add(m, 'freon', formed);
    const energy = 7000 / (1 + E ** (-0.0015 * (t - 6000))) + 1000;
    settle(mix, t, oldCapacity, -energy * formed * 0.1);
    return true;
  },

  nobformation(mix) {
    const m = mix.moles;
    add(m, 'hypernoblium', 0);
    add(m, 'bz', 0);
    const { n2, tritium, bz } = m;
    const reduction = Math.min(Math.max(tritium / (tritium + bz), 0.001), 1);
    const formed = Math.min(
      (n2 + tritium) * 0.01,
      tritium / (5 * reduction),
      n2 / 10,
    );
    if (
      quantize(formed) <= 0 ||
      quantize(tritium - 5 * formed * reduction) < 0 ||
      quantize(n2 - 10 * formed) < 0
    ) {
      collectGarbage(mix);
      return false;
    }
    const oldCapacity = heatCapacity(mix);
    m.tritium -= 5 * formed * reduction;
    m.n2 -= 10 * formed;
    m.hypernoblium += formed;
    const energy = (formed * D.NOBLIUM_FORMATION_ENERGY) / Math.max(bz, 1);
    settle(mix, mix.temperature, oldCapacity, energy);
    return true;
  },

  halon_o2removal(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const used = Math.min(
      t / D.HALON_COMBUSTION_TEMPERATURE_SCALE,
      m.halon,
      per(m.o2, 20),
    );
    if (used <= 0 || jams(strict, m, used, { o2: 20 })) return false;
    const oldCapacity = heatCapacity(mix);
    m.halon -= used;
    m.o2 -= used * 20;
    add(m, 'pluoxium', used * 2.5);
    settle(mix, t, oldCapacity, -used * D.HALON_COMBUSTION_ENERGY);
    return true;
  },

  healium_formation(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const rate = Math.min(t * 0.3, per(m.freon, 2.75), per(m.bz, 0.25));
    if (rate <= 0 || jams(strict, m, rate, { freon: 2.75, bz: 0.25 }))
      return false;
    const oldCapacity = heatCapacity(mix);
    m.freon -= rate * 2.75;
    m.bz -= rate * 0.25;
    add(m, 'healium', rate * 3);
    settle(mix, t, oldCapacity, rate * D.HEALIUM_FORMATION_ENERGY);
    return true;
  },

  zauker_formation(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const rate = Math.min(
      t * D.ZAUKER_FORMATION_TEMPERATURE_SCALE,
      per(m.hypernoblium, 0.01),
      per(m.nitrium, 0.5),
    );
    if (rate <= 0 || jams(strict, m, rate, { hypernoblium: 0.01 }))
      return false;
    const oldCapacity = heatCapacity(mix);
    m.hypernoblium -= rate * 0.01;
    m.nitrium -= rate * 0.5;
    add(m, 'zauker', rate * 0.5);
    settle(mix, t, oldCapacity, -rate * D.ZAUKER_FORMATION_ENERGY);
    return true;
  },

  zauker_decomp(mix) {
    const m = mix.moles;
    const lost = Math.min(D.ZAUKER_DECOMPOSITION_MAX_RATE, m.n2, m.zauker);
    if (lost <= 0) return false;
    const oldCapacity = heatCapacity(mix);
    m.zauker -= lost;
    add(m, 'o2', lost * 0.3);
    m.n2 += lost * 0.7;
    settle(
      mix,
      mix.temperature,
      oldCapacity,
      D.ZAUKER_DECOMPOSITION_ENERGY * lost,
    );
    return true;
  },

  proto_nitrate_formation(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const rate = Math.min(t * 0.005, per(m.pluoxium, 0.2), per(m.hydrogen, 2));
    if (rate <= 0 || jams(strict, m, rate, { pluoxium: 0.2 })) return false;
    const oldCapacity = heatCapacity(mix);
    m.hydrogen -= rate * 2;
    m.pluoxium -= rate * 0.2;
    add(m, 'proto_nitrate', rate * 2.2);
    settle(mix, t, oldCapacity, rate * D.PN_FORMATION_ENERGY);
    return true;
  },

  proto_nitrate_hydrogen_response(mix) {
    const m = mix.moles;
    const used = Math.min(
      D.PN_HYDROGEN_CONVERSION_MAX_RATE,
      m.hydrogen,
      m.proto_nitrate,
    );
    if (used <= 0) return false;
    const oldCapacity = heatCapacity(mix);
    m.hydrogen -= used;
    m.proto_nitrate += used * 0.5;
    settle(
      mix,
      mix.temperature,
      oldCapacity,
      -used * D.PN_HYDROGEN_CONVERSION_ENERGY,
    );
    return true;
  },

  proto_nitrate_tritium_response(mix, { strict }) {
    const m = mix.moles;
    const t = mix.temperature;
    const { tritium, proto_nitrate: proto } = m;
    const used = Math.min(
      ((t / 34) * (tritium * proto)) / (tritium + 10 * proto),
      tritium,
      per(proto, 0.01),
    );
    if (jams(strict, m, used, { proto_nitrate: 0.01 })) return false;
    const oldCapacity = heatCapacity(mix);
    m.proto_nitrate -= used * 0.01;
    m.tritium -= used;
    add(m, 'hydrogen', used);
    settle(mix, t, oldCapacity, used * D.PN_TRITIUM_CONVERSION_ENERGY);
    return true;
  },

  proto_nitrate_bz_response(mix) {
    const m = mix.moles;
    const t = mix.temperature;
    const { bz, proto_nitrate: proto } = m;
    const used = Math.min(((t / 2240) * bz * proto) / (bz + proto), bz, proto);
    if (used <= 0) return false;
    const oldCapacity = heatCapacity(mix);
    m.bz -= used;
    add(m, 'n2', used * 0.4);
    add(m, 'helium', used * 1.6);
    add(m, 'plasma', used * 0.8);
    settle(mix, t, oldCapacity, used * D.PN_BZASE_ENERGY);
    return true;
  },

  antinoblium_replication(mix) {
    const m = mix.moles;
    const oldCapacity = heatCapacity(mix);
    const others = totalMoles(mix) - m.antinoblium;
    const last = others < D.MINIMUM_MOLE_COUNT;
    const converted = last
      ? others
      : Math.min(m.antinoblium / D.ANTINOBLIUM_CONVERSION_DIVISOR, others);
    for (const gas in m) {
      if (gas === 'antinoblium') continue;
      if (last) m[gas] = 0;
      else m[gas] -= (converted * m[gas]) / others;
    }
    m.antinoblium += converted;
    settle(mix, mix.temperature, oldCapacity, 0);
    return !last;
  },
};

export const REACTIONS = DATA.reactions;
const PRIORITIES = [1, 2, 3, 4];
const BY_KEY = {};
for (const id in REACTIONS) {
  const { key, priority } = REACTIONS[id];
  BY_KEY[key] ??= PRIORITIES.map(() => []);
  BY_KEY[key][priority - 1].push(id);
}

/** Whether hyper-noblium keeps everything in the mix from reacting. */
export const isSuppressed = (mix) =>
  mix.moles.hypernoblium >= D.REACTION_OPPRESSION_THRESHOLD &&
  mix.temperature > D.REACTION_OPPRESSION_MIN_TEMP;

/**
 * One tick of reactions, changes the mix. Returns the ids of what happened.
 * `turf` is for gas on the floor instead of in a pipe or a tank.
 */
export function react(mix, { turf = false, strict = false } = {}) {
  const happened = [];
  const m = mix.moles;
  const candidates = PRIORITIES.map(() => []);
  for (const gas in m)
    BY_KEY[gas]?.forEach((ids, i) => {
      candidates[i].push(...ids);
    });
  if (isSuppressed(mix)) return happened;
  const t = mix.temperature;
  for (const id of candidates.flat()) {
    const { min, max, needs } = REACTIONS[id];
    if ((min && t < min) || (max && t > max)) continue;
    let enough = true;
    for (const gas in needs) enough &&= (m[gas] ?? 0) >= needs[gas];
    if (enough && REACT[id](mix, { turf, strict })) happened.push(id);
  }
  if (happened.length) collectGarbage(mix);
  return happened;
}

/** One tick of an electrolyzer on the turf of the mix. `power` is the sum of its servo tiers. */
export function electrolyze(mix, power, supermatterPower = 0) {
  const m = mix.moles;
  const adjust = (gas, amount) => {
    add(m, gas, quantize(amount));
    collectGarbage(mix);
  };
  if (m.water_vapor >= D.MINIMUM_MOLE_COUNT) {
    const oldCapacity = heatCapacity(mix);
    const amount = Math.min(m.water_vapor / 2, 2.5 * power ** 2);
    adjust('water_vapor', -amount * 2);
    adjust('o2', amount);
    adjust('hydrogen', amount * 2);
    settle(mix, mix.temperature, oldCapacity, 0);
  }
  if (
    supermatterPower > D.POWER_PENALTY_THRESHOLD &&
    m.hypernoblium >= D.MINIMUM_MOLE_COUNT
  ) {
    const oldCapacity = heatCapacity(mix);
    const range =
      D.CRITICAL_POWER_PENALTY_THRESHOLD - D.POWER_PENALTY_THRESHOLD;
    const share = (supermatterPower - D.POWER_PENALTY_THRESHOLD) / range;
    const amount = m.hypernoblium * Math.min(share, 1);
    adjust('hypernoblium', -amount);
    adjust('antinoblium', amount);
    settle(mix, mix.temperature, oldCapacity, 0);
  }
  if (m.bz >= D.MINIMUM_MOLE_COUNT) {
    const oldCapacity = heatCapacity(mix);
    const heat =
      (mix.temperature * power) / D.FIRE_MINIMUM_TEMPERATURE_TO_EXIST;
    const amount = m.bz * (1 - E ** (-0.5 * heat));
    adjust('bz', -amount);
    adjust('o2', amount * 0.2);
    adjust('halon', amount * 2);
    settle(
      mix,
      mix.temperature,
      oldCapacity,
      amount * D.HALON_FORMATION_ENERGY,
    );
  }
  collectGarbage(mix);
}
