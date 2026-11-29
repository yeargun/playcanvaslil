// Differential test: upstream LightComponent / LightComponentSystem (framework/components/light/component.js,
// system.js) vs the lane's (src/components/light/component.lil, system.lil) inside a whole Application (driver:
// app-differential.mjs).
//
// Each case adds a light with seeded options (every type string including the 'point' alias and unknown strings,
// colors and cookie scales/offsets as arrays or objects, out-of-range biases, cascades, samples and bake areas,
// mask bits, layers, the deprecated 'enable') and applies a seeded operation list: every public setter, layer
// additions and removals on the composition, a replaced composition, enabling the component and the entity,
// removal and re-addition, and clone. After every operation the case logs every getter, the scene light's type,
// mask, cookie transform and layer count, and the light count of each layer; both sides' logs must be identical.
//
// node test/lanes/components/light.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/light/component.js',
    'src/framework/components/light/system.js'
];

const GETTERS = [
    'enabled', 'type', 'intensity', 'luminance', 'shape', 'affectSpecularity', 'castShadows', 'shadowDistance',
    'shadowIntensity', 'shadowResolution', 'shadowBias', 'numCascades', 'cascadeBlend', 'bakeNumSamples', 'bakeArea',
    'cascadeDistribution', 'normalOffsetBias', 'range', 'innerConeAngle', 'outerConeAngle', 'falloffMode',
    'shadowType', 'vsmBlurSize', 'vsmBlurMode', 'vsmBias', 'cookieIntensity', 'cookieFalloff', 'cookieChannel',
    'cookieAngle', 'shadowUpdateMode', 'mask', 'affectDynamic', 'affectLightmapped', 'bake', 'bakeDir', 'isStatic',
    'shadowSamples', 'shadowBlockerSamples', 'penumbraSize', 'penumbraFalloff', 'volumetricScattering'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '400';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`light differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Color } = await import('../../../upstream/engine/src/core/math/color.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { Layer } = await import('../../../upstream/engine/src/scene/layer.js');
    const { LayerComposition } = await import('../../../upstream/engine/src/scene/composition/layer-composition.js');

    const random = rng(0x11647);
    const type = () => pick(random, ['directional', 'omni', 'point', 'spot', 'spot', 'area', '']);
    const unit = () => pick(random, [0, 0.25, 0.5, 1, random(), -0.5, 1.5, 3]);
    const count = () => pick(random, [0, 1, 2, 2.7, 3, 4, 5, 300, -1]);
    const angle = () => pick(random, [0, 15, 45, 90, 180, 200, random() * 360]);
    const bool = () => random() < 0.5;
    const color = () => (bool() ? [random(), random(), random()] : new Color(random(), random(), random()));
    const vec = () => pick(random, [[random() * 4, random() * 4], new Vec2(random() * 4, random() * 4), null]);
    const layerIds = () => pick(random, [[0], [1], [0, 1], [1, 100], [], [100, 101]]);

    console.error = () => {};
    console.warn = () => {};

    const setters = [
        l => { l.type = type(); },
        l => { l.color = new Color(random(), random(), random()); },
        l => { l.intensity = unit() * 4; },
        l => { l.luminance = random() * 1000; },
        l => { l.shape = pick(random, [0, 1, 2, 3]); },
        l => { l.affectSpecularity = bool(); },
        l => { l.castShadows = bool(); },
        l => { l.shadowDistance = random() * 100; },
        l => { l.shadowIntensity = unit(); },
        l => { l.shadowResolution = pick(random, [256, 512, 1024]); },
        l => { l.shadowBias = unit(); },
        l => { l.numCascades = count(); },
        l => { l.cascadeBlend = unit(); },
        l => { l.bakeNumSamples = count(); },
        l => { l.bakeArea = angle(); },
        l => { l.cascadeDistribution = unit(); },
        l => { l.normalOffsetBias = unit(); },
        l => { l.range = random() * 50; },
        l => { l.innerConeAngle = angle(); },
        l => { l.outerConeAngle = angle(); },
        l => { l.falloffMode = pick(random, [0, 1]); },
        l => { l.shadowType = pick(random, [0, 2, 3, 5]); },
        l => { l.vsmBlurSize = pick(random, [1, 11, 25]); },
        l => { l.vsmBlurMode = pick(random, [0, 1]); },
        l => { l.vsmBias = unit(); },
        l => { l.cookieIntensity = unit(); },
        l => { l.cookieFalloff = bool(); },
        l => { l.cookieChannel = pick(random, ['r', 'g', 'rgb', 'a']); },
        l => { l.cookieAngle = angle(); },
        l => { l.cookieScale = bool() ? new Vec2(random() * 3, random() * 3) : null; },
        l => { l.cookieOffset = bool() ? new Vec2(random(), random()) : null; },
        l => { l.shadowUpdateMode = pick(random, [0, 1, 2]); },
        l => { l.mask = Math.floor(random() * 8); },
        l => { l.affectDynamic = bool(); },
        l => { l.affectLightmapped = bool(); },
        l => { l.bake = bool(); },
        l => { l.bakeDir = bool(); },
        l => { l.isStatic = bool(); },
        l => { l.layers = layerIds(); },
        l => { l.shadowSamples = pick(random, [1, 16, 32]); },
        l => { l.penumbraSize = random() * 4; },
        l => { l.volumetricScattering = unit(); }
    ];

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        const v2 = v => (v ? [v.x, v.y] : v);

        const extraLayer = new Layer({ id: 100, name: 'extra' });
        if (bool()) app.scene.layers.push(extraLayer);

        const entity = new Entity('light', app);
        app.root.addChild(entity);

        const options = {};
        if (bool()) options.type = type();
        if (bool()) options.color = color();
        if (bool()) options.intensity = unit() * 4;
        if (bool()) options.castShadows = bool();
        if (bool()) options.shadowBias = unit();
        if (bool()) options.numCascades = count();
        if (bool()) options.bakeNumSamples = count();
        if (bool()) options.bakeArea = angle();
        if (bool()) options.range = random() * 50;
        if (bool()) options.innerConeAngle = angle();
        if (bool()) options.outerConeAngle = angle();
        if (bool()) options.cookieAngle = angle();
        if (bool()) options.cookieScale = vec();
        if (bool()) options.cookieOffset = vec();
        if (bool()) options.mask = Math.floor(random() * 8);
        if (bool()) options.affectDynamic = bool();
        if (bool()) options.affectLightmapped = bool();
        if (bool()) options.bake = bool();
        if (bool()) options.layers = layerIds();
        if (random() < 0.15) options.enable = bool();
        else if (bool()) options.enabled = bool();

        const add = () => entity.addComponent('light', { ...options });
        add();

        const layerCounts = () => app.scene.layers.layerList.map(layer => [layer.id, layer._lightsSet.size]);
        const snapshot = (label) => {
            const l = entity.light;
            if (l) {
                log.push(['get', label, ...GETTERS.map(name => l[name])]);
                const lt = l.light;
                log.push(['light', l.color.r, l.color.g, l.color.b, v2(l.cookieScale), v2(l.cookieOffset), [...l.layers],
                    lt.type, lt.mask, lt.cookieTransform ? [lt.cookieTransform.x, lt.cookieTransform.y, lt.cookieTransform.z, lt.cookieTransform.w] : null,
                    lt.layers.size]);
            }
            log.push(['layers', layerCounts()]);
        };
        snapshot('init');

        const ops = pick(random, [3, 6, 10, 16]);
        for (let o = 0; o < ops; o++) {
            const l = entity.light;
            const r = Math.floor(random() * 10);
            const label = `op${r}`;
            if (l && r <= 3) pick(random, setters)(l);
            else if (r === 4) {
                if (app.scene.layers.getLayerById(100)) app.scene.layers.remove(extraLayer);
                else app.scene.layers.push(extraLayer);
            } else if (r === 5) {
                const comp = new LayerComposition('replacement');
                for (const layer of app.scene.layers.layerList) if (bool()) comp.push(layer);
                app.scene.layers = comp;
            } else if (l && r === 6) l.enabled = !l.enabled;
            else if (r === 7) entity.enabled = !entity.enabled;
            else if (l && r === 8) {
                const copy = entity.clone();
                app.root.addChild(copy);
                const cl = copy.light;
                log.push(['clone', ...GETTERS.map(name => cl[name]), cl.color.r, cl.color.g, cl.color.b, v2(cl.cookieScale),
                    v2(cl.cookieOffset), [...cl.layers], cl.color === l.color, cl.layers === l.layers]);
                copy.destroy();
            } else if (l && r === 9) entity.removeComponent('light');
            else if (!l && r === 9) add();
            snapshot(label);
        }

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
