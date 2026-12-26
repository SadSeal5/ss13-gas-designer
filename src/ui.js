import { ART } from './art.js';
import { DATA } from './data.js';
import { checkMix, plan, replay, safeTemperature } from './planner.js';
import { D } from './reactions.js';
import {
  beyondThermomachine,
  crystallizer,
  LEVEL_SECONDS,
  METHODS,
  TURNAROUND_SECONDS,
  thermomachine,
} from './stages.js';

const $ = (selector, root = document) => root.querySelector(selector);
const form = $('#form');
/** Tiles of every gas tank, on MetaStation and DeltaStation alike. */
const TANKS = 9;
const tankStock = () =>
  Object.fromEntries(
    Object.entries(DATA.tankMoles).map(([gas, moles]) => [gas, moles * TANKS]),
  );

// --- Text -----------------------------------------------------------------------------------------

let lang = 'en';
/** The text of the chosen language. */
const L = (tr, en) => (lang === 'tr' ? tr : en);
const html = (text) =>
  String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const format = (value, digits) =>
  value.toLocaleString(L('tr-TR', 'en-US'), { maximumFractionDigits: digits });
const number = (value) => {
  const size = Math.abs(value);
  if (size > 0 && size < 0.005) return L('<0,01', '<0.01');
  return format(value, size >= 100 ? 0 : size >= 10 ? 1 : 2);
};
const kelvin = (value) =>
  value >= 1000 ? `${format(value, 0)} K` : `${format(value, 1)} K`;
function duration(seconds) {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} ${L('sn', 's')}`;
  if (s < 3600)
    return `${Math.floor(s / 60)} ${L('dk', 'min')}${s % 60 && s < 1200 ? ` ${s % 60} ${L('sn', 's')}` : ''}`;
  const minutes = Math.round(s / 60);
  return `${Math.floor(minutes / 60)} ${L('sa', 'h')} ${minutes % 60} ${L('dk', 'min')}`;
}
function percent(share) {
  const value = share * 100;
  if (value > 0 && value < 0.01) return L('<%0,01', '<0.01%');
  return L(`%${format(value, 2)}`, `${format(value, 2)}%`);
}
const gasName = (gas) => DATA.gases[gas].name;
const recipeOf = (id) => DATA.recipes[id.slice('item:'.length)];
const nameOf = (gas) =>
  gas.startsWith('item:') ? recipeOf(gas).name : gasName(gas);
const colour = (gas) => `--gas:${DATA.gases[gas]?.color ?? 'var(--yellow)'}`;
const dot = (gas) => `<span class="dot" style="${colour(gas)}"></span>`;
/** A picture from the game, in whole pixels so that it stays sharp. */
function sprite(id, scale = 1) {
  const [width, height, source] = ART.sprites[id];
  return `<img class="sprite" src="${source}" width="${width * scale}" height="${height * scale}" alt="">`;
}
/** The same in a drawing, centered. */
function spriteIn(id, x, y) {
  const [width, height, source] = ART.sprites[id];
  return `<image class="sprite" href="${source}" x="${x - width / 2}" y="${y - height / 2}" width="${width}" height="${height}"/>`;
}
const list = (items) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${L('ve', 'and')} ${items.at(-1)}`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tilesOf = (n) => L(`${n} karo`, count(n, 'tile', 'tiles'));
/** Moles of a gas, or pieces of an item. */
const unitOf = (gas) => (gas.startsWith('item:') ? L('adet', 'pcs of') : 'mol');

function titleOf(column) {
  if (METHODS[column.id]) return L(...METHODS[column.id].title);
  if (column.id.startsWith('item:'))
    return `${L('Kristalizör', 'Crystallizer')}: ${nameOf(column.id)}`;
  return L(
    `HFR, güç seviyesi ${column.params.level}`,
    `HFR, power level ${column.params.level}`,
  );
}

/** The machine that a stage needs, by the name of its picture. */
function machineOf(column, env) {
  if (column.whole) return 'crystallizer';
  const method = METHODS[column.id];
  if (!method) return 'hfr';
  if (method.electrolyzer) return 'electrolyzer';
  if (method.supermatter) return 'supermatter';
  if (method.flow || method.free) return 'fire';
  const beyond = beyondThermomachine(column.temperature, env);
  if (beyond) return beyond === 'cold' ? 'exchanger' : 'fire';
  return column.temperature > D.T20C ? 'heater' : 'freezer';
}

// --- State ----------------------------------------------------------------------------------------

const DEFAULTS = {
  type: 'gas',
  gas: 'healium',
  recipe: 'metal_h',
  moles: 1000,
  count: 1,
  temperature: 293.15,
  kpa: 1000,
  objective: 'raw',
  tier: 1,
  machines: 2,
  tiles: 9,
  scrubbers: 1,
  hfr: false,
  supermatter: false,
};
const NUMBERS = [
  'moles',
  'count',
  'temperature',
  'kpa',
  'tier',
  'machines',
  'tiles',
  'scrubbers',
];
const WHOLE = ['count', 'tier', 'machines', 'tiles'];
let state = {};
let shown = null;

const pack = (amounts) =>
  Object.entries(amounts)
    .map(([gas, n]) => `${gas}:${n}`)
    .join(',');
const unpack = (text) =>
  Object.fromEntries(
    text
      .split(',')
      .map((part) => part.split(':'))
      .filter(([gas, n]) => Object.hasOwn(DATA.gases, gas) && Number(n) >= 0)
      .map(([gas, n]) => [gas, Number(n)]),
  );

/** A number the form allows, or the one it starts with. */
function sane(name, value) {
  const field = form.elements[name];
  let n = Number(value);
  if (!Number.isFinite(n) || value === '') return DEFAULTS[name];
  if (WHOLE.includes(name)) n = Math.round(n);
  if (field.min) n = Math.max(n, Number(field.min));
  if (field.max) n = Math.min(n, Number(field.max));
  return n;
}

function readHash() {
  const query = new URLSearchParams(location.hash.slice(1));
  state = { ...DEFAULTS };
  for (const name in DEFAULTS) {
    const value = query.get(name);
    if (value === null) continue;
    if (NUMBERS.includes(name)) state[name] = sane(name, value);
    else if (typeof DEFAULTS[name] === 'boolean')
      state[name] = value === 'true';
    else state[name] = value;
  }
  if (!['gas', 'mix', 'crystal'].includes(state.type))
    state.type = DEFAULTS.type;
  if (!['raw', 'time', 'balanced'].includes(state.objective))
    state.objective = 'raw';
  if (!Object.hasOwn(DATA.gases, state.gas)) state.gas = DEFAULTS.gas;
  if (!Object.hasOwn(DATA.recipes, state.recipe))
    state.recipe = DEFAULTS.recipe;
  state.parts = unpack(query.get('parts') ?? '');
  if (!Object.keys(state.parts).length) state.parts = { healium: 20, o2: 80 };
  state.stock = query.has('stock') ? unpack(query.get('stock')) : tankStock();
}

function writeHash() {
  const query = new URLSearchParams();
  for (const name in DEFAULTS)
    if (String(state[name]) !== String(DEFAULTS[name]))
      query.set(name, state[name]);
  if (state.type === 'mix') query.set('parts', pack(state.parts));
  if (pack(state.stock) !== pack(tankStock()))
    query.set('stock', pack(state.stock));
  history.replaceState(null, '', `#${query}`);
}

// --- Form -----------------------------------------------------------------------------------------

const gasOptions = (selected) =>
  Object.keys(DATA.gases)
    .map(
      (gas) =>
        `<option value="${gas}"${gas === selected ? ' selected' : ''}>${html(gasName(gas))}</option>`,
    )
    .join('');

const amountRows = (amounts, unit) =>
  Object.entries(amounts)
    .map(
      ([gas, n]) => `<div class="row">
        <select aria-label="${L('Gaz', 'Gas')}">${gasOptions(gas)}</select>
        <input type="number" min="0" step="any" value="${n}" aria-label="${html(gasName(gas))} ${unit}">
        <button type="button" data-remove aria-label="${L(`${html(gasName(gas))} satırını sil`, `Remove ${html(gasName(gas))}`)}">${L('Sil', 'Remove')}</button>
      </div>`,
    )
    .join('');

