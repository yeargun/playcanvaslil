// Writes site/comparison.json (schemaVersion 4) for the engine package: the three objective builds
// (dist/playcanvaslil.{raw,gzip,}.mjs with their .build.json receipts from scripts/build.mjs --engine) against the
// original lanes of reports/original-lanes-package.json (the same public names, unconverted upstream files external
// on both sides: scripts/build-original.mjs --subset <build> --name package --externals-of <build>).
//   node scripts/write-comparison.mjs        copies every artifact into site/comparison-artifacts and writes the JSON
// The row per codec is ours (that objective's build) against the smallest original lane for that codec.
import {createHash} from 'node:crypto'
import {copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {cpus, totalmem, platform, release, arch} from 'node:os'
import {dirname, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {brotliCompressSync, constants, gzipSync} from 'node:zlib'
import {verifyComparison} from './build-comparison.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const site = join(root, 'site'), artifacts = join(site, 'comparison-artifacts')
const sha = buf => createHash('sha256').update(buf).digest('hex')
const sizes = buf => ({raw: buf.length, gzip9: gzipSync(buf, {level: 9}).length,
  brotli11: brotliCompressSync(buf, {params: {[constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length}}).length})
const json = p => JSON.parse(readFileSync(join(root, p), 'utf8'))
const METRIC = {raw: 'raw', gzip: 'gzip9', brotli: 'brotli11'}

const original = json('reports/original-lanes-package.json')
const run = existsSync(join(root, 'reports/upstream-run.json')) ? json('reports/upstream-run.json') : null
const ledger = readFileSync(join(root, 'PORT_STATUS.md'), 'utf8').match(/\| total \| ([\d,]+) \/ [\d,]+ \| ([\d,]+) \/ [\d,]+ \| ([\d,]+) \/ [\d,]+ \| ([\d,]+) \//)
const num = s => Number(s.replaceAll(',', ''))
const [verified, converted, todo, total] = ledger.slice(1).map(num)

rmSync(artifacts, {recursive: true, force: true})
mkdirSync(artifacts, {recursive: true})
const place = (from, name) => { copyFileSync(join(root, from), join(artifacts, name)); return `./comparison-artifacts/${name}` }

const lanes = original.lanes.map(l => {
  const buf = readFileSync(join(root, l.artifact))
  if (sha(buf) !== l.sha256) throw Error(`${l.artifact} changed since reports/original-lanes-package.json`)
  return {tool: l.tool, version: l.version, artifact: place(l.artifact, `original-${l.lane}.mjs`), sizes: l.sizes, sha256: l.sha256,
    buildSeconds: l.buildSeconds, exports: l.exports}
})

let compiler = null
const objectives = ['raw', 'gzip', 'brotli'].map(objective => {
  const base = objective === 'brotli' ? 'dist/playcanvaslil' : `dist/playcanvaslil.${objective}`
  const receipt = json(`${base}.build.json`), buf = readFileSync(join(root, `${base}.mjs`))
  if (receipt.codec !== objective) throw Error(`${base}.build.json is a ${receipt.codec} build`)
  compiler ??= {revision: receipt.revision, baseRevision: receipt.revision.slice(0, 8), binarySha256: receipt.binarySha256, hasLocalSourceChanges: false}
  if (receipt.binarySha256 !== compiler.binarySha256) throw Error('objective builds come from different compiler binaries')
  const config = readFileSync(join(root, `${base}.toml`))
  const metric = METRIC[objective]
  const best = lanes.reduce((a, b) => (b.sizes[metric] < a.sizes[metric] ? b : a))
  const ours = {artifact: place(`${base}.mjs`, `lilscript-${objective}.mjs`), sizes: sizes(buf), sha256: sha(buf),
    buildSeconds: +receipt.seconds.toFixed(2), config: place(`${base}.toml`, `lilscript-${objective}.toml`), configSha256: sha(config)}
  const {exports, ...originalRow} = best
  return {objective, metric, lilscript: ours, original: originalRow, ratio: ours.sizes[metric] / best.sizes[metric]}
})

const shippedPath = join(root, 'node_modules/playcanvas/build/playcanvas.min.mjs')
const shippedVersion = json('node_modules/playcanvas/package.json').version
const shipped = readFileSync(shippedPath)

const data = {
  schemaVersion: 4, name: 'playcanvaslil', package: 'playcanvaslil', measuredAt: new Date().toISOString(), compiler,
  upstream: {package: 'playcanvas', version: original.upstream.replace(/^playcanvas@/, ''), revision: original.revision,
    external: original.externals ?? [], sharedExports: original.names, excludedExports: [], additionalExports: [],
    resolution: {target: original.target, transforms: original.transforms, css: 'excluded; measured JavaScript only'}},
  scope: `PlayCanvas engine, work in progress: ${converted + verified} of ${total} upstream files are rewritten in LilScript ` +
    `(${verified} verified, ${todo} still upstream). The package exports ${original.names.length} of upstream's public names; ` +
    `both sides export exactly those names, and the ${(original.externals ?? []).length} upstream files the package still imports ` +
    'stay external on both sides. Original release Debug calls are stripped on both sides. This is not the complete engine yet.',
  ledger: {verified, converted, todo, total},
  machine: {cpu: cpus()[0]?.model ?? 'unknown', logicalCpus: cpus().length, memoryGiB: Math.round(totalmem() / 2 ** 30),
    os: `${platform()}-${release()}-${arch()}`, node: process.version},
  objectives,
  minifiers: lanes.map(({exports, ...l}) => l),
  shipped: {tool: 'playcanvas build/playcanvas.min.mjs (whole engine, not subset)', version: shippedVersion, sizes: sizes(shipped), sha256: sha(shipped)},
  validation: run ? {upstream: {build: run.build, buildSha256: run.buildSha256, at: run.at, ...run.summary, differingFromUpstream: run.diffs}} : null,
}
writeFileSync(join(site, 'comparison.json'), JSON.stringify(data, null, 1) + '\n')
for (const f of readdirSync(artifacts)) if (!JSON.stringify(data).includes(`./comparison-artifacts/${f}`)) rmSync(join(artifacts, f))
verifyComparison(root)
for (const o of objectives) console.log(`${o.objective}: ours ${o.lilscript.sizes[o.metric]} vs ${o.original.tool} ${o.original.sizes[o.metric]} = ${o.ratio.toFixed(3)}`)
