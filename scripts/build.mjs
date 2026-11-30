// Builds the playcanvaslil package with the LilScript compiler.
//   node scripts/build.mjs          published build: engine (lilscript.toml, effort 16) + legacy shader-processing profiles
//   node scripts/build.mjs --dev    development build of the engine only into dist/playcanvaslil.mjs (no search; iteration)
//   node scripts/build.mjs --engine published engine build only, written to dist/playcanvaslil.mjs (keeps other dist files)
//   --entry <file.lil> --out <file.mjs>  with --dev/--engine: build another entry (e.g. a work-in-progress group) to <out>
//   --no-host                       with --entry: drop [host.javascript] (for entries that don't reach ShaderChunkMap)
//   node scripts/build.mjs --lane <lane> [--release]  a lane's build: the test entry (package + core and lane internals,
//                                    every lane barrel on this checkout) into .tmp/lane-<lane>.mjs; development mode
//                                    unless --release. `npm run test:upstream -- --lane <lane>` tests that file.
//   node scripts/build.mjs --engine --codec raw|gzip  the engine for another [objective] codec (same effort), into
//                                    dist/playcanvaslil.<codec>.mjs unless --out; raw is the speed build benchmarks use
//   node scripts/build.mjs --internal  the test entry src/playcanvaslil-internal.lil (production, debug kept) into
//                                    dist/playcanvaslil-internal.mjs; the published build (no flag) writes it too.
// Outputs sit one directory below the root, so the bundle's `../upstream/engine/...` externals resolve.
// The package entry's lane block is regenerated from src/<lane>/index.lil first (scripts/lane-entry.mjs).
// A machine-wide lock keeps one compiler job at a time; parallel agents can call this freely.
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync, spawnSync} from 'node:child_process'
import {copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {buildPackage, compilerPath} from './compiler-package.mjs'
import {acquire} from './lib/lock.mjs'
import {updateEntry} from './lane-entry.mjs'
import {LANES} from './lib/lanes.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INTERNAL_ENTRY = 'src/playcanvaslil-internal.lil', INTERNAL_OUT = 'dist/playcanvaslil-internal.mjs'
const argv = process.argv.slice(2)
const t0 = performance.now()
const laneIdx = argv.indexOf('--lane')
if (laneIdx >= 0) {
  const lane = argv[laneIdx + 1]
  if (!LANES.includes(lane)) { console.error(`unknown lane ${lane}; one of ${LANES.join(', ')}`); process.exit(2) }
  argv.push(argv.includes('--release') ? '--engine' : '--dev')
  if (!argv.includes('--entry')) argv.push('--entry', INTERNAL_ENTRY)
  if (!argv.includes('--out')) argv.push('--out', `.tmp/lane-${lane}.mjs`)
}
if (argv.includes('--internal')) argv.push('--engine', '--entry', INTERNAL_ENTRY, '--out', INTERNAL_OUT)
updateEntry()
let status = 0, waited = 0
const codecIdx = argv.indexOf('--codec'), codec = codecIdx >= 0 ? argv[codecIdx + 1] : null
if (codec && !['raw', 'gzip', 'brotli'].includes(codec)) { console.error(`unknown codec ${codec}`); process.exit(2) }
if (codec && codec !== 'brotli' && !argv.includes('--out')) argv.push('--out', `dist/playcanvaslil.${codec}.mjs`)
function buildEngine({dev, entry, target}) {
  const out = resolve(root, '.tmp', `engine-${dev ? 'dev' : 'prod'}-${process.pid}`)
  rmSync(out, {recursive:true, force:true})
  let config = resolve(root, 'lilscript.toml')
  if (entry || codec) {
    config = resolve(root, '.tmp', `entry-${process.pid}.toml`)
    let toml = readFileSync(resolve(root, 'lilscript.toml'), 'utf8').replace(/^public = ".*"$/m, `public = ${JSON.stringify(resolve(root, entry ?? 'src/playcanvaslil.lil'))}`)
    if (codec) toml = toml.replace(/^codecs = .*$/m, `codecs = ${JSON.stringify(codec)}`)
    // Raw is the speed build: literals stay inline (a pooled literal is a module binding read; compiler issue 21's
    // TDZ comes from the pool's declaration order).
    if (codec === 'raw') toml = toml.replace(/^pool_strings = true$/m, 'pool_strings = false')
    // --no-host: an entry that doesn't reach the extended host classes (the compiler rejects unused host bindings).
    if (argv.includes('--no-host')) toml = toml.replace(/^\[host\.javascript\]\n(?:[A-Za-z]\w* = .*\n)*/m, '')
    // The test entry keeps `debug` declarations: upstream's tests run against its debug sources (warnings, asserts).
    if (entry === INTERNAL_ENTRY) toml = toml.replace(/^strip_debug = true$/m, 'strip_debug = false')
    writeFileSync(config, toml)
  }
  // The service default memory ceiling (256 MB) is below what the merged engine needs; the project policy
  // (lilscript.toml [policy.resources]) still bounds it.
  const c0 = performance.now()
  const r = spawnSync(compiler, ['--config', config, '--target', 'js-module', '--mode', dev ? 'development' : 'production', '--retained-bytes', '12000000000', '--logical-work', '300000000000', '--out-dir', out],
    {cwd:root, stdio:['ignore', 'inherit', 'pipe'], encoding:'utf8', maxBuffer:1 << 28})
  const status = r.status ?? 1
  const err = (r.stderr ?? '').split('\n').filter(l => !(dev && /policy\.tactics/.test(l))).join('\n').trim()
  if (err) console.error(err)
  if (!status) { mkdirSync(dirname(target), {recursive:true}); copyFileSync(resolve(out, 'playcanvaslil.mjs'), target) }
  // A published objective build leaves a receipt next to its output: the exact config, compile seconds and compiler
  // identity (scripts/write-comparison.mjs reads these).
  if (!status && !dev && !entry) {
    const base = target.replace(/\.mjs$/, '')
    copyFileSync(config, `${base}.toml`)
    writeFileSync(`${base}.build.json`, JSON.stringify({codec: codec ?? 'brotli', seconds: (performance.now() - c0) / 1000,
      builtAt: new Date().toISOString(), compiler, revision: compilerRevision(),
      binarySha256: createHash('sha256').update(readFileSync(compiler)).digest('hex')}, null, 1) + '\n')
  }
  rmSync(out, {recursive:true, force:true})
  if (entry || codec) rmSync(config, {force:true})
  return status
}

const compiler = await compilerPath(root)
const compilerRevision = () => spawnSync('git', ['-C', resolve(compiler, '../../..'), 'rev-parse', 'HEAD'], {encoding:'utf8'}).stdout.trim()
// The lanes' `lilc` wrapper takes the compiler lock per call; holding it here as well would deadlock.
const lock = /eddocu-work\/playcanvaslil\/lilc$/.test(compiler) ? {waitedMs: 0, release() {}} : acquire('compiler')
waited = lock.waitedMs
try {
  const revision = compilerRevision()
  if (argv.includes('--dev') || argv.includes('--engine')) {
    const opt = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null }
    status = buildEngine({dev: argv.includes('--dev'), entry: opt('--entry'), target: resolve(root, opt('--out') ?? 'dist/playcanvaslil.mjs')})
  } else {
    await buildPackage({root, profiles:[
      {name:'public', config:'lilscript.toml'},
      {name:'shader-legacy', config:'config/shader-legacy.toml'},
      {name:'development', config:'config/development.toml', mode:'development'},
      {name:'external-hosts', config:'config/external-hosts.toml', mode:'development'},
    ]})
    // These .official.js files are independent upstream test oracles for the legacy port, not package outputs.
    if (argv.includes('--upstream')) execFileSync(process.execPath, ['scripts/build-upstream.mjs'], {cwd:root, stdio:'inherit'})
    if (revision) writeFileSync(resolve(root, 'LILSCRIPT_REVISION'), revision + '\n')
    status = buildEngine({dev: false, entry: INTERNAL_ENTRY, target: resolve(root, INTERNAL_OUT)})
  }
} catch (e) { console.error(e.message); status = 1 } finally { lock.release() }
console.log(`${status ? "FAILED" : "built"} ${argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : "dist/playcanvaslil.mjs"} in ${((performance.now() - t0 - waited) / 1000).toFixed(2)} s${waited > 500 ? ` (waited ${(waited / 1000).toFixed(1)} s for the compiler lock)` : ''}`)
process.exit(status)