const readRows = (box) =>
  Object.fromEntries(
    [...box.querySelectorAll('.row')].map((row) => [
      $('select', row).value,
      Math.max(0, Number($('input', row).value) || 0),
    ]),
  );

function fillForm() {
  for (const name in DEFAULTS) {
    const field = form.elements[name];
    if (field.type === 'checkbox') field.checked = state[name];
    else if (name === 'scrubbers')
      field.value =
        [...field.options].find((o) => Number(o.value) === state.scrubbers)
          ?.value ?? '1';
    else field.value = state[name];
  }
  fillRows();
  showFields();
}

function fillRows() {
  $('#parts').innerHTML = amountRows(state.parts, L('yüzdesi', 'percent'));
  $('#stock').innerHTML = amountRows(state.stock, 'mol');
}

function showFields() {
  for (const part of form.querySelectorAll('[data-for]'))
    part.hidden = !part.dataset.for.split(' ').includes(state.type);
}

function readForm() {
  for (const name in DEFAULTS) {
    const field = form.elements[name];
    if (field.type === 'checkbox') state[name] = field.checked;
    else if (NUMBERS.includes(name)) state[name] = sane(name, field.value);
    else state[name] = field.value;
  }
  state.parts = readRows($('#parts'));
  state.stock = readRows($('#stock'));
}

function addRow(amounts, value) {
  const free = Object.keys(DATA.gases).find((gas) => !(gas in amounts));
  if (free) amounts[free] = value;
  fillRows();
  changed();
}

// --- Calculation ----------------------------------------------------------------------------------

const environment = () => ({
  tier: state.tier,
  machines: state.machines,
  tiles: state.tiles,
  scrubbers: state.scrubbers,
  hfr: state.hfr,
  supermatter: state.supermatter,
});

function targetOf() {
  if (state.type === 'crystal')
    return { type: 'crystal', recipe: state.recipe, count: state.count };
  if (state.type === 'gas')
    return { type: 'gas', gas: state.gas, moles: state.moles };
  const { parts, moles, temperature, kpa } = state;
  return { type: 'mix', parts, moles, temperature, kpa };
}

let worker = null;
let busy = false;
let timer = 0;

/** Tells what is going on. It stays right when the language changes. */
let doing = ['', ''];
function say(tr = '', en = '') {
  doing = [tr, en];
  $('#status').textContent = L(tr, en);
}

function startWorker() {
  const source = `${$('#engine').textContent}
    onmessage = ({ data }) => {
      try { postMessage({ result: plan(data) }); }
      catch (error) { postMessage({ error: String(error) }); }
    };`;
  const url = URL.createObjectURL(
    new Blob([source], { type: 'text/javascript' }),
  );
  worker = new Worker(url);
}

function receive(request, { result, error }) {
  busy = false;
  $('#result').classList.remove('stale');
  if (error) {
    say(`Hesap yarıda kaldı: ${error}`, `The calculation failed: ${error}`);
    return;
  }
  say();
  shown = { request, result, choice: 0 };
  render();
}

function calculate() {
  const request = {
    target: targetOf(),
    objective: state.objective,
    stock: state.stock,
    env: environment(),
  };
  if (state.type === 'mix' && !Object.values(state.parts).some((n) => n > 0)) {
    say('Karışıma en az bir gaz ekle.', 'Add at least one gas to the mix.');
    return;
  }
  say('Hesaplanıyor…', 'Calculating…');
  $('#result').classList.add('stale');
  // An answer to an old question is not needed anymore.
  if (busy) {
    worker?.terminate();
    worker = null;
  }
  busy = true;
  try {
    if (!worker) startWorker();
    worker.onmessage = ({ data }) => receive(request, data);
  } catch {
    // No workers for pages from the disk in this browser: it blocks the page for a moment then.
    setTimeout(() => receive(request, { result: plan(request) }), 20);
    return;
  }
  worker.postMessage(request);
}

function changed() {
  readForm();
  showFields();
  writeHash();
  clearTimeout(timer);
  timer = setTimeout(calculate, 250);
}

// --- Pipes ----------------------------------------------------------------------------------------

const VESSEL = 212;
const PORT = 34;
const LABEL = 122;
const STORE = 140;
const pipeWidth = (moles, most) => 4 + 11 * Math.sqrt(moles / most);

/** What a stage takes and gives in all, and what it only borrows. */
function flowsOf(step) {
  const takes = {};
  const gives = {};
  const borrows = {};
  for (const gas in step.column.net) {
    const moles = step.column.net[gas] * step.runs;
    if (moles < 0) takes[gas] = -moles;
    else gives[gas] = moles;
  }
  for (const gas in step.left) {
    if (takes[gas]) takes[gas] += step.left[gas];
    else borrows[gas] = step.left[gas];
  }
  return { takes, gives, borrows };
}

/** Vessels and the pipes between them. Gas comes from the stage that gives most of it first. */
function graphOf(made) {
  const nodes = made.steps.map((step, i) => ({
    kind: 'stage',
    step,
    index: i,
    ...flowsOf(step),
  }));
  const links = [];
  const goal = { kind: 'goal', takes: made.demand, gives: {}, borrows: {} };
  const supply = {};
  const stores = {};
  for (const node of nodes)
    for (const gas in node.gives)
      supply[gas] = [...(supply[gas] ?? []), { node, moles: node.gives[gas] }];
  for (const node of [...nodes, goal])
    for (const [amounts, catalyst] of [
      [node.takes, false],
      [node.borrows, true],
    ])
      for (const gas in amounts) {
        let rest = amounts[gas];
        const sources = (supply[gas] ?? [])
          .filter((s) => s.node !== node && s.moles > 1e-3)
          // A pipe that goes back is only for when there is nothing earlier.
          .sort(
            (a, b) => (a.node.index > node.index) - (b.node.index > node.index),
          );
        for (const source of sources) {
          const moles = Math.min(source.moles, rest);
          if (moles < Math.max(amounts[gas] * 0.02, 1e-3)) continue;
          links.push({ from: source.node, to: node, gas, moles, catalyst });
          source.moles -= moles;
          rest -= moles;
        }
        if (rest <= Math.max(amounts[gas] * 0.02, 1e-3)) continue;
        stores[gas] ??= {
          kind: 'store',
          gas,
          raw: made.raw[gas] > 0,
          moles: 0,
        };
        stores[gas].moles += rest;
        links.push({ from: stores[gas], to: node, gas, moles: rest, catalyst });
      }
  return { nodes: [...Object.values(stores), ...nodes, goal], links };
}

