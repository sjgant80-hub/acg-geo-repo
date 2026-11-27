// claims.test.mjs — claims.json is current, and every claim in it can FAIL. These claims are post-hoc and all
// seven pass on the record, so the tamper tests are what show none is a tautology: each breaks one thing — the
// record, or the generator itself — and the matching claim must turn false.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as geo from './geo.mjs';
import { load, evaluate, json } from './make-claims.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const by = (v) => Object.fromEntries(v.map((c) => [c.id, c]));
// a generator that behaves like the real one except for one change to what render returns
const bent = (change) => ({ ...geo, render: (c, o) => { const r = geo.render(c, o); if (r.ok) r.files = change({ ...r.files }, c, o); return r; } });

test('claims.json is exactly what the record forces (run: node scripts/make-claims.mjs)', () => {
  const have = readFileSync(join(ROOT, 'claims.json'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(have, json(), 'claims.json is stale — regenerate it with: node scripts/make-claims.mjs');
});

test('on the committed record all seven claims pass', () => {
  const v = by(evaluate(load(ROOT)));
  for (const id of ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7']) assert.equal(v[id].pass, true, `${id}: ${v[id].result}`);
});

test('G1 fails when a file comes out empty', () => {
  assert.equal(by(evaluate(load(ROOT), bent((f) => ({ ...f, 'llms.txt': '' })))).G1.pass, false);
});

test('G2 fails when a committed example drifts from the generator', () => {
  const R = load(ROOT); const k = Object.keys(R.examples)[0]; R.examples[k] = R.examples[k] + ' ';
  assert.equal(by(evaluate(R)).G2.pass, false);
});

test('G3 fails when the page carries a different generator', () => {
  const R = load(ROOT); R.page = R.page.replace('/*GEO:END*/', '// edited by hand\n/*GEO:END*/');
  assert.equal(by(evaluate(R)).G3.pass, false);
});

test('G4 fails when two renders of one config differ', () => {
  let n = 0; assert.equal(by(evaluate(load(ROOT), bent((f) => ({ ...f, 'ai.html': f['ai.html'] + (n++) })))).G4.pass, false);
});

test('G5 fails when robots.txt drops a crawler it names', () => {
  assert.equal(by(evaluate(load(ROOT), bent((f) => ({ ...f, 'robots.txt': f['robots.txt'].replace(/^User-agent:\s*ClaudeBot\s*$/mi, '') })))).G5.pass, false);
});

test('G6 fails when the sitemap lists an address off the client’s site', () => {
  assert.equal(by(evaluate(load(ROOT), bent((f) => ({ ...f, 'sitemap.xml': f['sitemap.xml'].replace('</urlset>', '<url><loc>https://elsewhere.example/</loc></url></urlset>') })))).G6.pass, false);
});

test('G7 fails when markup from the config reaches the page raw', () => {
  const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  assert.equal(by(evaluate(load(ROOT), bent((f) => ({ ...f, 'index.html': unescape(f['index.html']) })))).G7.pass, false);
});
