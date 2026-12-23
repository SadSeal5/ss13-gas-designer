// Every way to make a gas, and what comes out of it under many conditions.
//
// A way of running a method is a "column" of the plan: what one run takes, gives and how long it lasts.
// A run is one tile (or one machine) for one batch, or for a minute if gas flows through all the time.
import { DATA } from './data.js';
import {
  createMix,
  D,
  electrolyze,
  heatCapacity,
  molesAt,
  pressure,
  react,
  TICK_SECONDS,
} from './reactions.js';

export const PRESSURE_LIMIT = D.MAX_OUTPUT_PRESSURE;
/** Filling, draining and filtering a chamber between two batches. */
export const TURNAROUND_SECONDS = 30;
const LONGEST_BATCH = 3600;
export const FLOW_SECONDS = 60;
/** Share of a tile that a scrubber cleans per tick, and that a siphoning one takes. */
const SCRUB_RATIO = D.MAX_TRANSFER_RATE / D.CELL_VOLUME;

export const thermomachine = (tier) => ({
  min: Math.max(D.T0C - (DATA.thermomachine.cooling + 2 * tier * 15), D.TCMB),
  max: D.T20C + DATA.thermomachine.heating * 2 * tier,
  capacity: 5000 * (2 * tier - 1) ** 2,
});

/** Tritium a chamber keeps from burning, for how many scrubbers there are per tile. */
export const scrubShare = (perTile) =>
  1 - (1 - SCRUB_RATIO) ** Math.max(1, Math.round(9 * perTile));

const FILLERS = ['n2', 'o2', 'co2', 'plasma', 'n2o', 'water_vapor'];

/**
 * makes: the gas it is for, the plan may use everything else that comes out too.
 * temps: what to try, kept at that temperature unless it is `free`.
 * params: name -> what to try. fill: the moles on one tile.
 * jams: an exact mix can get stuck in the game, see jams() in reactions.js.
 */
