// Upstream vs lane: StandardMaterial hot paths on one jsdom null-device app.
//   - update: property writes + `update()` (uniform values, dirty bookkeeping) on 2,000 materials
//   - setParameters: uniform upload of updated materials into the device scope
//   - variantHit: `getShaderVariant` with the program already cached (options build + key + library lookup)
//   - variantMiss: `getShaderVariant` on settings never seen (options, generation, processing)
// Each side runs in its own process (fresh JIT); the driver alternates 2N processes and reports per case the
// median of process medians and the minimum over processes (minRatio, the number that counts on a loaded Mac).
//   node benchmarks/lanes/shaderlib/materials.bench.mjs [<lane module>] [--procs N] [--rounds N]
// The lane module defaults to the leaves build (`node test/lanes/shaderlib/leaves.test.mjs` writes it).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2);
const flag = (name, d) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
const rounds = +flag('--rounds', 15);
const procs = +flag('--procs', 5);
const sideArg = flag('--side', null);
const modulePath = path.resolve(root, args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? '.tmp/shaderlib-leaves/out/leaves.mjs');
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

if (!sideArg) {
    const self = fileURLToPath(import.meta.url);
    const runs = { up: [], lane: [] };
    for (let p = 0; p < procs; p++) {
        for (const side of p % 2 ? ['lane', 'up'] : ['up', 'lane']) {
            const r = spawnSync(process.execPath, [self, modulePath, '--side', side, '--rounds', String(rounds)], { encoding: 'utf8', cwd: root });
            if (r.status !== 0) throw new Error(r.stderr);
            runs[side].push(JSON.parse(r.stdout.trim().split('\n').pop()));
        }
    }
    const rows = Object.keys(runs.up[0]).map((name) => {
        const u = median(runs.up.map((r) => r[name])), l = median(runs.lane.map((r) => r[name]));
        const um = Math.min(...runs.up.map((r) => r[name])), lm = Math.min(...runs.lane.map((r) => r[name]));
        return { case: name, upstreamMs: +u.toFixed(3), laneMs: +l.toFixed(3), ratio: +(l / u).toFixed(3),
            upstreamMinMs: +um.toFixed(3), laneMinMs: +lm.toFixed(3), minRatio: +(lm / um).toFixed(3) };
    });
    console.table(rows);
    console.log(JSON.stringify({ node: process.version, build: path.relative(root, modulePath), procs, rounds, rows }));
    process.exit(0);
}

const engine = path.join(root, 'upstream/engine');
const load = p => import(pathToFileURL(path.join(engine, p)).href);
const { jsdomSetup } = await load('test/jsdom.mjs');
// silence debug output (the bench measures the work, not console I/O)
for (const k of ['log', 'warn', 'error', 'info', 'debug']) console[k] = () => {};
jsdomSetup();

// Upstream is the shipped release build (`playcanvas` 2.24.3 `build/playcanvas.mjs`, debug stripped), with its own
// app and null device. Our side runs on the upstream src app and device (test/app.mjs, debug code included), so
// the device-side work it reaches (scope uniforms, shader processing) is the slower debug flavour: conservative.
let lib, device, scene, gc, sc, Texture, VertexFormat;
if (sideArg === 'up') {
    const pc = await import(pathToFileURL(path.join(root, 'node_modules/playcanvas/build/playcanvas.mjs')).href);
    const canvas = document.createElement('canvas');
    const app = new pc.Application(canvas, { graphicsDevice: new pc.NullGraphicsDevice(canvas) });
    ({ graphicsDevice: device, scene } = app);
    lib = pc; gc = pc; sc = pc; Texture = pc.Texture; VertexFormat = pc.VertexFormat;
} else {
    const { createApp } = await load('test/app.mjs');
    gc = await load('src/platform/graphics/constants.js');
    sc = await load('src/scene/constants.js');
    ({ Texture } = await load('src/platform/graphics/texture.js'));
    ({ VertexFormat } = await load('src/platform/graphics/vertex-format.js'));
    const app = createApp();
    ({ graphicsDevice: device, scene } = app);
    lib = await import(pathToFileURL(modulePath).href);
    const own = lib.shaderChunksGLSL && lib.shaderChunksWGSL;
    const { shaderChunksGLSL } = own ? lib : await load('src/scene/shader-lib/glsl/collections/shader-chunks-glsl.js');
    const { shaderChunksWGSL } = own ? lib : await load('src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js');
    lib.ShaderChunks.get(device, gc.SHADERLANGUAGE_GLSL).add(shaderChunksGLSL);
    lib.ShaderChunks.get(device, gc.SHADERLANGUAGE_WGSL).add(shaderChunksWGSL);
    lib.setProgramLibrary(device, new lib.ProgramLibrary(device));
}

