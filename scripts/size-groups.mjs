// Size attribution by entry section: builds each section of src/playcanvaslil.lil on top of core/math (published
// the same public names from upstream through the original lanes, so a size loss can be traced to its source.
//   node scripts/size-groups.mjs [group ...]   -> reports/size-groups.json
// Groups are the entry's "// --- name ---" sections and one per lane import line. Our side is built with
// `scripts/build.mjs --engine --entry`; the original side with `scripts/build-original.mjs --subset-names`.
import {execFileSync} from 'node:child_process'
import {mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {brotliCompressSync, constants, gzipSync} from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dir = resolve(root, '.tmp/size-groups')
mkdirSync(dir, {recursive: true})
const lines = readFileSync(resolve(root, 'src/playcanvaslil.lil'), 'utf8').split('\n')

// Split the entry into groups of import/export lines.
const groups = new Map()
let current = null, laneGroup = null
const add = (name, line) => { if (!groups.has(name)) groups.set(name, []); groups.get(name).push(line) }
for (const line of lines) {
  const open = line.match(/^\/\/ --- (?!end )(.+?) ---$/)
  if (open) { current = open[1].replace(/ \(.*$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase(); continue }
  if (/^\/\/ --- end /.test(line)) continue
  if (!/^(import|export|publishNames)/.test(line) || line === 'import "./externs.lil";') continue
  const lane = current === 'lanes' && line.match(/^import .* from "\.\/([a-z]+)\/index\.lil"/)?.[1]
  if (lane) laneGroup = `lane-${lane}`
  add(current === 'lanes' ? laneGroup : current.startsWith('group-') ? 'core-math' : current, line)
}
const sizes = buf => ({raw: buf.length, gzip9: gzipSync(buf, {level: 9}).length,
  brotli11: brotliCompressSync(buf, {params: {[constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length}}).length})
const only = process.argv.slice(2)
const exportedNames = body => [...new Set(body.filter(l => l.startsWith('export {'))
  .flatMap(l => l.match(/\{([^}]*)\}/)[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop())))]

// Builds one entry body both ways; returns our sizes and the best original lane per codec.
function measure(name, body) {
  const imported = new Set(body.filter(l => l.startsWith('import')).flatMap(l => (l.match(/\{([^}]*)\}/)?.[1] ?? '').split(',').map(s => s.trim())))
  const publish = (groups.get('published-function-names') ?? []).filter(l => l.startsWith('publishNames(') && imported.has(l.slice(13, -2)))
  const names = exportedNames(body)
  // The lanes' upstream externals (src/externs.lil) load only with a lane barrel; they count toward that lane's row.
  const externs = body.some(l => /from "\.\/[a-z]+\/index\.lil"/.test(l)) ? ['import "./externs.lil";'] : []
  const text = [...externs, ...body, ...(publish.length ? ['import { publishNames } from "./host.lil";', ...publish] : [])].join('\n') + '\n'
  const entry = `src/.size-group-${name}.lil`
  writeFileSync(resolve(root, entry), text)
  writeFileSync(resolve(dir, `${name}.names.json`), JSON.stringify(names))
  const out = `.tmp/size-groups/${name}.mjs`
  try {
    execFileSync(process.execPath, ['scripts/build.mjs', '--engine', '--entry', entry, '--out', out, ...(name.includes('shaderlib') ? [] : ['--no-host'])], {cwd: root, stdio: ['ignore', 'ignore', 'inherit']})
  } finally { execFileSync('rm', ['-f', resolve(root, entry)]) }
  execFileSync(process.execPath, ['scripts/build-original.mjs', '--subset-names', `.tmp/size-groups/${name}.names.json`, '--name', `group-${name}`], {cwd: root, stdio: ['ignore', 'ignore', 'inherit']})
  const original = JSON.parse(readFileSync(resolve(root, `reports/original-lanes-group-${name}.json`), 'utf8'))
  return {names: names.length, ours: sizes(readFileSync(resolve(root, out))), best: Object.fromEntries(Object.entries(original.best).map(([k, v]) => [k, v.bytes]))}
}
const sub = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] - b[k]]))
const ratio = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, +(a[k] / b[k]).toFixed(3)]))
const fmt = o => `${o.raw}/${o.gzip9}/${o.brotli11}`

// Math classes stay in every bundle (their module-level statics keep them alive; compiler issue 19), and the
// package exports them anyway. So each other group is measured as its increment over core/math.
const baseBody = groups.get('core-math')
const base = measure('core-math', baseBody)
const report = {measuredAt: new Date().toISOString(), method: 'each group = (core-math + group) - core-math, ours and best original lane per codec', base: {group: 'core-math', ...base, ratio: ratio(base.ours, base.best)}, groups: []}
console.log(`${'core-math (base)'.padEnd(28)} ${String(base.names).padStart(4)} names  ours ${fmt(base.ours)}  best ${fmt(base.best)}  ratio ${fmt(ratio(base.ours, base.best))}`)
for (const [name, body] of groups) {
  if (name === 'published-function-names' || name === 'core-math' || (only.length && !only.includes(name))) continue
  if (!exportedNames(body).length) continue
  const m = measure(name, [...baseBody, ...body])
  const ours = sub(m.ours, base.ours), best = sub(m.best, base.best)
  const row = {group: name, names: m.names - base.names, ours, best, ratio: ratio(ours, best), whole: m}
  report.groups.push(row)
  console.log(`${name.padEnd(28)} ${String(row.names).padStart(4)} names  ours +${fmt(ours)}  best +${fmt(best)}  ratio ${fmt(row.ratio)}`)
}
const file = resolve(root, 'reports/size-groups.json')
if (only.length && existsSync(file)) {
  const prev = JSON.parse(readFileSync(file, 'utf8'))
  report.groups = [...prev.groups.filter(g => !only.includes(g.group)), ...report.groups]
}
writeFileSync(file, JSON.stringify(report, null, 2) + '\n')