export const METHODS = {
  n2o: {
    title: ['Nitrous Oxide sentezi', 'Nitrous Oxide synthesis'],
    makes: 'n2o',
    reaction: 'nitrousformation',
    temps: [205, 225, 245],
    params: { n: [20, 50, 150, 500, 1500, 5000] },
    fill: ({ n }) => ({ n2: n, o2: Math.max(n / 2, 10), bz: 5.05 }),
    note: [
      'BZ harcanmaz, karo başına 5 molün altına düşerse reaksiyon durur. Hepsi tek seferde dönüşür.',
      'BZ is not used up, but below 5 mol of it per tile the reaction stops. Everything reacts at once.',
    ],
  },
  bz: {
    title: ['BZ sentezi', 'BZ synthesis'],
    makes: 'bz',
    reaction: 'bzformation',
    temps: [5, 20, 75, 100, 150, 220, 293],
    params: { n: [10, 15, 30, 80, 200, 600], r: [0.7, 1, 1.5, 2, 2.6] },
    fill: ({ n, r }) => ({ n2o: Math.max(n, 10), plasma: Math.max(n * r, 10) }),
    note: [
      'Düşük basınç ve soğuk hızlandırır. Plasma, N2O miktarının 3 katını geçerse N2O boşa parçalanır.',
      'Low pressure and cold make it faster. With more than 3 times as much plasma as N2O, N2O breaks down for nothing.',
    ],
  },
  tritium: {
    title: ['Tritium yakma odası', 'Tritium burn chamber'],
    makes: 'tritium',
    reaction: 'plasmafire',
    flow: true,
    params: { o2: [40, 120, 250, 340] },
    risk: [
      'Oda binlerce Kelvin olur. Isıya dayanıklı duvar gerekir, pencere kullanma.',
      'The chamber reaches thousands of Kelvin. It needs heat resistant walls, do not use windows.',
    ],
    note: [
      'Oksijen/plasma oranı 96 altına düşerse tritium yerine CO2 çıkar. Oluşan tritium her tick yarı yarıya yanar, verimi scrubber sayısı belirler.',
      'If there is less than 96 times as much oxygen as plasma, it makes CO2 in place of tritium. Half of the new tritium burns every tick, so the number of scrubbers decides the yield.',
    ],
  },
  co2: {
    title: ['Plasma yakma', 'Plasma burning'],
    makes: 'co2',
    reaction: 'plasmafire',
    temps: [450],
    free: true,
    params: { n: [20, 100, 500], r: [0.45, 1, 3, 10] },
    fill: ({ n, r }) => ({ plasma: n, o2: n * r }),
    risk: [
      'Yangın odası: gaz binlerce Kelvin’e çıkar.',
      'This is a fire chamber: the gas reaches thousands of Kelvin.',
    ],
    note: [
      'Yanan plasmanın 3/4’ü CO2, 1/4’ü su buharı olur.',
      '3/4 of the burned plasma becomes CO2, 1/4 becomes water vapor.',
    ],
  },
  water_vapor: {
    title: ['Hydrogen yakma', 'Hydrogen burning'],
    makes: 'water_vapor',
    reaction: 'h2fire',
    temps: [450],
    free: true,
    params: { n: [20, 100, 400], r: [0.5, 1, 3, 10] },
    fill: ({ n, r }) => ({ hydrogen: n, o2: n * r }),
    risk: ['Çok sıcak ve hızlı yanar.', 'It burns very hot and fast.'],
  },
  pluoxium: {
    title: ['Pluoxium sentezi', 'Pluoxium synthesis'],
    makes: 'pluoxium',
    reaction: 'pluox_formation',
    temps: [80, 150, 220, 265],
    params: { n: [20, 100, 300, 1000, 3000] },
    fill: ({ n }) => ({ co2: n, o2: n / 2, tritium: n * 0.01 + 0.01 }),
    note: [
      'Bir karışımda tick başına en çok 5 mol oluşur. Çok karolu oda, tek boru hattından karo sayısı kadar hızlıdır.',
      'One mix makes 5 mol per tick at most. A room is as many times faster than a single pipe line as it has tiles.',
    ],
  },
  pluoxium_halon: {
    title: ['Halon ile oksijen soğurma', 'Oxygen absorption with Halon'],
    makes: 'pluoxium',
    reaction: 'halon_o2removal',
    jams: true,
    temps: [360, 550, 1000, 1350],
    params: { n: [5, 20, 80] },
    fill: ({ n }) => ({ halon: n, o2: n * 20 }),
  },
  nitrium: {
    title: ['Nitrium sentezi', 'Nitrium synthesis'],
    makes: 'nitrium',
    reaction: 'nitrium_formation',
    temps: [1550, 3000, 6000],
    params: { n: [20, 60, 200, 600, 1500] },
    fill: ({ n }) => ({ tritium: 20 + n, n2: 10 + n, bz: 5 + n * 0.05 }),
    note: [
      'Karo başına 20 tritium, 10 N2 ve 5 BZ altında durur. Oksijen karışırsa tritium yanar.',
      'It stops below 20 tritium, 10 N2 or 5 BZ per tile. Tritium burns if oxygen gets in.',
    ],
  },
  freon: {
    title: ['Freon sentezi', 'Freon synthesis'],
    makes: 'freon',
    reaction: 'freonformation',
    temps: [500, 565, 650, 750, 800, 900],
    params: { n: [10, 50, 200, 800, 2500], r: [1, 1.5, 3] },
    fill: ({ n, r }) => ({ plasma: 0.6 * n, co2: 0.3 * n * r, bz: 0.1 * n }),
    note: [
      'En hızlı 800 K civarında oluşur. Tepkime ısı emer, ısıtıcı açık kalsın.',
      'It is fastest around 800 K. The reaction takes up heat, so keep the heater on.',
    ],
  },
  hypernoblium: {
    title: ['Hyper-Noblium yoğuşturma', 'Hyper-Noblium condensation'],
    makes: 'hypernoblium',
    reaction: 'nobformation',
    temps: [9, 12, 14.5],
    // Pipes in space do not get much colder than this.
    coldest: 9,
    params: {
      n: [20, 100, 400, 1500, 4000],
      t: [6, 15, 60, 250],
      bz: [0, 5, 50, 250, 1000],
    },
    fill: ({ n, t, bz }) => ({ n2: 10 + n, tritium: t, bz }),
    note: [
      'BZ harcanmaz. BZ ne kadar çoksa tritium tüketimi ve açığa çıkan ısı o kadar düşer. 15 K üstünde durur.',
      'BZ is not used up. The more BZ there is, the less tritium it takes and the less heat it gives off. It stops above 15 K.',
    ],
  },
  healium: {
    title: ['Healium sentezi', 'Healium synthesis'],
    makes: 'healium',
    reaction: 'healium_formation',
    jams: true,
    temps: [80, 150, 220, 290],
    params: { n: [10, 50, 200, 800, 2500] },
    fill: ({ n }) => ({ freon: 2.75 * n, bz: 0.25 * n }),
    note: ['Oksijen karışırsa freon yanar.', 'Freon burns if oxygen gets in.'],
  },
  proto_nitrate: {
    title: ['Proto-Nitrate sentezi', 'Proto-Nitrate synthesis'],
    makes: 'proto_nitrate',
    reaction: 'proto_nitrate_formation',
    jams: true,
    temps: [5200, 7500, 9500],
    params: { n: [5, 20, 40, 73, 110] },
    fill: ({ n }) => ({ hydrogen: 2 * n, pluoxium: 0.2 * n }),
    note: [
      'Karo başına 150 molden az hydrogen koy: üstünde hydrogen yarı verimli tepkimeye kayar.',
      'Put in less than 150 mol hydrogen per tile: above that, hydrogen goes into a reaction with half the yield.',
    ],
  },
  proto_nitrate_h2: {
    title: ['Proto-Nitrate çoğaltma', 'Proto-Nitrate multiplication'],
    makes: 'proto_nitrate',
    reaction: 'proto_nitrate_hydrogen_response',
    temps: [160, 293, 500],
    params: { n: [20, 100, 400, 1500], s: [5, 30] },
    fill: ({ n, s }) => ({ proto_nitrate: s, hydrogen: 150 + n }),
    note: [
      'Her sıcaklıkta çalışır ama 2 hydrogen yalnız 1 Proto-Nitrate verir. Karo başına 150 hydrogen altında durur.',
      'It works at any temperature, but 2 hydrogen give only 1 Proto-Nitrate. It stops below 150 hydrogen per tile.',
    ],
  },
  zauker: {
    title: ['Zauker sentezi', 'Zauker synthesis'],
    makes: 'zauker',
    reaction: 'zauker_formation',
    temps: [51000, 60000, 74000],
    params: { n: [5, 10, 17, 25] },
    fill: ({ n }) => ({ nitrium: n, hypernoblium: 0.0205 * n + 0.01 }),
    risk: [
      'Azota değen Zauker parçalanır ve ısı verir.',
      'Zauker that touches nitrogen breaks down and gives off heat.',
    ],
    note: [
      'Karo başına 5 mol Hyper-Noblium her tepkimeyi durdurur. İçeride N2 kalmasın.',
      '5 mol Hyper-Noblium per tile stop every reaction. Leave no N2 inside.',
    ],
  },
  helium: {
    title: [
      'Proto-Nitrate ile BZ parçalama',
      'BZ breakdown with Proto-Nitrate',
    ],
    makes: 'helium',
    reaction: 'proto_nitrate_bz_response',
    temps: [264, 270, 277],
    params: { n: [10, 50, 200, 800, 2500], r: [0.1, 0.5, 1, 3] },
    fill: ({ n, r }) => ({ bz: n, proto_nitrate: n * r }),
    note: [
      'Proto-Nitrate harcanmaz. 260–280 K dışına çıkınca durur ve tepkime ısı verir, soğutucu şart.',
      'Proto-Nitrate is not used up. It stops outside of 260–280 K and the reaction gives off heat, so it needs a cooler.',
    ],
    risk: [
      'Ortama radyasyon ve halüsinasyon yayar.',
      'It gives off radiation and causes hallucinations around it.',
    ],
  },
  hydrogen_tritium: {
    title: ['Tritiumu hydrogene çevirme', 'Tritium to hydrogen conversion'],
    makes: 'hydrogen',
    reaction: 'proto_nitrate_tritium_response',
    temps: [160, 220, 300, 335],
    params: { n: [10, 50, 200, 800], r: [0.02, 0.1, 0.4] },
    fill: ({ n, r }) => ({ tritium: n, proto_nitrate: n * r }),
    risk: ['Ortama radyasyon yayar.', 'It gives off radiation.'],
  },
  hydrogen: {
    title: ['Su buharı elektrolizi', 'Water vapor electrolysis'],
    makes: 'hydrogen',
    electrolyzer: true,
    temps: [320, 350],
    params: { n: [20, 100, 400, 1500] },
    fill: ({ n }) => ({ water_vapor: n }),
    note: [
      'Her karoda bir elektrolizör varsayılır. 303 K altında su buharı yere yoğuşur, 373 K üstünde ürün yanar.',
      'This counts on one electrolyzer on every tile. Below 303 K water vapor condenses on the floor, above 373 K the product burns.',
    ],
    risk: [
      'Hydrogen ve oksijen aynı odada oluşur, kıvılcımdan uzak tut.',
      'Hydrogen and oxygen form in the same room, keep sparks away.',
    ],
  },
  halon: {
    title: ['BZ elektrolizi', 'BZ electrolysis'],
    makes: 'halon',
    electrolyzer: true,
    temps: [220, 293, 335],
    params: { n: [10, 50, 200, 800, 2500] },
    fill: ({ n }) => ({ bz: n }),
    note: [
      'Her karoda bir elektrolizör varsayılır. 343 K üstünde halon, çıkan oksijeni yutar.',
      'This counts on one electrolyzer on every tile. Above 343 K Halon absorbs the oxygen that comes out.',
    ],
  },
  n2o_split: {
    title: ['N2O parçalama', 'N2O breakdown'],
    makes: 'o2',
    reaction: 'nitrous_decomp',
    temps: [1410, 5000, 20000],
    params: { n: [50, 200, 600] },
    fill: ({ n }) => ({ n2o: n }),
  },
  antinoblium_zap: {
    title: [
      'Supermatter arkıyla Anti-Noblium',
      'Anti-Noblium with a supermatter arc',
    ],
    makes: 'antinoblium',
    supermatter: true,
    temps: [293],
    params: { n: [1, 10, 100, 500] },
    fill: ({ n }) => ({ hypernoblium: n }),
    note: [
      'Supermatter gücü 9000 MeV iken arkın vurduğu karodaki Hyper-Noblium tamamen dönüşür. 5000 MeV altında hiç dönüşmez.',
      'At 9000 MeV of supermatter power, all Hyper-Noblium on the tile that the arc hits is converted. Below 5000 MeV none is.',
    ],
    risk: [
      'Bu güçte supermatter kararsızdır.',
      'The supermatter is unstable at this power.',
    ],
  },
  ...Object.fromEntries(
    FILLERS.map((gas) => [
      `antinoblium_${gas}`,
      {
        title: ['Anti-Noblium çoğaltma', 'Anti-Noblium multiplication'],
        makes: 'antinoblium',
        reaction: 'antinoblium_replication',
        temps: [293],
        params: { n: [50, 500, 2500], s: [0.5, 5, 50, 300] },
        fill: ({ n, s }) => ({ antinoblium: s, [gas]: n }),
        note: [
          'Tohum her tick kendinin 1/90’ı kadar gazı Anti-Noblium’a çevirir, bu yüzden giderek hızlanır.',
          'Every tick the seed turns 1/90 of its own amount of gas into Anti-Noblium, so it gets faster and faster.',
        ],
        risk: [
          'Değdiği her gazı dönüştürür. Ana hatta kaçırma.',
          'It converts every gas it touches. Do not let it into the main loop.',
        ],
      },
    ]),
  ),
};