/** Puts vessels in columns. Pipes that pass a column get a place in it as well. */
function arrangeGraph({ nodes, links }) {
  for (const node of nodes) node.layer = 0;
  const stages = nodes.filter((node) => node.kind !== 'store');
  const back = (link) =>
    link.from.kind === 'stage' &&
    link.to.kind === 'stage' &&
    link.from.index > link.to.index;
  for (const node of stages) {
    node.layer = 1;
    for (const link of links)
      if (link.to === node && !back(link))
        node.layer = Math.max(node.layer, link.from.layer + 1);
  }
  // A tank stands right before the first vessel it feeds.
  for (const node of nodes)
    if (node.kind === 'store')
      node.layer = Math.min(
        ...links.filter((l) => l.from === node).map((l) => l.to.layer - 1),
      );
  const depth = Math.max(...nodes.map((node) => node.layer)) + 1;
  const layers = Array.from({ length: depth }, () => []);
  for (const node of nodes) {
    const ports = Math.max(
      links.filter((l) => l.to === node && !back(l)).length,
      links.filter((l) => l.from === node && !back(l)).length,
    );
    node.height =
      node.kind === 'store'
        ? Math.max(48, ports * PORT)
        : Math.max(74, ports * PORT + 12);
    layers[node.layer].push(node);
  }
  const pieces = [];
  const returns = [];
  for (const link of links) {
    if (back(link)) {
      returns.push(link);
      continue;
    }
    let from = link.from;
    for (let layer = from.layer + 1; layer < link.to.layer; layer++) {
      const pass = { kind: 'pass', layer, height: 26, link };
      layers[layer].push(pass);
      pieces.push({ link, from, to: pass });
      from = pass;
    }
    pieces.push({ link, from, to: link.to });
  }
  const middle = (node) => node.y + node.height / 2;
  const stack = (layer) => {
    let y = 0;
    for (const node of layer) {
      node.y = y;
      y += node.height + 22;
    }
    return y - 22;
  };
  const heights = layers.map(stack);
  const height = Math.max(...heights);
  const centre = (layer) => {
    const offset = (height - stack(layer)) / 2;
    for (const node of layer) node.y += offset;
  };
  layers.forEach(centre);
  // Moves everything next to what it is connected to, back and forth.
  for (let round = 0; round < 12; round++) {
    const forward = round % 2 === 0;
    for (const layer of forward ? layers : [...layers].reverse()) {
      for (const node of layer) {
        const near = pieces
          .filter((p) => (forward ? p.to : p.from) === node)
          .map((p) => middle(forward ? p.from : p.to));
        node.wish = near.length
          ? near.reduce((a, b) => a + b, 0) / near.length
          : middle(node);
      }
      layer.sort((a, b) => a.wish - b.wish);
      centre(layer);
    }
  }
  // Pipes run up and down between the columns, each in its own lane.
  const most = Math.max(...links.map((link) => link.moles), 1);
  let x = 0;
  layers.forEach((layer, i) => {
    const wide = Math.max(
      ...layer.map((node) =>
        node.kind === 'pass' ? 0 : node.kind === 'store' ? STORE : VESSEL,
      ),
    );
    for (const node of layer) {
      node.x = x;
      node.width =
        node.kind === 'pass' ? wide : node.kind === 'store' ? STORE : VESSEL;
      if (node.kind === 'store') node.x += wide - STORE;
    }
    x += wide;
    const gap = pieces.filter((p) => p.from.layer === i);
    for (const side of ['from', 'to']) {
      const other = side === 'from' ? 'to' : 'from';
      for (const node of new Set(gap.map((p) => p[side]))) {
        const own = gap
          .filter((p) => p[side] === node)
          .sort((a, b) => middle(a[other]) - middle(b[other]));
        own.forEach((p, n) => {
          p[side === 'from' ? 'y1' : 'y2'] =
            middle(node) + (n - (own.length - 1) / 2) * PORT;
        });
      }
    }
    // Pipes that go down leave last, so that they do not cross each other.
    const down = gap.filter((p) => p.y2 > p.y1).sort((a, b) => b.y1 - a.y1);
    const up = gap.filter((p) => p.y2 <= p.y1).sort((a, b) => a.y1 - b.y1);
    let lane = x + 14;
    for (const p of [...up, ...down]) {
      p.width = pipeWidth(p.link.moles, most);
      p.x1 = p.from.x + p.from.width;
      p.lane = lane;
      lane += p.width + 7;
    }
    if (gap.length) x = lane + LABEL;
    for (const p of gap) p.x2 = x;
  });
  returns.forEach((link, i) => {
    link.width = pipeWidth(link.moles, most);
    link.floor = height + 34 + i * 34;
  });
  return {
    nodes,
    pieces,
    returns,
    width: x,
    height: height + (returns.length ? 30 + returns.length * 34 : 0),
  };
}

