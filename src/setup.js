import { DATA } from './data.js';
import {
  breathing,
  buildSteps,
  gasAt,
  isIdle,
  itemInfo,
  jobOf,
  labelOf,
  nameOf,
  rigName,
  runSteps,
  SETUP_TEXT,
  shopping,
  siteOf,
  stageTitle,
  timeText,
  VERDICTS,
} from './guide.js';
import { KIT } from './kit.js';
import { armsOf, back, joined, portsOf, STEP } from './layouts.js';
import { CANISTER_MOLES, design, SETUPS, TARGETS } from './setups.js';

const $ = (selector) => document.querySelector(selector);
const html = (text) =>
  String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/* ---------- state ---------- */

const PRESETS = [
  { nitrium: 225, pluoxium: 225, hypernoblium: 50 },
  { nitrium: 300, hypernoblium: 30 },
  { pluoxium: 500, hypernoblium: 50 },
  { nitrium: 300 },
  { pluoxium: 500 },
  { hypernoblium: 100 },
];
const MOST = 5000;
const state = {
  lang: 'en',
  wanted: { ...PRESETS[0] },
  setup: 'ghetto',
  tier: 1,
  turn: 0,
  stage: 0,
  item: null,
};
/** The text of the chosen language, from a pair [tr, en]. */
const T = ([tr, en]) => (state.lang === 'tr' ? tr : en);
const L = (tr, en) => T([tr, en]);
const format = (value, digits = 0) =>
  value.toLocaleString(L('tr-TR', 'en-US'), { maximumFractionDigits: digits });
const mol = (value) => `${format(value, value < 10 ? 1 : 0)} mol`;

function load() {
  const got = new URLSearchParams(location.hash.slice(1));
  const wanted = {};
  for (const part of (got.get('gas') ?? '').split(',')) {
    const [gas, amount] = part.split(':');
    if (TARGETS.includes(gas) && Number(amount) > 0)
      wanted[gas] = Math.min(MOST, Number(amount));
  }
  if (Object.keys(wanted).length) state.wanted = wanted;
  if (SETUPS.includes(got.get('setup'))) state.setup = got.get('setup');
  if ('1234'.includes(got.get('tier') ?? '-')) state.tier = Number(got.get('tier'));
  let lang = got.get('lang');
  if (!['tr', 'en'].includes(lang))
    lang = navigator.language?.startsWith('tr') ? 'tr' : 'en';
  state.lang = lang;
}
function save() {
  const gas = Object.entries(state.wanted).map((pair) => pair.join(':'));
  const { setup, tier, lang } = state;
  history.replaceState(
    null,
    '',
    `#gas=${gas}&setup=${setup}&tier=${tier}&lang=${lang}`,
  );
}

let plans = {};
/** The map of every setup. */
let sites = {};
function solve() {
  plans = Object.fromEntries(
    SETUPS.map((setup) => [setup, design(setup, state.wanted, state.tier)]),
  );
  sites = Object.fromEntries(
    SETUPS.filter((setup) => !plans[setup].failed).map((setup) => [setup, siteOf(plans[setup])]),
  );
  const stages = plans[state.setup].stages ?? [];
  state.stage = Math.min(state.stage, Math.max(0, stages.length - 1));
}

/* ---------- map ---------- */

const TILE = 32;
const NETS = {
  main: { color: '#a35cff', name: ['Ana hat (mor)', 'Main line (purple)'] },
  mix: { color: '#ffffff', name: ['Mixer hattı (gri)', 'Mixer line (grey)'] },
  product: { color: '#ffc600', name: ['Ürün hattı (sarı)', 'Product line (yellow)'] },
  waste: { color: '#ff6b5c', name: ['Artık hattı (kırmızı)', 'Leftover line (red)'] },
};
const BITS = [1, 4, 2, 8];

/** A layout after `turns` quarter turns to the right. */
function turned(layout, turns) {
  if (!turns) return layout;
  const { w, h, items, stations } = turned(layout, turns - 1);
  return {
    w: h,
    h: w,
    items: items.map((item) => ({
      ...item,
      x: h - 1 - item.y,
      y: item.x,
      ...(item.dir === undefined ? {} : { dir: (item.dir + 1) % 4 }),
    })),
    stations: stations.map((box) => ({
      ...box,
      x: h - box.y - box.h,
      y: box.x,
      w: box.h,
      h: box.w,
    })),
  };
}