const amount = (moles, gas) => moles[gas] ?? 0;

/** Whether a run can be made smaller without a reaction stopping for want of gas. */
function smallestScale({ reaction }, start, end) {
  if (!reaction) return 0.02;
  let scale = 0.02;
  const { needs } = DATA.reactions[reaction];
  for (const gas in needs)
    if (needs[gas] > 0.1) {
      const least = Math.min(amount(start, gas), amount(end, gas));
      scale = Math.max(scale, needs[gas] / Math.max(least, 1e-9));
    }
  return Math.min(scale, 1);
}

function finish(id, params, column) {
  const net = {};
  for (const gas of new Set([
    ...Object.keys(column.start),
    ...Object.keys(column.end),
  ])) {
    const change = amount(column.end, gas) - amount(column.start, gas);
    if (Math.abs(change) > 1e-6) net[gas] = change;
  }
  return {
    id,
    params,
    net,
    makes: METHODS[id]?.makes,
    slots: 'tile',
    ...column,
  };
}

/** Plays a batch. `watch(tick, mix)` sees every tick, return true to stop. */
export function playBatch(id, params, env, scale, ticks, watch) {
  const method = METHODS[id];
  const fill = method.fill(params);
  for (const gas in fill)
    if (fill[gas] > 0) fill[gas] *= scale;
    else delete fill[gas];
  const mix = createMix(fill, params.T);
  let heat = 0;
  for (let tick = 1; tick <= ticks; tick++) {
    if (method.electrolyzer) electrolyze(mix, 2 * env.tier);
    else if (method.supermatter)
      electrolyze(mix, 0, D.CRITICAL_POWER_PENALTY_THRESHOLD);
    const happened = react(mix, { turf: true });
    const active = happened.length || method.electrolyzer || method.supermatter;
    if (!method.free) {
      heat += heatCapacity(mix) * (mix.temperature - params.T);
      mix.temperature = params.T;
    }
    if (watch(tick, mix, heat) || !active) break;
  }
  return mix;
}

