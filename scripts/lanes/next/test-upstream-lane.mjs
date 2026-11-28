// Runs upstream engine tests (unchanged, upstream's mocha options) twice: as upstream, and with the
// lane's converted files redirected to the lane's modules. Prints both pass lists and fails when they
// differ. Until main's test-upstream has a lane option (lane doc, request 5), the lane redirects by
// itself through test/redirect-loader.mjs.
//
//   node scripts/lanes/next/test-upstream-lane.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const out = join(root, '.tmp/lane-next');
mkdirSync(out, { recursive: true });

// upstream file -> lane module serving it, and the upstream tests touching those files
const redirects = [{
    name: 'lane',
    build: 'test/lanes/next/lane-build.mjs',
    files: ['src/scene/gsplat/gsplat-sort-worker.js', 'src/scene/gsplat-unified/gsplat-unified-sort-worker.js']
}];
// every upstream test that mentions gsplat (bundles excluded, as in scripts/test-upstream.mjs)
const tests = readdirSync(join(engine, 'test'), { recursive: true })
    .filter(f => f.endsWith('.test.mjs') && !f.startsWith('bundles/') && readFileSync(join(engine, 'test', f), 'utf8').includes('gsplat'))
    .map(f => `test/${f}`).sort();

function run(label, redirect) {
    const env = {
        ...process.env,
        PLAYCANVASLIL_LANE_NEXT_KERNEL: join(out, 'unified-splat-sorter.mjs'),
        PLAYCANVASLIL_LANE_NEXT_WORKER: join(out, 'sort-worker.js')
    };
    const nodeArgs = ['--expose-gc', '--no-warnings'];
    if (redirect) {
        const cfg = join(out, `redirect-${redirect.name}.json`);
        writeFileSync(cfg, JSON.stringify({ build: join(root, redirect.build), files: redirect.files }));
        env.PLAYCANVASLIL_REDIRECT = cfg;
        nodeArgs.push('--import', join(root, 'test/register-loader.mjs'));
    }
    const report = join(out, `upstream-${label}.json`);
    spawnSync(process.execPath, [...nodeArgs, join(root, 'node_modules/mocha/bin/mocha.js'),
        '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
        '--reporter', 'json', '--reporter-option', `output=${report}`, ...tests], { cwd: engine, env, stdio: ['ignore', 'ignore', 'inherit'] });
    const r = JSON.parse(readFileSync(report, 'utf8'));
    return { passes: r.passes.map(t => t.fullTitle).sort(), failures: r.failures.map(t => `${t.fullTitle}: ${t.err.message}`) };
}

const base = run('baseline', null);
let ok = true;
for (const redirect of redirects) {
    const lane = run('lane', redirect);
    const same = JSON.stringify(lane.passes) === JSON.stringify(base.passes);
    ok &&= same;
    console.log(`${redirect.files.join(', ')}: upstream ${base.passes.length} pass / ${base.failures.length} fail, lane ${lane.passes.length} pass / ${lane.failures.length} fail${same ? ', same pass list' : ', DIFFERENT'}`);
    for (const f of lane.failures) console.log(`  lane failure: ${f}`);
}
process.exit(ok ? 0 : 1);