/** Things that share a tile with the injector are drawn small in its corners. */
const CORNER = { igniter: 'translate(0 0) scale(.42)', sensor: 'translate(19 0) scale(.42)' };

/** What lies below what. */
const LEVEL = { floor: 0, pipe: 1, wall: 2, meter: 4, igniter: 4, sensor: 4, alarm: 4, switch: 4, holofan: 5 };
const levelOf = ({ kind }) => LEVEL[kind] ?? 3;

const image = (id, more = '') =>
  `<image href="${KIT[id]}" width="${TILE}" height="${TILE}" ${more}/>`;

/** The half of a pipe from the middle of a tile to one of its sides. */
function stub(dir, net) {
  const [x, y, w, h] = [
    [0, 0, 32, 16],
    [16, 0, 16, 32],
    [0, 16, 32, 16],
    [0, 0, 16, 32],
  ][dir];
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${image(dir % 2 ? 'pipe12' : 'pipe3', `filter="url(#${net})"`)}</svg>`;
}

/** The colour of the pipe that a port leads to. */
function netAt(layout, item, dir) {
  const next = joined(layout, item, dir)[0];
  return next?.kind === 'pipe' ? next.net : (next && 'mix') || null;
}

function heatNow(stage) {
  const heats = (stage.heat ?? []).filter((heat) => heat);
  return heats[0] ?? 293;
}

function pictures(layout, item, stage) {
  const { kind, dir, dock, holds } = item;
  if (kind === 'pipe') {
    const links = armsOf(layout, item).reduce((sum, way) => sum + BITS[way], 0);
    return image(`pipe${links}`, `filter="url(#${item.net})"`);
  }
  if (kind === 'floor') return image('engine');
  if (kind === 'wall') {
    const near = STEP.reduce((sum, [dx, dy], way) => {
      const wall = layout.items.some(
        (other) =>
          other.kind === 'wall' && other.x === item.x + dx && other.y === item.y + dy,
      );
      return sum + (wall ? BITS[way] : 0);
    }, 0);
    return image(`wall${near}`);
  }
  if (['igniter', 'switch', 'alarm', 'sensor', 'meter', 'holofan'].includes(kind))
    return image(kind);
  const stubs = portsOf(item)
    .map((way) => {
      const net = netAt(layout, item, way);
      return net ? stub(way, net) : '';
    })
    .join('');
  if (kind === 'thermo')
    return `${stubs}${image(`${item.job || heatNow(stage) <= 293 ? 'freezer' : 'heater'}${dir}`)}`;
  if (kind === 'connector') {
    let top = '';
    if (dock) {
      const gas = gasAt(item, stage);
      if (gas) top = image(`gas:${KIT[`gas:${gas}`] ? gas : 'empty'}`);
    } else if (holds === 'scrubber') top = image('pipe_scrubber');
    else if (holds === 'reactor' && !isIdle(item, stage)) top = image('gas:empty');
    return `${stubs}${image(`connector${dir}`)}${top}`;
  }
  return `${stubs}${image(`${kind}${dir}`)}`;
}

/** Labels go to the side of a tile where no pipe is in the way, the next one below keeps its distance. */
const LABEL_Y = { connector: 30, thermo: 8, mixer: 6, filter: 6 };

const BARE = new Set(Object.keys(LABEL_Y).concat('pump', 'volume', 'valve'));

/** The map stays the same in every stage, only the station of the stage is lit. */
function drawMap(active) {
  const plan = plans[state.setup];
  const layout = turned(sites[state.setup], state.turn);
  const { w, h } = layout;
  const drawStation = (box, station) => {
    const stage = jobOf(box, active);
    const lit = box.stages.includes(active);
    const mine = layout.items.map((item, i) => [item, i]).filter(([item]) => item.station === station);
    const items = mine.toSorted((a, b) => levelOf(a[0]) - levelOf(b[0]));
    const grid = Array.from({ length: box.w * box.h }, (_, i) => {
      const [x, y] = [box.x + (i % box.w), box.y + Math.floor(i / box.w)];
      const here = mine.map(([item]) => item).filter((item) => item.x === x && item.y === y);
      // Pipes only show where the floor tile was pried up.
      const open = here.some(({ kind }) => kind === 'pipe' || BARE.has(kind));
      const crate = here.some(({ dock, holds }) => dock || holds === 'reactor');
      return `<g transform="translate(${x * TILE} ${y * TILE})">${image(open ? 'plating' : 'floor')}${crate ? image('box') : ''}</g>`;
    }).join('');
    const drawn = items
      .map(([item, i]) => {
        const [name] = [T(itemInfo(item, stage).name)];
        const label = labelOf(item, stage);
        const spoken = label ? `${name}: ${T(label)}` : name;
        // The projector has a mode for holofans that are nearly clear.
        const below = item.kind === 'holofan' ? ' opacity=".3"' : '';
        const corner = CORNER[item.kind] ?? '';
        return `<g class="item${isIdle(item, stage) ? ' idle' : ''}${state.item === i ? ' on' : ''}" data-item="${i}" transform="translate(${item.x * TILE} ${item.y * TILE}) ${corner}" ${['wall', 'floor', 'holofan', 'pipe'].includes(item.kind) ? '' : `tabindex="0" role="button" aria-label="${html(spoken)}"`}><g${below}>${pictures(layout, item, stage)}</g><rect class="hit" x="1" y="1" width="30" height="30" rx="2"/></g>`;
      })
      .join('');
    const labels = items
      .map(([item]) => {
        const label = labelOf(item, stage);
        if (!label) return '';
        const low = LABEL_Y[item.kind] ?? 28;
        return `<text x="${item.x * TILE + 16}" y="${item.y * TILE + low}">${html(T(label))}</text>`;
      })
      .join('');
    const numbers = box.stages.map((one) => plan.stages.indexOf(one) + 1);
    const title =
      numbers.length > 1
        ? `${numbers[0]}–${numbers.at(-1)}. ${T(rigName(box.id, box.stages))}${lit ? `: ${T(stageTitle(stage))}` : ''}`
        : `${numbers[0]}. ${T(stageTitle(stage))}`;
    return `<g class="station${lit ? ' lit' : ''}"><rect class="frame" x="${box.x * TILE - 1}" y="${box.y * TILE - 1}" width="${box.w * TILE + 2}" height="${box.h * TILE + 2}"/>${grid}${drawn}${labels}<text class="title" x="${box.x * TILE}" y="${box.y * TILE - 6}">${html(title)}</text></g>`;
  };
  // The frame of the lit station lies above the others.
  const stations = layout.stations.map(drawStation).join('');
  const filters = Object.entries(NETS)
    .map(([id, { color }]) => {
      const [r, g, b] = [1, 3, 5].map((at) =>
        (Number.parseInt(color.slice(at, at + 2), 16) / 255).toFixed(3),
      );
      return `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/></filter>`;
    })
    .join('');
  const map = $('#map');
  map.setAttribute('viewBox', `-2 -34 ${w * TILE + 4} ${h * TILE + 36}`);
  // Never so small that nobody can read it: a wide map scrolls on a phone.
  map.style.minWidth = `${Math.min(w, 16) * 38}px`;
  const north = [L('kuzey', 'north'), L('batı', 'west'), L('güney', 'south'), L('doğu', 'east')][state.turn];
  map.innerHTML = `<defs>${filters}</defs><text x="${(w * TILE) / 2}" y="-26">↑ ${north}</text>${stations}`;
  const used = [...new Set(layout.items.filter(({ net }) => net).map(({ net }) => net))];
  $('#legend').innerHTML = used
    .map((net) => `<span><i style="background:${NETS[net].color}"></i>${T(NETS[net].name)}</span>`)
    .join('');
}

const ICON_OF = {
  pipe: 'pipe12',
  floor: 'engine',
  wall: 'wall0',
  thermo: 'heater1',
  mixer: 'mixer1',
  filter: 'filter1',
  pump: 'pump1',
  volume: 'volume1',
  valve: 'valve1',
  injector: 'injector2',
  scrubber: 'scrubber0',
  connector: 'connector2',
};
function iconOf(item, stage) {
  if (item.dock) {
    const gas = gasAt(item, stage);
    return gas ? (KIT[`gas:${gas}`] ? `gas:${gas}` : 'gas:empty') : 'connector2';
  }
  if (item.holds === 'reactor') return 'gas:empty';
  if (item.holds) return 'pipe_scrubber';
  return ICON_OF[item.kind] ?? item.kind;
}
const picture = (id) => `<img class="tile" src="${KIT[id]}" alt="">`;

function drawInfo(stage) {
  const item = sites[state.setup].items[state.item];
  if (!item) {
    $('#info').innerHTML = `<h3>${L('Bir parçaya tıkla', 'Click a part')}</h3><p>${T(SETUP_TEXT[state.setup].about)}</p>`;
    return;
  }
  const { name, lines } = itemInfo(item, stage);
  $('#info').innerHTML = `<header>${picture(iconOf(item, stage))}<h3>${html(T(name))}</h3></header><ul>${lines.map((line) => `<li>${html(T(line))}</li>`).join('')}</ul>`;
}

/* ---------- the rest of the page ---------- */

const press = (on) => `aria-pressed="${Boolean(on)}"`;

function drawTop() {
  $('#wanted').innerHTML =
    Object.entries(state.wanted)
      .map(
        ([gas, amount]) =>
          `<span class="dose"><img src="${KIT[`gas:${gas}`]}" alt="">${html(nameOf(gas))}<input type="number" min="1" max="${MOST}" value="${amount}" data-amount="${gas}" aria-label="${html(nameOf(gas))}, mol"> mol<button data-remove="${gas}" aria-label="${html(L(`${nameOf(gas)} gazını kaldır`, `Remove ${nameOf(gas)}`))}">×</button></span>`,
      )
      .join('') +
    `<select id="add" aria-label="${L('Gaz ekle', 'Add a gas')}"><option value="">${L('Gaz ekle…', 'Add a gas…')}</option>${TARGETS.filter((gas) => !state.wanted[gas])
      .map((gas) => `<option value="${gas}">${html(nameOf(gas))}</option>`)
      .join('')}</select>`;
  $('#sets').innerHTML = PRESETS.map(
    (preset, i) =>
      `<button data-preset="${i}">${Object.keys(preset).map(nameOf).map(html).join(' + ')}</button>`,
  ).join('');
}

function drawModes() {
  $('#modes').innerHTML = SETUPS.map((setup) => {
    const plan = plans[setup];
    const { name, size } = SETUP_TEXT[setup];
    return `<button data-setup="${setup}" ${press(setup === state.setup)}><b>${T(name)}</b>${T(size)}, ${plan.failed ? L('bu miktar olmaz', 'not this amount') : T(timeText(plan.time))}</button>`;
  }).join('');
}

function drawStages(plan) {
  $('#stages').innerHTML = plan.stages
    .map((stage, i) => {
      const gas = KIT[`gas:${stage.gas}`] ? stage.gas : 'empty';
      return `<button data-stage="${i}" ${press(i === state.stage)}><img src="${KIT[`gas:${gas}`]}" alt="" width="32" height="32"><span>${i + 1}. ${html(T(stageTitle(stage)))}<small>${mol(stage.made)}, ${T(timeText(stage.time))}</small></span></button>`;
    })
    .join('');
}

function drawStats(plan) {
  const amount = Object.values(state.wanted).reduce((a, b) => a + b, 0);
  const names = Object.entries(state.wanted).map(
    ([gas, moles]) => `${html(nameOf(gas))} ${format((100 * moles) / amount)}%`,
  );
  const minutes = Math.max(1, Math.round(plan.time / 60));
  const hot = Math.max(...plan.stages.map((stage) => stage.maxTemperature ?? 0));
  const facts = [
    [L('Hedef', 'Target'), mol(amount)],
    [L('Aşama', 'Stages'), format(plan.stages.length)],
    [L('En yüksek sıcaklık', 'Highest temperature'), `${format(hot)} K`],
    [
      L('Thermomachine parçası', 'Thermomachine parts'),
      `T${plan.tier}`,
    ],
  ];
  const notes = [];
  if (plan.tier > state.tier)
    notes.push([
      `Hyper-Noblium 15 K'in altında oluşur: en azından onun thermomachine'ine T${plan.tier} parça tak (super matter bin ve ultra-high-power micro-laser).`,
      `Hyper-Noblium only forms below 15 K: at least its thermomachine needs T${plan.tier} parts (super matter bin and ultra-high-power micro-laser).`,
    ]);
  const breath = breathing(state.wanted);
  const good = breath && ['fast', 'air'].includes(breath.verdict);
  if (breath) {
    const kpa = format(breath.release);
    const nitrium = format(breath.nitrium, 1);
    notes.push(
      state.wanted.nitrium
        ? [
            `Tankın çıkış basıncını ${kpa} kPa yap: Nitrium ${nitrium} kPa olur. ${VERDICTS[breath.verdict][0]}`,
            `Set the release pressure of your tank to ${kpa} kPa: that is ${nitrium} kPa of Nitrium. ${VERDICTS[breath.verdict][1]}`,
          ]
        : [
            `Tankın çıkış basıncını ${kpa} kPa yap. ${VERDICTS[breath.verdict][0]}`,
            `Set the release pressure of your tank to ${kpa} kPa. ${VERDICTS[breath.verdict][1]}`,
          ],
    );
  } else if (state.wanted.nitrium)
    notes.push([
      'Bu karışımda nefes alınacak gaz yok. Tanktan solumak için Pluoxium da ekle.',
      'There is nothing to breathe in this mix. Add Pluoxium if you want to use it in a tank.',
    ]);
  $('#stats').innerHTML = `<div class="big">${format(minutes)} <small>${L('dakika', minutes > 1 ? 'minutes' : 'minute')}</small></div><p>${names.join(', ')}</p><dl class="facts">${facts.map(([name, text]) => `<div><dt>${name}</dt><dd>${text}</dd></div>`).join('')}</dl>${notes.map((note, i) => `<p class="warn${good && i === notes.length - 1 ? ' good' : ''}">${html(T(note))}</p>`).join('')}`;
}

const list = (steps) =>
  steps
    .map((step) => `<li><label><input type="checkbox"><span>${html(T(step))}</span></label></li>`)
    .join('');

function drawCards(plan) {
  $('#cards').innerHTML = plan.stages
    .map((stage, i) => {
      const rows = [];
      const row = (name, text) => rows.push(`<tr><td>${name}</td><td>${text}</td></tr>`);
      const at = stage.start
        ? L(`${T(timeText(stage.start))} sonra başlar`, `Starts after ${T(timeText(stage.start))}`)
        : L('Hemen başlar', 'Starts right away');
      if (stage.gas === 'mix') {
        stage.mixers.forEach((mixer, j) => {
          row(
            `Mixer ${j + 1}: ${j ? L('karışım', 'mix') : html(nameOf(stage.gases[0]))} / ${html(nameOf(stage.gases[j + 1]))}`,
            `${mixer[0]}% / ${mixer[1]}%`,
          );
        });
        row(L('Basınç', 'Pressure'), `${format(stage.kpa)} kPa`);
      } else {
        for (const { dock, gases, percent, kpa } of stage.fill) {
          gases.forEach((gas, j) => {
            if (percent[j]) row(html(nameOf(gas)), gases.length > 1 ? `Mixer ${percent[j]}%` : L('Pompa', 'Pump'));
          });
          row(stage.flow ? L('Oxygen dolumu', 'Filled with Oxygen to') : dock === 'AB' ? L('Mixer basıncı', 'Mixer pressure') : L('Pompa hedefi', 'Pump target'), `${format(kpa)} kPa`);
        }
        const heats = [...new Set(stage.heat.filter((heat) => heat !== null))];
        if (heats.length) row('Thermomachine', `${heats.map((heat) => format(heat)).join(' → ')} K`);
        if (stage.flow) {
          row(L('Yakarken Oxygen / Plasma', 'Oxygen / Plasma while burning'), `${stage.flow.percent[0]}% / ${stage.flow.percent[1]}%`);
          row(L('Yakarken akış', 'Flow while burning'), `${format(stage.flow.mixer)} kPa, ${stage.flow.rate} L/s`);
        }
        row(L('En yüksek', 'Highest'), `${format(stage.maxTemperature)} K`);
        if (stage.batches > 1) row(L('Tekrar', 'Rounds'), `${stage.batches}×`);
      }
      row(L('Çıkan', 'Made'), mol(stage.made));
      row(L('Süre', 'Time'), T(timeText(stage.time)));
      return `<article><h3>${i + 1}. ${html(T(stageTitle(stage)))}</h3><p>${html(T(rigName(stage.rig, [stage])))}. ${at}.</p><table>${rows.join('')}</table></article>`;
    })
    .join('');
}

function drawShop(plan) {
  const { list: things, fittings, tools, iron, plasteel } = shopping(plan);
  const entry = (art, name, how = '') =>
    `<li>${picture(art)}<span>${name}${how ? `<small>${how}</small>` : ''}</span></li>`;
  const names = {
    crowbar: 'Crowbar',
    wrench: 'Wrench',
    welder: 'Welding tool',
    screwdriver: 'Screwdriver',
    multitool: 'Multitool',
    analyzer: 'Gas analyzer',
  };
  const gases = Object.entries(plan.raw)
    .map(([gas, moles]) => {
      const cans = Math.ceil(moles / CANISTER_MOLES);
      return entry(
        `gas:${gas}`,
        `${html(nameOf(gas))}: ${mol(moles)}`,
        L(
          `${format(CANISTER_MOLES)} mol'lük ${cans} canister`,
          `${cans} ${cans > 1 ? 'canisters' : 'canister'} of ${format(CANISTER_MOLES)} mol`,
        ),
      );
    })
    .join('');
  $('#shop').innerHTML =
    `<h3>${L('Ham gaz', 'Raw gas')}</h3><ul class="shop">${gases}</ul>` +
    `<h3>${L('Makineler ve yapılar', 'Machines and structures')}</h3><ul class="shop">${things.map(({ art, name, count, how }) => entry(art, `${count}× ${html(T(name))}`, html(T(how)))).join('')}` +
    `${entry('iron', L(`Yaklaşık ${iron} iron`, `About ${iron} iron`), L('Yukarıdakilerin toplamı.', 'For everything above.'))}${plasteel ? entry('plasteel', `${plasteel} plasteel`, L('Yukarıdakilerin toplamı.', 'For everything above.')) : ''}</ul>` +
    `<h3>${L('RPD ile boru parçaları', 'Pipe fittings from the RPD')}</h3><ul class="shop few">${fittings.map(({ art, name, count }) => entry(art, `${count}× ${html(T(name))}`)).join('')}</ul>` +
    `<h3>${L('Aletler', 'Tools')}</h3><ul class="shop few">${tools.map((tool) => entry(tool, names[tool])).join('')}</ul>`;
}