const nextStop = (tick) => Math.max(tick + 1, Math.round(tick * 1.35));

/** Columns for ending the batch at different moments. */
export function batchColumns(id, params, env) {
  const method = METHODS[id];
  const start = {};
  const fill = method.fill(params);
  let total = 0;
  let capacity = 0;
  for (const gas in fill)
    if (fill[gas] > 0) {
      start[gas] = fill[gas];
      total += fill[gas];
      capacity += fill[gas] * DATA.gases[gas].heat;
    }
  if (total > molesAt(PRESSURE_LIMIT, params.T, D.CELL_VOLUME)) return [];
  const columns = [];
  let stop = 1;
  let best = amount(start, method.makes);
  let last = best;
  let previous = null;
  const save = (tick, moles, temperature, heat) => {
    if (amount(moles, method.makes) <= Math.max(best * 1.01, 1e-3)) return;
    best = amount(moles, method.makes);
    columns.push(
      finish(id, params, {
        ticks: tick,
        start,
        end: moles,
        heat,
        capacity,
        temperature: params.T,
        endTemperature: temperature,
        pressure: (total * D.R_IDEAL_GAS_EQUATION * params.T) / D.CELL_VOLUME,
        smallest: smallestScale(method, start, moles),
      }),
    );
  };
  playBatch(id, params, env, 1, LONGEST_BATCH, (tick, mix, heat) => {
    const now = amount(mix.moles, method.makes);
    if (now <= last * (1 + 1e-6)) {
      // Nothing more comes out, the tick before was the last useful one.
      if (previous) save(...previous);
      return true;
    }
    last = now;
    previous = [tick, { ...mix.moles }, mix.temperature, heat];
    if (tick < stop) return false;
    stop = nextStop(tick);
    save(...previous);
    return false;
  });
  if (previous) save(...previous);
  return columns;
}

