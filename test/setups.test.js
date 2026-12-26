// Every setup can be built like it is drawn and makes what it says.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  breathing,
  buildSteps,
  itemInfo,
  labelOf,
  rigsOf,
  runSteps,
  SETUP_TEXT,
  shopping,
  siteOf,
  VERDICTS,
} from '../src/guide.js';
import { DATA } from '../src/data.js';
import { KIT } from '../src/kit.js';
import { armsOf, back, joined, layoutOf, portsOf, STEP } from '../src/layouts.js';
import { MELTS, MIXER_LIMIT, playRig, rigOf } from '../src/rigs.js';
import { design, SETUPS, TARGETS } from '../src/setups.js';

const TURKISH = /[çğışöüÇĞİŞÖÜ]/;
const LAYOUTS = {
  ghetto: layoutOf.ghetto(),
  chamber3: layoutOf.chamber(1, 4),
  chamber9: layoutOf.chamber(3, 2),
  burn9: layoutOf.burn9(),
  line2: layoutOf.line(2),
  line3: layoutOf.line(3),
  line4: layoutOf.line(4),
  mixing2: layoutOf.mixing(2),
  mixing7: layoutOf.mixing(7),
};
/** Mounted on a wall or lying on the floor, where a pipe device can be as well. */
const LOOSE = ['igniter', 'sensor', 'switch', 'alarm', 'holofan', 'floor', 'meter'];

for (const id in LAYOUTS)
  test(`${id} fits together`, () => {
    const layout = LAYOUTS[id];
    for (const item of layout.items) {
      const where = `${item.kind} at ${item.x},${item.y}`;
      assert.ok(item.x >= 0 && item.x < layout.w, where);
      assert.ok(item.y >= 0 && item.y < layout.h, where);
      if (LOOSE.includes(item.kind)) continue;
      const same = layout.items.filter(
        ({ kind, x, y }) =>
          x === item.x && y === item.y && !LOOSE.includes(kind),
      );
      assert.equal(same.length, 1, `${where} is alone on its tile`);
      if (item.kind === 'pipe')
        assert.ok(armsOf(layout, item).length > 1, `${where} goes on`);
      for (const dir of item.kind === 'pipe' ? [] : portsOf(item)) {
        const others = joined(layout, item, dir);
        assert.equal(others.length, 1, `${where}, port ${dir}`);
        for (const other of others)
          if (other.kind !== 'pipe')
            assert.ok(joined(layout, other, back(dir)).includes(item), where);
      }
    }
  });

test('chambers are closed', () => {
  for (const [id, size] of [['chamber3', 3], ['chamber9', 9], ['burn9', 9]]) {
    const { items } = LAYOUTS[id];
    const is = (kinds, x, y) =>
      items.some((o) => kinds.includes(o.kind) && o.x === x && o.y === y);
    for (const { kind, x, y } of items) {
      if (kind === 'floor')
        for (const [dx, dy] of STEP)
          assert.ok(is(['floor', 'holofan'], x + dx, y + dy), id);
      // Gas and heat stay away from everything that is not a pipe.
      if (kind === 'holofan')
        assert.ok(
          items.every(
            (o) =>
              o.x !== x || o.y !== y || ['pipe', 'holofan'].includes(o.kind),
          ),
          id,
        );
      if (kind === 'alarm' || kind === 'switch') assert.ok(is(['wall'], x, y), id);
    }
    assert.equal(rigOf(id).room.floor.length, size);
  }
});

test('a ring only takes in what it gets', () => {
  const fill = { n2: 1000 };
  const state = playRig('chamber3', fill, [
    { heat: 100, inject: true, siphon: true, ticks: 200 },
  ]);
  assert.ok(Math.abs(state.inside('n2') - 1000) < 1e-6);
  assert.ok(state.inRoom('n2') > 300 && state.inRoom('n2') < 900);
  assert.ok(Math.abs(state.temperature - 100) < 5);
});

function checkPair(pair, where) {
  assert.equal(pair.length, 2, where);
  for (const text of pair) {
    assert.ok(text.trim(), where);
    assert.doesNotMatch(text, /undefined|NaN|null|Infinity/, where);
  }
  assert.doesNotMatch(pair[1], TURKISH, where);
}

/** No connector gets a second gas without being cleaned, and in the pro setup none ever gets one. */
function checkRinses(plan, where) {
  const had = new Map();
  for (const stage of plan.stages) {
    if (stage.gas === 'mix') continue;
    const rig = plan.setup === 'pro' ? stage.gas : 'shared';
    const last = had.get(rig);
    const gases = stage.fill.flatMap((step) => step.gases);
    if (last) {
      assert.equal(stage.rinse.product, last.product, where);
      const steps = runSteps(stage).slice(0, 3).map(([, en]) => en).join(' ');
      gases.forEach((gas, i) => {
        if (!last[i] || last[i] === gas) return;
        const dock = 'ABCD'[i];
        assert.ok(stage.rinse.docks.some((o) => o.dock === dock && o.gas === last[i]), where);
        assert.ok(steps.includes(DATA.gases[last[i]].name), `${where}: ${stage.gas} ${last[i]}`);
      });
      assert.ok(
        steps.includes(plan.setup === 'ghetto' ? DATA.gases[last.product].name : 'product connector'),
        where,
      );
    } else assert.equal(stage.rinse, undefined, where);
    had.set(rig, { ...last, ...gases, product: stage.gas });
  }
  if (plan.stages.some(({ rinse }) => rinse))
    assert.ok(shopping(plan).list.some(({ art }) => art === 'pipe_scrubber'), where);
}

