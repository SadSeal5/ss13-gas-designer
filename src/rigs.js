// The three setups, played in half second ticks with the devices that stand in them.
//
//   ghetto  one canister is the reactor, Portable Pipe Scrubbers take the gas out of its pipe
//   expert  one sealed chamber of three tiles for everything. An open valve makes a ring of its pipes:
//           the scrubber sucks the gas in, a thermomachine cools or heats it, the injector blows it back
//   pro     a 3x3 burn chamber, a 3x3 chamber with such a ring for BZ and a line with a thermomachine for
//           every other gas, all at the same time
//
// Rewritten from datum_pipeline.dm, outlet_injector.dm, vent_scrubber.dm, pipe_scrubber.dm, filter.dm, thermomachine.dm
// and the heat that a floor takes in LINDA_turf_tile.dm.
import { DATA } from './data.js';
import { layoutOf, netOf, portsOf } from './layouts.js';
import {
  createMix,
  D,
  heatCapacity,
  pressure,
  react,
  TICK_SECONDS,
  totalMoles,
} from './reactions.js';
import { thermomachine } from './stages.js';

const GAS_R = D.R_IDEAL_GAS_EQUATION;
const ROOM = D.T20C;
export const heatOf = (gas) => DATA.gases[gas].heat;
const conduct = (a, b) => (a * b) / (a + b);
/** A port of a pump, a filter, a scrubber or a thermomachine. */
const PORT = 200;
const MIXER_PORT = 300;
const ARM = D.UNARY_PIPE_VOLUME;
/** A canister, also the one inside a pipe scrubber. */
const CANISTER = 2000;
const IGNITER_TICKS = 4;
const SCRUBBER_LIMIT = 25 * D.ONE_ATMOSPHERE;
/** A scrubber in the floor stops at this pressure in its pipe. */
const INTAKE_LIMIT = 50 * D.ONE_ATMOSPHERE;
/** The least a scrubber in the floor takes of a gas. */
const LEAST = 0.01;
export const MIXER_LIMIT = D.MAX_OUTPUT_PRESSURE;
const VOLUME_PUMP_LIMIT = D.VOLUME_PUMP_MAX_OUTPUT_PRESSURE;
/** Above this a canister and a pipe scrubber melt. */
export const MELTS = 10000;

/* ---------- devices ---------- */

function pour(mix, moles, temperature) {
  const before = heatCapacity(mix);
  let added = 0;
  for (const gas in moles) {
    mix.moles[gas] = (mix.moles[gas] ?? 0) + moles[gas];
    added += moles[gas] * heatOf(gas);
  }
  if (before + added > 0)
    mix.temperature =
      (mix.temperature * before + temperature * added) / (before + added);
}

function take(mix, share) {
  const taken = {};
  for (const gas in mix.moles) {
    taken[gas] = mix.moles[gas] * share;
    mix.moles[gas] -= taken[gas];
  }
  return taken;
}

function scale(moles, factor) {
  return Object.fromEntries(
    Object.entries(moles).map(([gas, amount]) => [gas, amount * factor]),
  );
}

const PARTS = {
  pipe: (mix) => react(mix),
  vessel: (mix) => react(mix),
  port: () => {},
  thermo(mix, part, set) {
    if (!set.heat) return;
    const capacity = heatCapacity(mix);
    if (capacity <= 0) return;
    const machine = thermomachine(set.tier);
    const target =
      set.heat === 'max'
        ? machine.max
        : Math.min(machine.max, Math.max(machine.min, set.heat));
    mix.temperature +=
      ((target - mix.temperature) * conduct(capacity, machine.capacity)) /
      capacity;
  },
  scrubber(mix, part, set, state) {
    const gases = set.scrub?.[part.job];
    const { tank } = part;
    if (gases && pressure(tank) < SCRUBBER_LIMIT) {
      const taken = {};
      for (const gas of gases)
        if (mix.moles[gas]) {
          taken[gas] = mix.moles[gas];
          mix.moles[gas] = 0;
        }
      pour(tank, taken, mix.temperature);
      state.took(taken, mix.temperature);
    } else if (gases) {
      // Somebody has to carry it to the bench and back.
      state.swaps++;
      part.tank = createMix({}, ROOM, CANISTER);
    }
    react(mix);
  },
  filter(mix, part, set, state) {
    if (!set.scrub) return;
    // Everything leaves the tank: the product to the side, the rest straight on.
    state.took(take(mix, 1), mix.temperature);
  },
  /** Everything in the port of the injector goes into the room, whatever the pressure is. */
  injector(mix, part, set, state) {
    if (set.inject) state.inject(take(mix, 1), mix.temperature);
  },
  intake(mix, part, set, state) {
    if (set.siphon) state.siphon(mix, part.at);
    react(mix);
  },
  feed(mix, part, set, state) {
    if (!set.feed || state.pressure >= VOLUME_PUMP_LIMIT) return;
    pour(mix, set.feed, ROOM);
    state.fed(set.feed);
  },
};