/** Tritium chamber: oxygen and plasma flow in, scrubbers take out what is made. */
export function playTritium({ o2 }, env, watch) {
  const kept = 1 - scrubShare(env.scrubbers);
  const plasma = o2 / 100;
  const mix = createMix({ o2, plasma }, 1700);
  const m = mix.moles;
  for (let tick = 1; tick <= 600; tick++) {
    const flows = { in: {}, out: {}, recycled: {} };
    // A siphon keeps the chamber from getting too hot, what it takes comes back cooled.
    for (const gas in m) {
      const taken = m[gas] * SCRUB_RATIO;
      m[gas] -= taken;
      flows.recycled[gas] = taken;
    }
    const capacity = heatCapacity(mix);
    const added = { o2: o2 - m.o2, plasma: plasma - amount(m, 'plasma') };
    let heat = 0;
    for (const gas in added) {
      m[gas] = amount(m, gas) + added[gas];
      heat += added[gas] * DATA.gases[gas].heat;
    }
    flows.in = added;
    mix.temperature =
      (mix.temperature * capacity + D.T20C * heat) / (capacity + heat);
    react(mix, { turf: true });
    for (const gas of ['tritium', 'water_vapor']) {
      if (!m[gas]) continue;
      flows.out[gas] = m[gas] * (1 - kept);
      m[gas] *= kept;
    }
    watch(tick, mix, flows);
  }
  return mix;
}

function tritiumColumn(params, env) {
  const net = {};
  const count = (gas, moles) => {
    net[gas] = amount(net, gas) + moles;
  };
  const measured = 200;
  const mix = playTritium(params, env, (tick, _, flows) => {
    if (tick <= 600 - measured) return;
    for (const gas in flows.in) count(gas, -flows.in[gas]);
    for (const gas in flows.out) count(gas, flows.out[gas]);
    // Tritium in the siphoned gas goes on burning in the pipes.
    for (const gas of ['o2', 'plasma', 'water_vapor'])
      count(gas, amount(flows.recycled, gas));
  });
  if (pressure(mix) > PRESSURE_LIMIT) return [];
  for (const gas in net) net[gas] *= FLOW_SECONDS / (measured * TICK_SECONDS);
  const start = { o2: params.o2, plasma: params.o2 / 100 };
  return [
    {
      id: 'tritium',
      params,
      net,
      start,
      end: start,
      makes: 'tritium',
      slots: 'tile',
      flow: true,
      ticks: FLOW_SECONDS / TICK_SECONDS,
      heat: 0,
      capacity: 0,
      temperature: mix.temperature,
      endTemperature: mix.temperature,
      pressure: pressure(mix),
      smallest: 0.2,
    },
  ];
}

