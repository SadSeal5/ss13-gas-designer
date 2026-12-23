import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createMix, electrolyze, REACTIONS, react } from '../src/reactions.js';

const { order, samples } = JSON.parse(
  readFileSync(new URL('./byond/samples.json', import.meta.url), 'utf-8'),
);

test('reactions are in the order of the game', () => {
  assert.deepEqual(Object.keys(REACTIONS), order);
});

// The game counts with 32 bit floats, small amounts next to big ones are off by more.
const close = (a, b, scale) =>
  Math.abs(a - b) <= 1e-3 * Math.max(Math.abs(b), 0.01) + 2e-6 * scale;

function play(sample, strict) {
  const mix = createMix(
    Object.fromEntries(sample.moles),
    sample.temperature,
    sample.volume,
  );
  const happened = new Set();
  for (let tick = 0; tick < sample.ticks; tick++)
    if (sample.power) electrolyze(mix, sample.power, sample.supermatter);
    else
      for (const id of react(mix, { turf: sample.turf, strict }))
        happened.add(id);
  return { mix, happened };
}

function difference(sample, { mix }) {
  const total = sample.moles.reduce((sum, [, n]) => sum + n, 0);
  const after = Object.fromEntries(sample.after.moles);
  const gases = new Set([...Object.keys(after), ...Object.keys(mix.moles)]);
  const off = [...gases].filter(
    (gas) => !close(mix.moles[gas] ?? 0, after[gas] ?? 0, total),
  );
  if (!close(mix.temperature, sample.after.temperature, 1)) off.push('T');
  return off;
}

test('mixes end up like in the game', () => {
  const seen = new Set();
  const wrong = [];
  let unstuck = 0;
  for (const [i, sample] of samples.entries()) {
    const strict = play(sample, true);
    for (const id of strict.happened) seen.add(id);
    const off = difference(sample, strict);
    if (!off.length) continue;
    // After some ticks the last digits differ, and with them whether a reaction gets stuck.
    if (sample.ticks > 1 && !difference(sample, play(sample, false)).length)
      unstuck++;
    else wrong.push({ i, off, sample, ...strict });
  }
  assert.deepEqual(wrong, []);
  assert.ok(unstuck < 5, `${unstuck} only match without getting stuck`);
  assert.deepEqual(
    Object.keys(REACTIONS).filter((id) => !seen.has(id)),
    [],
    'reactions without a sample',
  );
});