/** An igniter heats 500 L of its tile to 1000 K, if there is something to burn. */
function spark(tile) {
  const { moles } = tile;
  const fuel = ['plasma', 'tritium', 'hydrogen'].some((gas) => moles[gas] > 0.5);
  if (!fuel || !(moles.o2 > 0.5)) return;
  const lit = createMix(take(tile, 500 / tile.volume), 1000, 500);
  react(lit);
  pour(tile, lit.moles, lit.temperature);
}

/** The gas of open tiles next to each other, LINDA does the same with archived moles. */
function shareTiles(tiles, neighbors) {
  const old = tiles.map(({ moles, temperature }) => ({
    moles: { ...moles },
    temperature,
  }));
  const energy = tiles.map((tile) => heatCapacity(tile) * tile.temperature);
  tiles.forEach((_, i) => {
    for (const j of neighbors[i]) {
      if (j < i) continue;
      const share =
        1 / (Math.max(neighbors[i].length, neighbors[j].length) + 1);
      for (const gas in { ...old[i].moles, ...old[j].moles }) {
        const moved =
          ((old[i].moles[gas] ?? 0) - (old[j].moles[gas] ?? 0)) * share;
        tiles[i].moles[gas] = (tiles[i].moles[gas] ?? 0) - moved;
        tiles[j].moles[gas] = (tiles[j].moles[gas] ?? 0) + moved;
        const heat =
          moved * heatOf(gas) * old[moved > 0 ? i : j].temperature;
        energy[i] -= heat;
        energy[j] += heat;
      }
    }
  });
  tiles.forEach((tile, i) => {
    const capacity = heatCapacity(tile);
    if (capacity > 0) tile.temperature = energy[i] / capacity;
  });
}

/* ---------- rigs ---------- */

/** id -> the drawing and what is not in it: the canister that is only there for some stages. */
const BUILDS = {
  ghetto: () => layoutOf.ghetto(),
  ghettoBurn: () => layoutOf.ghetto(),
  chamber3: () => layoutOf.chamber(1, 4),
  chamber9: () => layoutOf.chamber(3, 2),
  burn9: () => layoutOf.burn9(),
};
/** `line3`: a line for three gases. */
export const layoutFor = (id) => {
  const [, gases] = id.match(/^mixing(\d)$/) ?? [];
  if (gases) return layoutOf.mixing(Number(gases));
  const [, docks] = id.match(/^line(\d)$/) ?? [];
  return docks ? layoutOf.line(Number(docks)) : BUILDS[id]();
};