/** Which temperatures to try: what thermomachines reach, unless the reaction needs more. */
export function usableTemps({ temps, reaction }, env) {
  const { min, max } = thermomachine(env.tier);
  const within = temps.filter((t) => t >= min + 5 && t <= max - 5);
  if (within.length) return within;
  const limits = DATA.reactions[reaction];
  // Something between two values can still be in reach.
  if (limits) {
    const low = Math.max(limits.min ?? 0, min + 5);
    const high = Math.min(limits.max ?? Infinity, max - 5);
    if (low < high) return [Math.min(low * 1.02, (low + high) / 2)];
  }
  return temps;
}

/** 'cold' or 'hot' if thermomachines cannot get there. */
export const beyondThermomachine = (temperature, env) => {
  const { min, max } = thermomachine(env.tier);
  if (temperature < min) return 'cold';
  return temperature > max ? 'hot' : null;
};

const available = (method, env) =>
  !method.supermatter || Boolean(env.supermatter);

export function methodColumns(id, env) {
  const method = METHODS[id];
  if (!available(method, env)) return [];
  let combos = method.flow
    ? [{}]
    : usableTemps(method, env).map((T) => ({ T }));
  for (const name in method.params)
    combos = combos.flatMap((combo) =>
      method.params[name].map((value) => ({ ...combo, [name]: value })),
    );
  return combos.flatMap((params) => columnsAt(id, params, env));
}

export const columnsAt = (id, params, env) =>
  METHODS[id].flow ? tritiumColumn(params, env) : batchColumns(id, params, env);

/** The same method under slightly different conditions. */
export function neighbours(column, env, step) {
  const method = METHODS[column.id];
  if (!method) return [];
  const found = [];
  const limits = DATA.reactions[method.reaction];
  const machine = thermomachine(env.tier);
  const beyond = method.flow || beyondThermomachine(column.params.T, env);
  for (const name in column.params)
    for (const factor of [1 / (1 + step), 1 + step]) {
      let value = column.params[name] * factor;
      // Easier to type into a thermomachine.
      if (name === 'T' && value > 20) value = Math.round(value);
      if (name === 'T') {
        if (method.free || method.electrolyzer) continue;
        if (value < (method.coldest ?? (limits?.min ?? 0) * 1.01)) continue;
        if (value > (limits?.max ?? Infinity) * 0.99) continue;
        if (!beyond && (value < machine.min + 5 || value > machine.max - 5))
          continue;
      }
      found.push(
        ...columnsAt(column.id, { ...column.params, [name]: value }, env),
      );
    }
  return found;
}

// --- Crystallizer ---------------------------------------------------------------------------------

/** What the crystallizer does with a recipe at the best temperature. */
export function crystallizer(id) {
  const recipe = DATA.recipes[id];
  const total = Object.values(recipe.needs).reduce((sum, n) => sum + n, 0);
  const size = Math.round(Math.log10(total * 0.1) * 100) / 100;
  const ticks = Math.ceil(100 / ((D.MIN_PROGRESS_AMOUNT * 5) / size));
  const gain = (D.MIN_PROGRESS_AMOUNT * 4.5) / size;
  const median = recipe.max === null ? null : (recipe.min + recipe.max) / 2;
  // Without a highest temperature there is no middle to aim for.
  const loss = median === null ? 0 : Math.max(-85, -gain * ticks);
  const band =
    median === null
      ? [recipe.min, null]
      : [
          Math.max(median * D.MIN_DEVIATION_RATE, recipe.min),
          Math.min(median * D.MAX_DEVIATION_RATE, recipe.max),
        ];
  return {
    recipe,
    ticks,
    band,
    temperature: median ?? Math.max(recipe.min, D.T20C),
    used: 1 + loss / 100,
    quality: Math.min(Math.max(50 - loss, 0), 100),
    heat: recipe.energy * ticks,
  };
}

