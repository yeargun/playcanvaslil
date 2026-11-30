// Differential test: upstream ParticleSystemComponent / ParticleSystemComponentSystem
// (framework/components/particle-system/component.js, system.js) vs the lane's (src/components/particle-system/
// component.lil, system.lil) inside a whole Application with a real (upstream) ParticleEmitter (driver:
// app-differential.mjs).
//
// Each case adds a particle system with seeded options (JSON vectors and curves, Curve/CurveSet instances, nulls,
// the legacy noFog, layers, autoPlay, enabled) and applies a seeded operation list: every public setter, update(dt)
// steps of varied sizes (fixed-step substepping), play/pause/resume/stop/reset, enabling the component and the
// entity, layer composition changes, removal and re-addition, and clone. After every operation the case logs every
// getter, the emitter fields the component reads and writes, the particle stats, the layers' particle counts, the
// component's `set` events, and the calls made on ParticleEmitter.prototype (reset, rebuild, resetMaterial,
// rebuildGraphs, calculateLocalBounds, resetTime, addTime, finishFrame); both sides' logs must be identical.
// A throw is public behaviour: every operation, getter and the component's creation is caught and logged as
// ['throw', label, error constructor name], so a throw on one side must be matched by the same throw on the other.
//
// node test/lanes/components/particle-system.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/particle-system/component.js',
    'src/framework/components/particle-system/system.js'
];

