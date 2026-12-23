// Records what the real gas code of the game does with random mixes, for reactions.test.js.
// Needs BYOND on Windows: node test/byond/record.js path/to/game [seed]
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA } from '../../src/data.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = process.argv[2] && resolve(process.argv[2]);
if (!ROOT) throw new Error('Give the folder of the game code');
const BYOND = process.env.BYOND_BIN ?? 'C:/Program Files (x86)/BYOND/bin';
const FILES = [
  '__DEFINES/maths.dm',
  '__DEFINES/colors.dm',
  '__DEFINES/atmospherics/atmos_core.dm',
  '__DEFINES/atmospherics/atmos_gasses.dm',
  '__DEFINES/atmospherics/atmos_helpers.dm',
  '__DEFINES/atmospherics/atmos_mob_interaction.dm',
  '__DEFINES/reactions.dm',
  '__DEFINES/supermatter.dm',
  'modules/atmospherics/gasmixtures/gas_mixture.dm',
  'modules/atmospherics/gasmixtures/gas_types.dm',
  'modules/atmospherics/gasmixtures/reaction_factors.dm',
  'modules/atmospherics/gasmixtures/reactions.dm',
  'modules/atmospherics/machinery/components/electrolyzer/electrolyzer_reactions.dm',
];

// The same cases on every run.
let seed = +(process.argv[3] ?? 7);
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
}
const between = (low, high) => low * (high / low) ** random();
const pick = (list) => list[Math.floor(random() * list.length)];
const round = (x) => Number(x.toPrecision(6));

const cases = [];
const gases = Object.keys(DATA.gases);
for (const { needs, min, max } of Object.values(DATA.reactions)) {
  for (let i = 0; i < 25; i++) {
    const moles = Object.entries(needs).map(([gas, least]) => [
      gas,
      round(between(least * 1.1, Math.max(least * 3, 3000))),
    ]);
    // Others that may join in or get in the way.
    for (let extra = i % 3; extra > 0; extra--) {
      const gas = pick(gases);
      if (!(gas in needs)) moles.push([gas, round(between(0.02, 2000))]);
    }
    const low = min ?? 2.7;
    cases.push({
      moles: moles.filter(([g], n) => moles.findIndex(([o]) => o === g) === n),
      temperature: round(between(low, max ?? Math.max(low * 30, 5000))),
      volume: pick([200, 2000, 2500]),
      ticks: pick([1, 1, 5, 40]),
      turf: i % 2 === 0,
    });
  }
}
for (let i = 0; i < 60; i++)
  cases.push({
    moles: ['water_vapor', 'bz', 'hypernoblium']
      .filter((_, n) => i % 3 === n || random() < 0.3)
      .map((gas) => [gas, round(between(0.5, 3000))]),
    temperature: round(between(20, 3000)),
    volume: 2500,
    ticks: pick([1, 3, 20]),
    power: pick([2, 4, 6, 8]),
    supermatter: pick([0, 0, 4000, 6000, 12000]),
  });

const dir = mkdtempSync(join(tmpdir(), 'gas-designer-'));
for (const file of ['stubs.dm', 'main.dm'])
  copyFileSync(join(HERE, file), join(dir, file));
writeFileSync(join(dir, 'cases.json'), JSON.stringify(cases));
const includes = [
  'stubs.dm',
  ...FILES.map((file) => join(ROOT, 'code', file)),
  'main.dm',
];
writeFileSync(
  join(dir, 'harness.dme'),
  [
    '#define DEBUG',
    `#define FILE_DIR "${ROOT.replaceAll('\\', '/')}"`,
    ...includes.map((path) => `#include "${path.replaceAll('\\', '/')}"`),
    '',
  ].join('\n'),
);
const run = (program, ...args) =>
  execFileSync(join(BYOND, program), args, { cwd: dir, encoding: 'utf-8' });
try {
  run('dm.exe', 'harness.dme');
} catch (error) {
  console.error(error.stdout);
  process.exit(1);
}
run('dd.exe', 'harness.dmb', '-trusted', '-close');
if (existsSync(join(dir, 'error.txt'))) {
  console.error(readFileSync(join(dir, 'error.txt'), 'utf-8'));
  process.exit(1);
}

const { order, results } = JSON.parse(
  readFileSync(join(dir, 'results.json'), 'utf-8'),
);
const samples = cases.map((input, i) => ({
  ...input,
  after: {
    moles: results[i].moles.map(([gas, amount]) => [gas, Number(amount)]),
    temperature: Number(results[i].temperature),
  },
}));
writeFileSync(
  join(HERE, 'samples.json'),
  `{"order":${JSON.stringify(order)},"samples":[\n${samples.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`,
);
console.log(`Recorded ${samples.length} cases from ${dir}`);