/** A pipe with round elbows through the given points. */
function pipePath(points) {
  let d = `M${points[0]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1];
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    const before = Math.abs(x - px) + Math.abs(y - py);
    const after = Math.abs(nx - x) + Math.abs(ny - y);
    const r = Math.min(12, before / 2, after / 2);
    if (r < 0.5) continue;
    const from = [x - Math.sign(x - px) * r, y - Math.sign(y - py) * r];
    const to = [x + Math.sign(nx - x) * r, y + Math.sign(ny - y) * r];
    d += `L${from}Q${x},${y} ${to}`;
  }
  return `${d}L${points.at(-1)}`;
}

const drawPipe = (link, d, id, tag) => ({
  pipe: `<g class="link${link.catalyst ? ' catalyst' : ''}" data-link="${id}" style="${colour(link.gas)}">
    <path class="casing" d="${d}" stroke-width="${link.width + 3}"/>
    <path class="gas" d="${d}" stroke-width="${link.width}"/>
    <path class="flow" d="${d}"/>
  </g>`,
  // Names go over all the pipes.
  tag: `<g class="link" data-link="${id}">${tag}</g>`,
});

const tagOf = (link, x, y) =>
  `<text class="tag" x="${x}" y="${y - link.width / 2 - 5}" text-anchor="end">${html(nameOf(link.gas))} ${link.catalyst ? L('katalizör', 'catalyst') : number(link.moles)}</text>`;

function drawPipes(made, env) {
  const graph = graphOf(made);
  const { nodes, pieces, returns, width, height } = arrangeGraph(graph);
  const { links } = graph;
  for (const p of pieces) p.link.width = p.width;
  const paths = links.map((link, id) => {
    if (returns.includes(link)) {
      const right = link.from.x + link.from.width - 24;
      const left = link.to.x + 24;
      const d = pipePath([
        [right, link.from.y + link.from.height],
        [right, link.floor],
        [left, link.floor],
        [left, link.to.y + link.to.height],
      ]);
      return drawPipe(
        link,
        d,
        id,
        tagOf(link, Math.max(left, right) - 14, link.floor),
      );
    }
    const own = pieces.filter((p) => p.link === link);
    const points = own.flatMap((p) => [
      [p.x1, p.y1],
      [p.lane, p.y1],
      [p.lane, p.y2],
      [p.x2, p.y2],
    ]);
    return drawPipe(
      link,
      pipePath(points),
      id,
      tagOf(link, own.at(-1).x2 - 8, own.at(-1).y2),
    );
  });
  const vessels = nodes.map((node) => {
    const { x, y, width: w, height: h } = node;
    const near = links
      .flatMap((l, id) => (l.from === node || l.to === node ? [id] : []))
      .join(' ');
    if (node.kind === 'store')
      return `<g class="node" data-near="${near}" style="${colour(node.gas)}">
        <rect class="vessel" x="${x}" y="${y}" width="${w}" height="${h}" rx="12"/>
        ${spriteIn(node.gas, x + 19, y + h / 2)}
        <text class="name" x="${x + 36}" y="${y + h / 2 - 3}">${html(gasName(node.gas))}</text>
        <text class="detail" x="${x + 36}" y="${y + h / 2 + 14}">${node.raw ? L('stoktan', 'from stock') : L('başlangıç', 'to start')} ${number(node.moles)}</text>
      </g>`;
    if (node.kind === 'goal') {
      const wanted = Object.entries(made.demand);
      const lines =
        wanted.length === 1
          ? [
              nameOf(wanted[0][0]),
              `${number(wanted[0][1])} ${wanted[0][0].startsWith('item:') ? L('adet', 'pcs') : 'mol'}`,
            ]
          : [
              L('Karışım', 'Mix'),
              `${number(wanted.reduce((a, [, n]) => a + n, 0))} mol`,
            ];
      return `<g class="node goal" data-near="${near}">
        <rect class="vessel" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>
        ${wanted.length === 1 ? spriteIn(wanted[0][0], x + 26, y + h / 2) : ''}
        <text class="name" x="${x + (wanted.length === 1 ? 48 : 14)}" y="${y + h / 2 - 3}">${html(lines[0])}</text>
        <text class="detail" x="${x + (wanted.length === 1 ? 48 : 14)}" y="${y + h / 2 + 15}">${lines[1]}</text>
      </g>`;
    }
    const { step, index } = node;
    const title = titleOf(step.column);
    const words = title.split(' ');
    let first = words.shift();
    while (words.length && `${first} ${words[0]}`.length < 23)
      first += ` ${words.shift()}`;
    const top = y + h / 2 - (words.length ? 18 : 9);
    return `<a href="#step-${index + 1}" data-step="${index + 1}"><g class="node" data-near="${near}">
      <rect class="vessel" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>
      ${spriteIn(machineOf(step.column, env), x + 24, y + h / 2)}
      <text class="name" x="${x + 48}" y="${top + 4}">${index + 1}. ${html(first)}</text>
      ${words.length ? `<text class="name" x="${x + 48}" y="${top + 21}">${html(words.join(' '))}</text>` : ''}
      <text class="detail" x="${x + 48}" y="${top + (words.length ? 40 : 24)}">${step.column.id.startsWith('hfr:') ? html(DATA.fuels[step.column.params.fuel].name.replace(' fuel', '')) : kelvin(step.column.temperature)}</text>
    </g></a>`;
  });
  return `<div class="pipes scroll" tabindex="0" role="group" aria-label="${L('Akış şeması', 'Flow diagram')}">
    <svg style="width:100%;min-width:${Math.round(width * 0.8)}px;max-width:${width + 8}px" viewBox="-4 -14 ${width + 8} ${height + 24}">
      ${paths.map((p) => p.pipe).join('')}${paths.map((p) => p.tag).join('')}${vessels.join('')}
    </svg>
  </div>`;
}

function watchPipes(box) {
  const light = (ids) => {
    box.classList.toggle('focus', Boolean(ids));
    for (const link of box.querySelectorAll('.link'))
      link.classList.toggle('on', Boolean(ids?.has(link.dataset.link)));
    for (const node of box.querySelectorAll('.node'))
      node.classList.toggle(
        'on',
        Boolean(ids && node.dataset.near.split(' ').some((id) => ids.has(id))),
      );
  };
  const find = (target) => {
    const link = target.closest?.('.link');
    if (link) return new Set([link.dataset.link]);
    const node = target.closest?.('.node') ?? $('.node', target);
    return node && box.contains(node)
      ? new Set(node.dataset.near.split(' '))
      : null;
  };
  box.addEventListener('pointerover', (event) =>
    light(event.target.closest('.link, .node') ? find(event.target) : null),
  );
  box.addEventListener('pointerleave', () => light(null));
  box.addEventListener('focusin', (event) =>
    light(event.target.closest('a') ? find(event.target) : null),
  );
  box.addEventListener('focusout', () => light(null));
}

// --- Charts ---------------------------------------------------------------------------------------

/** Moles on one tile during a batch. */
function chartOf(step, env) {
  const { column } = step;
  if (column.flow || column.whole || column.ticks < 3) return null;
  const points = [{ t: 0, moles: { ...column.start } }];
  for (const gas in points[0].moles) points[0].moles[gas] *= step.scale;
  replay(step, env, (tick, mix) =>
    points.push({ t: tick / 2, moles: { ...mix.moles } }),
  );
  const change = (gas) =>
    Math.abs((points.at(-1).moles[gas] ?? 0) - (points[0].moles[gas] ?? 0));
  const gases = Object.keys({ ...points[0].moles, ...points.at(-1).moles })
    .sort((a, b) => change(b) - change(a))
    .slice(0, 5)
    .filter((gas, i, all) => change(gas) > change(all[0]) * 0.03);
  return { points, gases };
}

const BOX = {
  width: 460,
  height: 210,
  left: 44,
  right: 118,
  top: 10,
  bottom: 26,
};

function niceStep(most, count) {
  const rough = most / count;
  const size = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].find((n) => n * size >= rough) * size;
}

function drawChart({ points, gases }, id) {
  const { width, height, left, right, top, bottom } = BOX;
  const end = points.at(-1).t;
  const most = Math.max(
    ...points.flatMap((p) => gases.map((gas) => p.moles[gas] ?? 0)),
  );
  const x = (t) => left + (t / end) * (width - left - right);
  const y = (n) => height - bottom - (n / most) * (height - top - bottom);
  const step = niceStep(most, 4);
  const grid = [];
  for (let n = 0; n <= most * 1.001; n += step)
    grid.push(`<line class="grid" x1="${left}" x2="${width - right}" y1="${y(n)}" y2="${y(n)}"/>
      <text x="${left - 6}" y="${y(n) + 4}" text-anchor="end">${number(n)}</text>`);
  const every = niceStep(end, 4);
  for (let t = 0; t <= end * 1.001; t += every)
    grid.push(
      `<text x="${x(t)}" y="${height - 8}" text-anchor="middle">${format(t, 1)} ${L('sn', 's')}</text>`,
    );
  const thin = Math.max(1, Math.floor(points.length / 200));
  const lines = gases.map((gas) => {
    const d = points
      .filter((_, i) => i % thin === 0 || i === points.length - 1)
      .map((p) => `${x(p.t).toFixed(1)},${y(p.moles[gas] ?? 0).toFixed(1)}`)
      .join('L');
    return `<path class="line" style="${colour(gas)}" d="M${d}"/>`;
  });
  // Names at the ends, moved apart where lines end close to each other.
  const labels = gases
    .map((gas) => ({ gas, y: y(points.at(-1).moles[gas] ?? 0) + 4 }))
    .sort((a, b) => a.y - b.y);
  labels.forEach((label, i) => {
    if (i) label.y = Math.max(label.y, labels[i - 1].y + 14);
  });
  let floor = height - bottom + 4;
  for (const label of labels.toReversed()) {
    label.y = Math.min(label.y, floor);
    floor = label.y - 14;
  }
  const names = labels.map(
    ({ gas, y: at }) =>
      `<text class="end" x="${width - right + 8}" y="${at}">${html(gasName(gas))}</text>`,
  );
  return `<figure class="chart" data-chart="${id}">
    <figcaption>${L('Bir karodaki mol, parti boyunca', 'Moles on one tile during a batch')}</figcaption>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${L(`${html(list(gases.map(gasName)))} miktarının zamanla değişimi`, `Amount of ${html(list(gases.map(gasName)))} over time`)}">
      ${grid.join('')}${lines.join('')}${names.join('')}
      <line class="cursor" y1="${top}" y2="${height - bottom}" visibility="hidden"/>
    </svg>
  </figure>`;
}

function watchChart(figure, { points, gases }) {
  const svg = $('svg', figure);
  const cursor = $('.cursor', figure);
  const tip = $('#tip');
  const hide = () => {
    tip.hidden = true;
    cursor.setAttribute('visibility', 'hidden');
  };
  svg.addEventListener('pointermove', (event) => {
    const box = svg.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * BOX.width;
    const share = (at - BOX.left) / (BOX.width - BOX.left - BOX.right);
    const point =
      points[Math.round(Math.min(Math.max(share, 0), 1) * (points.length - 1))];
    const x =
      BOX.left +
      (point.t / points.at(-1).t) * (BOX.width - BOX.left - BOX.right);
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    cursor.setAttribute('visibility', 'visible');
    tip.innerHTML = `${format(point.t, 1)} ${L('sn', 's')}<br>${gases
      .map(
        (gas) =>
          `${dot(gas)}${html(gasName(gas))} ${number(point.moles[gas] ?? 0)}`,
      )
      .join('<br>')}`;
    tip.hidden = false;
    const wide = tip.offsetWidth;
    tip.style.left = `${Math.min(event.clientX + 14, innerWidth - wide - 8)}px`;
    tip.style.top = `${Math.min(event.clientY + 14, innerHeight - tip.offsetHeight - 8)}px`;
  });
  svg.addEventListener('pointerleave', hide);
}

// --- Station --------------------------------------------------------------------------------------

const STATIONS = { meta: 'MetaStation', delta: 'DeltaStation' };
/** Size of the names on the map: the map of DeltaStation is shown smaller. */
const LETTERS = { meta: 20, delta: 26 };
const TILE = 32;
let station = 'meta';
let close = false;

/** Where a stage can be done, by the name of the place on the map. */
function placeOf(column, env) {
  const machine = machineOf(column, env);
  if (machine === 'heater' || machine === 'freezer') return 'heat';
  // Others only take the heat of a fire, they are not done inside of it.
  const burns = METHODS[column.id]?.flow || METHODS[column.id]?.free;
  return machine === 'fire' && burns ? 'burn' : machine;
}

function stationSection(made, env) {
  const { width, height, places } = ART.maps[station];
  const size = LETTERS[station];
  const marks = [];
  for (const gas in made.raw) {
    if (made.raw[gas] <= 0.005 || !places[gas]) continue;
    const [x, y, w, h] = places[gas][0].map((n) => n * TILE);
    const middle = x + w / 2;
    marks.push(`<g><rect class="tank" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>
      <text x="${middle}" y="${y + h - size * 1.5}" font-size="${size}">${html(gasName(gas))}</text>
      <text x="${middle}" y="${y + h - size * 0.4}" font-size="${size}">${number(made.raw[gas])} mol</text></g>`);
  }
  const here = {};
  const absent = [];
  made.steps.forEach((step, i) => {
    const place = placeOf(step.column, env);
    if (places[place]) here[place] = [...(here[place] ?? []), i];
    else absent.push(i);
  });
  for (const place in here) {
    const boxes = places[place].map((box) => box.map((n) => n * TILE));
    for (const [x, y, w, h] of boxes)
      marks.push(
        `<rect class="spot" x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="4"/>`,
      );
    const [x, y, w] = boxes[0];
    const r = size * 0.85;
    here[place].forEach((i, n) => {
      const cx = x + w + 8 + r + n * (2 * r + 4);
      marks.push(`<a href="#step-${i + 1}" data-step="${i + 1}"><title>${html(titleOf(made.steps[i].column))}</title>
        <circle cx="${cx}" cy="${y + r - 4}" r="${r}"/><text class="count" x="${cx}" y="${y + r - 4 + size * 0.36}" font-size="${size}">${i + 1}</text></a>`);
    });
  }
  if (!marks.length) return '';
  const name = STATIONS[station];
  const away = absent.map(
    (i) => `${i + 1}. ${html(titleOf(made.steps[i].column))}`,
  );
  const button = (id) =>
    `<button type="button" data-station="${id}" aria-pressed="${id === station}">${STATIONS[id]}</button>`;
  return `<section class="station"><h3>${L('İstasyonda nerede?', 'Where on the station?')}</h3>
    <div class="plans">${Object.keys(STATIONS).map(button).join('')}
      <button type="button" id="zoom" aria-pressed="${close}">${L('Yakından bak', 'Look closer')}</button></div>
    <div class="map ${station}${close ? ' close' : ''}" tabindex="0" role="group" aria-label="${L(`${name} atmos bölümü`, `Atmospherics on ${name}`)}">
      <svg viewBox="0 0 ${width * TILE} ${height * TILE}" style="--width:${width * TILE}px">
        <image href="img/${station}.png" width="${width * TILE}" height="${height * TILE}"/>${marks.join('')}
      </svg>
    </div>
    <p class="hint">${L('Mavi kutular gaz alacağın tanklar, sarı numaralar aşamaların yapılabileceği yerlerdir. Numaraya basınca tarifine gider.', 'Blue boxes are the tanks to take gas from, yellow numbers are places where a stage can be done. A number leads to its recipe.')}${
      away.length
        ? ` ${L(`Haritada hazır yeri olmayanlar: ${away.join(', ')}.`, `Without a ready place on this map: ${away.join(', ')}.`)}`
        : ''
    }</p></section>`;
}

/** The pictures are next to the page. Without them there is nothing to show. */
function watchMap(section) {
  $('image', section).addEventListener('error', () => section.remove());
}

// --- Stages ---------------------------------------------------------------------------------------

const facts = (rows) =>
  `<dl>${rows
    .filter(Boolean)
    .map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`)
    .join('')}</dl>`;

const warning = (title, text) =>
  `<p class="warn"><strong>${title}</strong> ${text}</p>`;

function gasTable(head, rows) {
  return `<div class="scroll"><table>
    <thead><tr>${head.map((text) => `<th scope="col">${text}</th>`).join('')}</tr></thead>
    <tbody>${rows
      .map(
        ([gas, ...cells]) =>
          `<tr><td><span class="item">${sprite(gas)}</span>${html(nameOf(gas))}</td>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody></table></div>`;
}

/** How to get to a temperature, and what to say if thermomachines cannot. */
function heatingOf(step, env) {
  const { column } = step;
  const energy = Math.abs(step.heat);
  const amount =
    energy >= 1e6 ? `${number(energy / 1e6)} MJ` : `${number(energy / 1e3)} kJ`;
  const beyond = beyondThermomachine(column.temperature, env);
  if (!beyond)
    return {
      how: L(
        `Termomakineyi ${kelvin(column.temperature)} değerine ayarla`,
        `Set the thermomachine to ${kelvin(column.temperature)}`,
      ),
      warn: step.heatLimited
        ? warning(
            L('Isı sınırlıyor.', 'Heat is the limit.'),
            L(
              `Bu aşamada ${amount} ısı taşınacak. Süreyi tepkime değil ${env.machines} termomakine belirliyor, daha çok makine ya da daha iyi parça hızlandırır.`,
              `This stage has to move ${amount} of heat. The time depends on ${count(env.machines, 'thermomachine', 'thermomachines')} and not on the reaction, so more machines or better parts make it faster.`,
            ),
          )
        : '',
    };
  const { min, max } = thermomachine(env.tier);
  if (beyond === 'cold')
    return {
      how: L(
        'Daha iyi parçalı bir termomakineyle soğut',
        'Cool it with a thermomachine with better parts',
      ),
      warn: warning(
        L(
          'Termomakine bu kadar soğutamaz.',
          'A thermomachine cannot cool this far.',
        ),
        L(
          `T${env.tier} parçalarla en düşük ${kelvin(min)}. Daha iyi micro-laser tak: T3 ile 13 K olur. Uzaydaki ısı değiştirici borular 22,7 K'in altına inemez.`,
          `The lowest with T${env.tier} parts is ${kelvin(min)}. Install better micro-lasers: T3 gets to 13 K. Heat exchange pipes in space cannot get below 22.7 K.`,
        ),
      ),
    };
  return {
    how: L(
      'Yanan gazla, ısı değiştirici üzerinden ısıt',
      'Heat it with burning gas through a heat exchanger',
    ),
    warn: warning(
      L(
        'Termomakine bu kadar ısıtamaz.',
        'A thermomachine cannot heat this far.',
      ),
      L(
        `T${env.tier} parçalarla en yüksek ${kelvin(max)}. Isıyı ayrı bir yanma odasından al, karışıma oksijen kaçırma. Gereken enerji ${number(energy / 1e6)} MJ, yani kayıpsız olarak ${number(energy / D.FIRE_HYDROGEN_ENERGY_RELEASED)} mol hydrogen ya da tritium yakmaya denk. Bu yakıt hammaddeye eklenmedi.`,
        `The highest with T${env.tier} parts is ${kelvin(max)}. Take the heat from a separate burn chamber and let no oxygen into the mix. It takes ${number(energy / 1e6)} MJ, the same as burning ${number(energy / D.FIRE_HYDROGEN_ENERGY_RELEASED)} mol of hydrogen or tritium without losses. This fuel is not part of the raw gas.`,
      ),
    ),
  };
}

