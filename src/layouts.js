// Where everything stands, one tile each. x goes east, y goes south, north is up.
// Pipes connect to pipes of their own net next to them and to every port that points at them.

export const NORTH = 0;
export const EAST = 1;
export const SOUTH = 2;
export const WEST = 3;
export const STEP = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
export const back = (dir) => (dir + 2) % 4;
const right = (dir) => (dir + 1) % 4;

/** The directions a thing has ports in. A mixer and a filter have their second port on the right. */
const PORTS = {
  connector: ({ dir }) => [dir],
  thermo: ({ dir }) => [dir],
  injector: ({ dir }) => [dir],
  scrubber: ({ dir }) => [dir],
  pump: ({ dir }) => [back(dir), dir],
  volume: ({ dir }) => [back(dir), dir],
  valve: ({ dir }) => [back(dir), dir],
  mixer: ({ dir }) => [back(dir), right(dir), dir],
  filter: ({ dir }) => [back(dir), right(dir), dir],
};
export const portsOf = (item) => PORTS[item.kind]?.(item) ?? [];

const at = (kind, x, y, dir, more) => ({ kind, x, y, dir, ...more });
const pipe = (net, ...tiles) =>
  tiles.map(([x, y]) => ({ kind: 'pipe', x, y, net }));
/** A canister on a connector. */
const dock = (id, x, y, dir, more) =>
  at('connector', x, y, dir, { dock: id, holds: 'canister', ...more });

/** Canister A and B through a mixer, C and D through a pump each. The first eight tiles of a rig. */
function feed() {
  return [
    dock('A', 0, 1, EAST),
    at('mixer', 1, 1, EAST),
    dock('B', 1, 2, NORTH),
    ...pipe('mix', [2, 0], [2, 1]),
    at('valve', 3, 0, EAST),
    at('volume', 3, 1, EAST),
    ...pipe('main', [4, 0], [4, 1]),
    at('pump', 4, 2, NORTH, { job: 'C' }),
    dock('C', 4, 3, NORTH),
    ...pipe('main', [5, 1]),
    at('pump', 5, 2, NORTH, { job: 'D' }),
    dock('D', 5, 3, NORTH),
  ];
}

/**
 * Open floor with ATMOS holofans around it. Gas only moves straight, so the corners stay open. The two posts are
 * walls, because an air alarm and a button need one to hang on.
 */
function room(left, top, w, h, posts) {
  const items = [];
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      const [insideX, insideY] = [x >= 0 && x < w, y >= 0 && y < h];
      if (insideX || insideY)
        items.push({
          kind: insideX && insideY ? 'floor' : 'holofan',
          x: left + x,
          y: top + y,
        });
    }
  return [...items, ...posts.map(([x, y]) => ({ kind: 'wall', x, y }))];
}

function ghetto() {
  return {
    w: 8,
    h: 5,
    items: [
      ...feed(),
      ...pipe('main', [6, 1], [7, 1]),
      at('thermo', 5, 0, SOUTH),
      at('connector', 6, 0, SOUTH, { holds: 'reactor' }),
      at('connector', 7, 0, SOUTH, { holds: 'scrubber', job: 'product' }),
      at('connector', 7, 2, NORTH, { holds: 'scrubber', job: 'product' }),
      at('connector', 6, 2, NORTH, { holds: 'scrubber', job: 'waste' }),
      at('connector', 1, 4, EAST, { holds: 'bench' }),
      dock('product', 2, 4, WEST),
    ],
  };
}

/**
 * A chamber like the ones of a station: the injector on one side, the scrubbers next to it.
 * An open valve makes a ring of it: scrubbers, thermomachine, injector.
 */
function chamber(rows, docks) {
  // In the middle row the scrubbers reach every tile.
  const low = rows > 1 ? 5 : 4;
  // The first row is only for canister C and D.
  const up = docks > 2 ? 0 : 1;
  const items = [
      ...room(4, 4, 3, rows, [
        [3, 3],
        [7, 3],
      ]),
      dock('A', 0, 2, EAST),
      at('mixer', 1, 2, EAST),
      dock('B', 1, 3, NORTH),
      ...Array.from({ length: docks - 2 }, (_, i) => [
        dock('CD'[i], 2 + i, 0, SOUTH),
        at('pump', 2 + i, 1, SOUTH, { job: 'CD'[i] }),
      ]).flat(),
      ...pipe('main', [2, 2], [3, 2], [4, 2], [4, 1], [4, 3]),
      at('meter', 4, 2),
      at('injector', 4, 4, NORTH),
      at('igniter', 5, 4),
      at('sensor', 5, 4),
      at('alarm', 3, 3),
      at('switch', 7, 3),
      ...[5, 6].flatMap((x) => [
        at('scrubber', x, low, NORTH, { job: 'product' }),
        ...pipe('product', [x, 2], [x, 3], ...(rows > 1 ? [[x, 4]] : [])),
      ]),
      ...pipe('product', [6, 1]),
      at('valve', 5, 1, WEST, { job: 'ring' }),
      at('thermo', 7, 1, WEST),
      at('pump', 7, 2, EAST, { job: 'product' }),
      dock('product', 8, 2, WEST),
  ];
  return {
    w: 9,
    h: rows + 5 - up,
    items: items.map((item) => ({ ...item, y: item.y - up })),
  };
}

