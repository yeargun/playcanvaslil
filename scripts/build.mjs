// Builds the playcanvaslil package with the LilScript compiler.
//   node scripts/build.mjs          published build: engine (lilscript.toml, effort 16) + legacy shader-processing profiles
//   node scripts/build.mjs --dev    development build of the engine only into dist/playcanvaslil.mjs (no search; iteration)
//   node scripts/build.mjs --engine published engine build only, written to dist/playcanvaslil.mjs (keeps other dist files)
//   --entry <file.lil> --out <file.mjs>  with --dev/--engine: build another entry (e.g. a work-in-progress group) to <out>
// A machine-wide lock keeps one compiler job at a time; parallel agents can call this freely.
import {dirname, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync, spawnSync} from 'node:child_process'
import {copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {homedir, tmpdir} from 'node:os'
import {buildPackage, compilerPath} from './compiler-package.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
// Same lock as ~/eddocu-work/playcanvaslil/with-lock and the lanes' lilc wrapper (falls back to tmpdir elsewhere).
const jobDir = resolve(homedir(), 'eddocu-work/playcanvaslil')
const lock = existsSync(jobDir) ? resolve(jobDir, 'compiler.lock') : resolve(tmpdir(), 'playcanvaslil-compiler.lock')
// A lock held by one of our ancestors (`with-lock npm run build`) is ours.
const ancestors = new Set()
for (let p = process.ppid; p > 1 && !ancestors.has(p);) {
  ancestors.add(p)
  p = Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(p)], {encoding:'utf8'}).stdout.trim()) || 0
}
let ownLock = true
const pause = new Int32Array(new SharedArrayBuffer(4))
const t0 = performance.now()
for (;;) {
  try { mkdirSync(lock); writeFileSync(resolve(lock, 'pid'), String(process.pid)); break } catch {
    let owner = 0
    try { owner = Number(readFileSync(resolve(lock, 'pid'), 'utf8')) } catch {}
    if (ancestors.has(owner)) { ownLock = false; break }
    let alive = false
    try { if (owner) { process.kill(owner, 0); alive = true } } catch {}
    if (owner && !alive) { rmSync(lock, {recursive:true, force:true}); continue }
    if (!owner) { try { if (Date.now() - statSync(lock).mtimeMs > 10000) rmSync(lock, {recursive:true, force:true}) } catch {} }
    Atomics.wait(pause, 0, 0, 250)
  }
}
const waited = performance.now() - t0
let status = 0
try {
  const compiler = await compilerPath(root)
  const revision = spawnSync('git', ['-C', resolve(compiler, '../../..'), 'rev-parse', 'HEAD'], {encoding:'utf8'}).stdout.trim()
  if (argv.includes('--dev') || argv.includes('--engine')) {
    const dev = argv.includes('--dev')
    const opt = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null }
    const entry = opt('--entry'), target = resolve(root, opt('--out') ?? 'dist/playcanvaslil.mjs')
    const out = resolve(root, '.tmp', `engine-${dev ? 'dev' : 'prod'}-${process.pid}`)
    rmSync(out, {recursive:true, force:true})
    let config = resolve(root, 'lilscript.toml')
    if (entry) {
      config = resolve(root, '.tmp', `entry-${process.pid}.toml`)
      writeFileSync(config, readFileSync(resolve(root, 'lilscript.toml'), 'utf8').replace(/^public = ".*"$/m, `public = ${JSON.stringify(resolve(root, entry))}`))
    }
    const r = spawnSync(compiler, ['--config', config, '--target', 'js-module', '--mode', dev ? 'development' : 'production', '--out-dir', out],
      {cwd:root, stdio:['ignore', 'inherit', 'pipe'], encoding:'utf8', maxBuffer:1 << 28})
    status = r.status ?? 1
    const err = (r.stderr ?? '').split('\n').filter(l => !(dev && /policy\.tactics/.test(l))).join('\n').trim()
    if (err) console.error(err)
    if (!status) { mkdirSync(dirname(target), {recursive:true}); copyFileSync(resolve(out, 'playcanvaslil.mjs'), target) }
    rmSync(out, {recursive:true, force:true})
    if (entry) rmSync(config, {force:true})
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
  }
} catch (e) { console.error(e.message); status = 1 } finally { if (ownLock) rmSync(lock, {recursive:true, force:true}) }
console.log(`${status ? "FAILED" : "built"} ${argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : "dist/playcanvaslil.mjs"} in ${((performance.now() - t0 - waited) / 1000).toFixed(2)} s${waited > 500 ? ` (waited ${(waited / 1000).toFixed(1)} s for the compiler lock)` : ''}`)
process.exit(status)