function mixTable(step) {
  const { column, scale } = step;
  const total = Object.values(column.start).reduce((a, b) => a + b, 0);
  const gases = Object.keys({ ...column.start, ...column.end }).filter(
    (gas) =>
      Math.max(column.start[gas] ?? 0, column.end[gas] ?? 0) * scale > 0.005,
  );
  return gasTable(
    [
      L('Karo başına', 'Per tile'),
      L('Oran', 'Share'),
      L('Koyulan mol', 'Mol put in'),
      L('Parti sonunda', 'After the batch'),
    ],
    gases.map((gas) => [
      gas,
      column.start[gas] ? percent(column.start[gas] / total) : '',
      column.start[gas] ? number(column.start[gas] * scale) : '',
      number((column.end[gas] ?? 0) * scale),
    ]),
  );
}

function givesText(step) {
  const { gives } = flowsOf(step);
  const main = step.column.makes;
  const gases = Object.keys(gives)
    .filter((gas) => gives[gas] > 0.05)
    .sort((a, b) => (b === main) - (a === main) || gives[b] - gives[a]);
  return `${L('Verir', 'Gives')}: ${gases.map((gas) => `${number(gives[gas])} ${unitOf(gas)} ${html(nameOf(gas))}`).join(', ')}`;
}

function crystalBody(step) {
  const { recipe, band, quality, used } = crystallizer(
    step.column.params.recipe,
  );
  const each = Object.entries(recipe.needs);
  const supply = checkMix(recipe.needs, D.T20C, 500);
  return `<div>${facts([
    [L('Tarif', 'Recipe'), html(recipe.name)],
    [
      L('Sıcaklık', 'Temperature'),
      band[1] === null
        ? L(
            `${kelvin(band[0])} üstünde her sıcaklık`,
            `Anything above ${kelvin(band[0])}`,
          )
        : L(
            `${kelvin(band[0])} – ${kelvin(band[1])} arasında tut`,
            `Keep it between ${kelvin(band[0])} and ${kelvin(band[1])}`,
          ),
    ],
    [
      L('Üretim', 'Production'),
      L(
        `${step.batches} kez, her biri ${duration(step.column.ticks / 2)}`,
        `${count(step.batches, 'time', 'times')}, ${duration(step.column.ticks / 2)} each`,
      ),
    ],
    [L('Kalite', 'Quality'), `${quality}/100`],
    [
      L('Harcanan', 'Used up'),
      L(
        `Tarifteki gazın ${percent(used)} kadarı`,
        `${percent(used)} of the gas in the recipe`,
      ),
    ],
  ])}${gasTable(
    [
      L('Her üretim için', 'For each one'),
      L('İçeride olmalı', 'Has to be inside'),
      L('Harcanan', 'Used up'),
    ],
    each.map(([gas, moles]) => [gas, number(moles), number(moles * used)]),
  )}</div>
  <p class="notes">${
    band[1] === null
      ? L(
          'Bu tarifin üst sıcaklık sınırı yok, bu yüzden kaliteyi yükselten orta bölge de yok. Gazın tamamı harcanır.',
          'This recipe has no highest temperature, so there is no middle that raises the quality either. All of the gas is used up.',
        )
      : L(
          'Bu aralık kaliteyi yükseltir. Üretim bitene kadar burada kalırsa gazın büyük kısmı içeride kalır ve sonraki üretimde kullanılır. Aralık dışında kötü sıcaklıkta gazın iki katına kadarı gider.',
          'This range raises the quality. If it stays there until the end, most of the gas stays inside and goes into the next one. At a bad temperature outside of the range it can take up to twice the gas.',
        )
  } ${recipe.energy > 0 ? L('Üretim ısı verir, soğut.', 'Production gives off heat, so cool it.') : L('Üretim ısı emer, ısıt.', 'Production takes up heat, so heat it.')}</p>
  ${
    supply.stable
      ? ''
      : warning(
          L(
            'Gazları besleme borusunda karıştırma.',
            'Do not mix the gases in the supply pipe.',
          ),
          L(
            `Oda sıcaklığında tepkimeye girerler: ${html(list(supply.reactions.map((id) => DATA.reactions[id].name)))}.`,
            `They react at room temperature: ${html(list(supply.reactions.map((id) => DATA.reactions[id].name)))}.`,
          ),
        )
  }`;
}

