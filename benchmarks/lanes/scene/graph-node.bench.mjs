// Upstream vs lane: GraphNode transform sync. Each side runs in its own process (a fresh JIT per side, so
// neither side's type feedback leaks into the other); the driver alternates 2N processes and reports, per case,
// the median over processes of each process's median-of-rounds, and the minimum over processes (minRatio).
//   node benchmarks/lanes/scene/graph-node.bench.mjs [<lane module>] [--procs N] [--rounds N]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
const rounds = +flag('--rounds', 21);
const procs = +flag('--procs', 7);
const sideArg = flag('--side', null);
const modulePath = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? '.tmp/lane-scene/lane.mjs';
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

if (!sideArg) {
    const self = new URL(import.meta.url).pathname;
    const runs = { up: [], lane: [] };
    for (let p = 0; p < procs; p++) {
        for (const side of p % 2 ? ['lane', 'up'] : ['up', 'lane']) {
            const r = spawnSync(process.execPath, [self, modulePath, '--side', side, '--rounds', String(rounds)], { encoding: 'utf8' });
            if (r.status !== 0) throw new Error(r.stderr);
            runs[side].push(JSON.parse(r.stdout));
        }
    }
    const rows = Object.keys(runs.up[0]).map((name) => {
        const u = median(runs.up.map((r) => r[name])), l = median(runs.lane.map((r) => r[name]));
        // the minimum over processes is the number that counts on a loaded machine (brief: "never worse")
        const um = Math.min(...runs.up.map((r) => r[name])), lm = Math.min(...runs.lane.map((r) => r[name]));
        return { case: name, upstreamMs: +u.toFixed(3), laneMs: +l.toFixed(3), ratio: +(l / u).toFixed(3),
            upstreamMinMs: +um.toFixed(3), laneMinMs: +lm.toFixed(3), minRatio: +(lm / um).toFixed(3) };
    });
    console.table(rows);
    console.log(JSON.stringify({ node: process.version, procs, rounds, rows }));
    process.exit(0);
}

const lib = sideArg === 'up'
    ? await import('../../../test/lanes/scene/upstream-core.mjs')
    : await import(pathToFileURL(resolve(modulePath)).href);

// A tree with the given fan-out per level; returns all nodes (root first).
function tree(fanout) {
    const root = new lib.GraphNode('root');
    root._enabledInHierarchy = true;
    const all = [root];
    let level = [root];
    for (const f of fanout) {
        const next = [];
        for (const p of level) {
            for (let i = 0; i < f; i++) {
                const n = new lib.GraphNode();
                n.setLocalPosition(i * 0.5, 1, -i);
                n.setLocalEulerAngles(i, i * 2, 0);
                n.setLocalScale(1, 1 + (i & 3) * 0.25, 1);
                p.addChild(n);
                next.push(n);
            }
        }
        all.push(...next);
        level = next;
    }
    root.syncHierarchy();
    return all;
}
function chain(depth) {
    const all = [new lib.GraphNode('root')];
    all[0]._enabledInHierarchy = true;
    for (let i = 1; i < depth; i++) {
        const n = new lib.GraphNode();
        n.setLocalPosition(0, 0.1, 0);
        n.setLocalEulerAngles(0, 1, 0);
        all[i - 1].addChild(n);
        all.push(n);
    }
    return all;
}

let tick = 0;
const cases = {
    'sync 10k, all dirty': [() => tree([100, 99]), (all) => {
        const t = ++tick * 0.001;
        for (let i = 1; i < all.length; i++) all[i].setLocalPosition(t, i * 0.001, 0);
        all[0].syncHierarchy();
    }],
    'sync 100k, all dirty': [() => tree([10, 100, 99]), (all) => {
        const t = ++tick * 0.001;
        for (let i = 1; i < all.length; i++) all[i].setLocalPosition(t, i * 0.001, 0);
        all[0].syncHierarchy();
    }],
    'sync 100k, 1% dirty': [() => tree([10, 100, 99]), (all) => {
        const t = ++tick * 0.001;
        for (let i = 1; i < all.length; i += 100) all[i].setLocalPosition(t, i * 0.001, 0);
        all[0].syncHierarchy();
    }],
    'rotateLocal 5k + getPosition 10k': [() => tree([100, 99]), (all) => {
        for (let i = 1; i < all.length; i += 2) all[i].rotateLocal(0, 1, 0);
        let s = 0;
        for (let i = 1; i < all.length; i++) s += all[i].getPosition().x;
        return s;
    }],
    'chain 1000: dirtify root, leaf getWorldTransform x100': [() => chain(1000), (all) => {
        for (let k = 0; k < 100; k++) {
            all[0].setLocalPosition(k, 0, 0);
            all[all.length - 1].getWorldTransform();
        }
    }],
    'setPosition + setEulerAngles 10k (parented)': [() => tree([100, 99]), (all) => {
        const t = ++tick;
        for (let i = 101; i < all.length; i++) {
            all[i].setPosition(t, i * 0.01, 1);
            all[i].setEulerAngles(0, t, 0);
        }
    }]
};

const out = {};
for (const [name, [build, step]] of Object.entries(cases)) {
    const state = build();
    for (let i = 0; i < 5; i++) step(state);
    const t = [];
    for (let r = 0; r < rounds; r++) { const t0 = performance.now(); step(state); t.push(performance.now() - t0); }
    out[name] = median(t);
}
console.log(JSON.stringify(out));
