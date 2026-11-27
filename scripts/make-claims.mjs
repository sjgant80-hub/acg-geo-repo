// make-claims.mjs — acg-geo-repo's claims, each verdict COMPUTED from the repo's own record: the gated
// generator (scripts/geo.mjs), the committed template config and vertical examples, and the live page.
// Writes claims.json; `--check` fails if claims.json is not what the record forces.
//
// HONEST LABEL: these claims were written on 2026-11-27, after the generator, examples and page they check
// were committed. They are a post-hoc CHECK of the record, not pre-registered bars. claims.test.mjs proves
// each can fail on a tampered record — the risk that matters for a claim written after its result.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as geo from './geo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NL = String.fromCharCode(10);
const lf = (s) => s.replace(/\r\n/g, NL);
const DATE = '2026-01-01'; // fixed so the sitemap, and so every file, is a pure function of the config
const PAYLOAD = '</script><script>alert(1)</script>';

export const NAMES = {
  G1: 'One config makes all seven files, none empty',
  G2: 'Every vertical’s committed example is what the generator writes now',
  G3: 'The live page runs the gated generator, byte for byte',
  G4: 'The same config gives the same bytes',
  G5: 'robots.txt welcomes every AI crawler it names',
  G6: 'Every sitemap address sits under the client’s own site',
  G7: 'Markup in a config cannot reach the HTML raw',
};

// the same span inline.mjs --check compares, computed without inline.mjs's side effect (it writes the page)
export function kernelBody(s) {
  const a = s.indexOf('export const VERTICALS'), b = s.indexOf('export default');
  return a < 0 || b < a ? null : s.slice(a, b).replace(/\bexport /g, '').trimEnd();
}
export function pageSpan(page) {
  const B = '/*GEO:BEGIN*/', E = '/*GEO:END*/', i = page.indexOf(B), j = page.indexOf(E);
  return i < 0 || j < i ? null : page.slice(i + B.length, j).replace(/^\n/, '').replace(/\n$/, '');
}

// load(root) → the record the claims read
export function load(root = ROOT) {
  const rd = (p) => lf(readFileSync(join(root, p), 'utf8'));
  const examples = {};
  for (const v of Object.values(geo.VERTICALS)) {
    const f = 'template/' + v.protocol.split('/')[0] + '.example.json';
    examples[v.protocol] = existsSync(join(root, f)) ? rd(f) : null;
  }
  return { config: JSON.parse(rd('template/config.json')), examples, geoSrc: rd('scripts/geo.mjs'), page: rd('index.html') };
}

// evaluate(R, g) → [{ id, name, pass, result }]; g is the generator (the real one unless a test swaps it)
export function evaluate(R, g = geo) {
  const row = (id, pass, result) => ({ id, name: NAMES[id], pass, result });
  const out = [];
  const r = g.render(R.config, { date: DATE });
  const made = r.ok ? g.FILES.filter((f) => typeof r.files[f] === 'string' && r.files[f].trim().length > 0) : [];
  out.push(row('G1', r.ok === true && made.length === g.FILES.length,
    r.ok ? `${made.length} of ${g.FILES.length} files written for the template config (${g.FILES.join(', ')})` : 'the template config was refused: ' + (r.errors || []).join('; ')));

  const ids = Object.keys(g.VERTICALS);
  const same = ids.filter((id) => {
    const rv = g.render({ ...R.config, vertical: { id } });
    return rv.ok && R.examples[g.VERTICALS[id].protocol] === rv.files['manifest.json'];
  });
  out.push(row('G2', ids.length > 0 && same.length === ids.length, `${same.length} of ${ids.length} committed vertical examples equal the generator's output`));

  const want = kernelBody(R.geoSrc), have = pageSpan(R.page);
  out.push(row('G3', want !== null && have === want, have === null ? 'the page has no GEO markers' : have === want ? 'the page’s generator span equals scripts/geo.mjs exactly' : 'the page’s generator span differs from scripts/geo.mjs'));

  const r2 = g.render(R.config, { date: DATE });
  const sameBytes = r.ok && r2.ok && g.FILES.every((f) => r.files[f] === r2.files[f]);
  out.push(row('G4', sameBytes, sameBytes ? 'two renders of the template config are byte-identical across all seven files' : 'two renders of the same config differ'));

  const robots = (r.ok && r.files['robots.txt']) || '';
  const named = g.AI_CRAWLERS.filter((n) => new RegExp('^User-agent:\\s*' + n.replace(/[-]/g, '\\-') + '\\s*$', 'mi').test(robots));
  out.push(row('G5', g.AI_CRAWLERS.length > 0 && named.length === g.AI_CRAWLERS.length, `${named.length} of ${g.AI_CRAWLERS.length} named AI crawlers have their own User-agent group`));

  const base = g.baseUrl(R.config.client && R.config.client.url);
  const locs = [...((r.ok && r.files['sitemap.xml']) || '').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const outside = locs.filter((u) => !base || !u.startsWith(base));
  out.push(row('G6', locs.length > 0 && outside.length === 0, `${locs.length - outside.length} of ${locs.length} sitemap addresses under ${base || '(no base URL)'}`));

  const hostile = JSON.parse(JSON.stringify(R.config));
  hostile.client = { ...hostile.client, name: 'Acme ' + PAYLOAD, description: 'desc ' + PAYLOAD, tagline: 'tag ' + PAYLOAD };
  const rh = g.render(hostile, { date: DATE });
  const leaks = rh.ok ? ['index.html', 'ai.html'].filter((f) => rh.files[f].includes('<script>alert(1)') || rh.files[f].includes('</script><script>alert')) : null;
  out.push(row('G7', leaks !== null && leaks.length === 0,
    leaks === null ? 'the hostile config was refused (nothing rendered to check)' : leaks.length === 0 ? 'a closing-script payload in the name, description and tagline renders escaped in index.html and ai.html' : 'raw markup reached: ' + leaks.join(', ')));

  return out;
}

export function build() {
  const claims = evaluate(load());
  return { build: 'acg-geo-repo', passed: claims.filter((c) => c.pass === true).length, total: claims.length,
    registered: 'post-hoc: written 2026-11-27, after the generator, examples and page they check — a check of the record, not pre-registered bars',
    source: 'generated by scripts/make-claims.mjs from scripts/geo.mjs, template/config.json, template/*.example.json and index.html',
    claims };
}
export const json = () => JSON.stringify(build(), null, 2) + '\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const j = json(), b = JSON.parse(j);
  if (process.argv.includes('--check')) {
    let cur = ''; try { cur = lf(readFileSync(join(ROOT, 'claims.json'), 'utf8')); } catch { /* missing */ }
    if (cur !== j) { console.error('claims.json is stale — run: node scripts/make-claims.mjs'); process.exit(1); }
    console.log('claims.json is current:', b.passed + '/' + b.total);
  } else { writeFileSync(join(ROOT, 'claims.json'), j); console.log('wrote claims.json', b.passed + '/' + b.total); for (const c of b.claims) console.log(' ', c.id, c.pass === true ? 'PASS' : c.pass === false ? 'FAIL' : 'pending', '—', c.result); }
}