function hfrBody(step) {
  const {
    fuel: id,
    level,
    moderator,
    injection,
    breeding,
  } = step.column.params;
  const fuel = DATA.fuels[id];
  const minutes = (gas) => step.column.net[gas];
  const gases = Object.keys(step.column.net).filter(
    (gas) => Math.abs(minutes(gas)) > 0.05,
  );
  return `<div>${facts([
    [L('Yakıt', 'Fuel'), html(fuel.name)],
    [L('Güç seviyesi', 'Power level'), level],
    [
      L('Yakıt enjeksiyonu', 'Fuel injection'),
      `${number(injection)} mol/${L('sn', 's')}`,
    ],
    [L('Isı iletkeni', 'Heating conductor'), '500'],
    [
      L('Moderatör', 'Moderator'),
      Object.keys(moderator).length
        ? Object.keys(moderator)
            .map((gas) =>
              L(
                `en az ${number(moderator[gas])} mol ${html(gasName(gas))}`,
                `at least ${number(moderator[gas])} mol ${html(gasName(gas))}`,
              ),
            )
            .join(', ')
        : L('gerekmez', 'not needed'),
    ],
    [L('Bu seviyede süre', 'Time at this level'), duration(step.runs * 60)],
    [
      L('Isınma payı', 'Time to heat up'),
      `${duration(LEVEL_SECONDS * level)} (${L('tahmin', 'a guess')})`,
    ],
  ])}${gasTable(
    [L('Dakikada', 'Per minute'), 'Mol'],
    gases.map((gas) => [
      gas,
      `${minutes(gas) > 0 ? '+' : ''}${number(minutes(gas))}`,
    ]),
  )}</div>
  ${warning(L('Hızlar teorik üst sınırdır.', 'The rates are theoretical upper limits.'), L('Reaktörün ısı, demir ve hasar dengesi hesaba katılmadı. Gerçek üretim daha yavaş olur.', 'Heat, iron and damage of the reactor are left out. Real production is slower.'))}
  ${
    level < 6 && Object.keys(moderator).length
      ? `<p class="notes">${L('Oyun kodu 1–5. seviyelerde moderatördeki plasma, BZ ve Proto-Nitrate’i azaltmak yerine artırıyor. Hesap kodu olduğu gibi izler, bu davranış düzeltilirse sonuç değişir.', 'At levels 1–5 the game code adds plasma, BZ and Proto-Nitrate to the moderator where it should use them up. The numbers follow the code as it is and change if that gets fixed.')}</p>`
      : ''
  }
  ${breeding ? `<p class="notes">${L('Atık çıkarmayı kapalı tut: çekirdekte biriken ürün Anti-Noblium üretimini artırır. Hesap 650 mol birikmiş ürün varsayar.', 'Keep waste removal off: products that collect in the core raise the Anti-Noblium output. The numbers count on 650 mol of them.')}</p>` : ''}`;
}

function stageBody(step, env, chart, id) {
  const { column } = step;
  if (column.whole) return crystalBody(step);
  const method = METHODS[column.id];
  if (!method) return hfrBody(step);
  const place = tilesOf(step.tiles);
  if (method.flow) {
    const rate = (gas) =>
      ((column.net[gas] ?? 0) * step.runs) / (step.seconds || 1);
    const { o2, plasma } = column.start;
    return `<div>${facts([
      [
        L('Yer', 'Space'),
        `${place}, ${L('sürekli çalışır', 'runs all the time')}`,
      ],
      [
        L('Odada tut', 'Keep inside'),
        L(
          `karo başına ${number(o2)} mol oksijen, ${number(plasma)} mol plasma`,
          `${number(o2)} mol oxygen and ${number(plasma)} mol plasma per tile`,
        ),
      ],
      [
        L('Oran', 'Ratio'),
        L('Oksijen plasmanın 100 katı', '100 times as much oxygen as plasma'),
      ],
      [
        L('Tutuşma', 'Ignition'),
        L(
          `En az ${kelvin(D.PLASMA_MINIMUM_BURN_TEMPERATURE)}, en iyisi ${kelvin(D.PLASMA_UPPER_TEMPERATURE)} üstü`,
          `At least ${kelvin(D.PLASMA_MINIMUM_BURN_TEMPERATURE)}, best above ${kelvin(D.PLASMA_UPPER_TEMPERATURE)}`,
        ),
      ],
      [
        L('Çalışırken', 'While running'),
        `${kelvin(column.temperature)}, ${number(column.pressure)} kPa`,
      ],
      [L('Süre', 'Time'), duration(step.seconds)],
    ])}${gasTable(
      [
        L('Bütün odada', 'Whole room'),
        L('Saniyede mol', 'Mol per second'),
        L('Toplam mol', 'Total mol'),
      ],
      Object.keys(column.net).map((gas) => [
        gas,
        `${rate(gas) > 0 ? '+' : ''}${number(rate(gas))}`,
        number(column.net[gas] * step.runs),
      ]),
    )}</div>
    <p class="notes">${L('Bir scrubber hattı tritiumu, ayrı bir hat su buharını çeksin. Bir vent siphon modunda gazın kalanını alıp soğutarak odaya geri versin.', 'Let one line of scrubbers take out the tritium and another one the water vapor. A vent in siphon mode takes the rest of the gas, which is cooled and goes back into the room.')} ${L(...method.note)}</p>
    ${warning(L('Tehlike.', 'Danger.'), L(...method.risk))}`;
  }
  const { how, warn } = method.free
    ? {
        how: L(
          `${kelvin(column.temperature)} sıcaklıkta doldur, kendi kendine ısınır`,
          `Fill it at ${kelvin(column.temperature)}, it heats up on its own`,
        ),
        warn: '',
      }
    : heatingOf(step, env);
  const batch = column.ticks / 2;
  return `<div>${facts([
    [L('Sıcaklık', 'Temperature'), how],
    [
      L('Yer', 'Space'),
      `${place}, ${L(step.batches > 1 ? `${step.batches} parti` : 'tek parti', count(step.batches, 'batch', 'batches'))}`,
    ],
    [
      L('Dolu basınç', 'Pressure when full'),
      `${number(column.pressure * step.scale)} kPa`,
    ],
    [
      L('Tepkime süresi', 'Reaction time'),
      column.ticks === 1
        ? L('Anında (tek tick)', 'At once (one tick)')
        : L(`parti başına ${duration(batch)}`, `${duration(batch)} per batch`),
    ],
    [L('Toplam süre', 'Total time'), duration(step.seconds)],
  ])}${mixTable(step)}</div>
  ${chart ? drawChart(chart, id) : ''}
  <p class="notes">${method.note ? L(...method.note) : ''}
    ${step.interleaved ? L('Bu aşama, gazını kullandığı başka bir aşamayla dönüşümlü çalışır.', 'This stage takes turns with another stage that makes gas for it.') : ''}
    ${method.jams ? L('Gazlar tam oranda biterse oyunun yuvarlama hatası tepkimeyi kilitleyebilir. Durursa gazlardan birinden birkaç mol daha ekle.', 'If the gases run out exactly together, a rounding error of the game can block the reaction. If it stops, add a few more mol of one of them.') : ''}</p>
  ${warn}${method.risk ? warning(L('Tehlike.', 'Danger.'), L(...method.risk)) : ''}`;
}