const tex = new Texture(device, { name: 't', width: 4, height: 4 });
const format = new VertexFormat(device, [
    { semantic: gc.SEMANTIC_POSITION, components: 3, type: gc.TYPE_FLOAT32 },
    { semantic: gc.SEMANTIC_NORMAL, components: 3, type: gc.TYPE_FLOAT32 },
    { semantic: gc.SEMANTIC_TEXCOORD0, components: 2, type: gc.TYPE_FLOAT32 }
]);
// the release build does not export CameraShaderParams: take a camera component's
const camera = sideArg === 'up' ? (() => {
    const e = new lib.Entity();
    e.addComponent('camera');
    return e.camera.camera.shaderParams;
})() : new lib.CameraShaderParams();
const params = objDefs => ({ device, scene, objDefs, pass: sc.SHADER_FORWARD, lightList: { slots: [] }, vertexFormat: format, cameraShaderParams: camera });

const materials = Array.from({ length: 2000 }, () => new lib.StandardMaterial());
let tick = 0;

function update() {
    tick++;
    for (let i = 0; i < materials.length; i++) {
        const m = materials[i];
        m.diffuse.set((i & 7) / 7, ((tick + i) & 3) / 3, 0.5);
        m.metalness = (i % 10) / 10;
        m.gloss = ((tick + i) % 5) / 5;
        m.useMetalness = (i & 1) === 1;
        m.opacity = 1 - (i & 3) * 0.1;
        m.diffuseMap = i % 3 === 0 ? tex : null;
        m.update();
    }
}

function setParameters() {
    for (let i = 0; i < materials.length; i++) materials[i].setParameters(device);
}

const hitMaterial = new lib.StandardMaterial();
hitMaterial.diffuseMap = tex;
hitMaterial.useMetalness = true;
hitMaterial.update();
const hitParams = params(0);
hitMaterial.getShaderVariant(hitParams);
let sink = 0;
function variantHit() {
    for (let i = 0; i < 1000; i++) sink += hitMaterial.getShaderVariant(hitParams) ? 1 : 0;
}

// distinct settings per call: emissive/normal maps and object defines walk a space bigger than the run
let missIndex = 0;
function variantMiss() {
    for (let i = 0; i < 20; i++) {
        const k = missIndex++;
        const m = new lib.StandardMaterial();
        m.diffuseMap = k & 1 ? tex : null;
        m.normalMap = k & 2 ? tex : null;
        m.emissiveMap = k & 4 ? tex : null;
        m.aoMap = k & 8 ? tex : null;
        m.useMetalness = (k & 16) !== 0;
        m.glossInvert = (k & 32) !== 0;
        m.alphaTest = (k >> 6) / 1024;
        m.update();
        sink += m.getShaderVariant(params(k & 0xff)) ? 1 : 0;
    }
}

const cases = { update, setParameters, variantHit, variantMiss };
for (const fn of Object.values(cases)) for (let w = 0; w < 3; w++) fn();
const out = {};
for (const [name, fn] of Object.entries(cases)) {
    const times = [];
    for (let r = 0; r < rounds; r++) {
        const t0 = performance.now();
        fn();
        times.push(performance.now() - t0);
    }
    out[name] = median(times);
}
if (sink < 0) out.sink = sink;
process.stdout.write(JSON.stringify(out) + '\n');