/** One map shows everything that has to be built, without touching each other. */
function checkSite(plan, where) {
  const site = siteOf(plan);
  assert.equal(
    site.items.length,
    rigsOf(plan).reduce((sum, { layout }) => sum + layout.items.length, 0),
  );
  for (const stage of plan.stages)
    assert.equal(site.stations.filter(({ stages }) => stages.includes(stage)).length, 1, where);
  site.stations.forEach((a, i) => {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= site.w && a.y + a.h <= site.h, where);
    for (const b of site.stations.slice(i + 1))
      assert.ok(
        a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y,
        `${where}: ${a.id} and ${b.id}`,
      );
  });
}

function checkDesign(setup, wanted, tier) {
  const plan = design(setup, wanted, tier);
  const where = `${setup} ${JSON.stringify(wanted)} T${tier}`;
  assert.ok(!plan.failed, `${where}: ${plan.failed}`);
  const made = {};
  const used = {};
  for (const stage of plan.stages) {
    // What a stage uses is there before it starts.
    for (const gas in stage.used) {
      used[gas] = (used[gas] ?? 0) + stage.used[gas];
      const from = plan.stages.find((other) => other.gas === gas);
      if (from)
        assert.ok(stage.start >= from.start + from.time - 1e-6, `${where}: ${gas}`);
    }
    made[stage.gas] = stage.made;
    if (stage.gas === 'mix') continue;
    assert.ok(stage.maxTemperature < MELTS, `${where}: ${stage.gas} melts`);
    assert.ok(stage.kpa <= MIXER_LIMIT, `${where}: ${stage.gas} pressure`);
    for (const { percent } of stage.fill)
      assert.equal(
        percent.reduce((a, b) => a + b),
        100,
      );
  }
  for (const gas in made)
    if (gas !== 'mix')
      assert.ok(
        made[gas] >= 0.99 * ((wanted[gas] ?? 0) + (used[gas] ?? 0)),
        `${where}: ${gas} ${made[gas]}`,
      );
  for (const gas in wanted) assert.ok(made[gas], `${where}: ${gas}`);
  for (const stage of plan.stages) {
    for (const step of runSteps(stage)) checkPair(step, `${where}: ${stage.gas}`);
    for (const rig of rigsOf(plan))
      if (rig.stages.includes(stage))
        for (const item of rig.layout.items) {
          const { name, lines } = itemInfo(item, stage);
          for (const pair of [name, ...lines])
            checkPair(pair, `${where}: ${stage.gas} ${item.kind}`);
          const label = labelOf(item, stage);
          if (label) checkPair(label, `${where}: ${stage.gas} ${item.kind}`);
        }
  }
  for (const step of buildSteps(plan)) checkPair(step, where);
  checkRinses(plan, where);
  checkSite(plan, where);
  const { list, fittings, tools } = shopping(plan);
  for (const { art, name, how, count } of [...list, ...fittings]) {
    assert.ok(KIT[art], art);
    assert.ok(count > 0, art);
    checkPair(name, art);
    if (how) checkPair(how, art);
  }
  for (const tool of tools) assert.ok(KIT[tool], tool);
}

for (const setup of SETUPS)
  test(`${setup} makes every target`, () => {
    for (const gas of TARGETS) {
      assert.ok(KIT[`gas:${gas}`], gas);
      for (const amount of [10, 300]) checkDesign(setup, { [gas]: amount }, 1);
      checkDesign(setup, { [gas]: 300 }, 4);
    }
    const mix = { nitrium: 225, pluoxium: 225, hypernoblium: 50 };
    for (const tier of [1, 2, 3, 4]) checkDesign(setup, mix, tier);
  });

test('old gas ruins a reaction', () => {
  // Why the connectors are cleaned: oxygen of the stage before in the reactor for Nitrium.
  const stage = design('ghetto', { nitrium: 225 }, 1).stages.find(({ gas }) => gas === 'nitrium');
  const hottest = (o2) =>
    playRig(
      'ghetto',
      { ...stage.used, o2: stage.used.o2 + o2 },
      [
        { heat: 'max', until: (s) => s.temperature > 700 },
        { ticks: 60 },
      ],
    ).maxTemperature;
  assert.ok(hottest(0) < MELTS);
  assert.ok(hottest(100) > MELTS);
});

test('the setups get faster', () => {
  const mix = { nitrium: 225, pluoxium: 225, hypernoblium: 50 };
  const [ghetto, expert, pro] = SETUPS.map((setup) => design(setup, mix, 1).time);
  assert.ok(ghetto > expert && expert > pro);
});

test('breathing', () => {
  const mix = breathing({ nitrium: 225, pluoxium: 225, hypernoblium: 50 });
  assert.equal(mix.release, 16);
  assert.ok(Math.abs(mix.nitrium - 7.2) < 1e-9);
  assert.equal(mix.verdict, 'fast');
  assert.equal(breathing({ nitrium: 80, pluoxium: 20 }).verdict, 'toxic');
  assert.equal(breathing({ pluoxium: 1 }).verdict, 'air');
  assert.equal(breathing({ nitrium: 1 }), null);
  for (const id in VERDICTS) checkPair(VERDICTS[id], id);
});

test('the setup page has its texts in both languages', () => {
  for (const setup of SETUPS)
    for (const pair of Object.values(SETUP_TEXT[setup])) checkPair(pair, setup);
  const page = readFileSync(new URL('../src/setup.html', import.meta.url), 'utf8');
  const body = page
    .slice(page.indexOf('<body>'), page.indexOf('<script'))
    .replace(/<button data-lang.*?<\/button>/g, '')
    .replace(/ data-tr(-label)?="[^"]*"/g, '');
  assert.doesNotMatch(body, TURKISH);
  const script = readFileSync(new URL('../src/setup.js', import.meta.url), 'utf8');
  for (const [, id] of script.matchAll(/(?:image|entry)\('([\w:]+)'/g))
    assert.ok(KIT[id], id);
});