// --- Result ---------------------------------------------------------------------------------------

/** What the target looks like in the game. */
function pictures(target) {
  if (target.type === 'crystal') return sprite(`item:${target.recipe}`, 2);
  if (target.type === 'gas') return sprite(target.gas, 2);
  return Object.keys(target.parts)
    .filter((gas) => target.parts[gas] > 0)
    .map((gas) => sprite(gas, 2))
    .join('');
}

function headline(target) {
  if (target.type === 'gas')
    return `${number(target.moles)} mol ${html(gasName(target.gas))}`;
  if (target.type === 'mix')
    return L(
      `${number(target.moles)} mol karışım`,
      `${number(target.moles)} mol of the mix`,
    );
  const { name, amount } = DATA.recipes[target.recipe];
  return `${target.count * amount} ${html(name)}`;
}

function failure({ failed, missing, unlocks, share, gas }, target) {
  if (failed === 'unreachable') {
    const names = {
      hfr: L('HFR', 'an HFR'),
      supermatter: L('supermatter arkı', 'a supermatter arc'),
    };
    const ways = unlocks.map((option) =>
      list(Object.keys(option).map((key) => names[key])),
    );
    return `${L(`Bu ayarlarla ${html(list(missing.map(gasName)))} üretilemez.`, `${html(list(missing.map(gasName)))} cannot be made with these settings.`)} ${
      ways.length
        ? L(
            `Gereken: ${ways.join(' ya da ')}. Donanım bölümünden açabilirsin.`,
            `It takes ${ways.join(' or ')}, which you can turn on under Equipment.`,
          )
        : L(
            'Eldeki gazlar hiçbir üretim yolunu başlatmaya yetmiyor, stoğa gaz ekle.',
            'The gases in stock are not enough to start any way of making it, add gas to the stock.',
          )
    }`;
  }
  if (failed === 'stock')
    return [
      L('Eldeki gaz yetmiyor.', 'There is not enough gas in stock.'),
      gas && DATA.gases[gas]
        ? L(
            `İlk biten ${html(gasName(gas))}.`,
            `${html(gasName(gas))} runs out first.`,
          )
        : '',
      share > 0.002
        ? L(
            `Bu stokla hedefin en fazla ${percent(share)} kadarı çıkar${target.type === 'crystal' ? '' : `, yani yaklaşık ${number(share * target.moles)} mol`}.`,
            `This stock makes ${percent(share)} of the target at most${target.type === 'crystal' ? '' : `, about ${number(share * target.moles)} mol`}.`,
          )
        : L(
            'Stok, en küçük partiyi bile doldurmuyor.',
            'The stock does not even fill the smallest batch.',
          ),
    ].join(' ');
  return L(
    'Bu hedef için sıfırdan başlatılabilen bir sıra bulunamadı. Stoğa başlangıç için biraz ara gaz ekle.',
    'No order was found that can start from nothing. Add a bit of the gases in between to the stock to start with.',
  );
}

function mixSection(target) {
  const total = Object.values(target.parts).reduce((a, b) => a + b, 0);
  const check = checkMix(target.parts, target.temperature, target.kpa);
  const parts = Object.entries(target.parts).filter(([, part]) => part > 0);
  let text;
  if (check.stable)
    text = `<p>${L(`${kelvin(target.temperature)} ve ${number(target.kpa)} kPa altında karışım değişmeden kalır.`, `The mix stays as it is at ${kelvin(target.temperature)} and ${number(target.kpa)} kPa.`)}</p>`;
  else {
    const safe = safeTemperature(target.parts, target.temperature, target.kpa);
    const names = html(
      list(check.reactions.map((id) => DATA.reactions[id].name)),
    );
    text = warning(
      L(
        'Karışım bu sıcaklıkta durmaz.',
        'The mix does not last at this temperature.',
      ),
      `${L(`${names} başlar ve 5 dakikada gazın ${percent(check.changed)} kadarı değişir.`, `${names} starts, and ${percent(check.changed)} of the gas changes within 5 minutes.`)} ${
        safe === null
          ? L(
              'Denenen hiçbir sıcaklıkta kararlı değil. Gazları ayrı sakla, kullanırken karıştır.',
              'It is not stable at any temperature that was tried. Keep the gases apart and mix them when you use them.',
            )
          : L(
              `${kelvin(safe)} sıcaklıkta kararlıdır.`,
              `It is stable at ${kelvin(safe)}.`,
            )
      }`,
    );
  }
  return `<h3>${L('Son karışım', 'The finished mix')}</h3>${text}${gasTable(
    [L('Gaz', 'Gas'), L('Oran', 'Share'), 'Mol'],
    parts.map(([gas, part]) => [
      gas,
      percent(part / total),
      number((part / total) * target.moles),
    ]),
  )}`;
}

function rawSection(made, stock) {
  const raws = Object.keys(made.raw).filter((gas) => made.raw[gas] > 0.005);
  const others = Object.keys(made.left).filter(
    (gas) => !raws.includes(gas) && made.left[gas] > 0.5,
  );
  return `<h3>${L('Stoktan alınacaklar', 'What to take from stock')}</h3>${gasTable(
    [
      L('Gaz', 'Gas'),
      L('Al', 'Take'),
      L('Sonunda geri kalan', 'Left at the end'),
      L('Harcanan', 'Used up'),
      L('Stoktaki payı', 'Share of the stock'),
    ],
    raws.map((gas) => {
      const back = Math.min(made.left[gas] ?? 0, made.raw[gas]);
      return [
        gas,
        number(made.raw[gas]),
        number(back),
        number(made.raw[gas] - back),
        percent(made.raw[gas] / stock[gas]),
      ];
    }),
  )}${
    others.length
      ? `<p>${L('Ayrıca elinde kalır', 'You also end up with')}: ${others.map((gas) => `${number(made.left[gas])} mol ${html(nameOf(gas))}`).join(', ')}.</p>`
      : ''
  }`;
}

function starterSection(made, env) {
  if (!made.starters.length) return '';
  const items = made.starters.map(({ gas, moles, steps }) => {
    const lines = steps.map((step) => {
      const { column } = step;
      const fill = Object.entries(column.start)
        .map(([g, n]) => `${number(n * step.scale)} mol ${html(gasName(g))}`)
        .join(' + ');
      const place = column.flow
        ? `${tilesOf(step.tiles)}, ${L(`${duration(step.seconds)} sürekli`, `running for ${duration(step.seconds)}`)}`
        : `${tilesOf(step.tiles)}${step.batches > 1 ? `, ${step.batches} ${L('parti', 'batches')}` : ''}, ${column.ticks === 1 ? L('anında biter', 'done at once') : duration(column.ticks / 2)}`;
      const beyond =
        column.flow || METHODS[column.id]?.free
          ? null
          : beyondThermomachine(column.temperature, env);
      return `<li>${html(titleOf(column))}: ${L(`karo başına ${fill}`, `${fill} per tile`)}. ${column.flow ? '' : `${kelvin(column.temperature)}${beyond ? ` (${L('termomakine sınırı dışında', 'out of reach for a thermomachine')})` : ''}, `}${place}.</li>`;
    });
    return `<p>${L('Önce', 'First')} ${number(moles)} mol ${html(gasName(gas))}:</p><ol>${lines.join('')}</ol>`;
  });
  return `<h3>${L('Döngüyü başlatmak için', 'To start the loop')}</h3>
    <p class="lead">${L('Bazı aşamalar, kendi zincirlerinden çıkan bir gaza baştan ihtiyaç duyar. İlk miktarı böyle üret.', 'Some stages need a gas from the start that only comes out of their own chain. Make the first of it like this.')}</p>${items.join('')}`;
}