function drawText() {
  document.documentElement.lang = state.lang;
  for (const node of document.querySelectorAll('[data-tr]')) {
    node.dataset.en ??= node.textContent;
    node.textContent = L(node.dataset.tr, node.dataset.en);
  }
  for (const node of document.querySelectorAll('[data-tr-label]')) {
    node.dataset.enLabel ??= node.getAttribute('aria-label');
    node.setAttribute('aria-label', L(node.dataset.trLabel, node.dataset.enLabel));
  }
  for (const node of document.querySelectorAll('[data-lang]'))
    node.setAttribute('aria-pressed', String(node.dataset.lang === state.lang));
  for (const node of document.querySelectorAll('[data-tier]'))
    node.setAttribute('aria-pressed', String(Number(node.dataset.tier) === state.tier));
}

function drawStage() {
  const plan = plans[state.setup];
  const stage = plan.stages[state.stage];
  drawStages(plan);
  drawMap(stage);
  drawInfo(stage);
  $('#run-title').textContent = L(
    `${T(stageTitle(stage))} nasıl yapılır`,
    `How to make ${stage.gas === 'mix' ? 'the mix' : T(stageTitle(stage))}`,
  );
  $('#run').innerHTML = list(runSteps(stage));
  showStation();
}

/** On a phone the map is wider than the screen. */
function showStation() {
  const box = $('#yard');
  const lit = $('#map .lit .frame');
  if (!lit || box.scrollWidth <= box.clientWidth) return;
  const [a, b] = [lit.getBoundingClientRect(), box.getBoundingClientRect()];
  box.scrollLeft += a.left - b.left - Math.max(0, (b.width - a.width) / 2);
}