function buildRig(id) {
  const layout = layoutFor(id);
  const has = (wanted) => layout.items.find(({ kind }) => kind === wanted);
  // The pipe that the thermomachine or the injector of the reaction is on.
  const heart = has('injector') ?? layout.items.find(({ kind, job }) => kind === 'thermo' && !job);
  const ring = layout.items.some(({ job }) => job === 'ring');
  // The ghetto rig is only shut off from its mixer while tritium burns.
  const open = ring || id === 'ghetto';
  const { arms, ports } = netOf(layout, heart, portsOf(heart)[0], open);
  const parts = [{ kind: 'pipe', volume: arms * ARM }];
  const add = (kind, volume, more) => parts.push({ kind, volume, ...more });
  // An open valve is two ports.
  if (open) add('port', 2 * PORT);
  const scrubbing = layout.items.filter(({ kind }) => kind === 'scrubber');
  for (const [item] of ports) {
    const { kind, holds, job } = item;
    if (holds === 'reactor') {
      if (id !== 'ghettoBurn') add('vessel', CANISTER);
    } else if (holds === 'scrubber') add('scrubber', PORT, { job });
    else if (kind === 'connector') continue;
    else if (kind === 'volume') add('feed', PORT);
    else if (kind === 'thermo') add(kind, PORT);
    else if (kind === 'filter' || kind === 'injector') add(kind, PORT);
    else if (kind === 'scrubber') add('intake', PORT, { at: scrubbing.indexOf(item) });
    else add('port', kind === 'mixer' ? MIXER_PORT : PORT);
  }
  const floor = layout.items.filter(({ kind }) => kind === 'floor');
  const tileOf = ({ x, y }) =>
    floor.findIndex((tile) => tile.x === x && tile.y === y);
  const room = floor.length && {
    floor,
    middle: tileOf(has('injector')),
    scrubbers: layout.items
      .filter(({ kind }) => kind === 'scrubber')
      .map((item) => [tileOf(item), item.job]),
  };
  const net = parts.reduce((sum, { volume }) => sum + volume, 0);
  const places = parts.map(({ volume }) => volume);
  if (room) places.push(D.CELL_VOLUME);
  const volume = floor.length ? floor.length * D.CELL_VOLUME : net;
  // The gas goes round between the room and the pipes, that is why a tile never has its full share.
  let share = Math.max(...places) / volume;
  const still = ring && Math.max(...parts.map(({ volume: v }) => v)) / net;
  if (ring) {
    const near = room.scrubbers.reduce(
      (sum, [i]) =>
        sum +
        floor.filter(
          ({ x, y }) =>
            Math.abs(x - floor[i].x) < 2 && Math.abs(y - floor[i].y) < 2,
        ).length,
      0,
    );
    const into = ((PORT / D.CELL_VOLUME) * near) / floor.length;
    const out = PORT / net;
    share = out / (into + out) / floor.length;
  }
  return { id, layout, parts, room, ring, net, volume, biggest: share, still };
}

const built = new Map();
export function rigOf(id) {
  if (!built.has(id)) built.set(id, buildRig(id));
  return built.get(id);
}
/** The volume of the pipe behind the mixer while the valve is closed. */
export function feedVolume(id) {
  const { layout } = rigOf(id);
  const mixer = layout.items.find(({ kind }) => kind === 'mixer');
  const { arms, ports } = netOf(layout, mixer, mixer.dir);
  return ports.reduce(
    (sum, [{ kind }]) => sum + (kind === 'mixer' ? MIXER_PORT : PORT),
    arms * ARM,
  );
}
/** The biggest share of the gas that is in one place. Reactions count their least moles there. */
export const biggest = (id) => rigOf(id).biggest;
/** The same while the gas stays in the pipes of a ring. */
export const biggestInPipes = (id) => rigOf(id).still || biggest(id);

/**
 * Plays a rig that was filled at room temperature. `phases` are what the player does one after another:
 * { heat, feed, scrub, inject, siphon, until(state) }, a phase ends when `until` is true or after `ticks`.
 * A rig with a ring is filled through its pipes, any other chamber right away.
 */