/** What sets another plan apart from the first one. */
function difference(item, main) {
  const name = (family) => {
    const [, fuel, level] = family.split(':');
    if (level) {
      const kind = DATA.fuels[fuel].name.replace(' fuel', '');
      return L(
        `HFR ${level}. seviye (${kind})`,
        `HFR level ${level} (${kind})`,
      );
    }
    // The planner knows methods by their English title.
    const method = Object.values(METHODS).find((m) => m.title[1] === family);
    return method ? L(...method.title) : family;
  };
  const without = [...main.families].filter(
    (family) => !item.families.has(family),
  );
  const added = [...item.families].filter(
    (family) => !main.families.has(family),
  );
  if (item.avoided && without.includes(item.avoided))
    without.unshift(item.avoided);
  if (without.length)
    return L(`${name(without[0])} olmadan`, `Without ${name(without[0])}`);
  return added.length
    ? L(`${name(added[0])} ile`, `With ${name(added[0])}`)
    : L('Başka koşullarla', 'With other conditions');
}

function render() {
  const { request, result, choice } = shown;
  const { target, env, stock } = request;
  const box = $('#result');
  if (result.failed) {
    box.innerHTML = `<h2>${pictures(target)}${headline(target)}</h2><p class="lead">${failure(result, target)}</p>${target.type === 'mix' ? mixSection(target) : ''}`;
    return;
  }
  const plans = [result.main, ...result.alternatives];
  const made = plans[choice];
  const charts = made.steps.map((step) => chartOf(step, env));
  const used = Object.values(made.raw).reduce((a, b) => a + b, 0);
  const lead = made.steps.length
    ? L(
        `${made.steps.length} aşama, yaklaşık ${duration(made.seconds)}. Stoktan toplam ${number(used)} mol gaz alınır.`,
        `${count(made.steps.length, 'stage', 'stages')}, about ${duration(made.seconds)}. It takes ${number(used)} mol of gas from the stock in all.`,
      )
    : L(
        'Hepsi stokta var, üretmeye gerek yok.',
        'All of it is in stock, there is nothing to make.',
      );
  const button = (
    item,
    i,
  ) => `<button type="button" data-plan="${i}" aria-pressed="${i === choice}">
      ${i === 0 ? L('Önerilen plan', 'Suggested plan') : html(difference(item, plans[0]))}
      <small>${duration(item.seconds)}, ${L(`stokun ${percent(item.rawShare)} kadarı`, `${percent(item.rawShare)} of the stock`)}</small>
    </button>`;
  box.innerHTML = `
    <h2>${pictures(target)}${headline(target)}</h2>
    <p class="lead">${lead}</p>
    ${plans.length > 1 ? `<div class="plans">${plans.map(button).join('')}</div>` : ''}
    ${made.steps.length ? drawPipes(made, env) : ''}
    ${stationSection(made, env)}
    ${target.type === 'mix' ? mixSection(target) : ''}
    ${rawSection(made, stock)}
    ${starterSection(made, env)}
    ${
      made.steps.length
        ? `<h3>${L('Aşamalar', 'Stages')}</h3><ol class="steps">${made.steps
            .map(
              (step, i) => `<li class="step" id="step-${i + 1}">
          <div class="number">${i + 1}${sprite(machineOf(step.column, env), 2)}</div>
          <div class="body"><header><h4>${html(titleOf(step.column))}</h4><p class="gives">${givesText(step)}</p></header>
          ${stageBody(step, env, charts[i], i)}</div></li>`,
            )
            .join('')}</ol>
      <h3>${L('Bu sayılar neyi varsayar?', 'What do these numbers count on?')}</h3>
      <p class="lead">${L(`Süreler tepkime ve ısıtma süresidir. Aşamalar arka arkaya çalışır, her parti için doldurma ve boşaltmaya ${TURNAROUND_SECONDS} sn eklenir. Boru döşeme ve pompa akışı dahil değildir. Karolardaki gazın eşit karıştığı, her partiden artan gazın filtrelenip geri kullanıldığı kabul edilir. Hammadde, mol değil stoktaki pay olarak karşılaştırılır: az bulunan gaz daha pahalı sayılır.`, `The times are for reactions and heating. Stages run one after another, and every batch adds ${TURNAROUND_SECONDS} s for filling and emptying. Laying pipes and pump speed are not included. Gas is taken to be spread evenly over the tiles, and what is left of a batch to be filtered out and used again. Raw gas is compared by its share of the stock and not by moles, so rare gas counts as more expensive.`)}</p>`
        : ''
    }`;
  const map = $('.station', box);
  if (map) watchMap(map);
  const pipes = $('.pipes', box);
  if (pipes) watchPipes(pipes);
  for (const figure of box.querySelectorAll('[data-chart]'))
    watchChart(figure, charts[figure.dataset.chart]);
}

// --- Start ----------------------------------------------------------------------------------------

form.elements.gas.innerHTML = gasOptions();
form.elements.recipe.innerHTML = Object.entries(DATA.recipes)
  .map(([id, { name }]) => `<option value="${id}">${html(name)}</option>`)
  .join('');

// Pages from the disk may not have a storage. Choices are only for one visit then.
function remember(name, value) {
  try {
    localStorage.setItem(`gas-designer.${name}`, value);
  } catch {}
}
function recall(name) {
  try {
    return localStorage.getItem(`gas-designer.${name}`);
  } catch {
    return null;
  }
}

/** Shows everything in a language. */
function speak(to) {
  lang = to;
  document.documentElement.lang = to;
  for (const node of document.querySelectorAll('[data-tr]')) {
    node.dataset.en ??= node.textContent;
    node.textContent = L(node.dataset.tr, node.dataset.en);
  }
  for (const button of document.querySelectorAll('[data-lang]'))
    button.setAttribute('aria-pressed', String(button.dataset.lang === to));
  $('#status').textContent = L(...doing);
}

/** What the visitor chose before, or else the first language of the browser. */
function firstLanguage() {
  const chosen = recall('lang');
  if (chosen === 'tr' || chosen === 'en') return chosen;
  return navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

$('#lang').addEventListener('click', ({ target }) => {
  const to = target.dataset.lang;
  if (!to || to === lang) return;
  speak(to);
  remember('lang', to);
  fillRows();
  if (shown) render();
});
form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', changed);
form.addEventListener('click', ({ target }) => {
  if (target.id === 'add-part') addRow(state.parts, 10);
  else if (target.id === 'add-stock') addRow(state.stock, 1000);
  else if (target.id === 'reset-stock') {
    state.stock = tankStock();
    fillRows();
    changed();
  } else if (target.dataset.remove !== undefined) {
    target.closest('.row').remove();
    changed();
  }
});
$('#result').addEventListener('click', (event) => {
  const choice = event.target.closest('[data-plan]');
  const step = event.target.closest('[data-step]');
  const place = event.target.closest('[data-station]');
  if (place) {
    station = place.dataset.station;
    remember('station', station);
    render();
    $(`[data-station="${station}"]`).focus();
  } else if (event.target.closest('#zoom')) {
    close = !close;
    render();
    $('#zoom').focus();
  } else if (choice) {
    shown.choice = Number(choice.dataset.plan);
    render();
    $(`[data-plan="${shown.choice}"]`).focus();
  } else if (step) {
    // The hash has the settings, so jump without it.
    event.preventDefault();
    $(`#step-${step.dataset.step}`).scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
  }
});
addEventListener('hashchange', () => {
  readHash();
  fillForm();
  calculate();
});
speak(firstLanguage());
if (Object.hasOwn(STATIONS, recall('station'))) station = recall('station');
readHash();
fillForm();
calculate();
