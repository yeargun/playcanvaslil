// Native-code audit of the LilScript sources (brief: "less JsValue", "never string enums"). Counts per lane:
//   jsvalue      `JsValue` mentions (types, casts, externs)
//   stringCmp    `==`/`!=`/`===`/`!==` against a string literal
//   stringMatch  `case "..."` or a `"..." =>` match arm (switching on strings)
//   unions       type unions such as `int | string` or `Foo | null` (TypeScript-style shapes)
//   optionals    `T?` declarations (information: fine at the API edge, a smell for internal state)
// Comments are ignored. Lanes drive their own counts down; the digest quotes the totals.
//   node scripts/native-audit.mjs [--json] [--files]   --files lists the worst files per lane
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { LANES } from './lib/lanes.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);
const argv = process.argv.slice(2);

// Integrator-owned trees; the legacy shader-processing port is reported on its own until graphics replaces it.
const GROUPS = [...LANES.map((l) => [l, [`src/${l}`]]), ['integrator', ['src/core', 'src/constants', 'src/host.lil', 'src/playcanvaslil.lil']],
  ['legacy', ['src/shader-processing']]];

const files = (p) => {
  const abs = join(root, p);
  try { if (statSync(abs).isFile()) return p.endsWith('.lil') ? [p] : []; } catch { return []; }
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(join(p, e.name)));
};

// Strips comments and keeps string literals (string comparisons are what we count).
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/("(?:[^"\\\n]|\\.)*")|\/\/[^\n]*/g, (m, s) => s ?? '');
const blankStrings = (src) => src.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');

const TYPE = String.raw`(?:int|float|bool|string|JsValue|null|undefined|void|[A-Z][\w]*(?:<[^<>;=()]*>)?(?:\[\])?\??)`;
const RULES = {
  jsvalue: (code) => code.match(/\bJsValue\b/g)?.length ?? 0,
  stringCmp: (code) => code.match(/(?:[=!]==?\s*"(?:[^"\\\n]|\\.)*")|(?:"(?:[^"\\\n]|\\.)*"\s*[=!]==?)/g)?.length ?? 0,
  stringMatch: (code) => (code.match(/\bcase\s+"/g)?.length ?? 0) + (code.match(/^\s*"(?:[^"\\\n]|\\.)*"\s*(?:\|\s*"(?:[^"\\\n]|\\.)*"\s*)*=>/gm)?.length ?? 0),
  unions: (code) => blankStrings(code).match(new RegExp(String.raw`(?<![.\w|])${TYPE}(?:\s*\|\s*${TYPE})+(?=\s+[a-z_$][\w$]*\s*[;,)=])`, 'g'))?.length ?? 0,
  optionals: (code) => blankStrings(code).match(/\b(?:int|float|bool|string|[A-Z]\w*)(?:\[\])?\?\s+[a-z_$][\w$]*\s*[;,)=]/g)?.length ?? 0,
};

const report = { generated: new Date().toISOString(), lanes: {}, totals: Object.fromEntries(Object.keys(RULES).map((k) => [k, 0])) };
for (const [group, paths] of GROUPS) {
  const row = { files: 0, lines: 0, ...Object.fromEntries(Object.keys(RULES).map((k) => [k, 0])), worst: [] };
  for (const f of paths.flatMap(files)) {
    const code = stripComments(readFileSync(join(root, f), 'utf8'));
    const counts = Object.fromEntries(Object.entries(RULES).map(([k, fn]) => [k, fn(code)]));
    row.files++; row.lines += code.split('\n').filter((l) => l.trim()).length;
    for (const k of Object.keys(RULES)) row[k] += counts[k];
    row.worst.push({ file: relative(root, join(root, f)), ...counts });
  }
  row.worst = row.worst.map((w) => ({ ...w, score: w.jsvalue + 4 * (w.stringCmp + w.stringMatch) + 2 * w.unions }))
    .filter((w) => w.score).sort((a, b) => b.score - a.score).slice(0, 5);
  report.lanes[group] = row;
  if (group !== 'legacy') for (const k of Object.keys(RULES)) report.totals[k] += row[k];
}

mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, 'reports/native-audit.json'), JSON.stringify(report, null, 2) + '\n');
if (argv.includes('--json')) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }
const cols = ['files', 'lines', ...Object.keys(RULES)];
console.log(['lane'.padEnd(11), ...cols.map((c) => c.padStart(12))].join(''));
for (const [g, r] of Object.entries(report.lanes)) console.log([g.padEnd(11), ...cols.map((c) => String(r[c]).padStart(12))].join(''));
console.log(['total'.padEnd(11), ''.padStart(24), ...Object.keys(RULES).map((k) => String(report.totals[k]).padStart(12))].join(''), '(legacy excluded)');
if (argv.includes('--files')) for (const [g, r] of Object.entries(report.lanes))
  for (const w of r.worst) console.log(`  ${g}: ${w.file} jsvalue ${w.jsvalue}, stringCmp ${w.stringCmp}, stringMatch ${w.stringMatch}, unions ${w.unions}`);