export function playRig(id, fill, phases, tier = 1) {
  const { room, ring, net: netVolume, parts: shapes } = rigOf(id);
  const parts = shapes.map((part) => ({
    ...part,
    tank: createMix({}, ROOM, CANISTER),
  }));
  const piped = !room || (ring && !phases[0].feed);
  let net = createMix(piped ? fill : {}, ROOM, netVolume);
  const tiles = room
    ? room.floor.map(() =>
        createMix(piped ? {} : scale(fill, 1 / room.floor.length), ROOM),
      )
    : [];
  const reach = (i, far) =>
    tiles.flatMap((_, j) => {
      const [a, b] = [room.floor[i], room.floor[j]];
      return far(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) ? [j] : [];
    });
  const neighbors = tiles.map((_, i) => reach(i, (x, y) => x + y === 1));
  const scrubbers = (room ? room.scrubbers : []).map(([i, job]) => ({
    job,
    covers: reach(i, (x, y) => x < 2 && y < 2),
  }));

  const state = {
    ticks: 0,
    swaps: 0,
    out: {},
    outHeat: 0,
    outCapacity: 0,
    used: { ...fill },
    maxTemperature: ROOM,
    maxPressure: 0,
    seconds: [],
    took(moles, temperature) {
      for (const gas in moles) {
        this.out[gas] = (this.out[gas] ?? 0) + moles[gas];
        this.outCapacity += moles[gas] * heatOf(gas);
        this.outHeat += moles[gas] * heatOf(gas) * temperature;
      }
    },
    fed(moles) {
      for (const gas in moles)
        this.used[gas] = (this.used[gas] ?? 0) + moles[gas];
    },
    inject(moles, temperature) {
      pour(tiles[room.middle], moles, temperature);
    },
    /** A scrubber that takes everything. */
    siphon(mix, which) {
      if (pressure(mix) >= INTAKE_LIMIT) return;
      for (const i of scrubbers[which].covers)
        pour(mix, take(tiles[i], PORT / D.CELL_VOLUME), tiles[i].temperature);
    },
    inside: (gas) =>
      tiles.reduce(
        (sum, tile) => sum + (tile.moles[gas] ?? 0),
        net.moles[gas] ?? 0,
      ),
    /** Without what is left in the pipes. */
    inRoom: (gas) =>
      tiles.reduce((sum, tile) => sum + (tile.moles[gas] ?? 0), 0),
    made(gas) {
      return this.inside(gas) + (this.out[gas] ?? 0);
    },
  };

  const measure = () => {
    state.main = room ? tiles[room.middle] : net;
    state.temperature = state.main.temperature;
    state.net = net;
    state.pressure = pressure(net);
    const now = Math.max(pressure(state.main), state.pressure);
    state.maxTemperature = Math.max(state.maxTemperature, state.temperature);
    state.maxPressure = Math.max(state.maxPressure, now);
  };
  measure();

  for (const phase of phases) {
    const start = state.ticks;
    const set = { tier, ...phase };
    const last = start + (phase.ticks ?? 14400);
    state.phase = 0;
    while (state.ticks < last && !phase.until?.(state)) {
      state.ticks++;
      state.phase++;
      const next = createMix({}, ROOM, netVolume);
      for (const part of parts) {
        const mix = createMix(
          scale(net.moles, part.volume / netVolume),
          net.temperature,
          part.volume,
        );
        PARTS[part.kind](mix, part, set, state);
        pour(next, mix.moles, mix.temperature);
      }
      net = next;
      if (room) {
        if (set.feed) {
          // The injector does not care about the pressure in the room.
          pour(tiles[room.middle], set.feed, ROOM);
          state.fed(set.feed);
        }
        if (set.spark && state.ticks % IGNITER_TICKS === 0)
          spark(tiles[room.middle]);
        shareTiles(tiles, neighbors);
        for (const tile of tiles) {
          react(tile, { turf: true });
          // A reinforced floor never gets warm, but takes heat when the gas is hot.
          if (tile.temperature > D.MINIMUM_TEMPERATURE_FOR_SUPERCONDUCTION)
            tile.temperature -= 0.01 * (tile.temperature - ROOM);
        }
        for (const { job, covers } of scrubbers) {
          const gases = set.scrub?.[job];
          if (!gases) continue;
          for (const i of covers) {
            const { moles, temperature } = tiles[i];
            const all = gases.reduce((sum, gas) => sum + (moles[gas] ?? 0), 0);
            const taken = {};
            for (const gas of gases) {
              const there = moles[gas] ?? 0;
              if (!there) continue;
              const share = ((PORT / D.CELL_VOLUME) * there) / all;
              taken[gas] = Math.max(there * share, Math.min(LEAST, there));
              moles[gas] -= taken[gas];
            }
            state.took(taken, temperature);
          }
        }
      }
      measure();
    }
    state.seconds.push((state.ticks - start) * TICK_SECONDS);
  }
  state.net = net;
  state.tiles = tiles;
  state.stores = parts
    .filter(({ kind }) => kind === 'scrubber')
    .map(({ tank }) => tank);
  return state;
}

export { CANISTER, GAS_R, MIXER_PORT, PORT, ROOM, totalMoles };
