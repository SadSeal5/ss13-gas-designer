// Every text is there in Turkish and in English.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { METHODS } from '../src/stages.js';

const TURKISH = /[çğışöüÇĞİŞÖÜ]/;

function check(pair, where) {
  assert.equal(pair.length, 2, where);
  for (const text of pair) assert.ok(text.trim(), where);
  assert.doesNotMatch(pair[1], TURKISH, where);
}

test('stages have their texts in both languages', () => {
  for (const id in METHODS)
    for (const kind of ['title', 'note', 'risk'])
      if (METHODS[id][kind] || kind === 'title')
        check(METHODS[id][kind], `${kind} of ${id}`);
});

test('the page has its texts in both languages', () => {
  const page = readFileSync(
    new URL('../src/index.html', import.meta.url),
    'utf8',
  );
  const body = page
    .slice(page.indexOf('<body>'), page.indexOf('<script'))
    .replace(/<button[^>]*data-lang.*/g, '');
  let count = 0;
  const rest = body.replace(/ data-tr="([^"]*)">([^<]*)</g, (_, tr, en) => {
    check([tr, en], tr);
    count++;
    return '><';
  });
  assert.ok(count > 25, `${count} texts`);
  assert.doesNotMatch(rest, TURKISH);
});