function draw() {
  save();
  drawText();
  drawTop();
  drawModes();
  const plan = plans[state.setup];
  const works = !plan.failed;
  for (const id of ['#stages', '#stage', '#rest']) $(id).hidden = !works;
  $('#failed')?.remove();
  if (!works) {
    $('#stages').insertAdjacentHTML(
      'beforebegin',
      `<section class="band stages" id="failed"><p class="warn">${html(L(`${nameOf(plan.failed)} bu miktarda bu kurulumla olmuyor. Miktarı azalt ya da daha büyük kurulumu seç.`, `This setup cannot make that much ${nameOf(plan.failed)}. Ask for less or take a bigger setup.`))}</p></section>`,
    );
    return;
  }
  drawStage();
  drawStats(plan);
  drawCards(plan);
  drawShop(plan);
  $('#build').innerHTML = list(buildSteps(plan));
}

/* ---------- events ---------- */

function change(update) {
  Object.assign(state, update, { item: null });
  solve();
  draw();
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  const { lang, tier, setup, stage, preset, remove } = button?.dataset ?? {};
  if (lang) {
    state.lang = lang;
    draw();
  } else if (tier) change({ tier: Number(tier) });
  else if (preset) change({ wanted: { ...PRESETS[preset] }, stage: 0 });
  else if (remove) {
    const { [remove]: _, ...wanted } = state.wanted;
    if (Object.keys(wanted).length) change({ wanted, stage: 0 });
  } else if (setup) {
    Object.assign(state, { setup, item: null, stage: 0 });
    draw();
    $(`[data-setup="${setup}"]`).focus();
  } else if (stage) {
    Object.assign(state, { stage: Number(stage), item: null });
    drawStage();
    $(`[data-stage="${stage}"]`).focus();
  } else if (button?.id === 'turn') {
    state.turn = (state.turn + 1) % 4;
    drawStage();
  } else if (button?.id === 'copy') copy(button);
  else choose(event.target.closest('[data-item]'));
});
document.addEventListener('keydown', (event) => {
  const item = event.target.closest?.('[data-item]');
  if (!item || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  choose(item);
  $(`[data-item="${item.dataset.item}"]`).focus();
});
document.addEventListener('change', ({ target }) => {
  if (target.id === 'add' && target.value)
    change({ wanted: { ...state.wanted, [target.value]: 100 }, stage: 0 });
  else if (target.dataset.amount) {
    const amount = Math.min(MOST, Math.max(1, Number(target.value) || 1));
    change({ wanted: { ...state.wanted, [target.dataset.amount]: amount } });
  }
});

function choose(node) {
  if (!node) return;
  state.item = Number(node.dataset.item);
  const { stages } = plans[state.setup];
  const { stations, items } = sites[state.setup];
  const station = stations[items[state.item].station];
  // A click on another station goes to its stage.
  const stage = jobOf(station, stages[state.stage]);
  state.stage = stages.indexOf(stage);
  drawStage();
}

async function copy(button) {
  const plan = plans[state.setup];
  const text = [
    `${T(SETUP_TEXT[state.setup].name)}: ${Object.entries(state.wanted)
      .map(([gas, moles]) => `${nameOf(gas)} ${moles} mol`)
      .join(' + ')} (${T(timeText(plan.time))})`,
    ...plan.stages.flatMap((stage, i) => [
      '',
      `${i + 1}. ${T(stageTitle(stage))}`,
      ...runSteps(stage).map((step) => `- ${T(step)}`),
    ]),
  ].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = L('Kopyalandı', 'Copied');
  } catch {
    button.textContent = L('Kopyalanamadı', 'Could not copy');
  }
  setTimeout(() => {
    button.textContent = L('Tarifi kopyala', 'Copy recipe');
  }, 1600);
}

load();
solve();
draw();
