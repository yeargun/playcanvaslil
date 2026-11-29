// Bytes of a built module per LilScript source file, from its external source map.
//   node scripts/lanes/scene/attribute.mjs <module.mjs> [filter]
// Lines of output: raw bytes attributed to each source (generated segments are charged to the source of their
// mapping; unmapped bytes are listed as "(unmapped)").
import { readFileSync, existsSync } from 'node:fs';
import { TraceMap, eachMapping } from '@jridgewell/trace-mapping';

const [file, filter] = process.argv.slice(2).filter((a, i, all) => !a.startsWith("--") && all[i - 1] !== "--dump");
const code = readFileSync(file, 'utf8');
const mapFile = existsSync(`${file}.map`) ? `${file}.map` : file.replace(/\.mjs$/, '.map');
const map = new TraceMap(JSON.parse(readFileSync(mapFile, 'utf8')));
const lineStarts = [0];
for (let i = 0; i < code.length; i++) if (code.charCodeAt(i) === 10) lineStarts.push(i + 1);
const marks = [];
eachMapping(map, (m) => marks.push({ at: lineStarts[m.generatedLine - 1] + m.generatedColumn, src: m.source ?? '(unmapped)' }));
marks.sort((a, b) => a.at - b.at);
const bytes = new Map();
let prevAt = 0, prevSrc = '(unmapped)';
for (const m of [...marks, { at: code.length, src: null }]) {
  bytes.set(prevSrc, (bytes.get(prevSrc) ?? 0) + (m.at - prevAt));
  prevAt = m.at; prevSrc = m.src;
}
const rows = [...bytes].filter(([s]) => !filter || s.includes(filter)).sort((a, b) => b[1] - a[1]);
for (const [s, n] of rows) console.log(String(n).padStart(8), s.replace(/^.*?\/src\//, 'src/'));
console.log(String(code.length).padStart(8), 'total');
// --dump <source|(unmapped)>: print that source's generated segments, largest first.
const di = process.argv.indexOf('--dump');
if (di > 0) {
  const want = process.argv[di + 1], segs = [];
  let a = 0, s = '(unmapped)';
  for (const m of [...marks, { at: code.length, src: null }]) { if (s.includes(want)) segs.push(code.slice(a, m.at)); a = m.at; s = m.src; }
  const joined = new Map();
  for (const t of segs) joined.set(t, (joined.get(t) ?? 0) + 1);
  for (const [t, n] of [...joined].sort((x, y) => y[0].length * y[1] - x[0].length * x[1]).slice(0, 60)) console.log(`${n}x ${t.length}: ${t.slice(0, 300)}`);
}
