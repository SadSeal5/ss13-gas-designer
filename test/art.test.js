// The page has a picture for everything it shows, and knows where things are on the maps.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ART } from '../src/art.js';
import { DATA } from '../src/data.js';

const read = (path) => readFileSync(new URL(path, import.meta.url));

test('gases, products and machines have a picture', () => {
  const machines = read('../src/ui.js')
    .toString()
    .match(/function machineOf[\s\S]*?\n}/)[0]
    .matchAll(/'(\w+)'/g);
  const wanted = [
    ...Object.keys(DATA.gases),
    ...Object.keys(DATA.recipes).map((id) => `item:${id}`),
    ...[...machines].map(([, name]) => name).filter((name) => name !== 'cold'),
  ];
  for (const id of wanted) assert.ok(ART.sprites[id], id);
});

test('maps fit their pictures and have the tanks', () => {
  for (const id in ART.maps) {
    const { width, height, places } = ART.maps[id];
    const png = read(`../img/${id}.png`);
    assert.deepEqual(
      [png.readUInt32BE(16), png.readUInt32BE(20)],
      [width * 32, height * 32],
      id,
    );
    const tanks = read('../src/ui.js')
      .toString()
      .match(/const TANKS = (\d+)/);
    for (const gas in DATA.tankMoles) {
      const [[, , w, h]] = places[gas];
      assert.equal(w * h, Number(tanks[1]), `${gas} on ${id}`);
    }
    for (const place of ['burn', 'heat', 'hfr'])
      assert.ok(places[place], `${place} on ${id}`);
    for (const [x, y, w, h] of Object.values(places).flat())
      assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height);
  }
});