export function crystallizerColumn(id) {
  const { recipe, ticks, used, heat, temperature } = crystallizer(id);
  const net = { [`item:${id}`]: recipe.amount };
  const end = {};
  for (const gas in recipe.needs) {
    net[gas] = -recipe.needs[gas] * used;
    end[gas] = recipe.needs[gas] * (1 - used);
  }
  const capacity = Object.entries(recipe.needs).reduce(
    (sum, [gas, n]) => sum + n * DATA.gases[gas].heat,
    0,
  );
  return {
    id: `item:${id}`,
    params: { recipe: id },
    net,
    start: { ...recipe.needs },
    end,
    makes: `item:${id}`,
    slots: 'one',
    whole: true,
    ticks,
    heat,
    capacity,
    temperature,
    endTemperature: temperature,
    pressure: null,
    smallest: 1,
  };
}

// --- HFR ------------------------------------------------------------------------------------------

/** Moles of a moderator that turn its effect on, per power level. */
const MODERATORS = [
  null,
  { plasma: 100, bz: 150 },
  { plasma: 50, proto_nitrate: 20 },
  { plasma: 10, bz: 100, proto_nitrate: 15 },
  { plasma: 50, bz: 100, proto_nitrate: 15 },
  { plasma: 100, bz: 100, proto_nitrate: 50 },
  { plasma: 30, bz: 10, proto_nitrate: 50 },
];
/** What the fuel gives per power level: [which of its six gases, factor, needs plasma]. */
const FUEL_OUTPUT = [
  [],
  [
    [0, 0.95],
    [1, 0.75],
  ],
  [
    [0, 1.65],
    [1, 1],
    [2, 1.15, true],
  ],
  [
    [1, 0.5],
    [2, 0.45],
  ],
  [
    [2, 1.65],
    [3, 1.25],
    [4, 1.15, true],
  ],
  [
    [3, 0.65],
    [4, 1],
    [5, 0.75],
  ],
  [
    [4, 0.35],
    [5, 1],
  ],
];
/**
 * What a moderator adds on top. Below level 6 the game adds to the moderator what it should use up,
 * that is copied here as it is.
 */
const L3 = {
  plasma: { freon: 0.15, nitrium: 1.05, plasma: 0.45 },
  proto_nitrate: { nitrium: 1.25, halon: 1.15, proto_nitrate: 1.55 },
  bz: { healium: 1.5, proto_nitrate: 1.5 },
};
const MODERATOR_OUTPUT = [
  {},
  { plasma: { n2o: 0.5, plasma: 0.85 }, bz: { halon: 0.55, bz: 0.95 } },
  {
    plasma: { bz: 1.8, plasma: 1.75 },
    proto_nitrate: { nitrium: 1.05, proto_nitrate: 1.35 },
  },
  L3,
  L3,
  {
    plasma: { freon: 0.25, plasma: 1.45 },
    proto_nitrate: { nitrium: 1.95, pluoxium: 1, proto_nitrate: 1.35 },
    bz: { healium: 1, freon: 1.15 },
  },
  {
    plasma: { bz: 1.15, plasma: -1.45 },
    proto_nitrate: { zauker: 5.35, nitrium: 2.15, proto_nitrate: -3.35 },
    bz: {},
  },
];
/** Moles of each fuel gas to keep in the core, and how much of the first product counts as "dirty". */
const CORE_FUEL = 250;
const DIRTY_CORE = 0.5;
/** A guess at how long it takes to get one power level higher, the reactor itself is not simulated. */
export const LEVEL_SECONDS = 300;