const SCALARS = [
    'enabled', 'autoPlay', 'numParticles', 'lifetime', 'rate', 'rate2', 'startAngle', 'startAngle2', 'loop',
    'preWarm', 'lighting', 'halfLambert', 'intensity', 'depthWrite', 'useFog', 'useTonemap', 'depthSoftening', 'sort',
    'blendType', 'stretch', 'alignToMotion', 'emitterShape', 'emitterRadius', 'emitterRadiusInner',
    'initialVelocity', 'wrap', 'localSpace', 'screenSpace', 'colorMapAsset', 'normalMapAsset', 'meshAsset',
    'renderAsset', 'orientation', 'animTilesX', 'animTilesY', 'animStartFrame', 'animNumFrames', 'animNumAnimations',
    'animIndex', 'randomizeAnimIndex', 'animSpeed', 'animLoop', 'drawOrder'
];
const VECTORS = ['emitterExtents', 'emitterExtentsInner', 'wrapBounds', 'particleNormal'];
const GRAPHS = [
    'localVelocityGraph', 'localVelocityGraph2', 'velocityGraph', 'velocityGraph2', 'rotationSpeedGraph',
    'rotationSpeedGraph2', 'radialSpeedGraph', 'radialSpeedGraph2', 'scaleGraph', 'scaleGraph2', 'colorGraph',
    'colorGraph2', 'alphaGraph', 'alphaGraph2'
];
const CURVE_SETS = new Set(['localVelocityGraph', 'localVelocityGraph2', 'velocityGraph', 'velocityGraph2', 'colorGraph', 'colorGraph2']);
const EMITTER_FIELDS = [
    'numParticles', 'lifetime', 'rate', 'rate2', 'startAngle', 'startAngle2', 'loop', 'preWarm', 'lighting',
    'halfLambert', 'intensity', 'depthWrite', 'useFog', 'useTonemap', 'depthSoftening', 'sort', 'blendType', 'stretch',
    'alignToMotion', 'emitterShape', 'emitterRadius', 'emitterRadiusInner', 'initialVelocity', 'wrap', 'localSpace',
    'screenSpace', 'orientation', 'animTilesX', 'animTilesY', 'animStartFrame', 'animNumFrames', 'animNumAnimations',
    'animIndex', 'randomizeAnimIndex', 'animSpeed', 'animLoop', 'drawOrder', 'simTime', 'simTimeTotal', 'endTime',
    'inTools'
];
const SPIED = ['reset', 'rebuild', 'resetMaterial', 'rebuildGraphs', 'calculateLocalBounds', 'resetTime', 'addTime', 'finishFrame'];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '200';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`particle-system differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec3 } = await import('../../../upstream/engine/src/core/math/vec3.js');
    const { Curve } = await import('../../../upstream/engine/src/core/math/curve.js');
    const { CurveSet } = await import('../../../upstream/engine/src/core/math/curve-set.js');
    const { Layer } = await import('../../../upstream/engine/src/scene/layer.js');
    const { LayerComposition } = await import('../../../upstream/engine/src/scene/composition/layer-composition.js');
    const { ParticleEmitter } = await import('../../../upstream/engine/src/scene/particle-system/particle-emitter.js');

    const calls = [];
    for (const name of SPIED) {
        const original = ParticleEmitter.prototype[name];
        ParticleEmitter.prototype[name] = function (...args) {
            calls.push(name === 'addTime' || name === 'resetTime' ? `${name}(${args.join(',')})` : name);
            return original.apply(this, args);
        };
    }

    // Runs `fn`, logging a throw instead of propagating it; returns false when it threw.
    const attempt = (log, label, fn) => {
        try {
            fn();
            return true;
        } catch (err) {
            log.push(['throw', label, err?.constructor?.name ?? typeof err]);
            return false;
        }
    };
    const read = (fn) => {
        try {
            return fn();
        } catch (err) {
            return ['throw', err?.constructor?.name ?? typeof err];
        }
    };

    const random = rng(0x9a271);
    const bool = () => random() < 0.5;
    const small = () => pick(random, [0, 1, 2, 3, 5, 8]);
    const num = () => pick(random, [0, 0.5, 1, 2, 3.25, random() * 10, -1]);
    const keys = () => pick(random, [[0, 0], [0, 1, 1, 0], [0, random(), 0.5, random(), 1, random()]]);
    const curveData = () => ({ type: pick(random, [0, 1, 2, 4]), keys: keys() });
    const curveSetData = () => ({ type: pick(random, [0, 1, 2]), keys: [keys(), keys(), keys()] });
    const curve = () => pick(random, [null, curveData(), new Curve(keys())]);
    const curveSet = () => pick(random, [null, curveSetData(), new CurveSet([keys(), keys(), keys()])]);
    const vec = () => (bool() ? [random(), random() * 2, random() * 3] : new Vec3(random(), random(), random()));
    const layerIds = () => pick(random, [[0], [0, 100], [100], [], [0, 1, 100]]);

    console.error = () => {};
    console.warn = () => {};

    const setters = [
        p => { p.autoPlay = bool(); },
        p => { p.numParticles = small() + 1; },
        p => { p.lifetime = num() + 1; },
        p => { p.rate = num(); },
        p => { p.rate2 = pick(random, [null, num()]); },
        p => { p.startAngle = num() * 30; },
        p => { p.startAngle2 = pick(random, [null, num() * 30]); },
        p => { p.loop = bool(); },
        p => { p.preWarm = bool(); },
        p => { p.lighting = bool(); },
        p => { p.halfLambert = bool(); },
        p => { p.intensity = num(); },
        p => { p.depthWrite = bool(); },
        p => { p.useFog = bool(); },
        p => { p.noFog = bool(); },
        p => { p.useTonemap = bool(); },
        p => { p.depthSoftening = pick(random, [0, 0, 0.5, 1]); },
        p => { p.sort = pick(random, [0, 1, 2, 3]); },
        p => { p.blendType = pick(random, [0, 1, 2, 3, 4]); },
        p => { p.stretch = num(); },
        p => { p.alignToMotion = bool(); },
        p => { p.emitterShape = pick(random, [0, 1]); },
        p => { p.emitterExtents = new Vec3(random(), random(), random()); },
        p => { p.emitterExtentsInner = new Vec3(random(), random(), random()); },
        p => { p.emitterRadius = num(); },
        p => { p.emitterRadiusInner = num(); },
        p => { p.initialVelocity = num(); },
        p => { p.wrap = bool(); },
        p => { p.wrapBounds = new Vec3(random(), random(), random()); },
        p => { p.localSpace = bool(); },
        p => { p.screenSpace = bool(); },
        p => { p.orientation = pick(random, [0, 1, 2]); },
        p => { p.particleNormal = new Vec3(0, random(), 1); },
        p => { const g = pick(random, GRAPHS); p[g] = CURVE_SETS.has(g) ? pick(random, [null, new CurveSet([keys(), keys(), keys()])]) : pick(random, [null, new Curve(keys())]); },
        p => { p.animTilesX = small() + 1; },
        p => { p.animTilesY = small() + 1; },
        p => { p.animStartFrame = small(); },
        p => { p.animNumFrames = small() + 1; },
        p => { p.animNumAnimations = small() + 1; },
        p => { p.animIndex = small(); },
        p => { p.randomizeAnimIndex = bool(); },
        p => { p.animSpeed = num(); },
        p => { p.animLoop = bool(); },
        p => { p.layers = layerIds(); },
        p => { p.drawOrder = small(); },
        p => { p.colorMapAsset = pick(random, [null, 12345]); },
        p => { p.meshAsset = null; }
    ];

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        app.graphicsDevice.disableParticleSystem = !bool() && random() < 0.2;
        const log = [];
        calls.length = 0;

        const extraLayer = new Layer({ id: 100, name: 'extra' });
        if (bool()) app.scene.layers.push(extraLayer);

        const entity = new Entity('particles', app);
        app.root.addChild(entity);

        const options = {};
        if (bool()) options.autoPlay = bool();
        if (bool()) options.numParticles = small() + 1;
        if (bool()) options.lifetime = num() + 1;
        if (bool()) options.rate = num();
        if (bool()) options.rate2 = pick(random, [null, num()]);
        if (bool()) options.loop = bool();
        if (bool()) options.lighting = bool();
        if (bool()) options.depthSoftening = pick(random, [0, 1]);
        if (bool()) options.blendType = pick(random, [0, 1, 2]);
        if (bool()) options.emitterExtents = vec();
        if (bool()) options.wrapBounds = vec();
        if (bool()) options.particleNormal = vec();
        if (random() < 0.3) options.noFog = bool();
        if (random() < 0.3) options.useFog = bool();
        if (bool()) options.useTonemap = bool();
        for (const g of GRAPHS) if (random() < 0.2) options[g] = CURVE_SETS.has(g) ? curveSet() : curve();
        if (bool()) options.layers = layerIds();
        if (bool()) options.enabled = bool();
        if (random() < 0.2) options.mesh = pick(random, [null, 54321]);

        const watch = (p) => {
            p.on('set', (name, oldValue, newValue) => { log.push(['set', name, oldValue, newValue]); });
        };
        const add = () => attempt(log, 'add', () => {
            const p = entity.addComponent('particlesystem', { ...options });
            watch(p);
        });
        add();

        const graph = (g) => {
            if (g === null || g === undefined) return g;
            if (g instanceof CurveSet) return ['set', g.type, g.curves.map(k => [k.type, ...k.keys.flat()])];
            return ['curve', g.type, ...g.keys.flat()];
        };
        const v3 = v => (v ? [v.x, v.y, v.z] : v);
        const layerCounts = () => app.scene.layers.layerList.map(layer => [layer.id, layer.meshInstances.length, layer.requiresLightCube]);
        const snapshot = (label) => {
            const p = entity.particlesystem;
            if (p) {
                log.push(['get', label, ...SCALARS.map(name => read(() => p[name])),
                    ...VECTORS.map(name => read(() => v3(p[name]))), ...GRAPHS.map(name => read(() => graph(p[name]))),
                    read(() => p.mesh ?? null), read(() => [...p.layers]), read(() => p.isPlaying()), p._paused]);
                const e = p.emitter;
                if (e) {
                    log.push(['emitter', ...EMITTER_FIELDS.map(name => e[name]), ...VECTORS.map(name => read(() => v3(e[name]))),
                        ...GRAPHS.map(name => e[name] === p[name]), e.mesh ?? null, read(() => e.meshInstance.visible),
                        read(() => e.material.blendType), e.camera === null]);
                }
            }
            const stats = app.stats.particles;
            // _frameTime sums wall-clock now() deltas, so only its validity is deterministic
            log.push(['stats', stats._updatesPerFrame, Number.isFinite(stats._frameTime) && stats._frameTime >= 0]);
            log.push(['layers', layerCounts()]);
            log.push(['calls', ...calls]);
            calls.length = 0;
        };
        snapshot('init');

        const ops = pick(random, [4, 8, 12, 20]);
        for (let o = 0; o < ops; o++) {
            const p = entity.particlesystem;
            const r = Math.floor(random() * 14);
            const label = `op${r}`;
            attempt(log, label, () => {
                if (p && r <= 4) pick(random, setters)(p);
                else if (r === 5 || r === 6) app.systems.fire('update', pick(random, [0, 1 / 60, 1 / 30, 0.1, 0.5, 2]));
                else if (p && r === 7) pick(random, [() => p.play(), () => p.pause(), () => p.resume(), () => p.stop(), () => p.reset(), () => p.unpause(), () => p.setInTools()])();
                else if (r === 8) {
                    if (app.scene.layers.getLayerById(100)) app.scene.layers.remove(extraLayer);
                    else app.scene.layers.push(extraLayer);
                } else if (r === 9) {
                    const comp = new LayerComposition('replacement');
                    for (const layer of app.scene.layers.layerList) if (bool()) comp.push(layer);
                    app.scene.layers = comp;
                } else if (p && r === 10) p.enabled = !p.enabled;
                else if (r === 11) entity.enabled = !entity.enabled;
                else if (p && r === 12) {
                    const copy = entity.clone();
                    try {
                        app.root.addChild(copy);
                        const q = copy.particlesystem;
                        log.push(['clone', ...SCALARS.map(name => read(() => q[name])),
                            ...VECTORS.map(name => read(() => v3(q[name]))), ...VECTORS.map(name => read(() => q[name] === p[name])),
                            ...GRAPHS.map(name => read(() => graph(q[name]))),
                            ...GRAPHS.map(name => read(() => q[name] !== null && q[name] === p[name])),
                            read(() => [...q.layers]), read(() => q.layers === p.layers)]);
                    } finally {
                        copy.destroy();
                    }
                } else if (p && r === 13) entity.removeComponent('particlesystem');
                else if (!p && r === 13) add();
            });
            snapshot(label);
        }

        attempt(log, 'destroy', () => app.destroy());
        log.push(['calls', ...calls]);
        process.stdout.write(`${encode(log)}\n`);
        jsdomTeardown();
    }
}