/** Nine tiles: five scrubbers for tritium around the injector and two for the exhaust. */
function burn9() {
  const product = [
    [3, 2, NORTH],
    [4, 2, NORTH],
    [5, 2, NORTH],
    [3, 3, WEST],
    [5, 3, EAST],
  ];
  const waste = [
    [3, 4, SOUTH],
    [5, 4, SOUTH],
  ];
  const items = [
      ...room(3, 2, 3, 3, [
        [2, 5],
        [6, 5],
      ]),
      dock('A', 2, 8, EAST),
      at('mixer', 3, 8, EAST),
      dock('B', 3, 9, NORTH),
      ...pipe('main', ...[8, 7, 6, 5, 4].map((y) => [4, y])),
      at('meter', 4, 7),
      at('injector', 4, 3, SOUTH),
      at('igniter', 4, 3),
      at('sensor', 4, 3),
      at('alarm', 6, 5),
      at('switch', 2, 5),
      ...product.map(([x, y, dir]) =>
        at('scrubber', x, y, dir, { job: 'product' }),
      ),
      ...pipe(
        'product',
        ...[2, 3, 4, 5, 6].map((x) => [x, 1]),
        ...[2, 3].flatMap((y) => [
          [2, y],
          [6, y],
        ]),
        [4, 0],
      ),
      at('thermo', 5, 0, WEST, { job: 'product' }),
      at('pump', 3, 0, WEST, { job: 'product' }),
      dock('product', 2, 0, EAST),
      ...waste.map(([x, y, dir]) => at('scrubber', x, y, dir, { job: 'waste' })),
      ...[
        [3, 2, EAST],
        [5, 6, WEST],
      ].flatMap(([x, side, dir]) => [
        ...pipe('waste', [x, 5], [x, 6]),
        at('thermo', side, 6, dir, { job: 'waste' }),
        dock('waste', x, 7, NORTH),
      ]),
  ];
  // Nothing stands in the first two columns.
  return { w: 5, h: 10, items: items.map((item) => ({ ...item, x: item.x - 2 })) };
}

/** A purple line like the ones of a station: canisters on it, a thermomachine and a filter at the end. */
function line(docks) {
  const extra = Math.max(0, docks - 2);
  const x = 2 + extra;
  return {
    w: x + 4,
    h: 4,
    items: [
      dock('A', 0, 1, EAST),
      at('mixer', 1, 1, EAST),
      dock('B', 1, 2, NORTH),
      ...Array.from({ length: extra }, (_, i) => [
        at('pump', 2 + i, 2, NORTH, { job: 'CD'[i] }),
        dock('CD'[i], 2 + i, 3, NORTH),
      ]).flat(),
      ...pipe('main', ...Array.from({ length: extra + 2 }, (_, i) => [2 + i, 1])),
      at('meter', 2, 1),
      at('thermo', x, 0, SOUTH),
      at('connector', x + 1, 0, SOUTH, { holds: 'reactor' }),
      at('filter', x + 2, 1, EAST),
      dock('product', x + 2, 2, NORTH),
      dock('waste', x + 3, 1, WEST),
    ],
  };
}

/** One mixer for every gas after the first one, the last one ends in a canister. */
function mixing(gases) {
  return {
    w: gases + 1,
    h: 2,
    items: [
      dock('A', 0, 0, EAST),
      ...Array.from({ length: gases - 1 }, (_, i) => [
        at('mixer', i + 1, 0, EAST, { job: String(i + 1) }),
        dock('BCDEFG'[i], i + 1, 1, NORTH),
      ]).flat(),
      dock('product', gases, 0, WEST),
    ],
  };
}

export const layoutOf = {
  ghetto,
  chamber,
  burn9,
  line,
  mixing,
};

/* ---------- reading a layout ---------- */

/** The things that `item` is joined to in a direction. */
export function joined(layout, item, dir) {
  const [dx, dy] = STEP[dir];
  const next = layout.items.filter(
    ({ x, y }) => x === item.x + dx && y === item.y + dy,
  );
  return next.filter((other) => {
    if (other.kind === 'pipe')
      return item.kind !== 'pipe' || item.net === other.net;
    return portsOf(other).includes(back(dir));
  });
}

/** The directions a pipe goes in. */
export const armsOf = (layout, item) =>
  [NORTH, EAST, SOUTH, WEST].filter((dir) => joined(layout, item, dir).length);

/** Everything on the net around `start`: { arms, ports: [[item, dir], ...] }. `open`: valves are open. */
export function netOf(layout, start, first, open = false) {
  const seen = new Set();
  const found = { arms: 0, ports: [] };
  const visit = (item, dir) => {
    const passes = item.kind === 'pipe' || (open && item.kind === 'valve');
    const key = `${layout.items.indexOf(item)}:${passes ? '' : dir}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (item.kind === 'pipe') found.arms += armsOf(layout, item).length;
    else if (!passes) found.ports.push([item, dir]);
    const ways =
      item.kind === 'pipe' ? [0, 1, 2, 3] : passes ? portsOf(item) : [dir];
    for (const way of ways)
      for (const other of joined(layout, item, way)) visit(other, back(way));
  };
  visit(start, first);
  return found;
}