function hfrColumn(fuelId, level, moderator, breeding) {
  const fuel = DATA.fuels[fuelId];
  // The most heat there can be with the conductor at 500, that limits what is made.
  const heat = 5 * 10 ** level * 5 * fuel.heat;
  const limit =
    level === 3 || level === 4 ? heat / 1000 : (heat * 2) / 10 ** (level + 1);
  const injection = breeding
    ? 1
    : Math.min(150, limit / (0.05 * level), 600 / level);
  const rate = Math.min(Math.max(injection * 0.05 * level, 0.05), 30);
  const made = Math.min(limit, rate) * fuel.production;
  const used = rate * 0.85 * fuel.consumption;
  const net = {};
  const add = (gas, perSecond) => {
    net[gas] = amount(net, gas) + perSecond * FLOW_SECONDS;
  };
  for (const gas of fuel.fuel) add(gas, -used);
  for (const gas of fuel.primary) add(gas, used * 0.5);
  for (const [tier, factor, needsPlasma] of FUEL_OUTPUT[level])
    if (!needsPlasma || moderator.plasma) add(fuel.tiers[tier], made * factor);
  for (const gas in moderator) {
    const output = MODERATOR_OUTPUT[level][gas];
    for (const product in output) add(product, made * output[product]);
    add(gas, -moderator[gas] * 0.0005 * level);
  }
  if (breeding) {
    const dirty = DIRTY_CORE / injection;
    add(
      'antinoblium',
      level === 5 ? (dirty * 0.9) / 0.065 : Math.min(dirty / 0.045, 10),
    );
  }
  const start = { ...moderator };
  for (const gas of fuel.fuel) start[gas] = amount(start, gas) + CORE_FUEL;
  if (breeding) start[fuel.primary[0]] = amount(start, fuel.primary[0]) + 650;
  return {
    id: `hfr:${fuelId}:${level}:${Object.keys(moderator).join('+')}${breeding ? ':breed' : ''}`,
    params: { fuel: fuelId, level, moderator, injection, breeding },
    net,
    start,
    end: start,
    makes: null,
    slots: 'one',
    flow: true,
    ticks: FLOW_SECONDS / TICK_SECONDS,
    heat: 0,
    capacity: 0,
    startup: LEVEL_SECONDS * level,
    temperature: 10 ** (level + 1),
    endTemperature: 10 ** (level + 1),
    pressure: null,
    smallest: 0.1,
  };
}

export function hfrColumns() {
  const columns = [];
  for (const fuel in DATA.fuels)
    for (let level = 1; level <= 6; level++) {
      let sets = [{}];
      for (const gas in MODERATORS[level])
        sets = sets.flatMap((set) => [
          set,
          { ...set, [gas]: MODERATORS[level][gas] * 1.1 },
        ]);
      for (const moderator of sets)
        columns.push(hfrColumn(fuel, level, moderator, false));
      if (level === 5)
        columns.push(hfrColumn(fuel, 5, { plasma: 110, bz: 110 }, true));
      if (level === 6) columns.push(hfrColumn(fuel, 6, { bz: 11 }, true));
    }
  return columns;
}

/** What a column costs for one mole (or a minute): every number is better when it is lower. */
function costs(column) {
  const unit = column.net[column.makes] > 0 ? column.net[column.makes] : 1;
  const list = [
    column.ticks / unit,
    column.flow ? 1 : Math.abs(column.heat) / unit,
  ];
  for (const gas in DATA.gases) {
    const net = amount(column.net, gas);
    if (gas !== column.makes) list.push(-net / unit);
    list.push(
      Math.min(amount(column.start, gas), amount(column.end, gas)) / unit,
    );
  }
  return { list, unit };
}

/** Leaves out columns that are not better in anything than another one of about the same size. */
export function prune(columns, slack = 0.03) {
  const kept = [];
  const rated = columns
    .map((column) => ({ column, ...costs(column) }))
    .sort((a, b) => a.list[0] - b.list[0]);
  for (const item of rated) {
    const beaten = kept.some(
      ({ list, unit }) =>
        unit < item.unit * 1.5 &&
        unit > item.unit / 1.5 &&
        list.every(
          (cost, i) =>
            cost <= item.list[i] + slack * Math.abs(item.list[i]) + 1e-6,
        ),
    );
    if (!beaten) kept.push(item);
  }
  return kept.map(({ column }) => column);
}

/** Everything that can be done with this equipment, without the HFR. */
export const allColumns = (env) =>
  Object.keys(METHODS).flatMap((id) => prune(methodColumns(id, env)));

/** Heat the thermomachines have to move in one run, with the gas arriving at room temperature. */
export function heatLoad(column) {
  let warming = 0;
  for (const gas in column.net)
    if (column.net[gas] < 0 && DATA.gases[gas])
      warming -= column.net[gas] * DATA.gases[gas].heat;
  return {
    reaction: column.heat,
    warming: column.flow ? 0 : warming * (column.temperature - D.T20C),
  };
}

/** Joules per second that the thermomachines can move at this temperature, or null if they cannot. */
export function heatPower(column, load, tiles, env) {
  if (column.flow || beyondThermomachine(column.temperature, env)) return null;
  const { min, max, capacity } = thermomachine(env.tier);
  const gas = Math.max(column.capacity * tiles, 1);
  const shared = (capacity * gas) / (capacity + gas);
  const distance =
    load > 0 ? column.temperature - min : max - column.temperature;
  return (env.machines * shared * Math.max(distance, 1)) / TICK_SECONDS;
}
