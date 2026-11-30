// Differential test: upstream (legacy) AnimationComponent / AnimationComponentSystem
// (framework/components/animation/component.js, system.js) vs the lane's (src/components/animation/component.lil,
// system.lil) inside a whole Application (driver: app-differential.mjs).
//
// Each case builds a model graph under the entity (a root with nodes 'a' and 'b' under it) and fixture animations of
// one kind: JSON `Animation`s with seeded keys (played by skeletons) or GLB `AnimTrack`s with seeded position and
// rotation curves and embedded events (played by the evaluator). The animations reach the component through the
// `animations` dictionary or through animation assets (in the registry, or added later and bound by id), and a seeded
// operation list applies play with and without blending (including unknown names), update steps of seeded length,
// speed (negative and zero too), loop, currentTime, enabling the component and the entity, setModel, replacing the
// dictionary or the assets, changing and removing an asset, clone, and removal and re-addition. After every
// operation the case logs every getter, the dictionary and index keys, the events fired and the local transforms of
// both animated nodes; both sides' logs must be identical. A getter or operation that throws (upstream's `duration`
// does when `currAnim` names no animation) is logged as ['throw', error class], so a throw on one side must be the
// same throw on the other.
//
// node test/lanes/components/animation.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/animation/component.js',
    'src/framework/components/animation/system.js'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '300';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`animation differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const src = '../../../upstream/engine/src/';
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import(`${src}framework/entity.js`);
    const { Asset } = await import(`${src}framework/asset/asset.js`);
    const { GraphNode } = await import(`${src}scene/graph-node.js`);
    const { Model } = await import(`${src}scene/model.js`);
    const { Animation, AnimationKey, AnimationNode } = await import(`${src}scene/animation/animation.js`);
    const { Vec3 } = await import(`${src}core/math/vec3.js`);
    const { Quat } = await import(`${src}core/math/quat.js`);
    const { INTERPOLATION_LINEAR, INTERPOLATION_STEP } = await import(`${src}framework/anim/constants.js`);
    const { AnimCurve } = await import(`${src}framework/anim/evaluator/anim-curve.js`);
    const { AnimData } = await import(`${src}framework/anim/evaluator/anim-data.js`);
    const { AnimEvents } = await import(`${src}framework/anim/evaluator/anim-events.js`);
    const { AnimTrack } = await import(`${src}framework/anim/evaluator/anim-track.js`);

    const random = rng(0xa417);
    const bool = () => random() < 0.5;
    const NAMES = ['walk', 'run', 'idle'];

    console.error = () => {};
    console.warn = () => {};

    // the value of `fn`, or the class of the error it throws
    const attempt = (fn) => {
        try {
            return fn();
        } catch (e) {
            return ['throw', e?.constructor?.name ?? typeof e];
        }
    };

    const quat = () => new Quat().setFromEulerAngles(random() * 360, random() * 360, random() * 360);

    const jsonAnimation = (name) => {
        const anim = new Animation();
        anim.name = name;
        const keyCount = pick(random, [1, 2, 3, 5]);
        anim.duration = pick(random, [0.5, 1, 2.25, random() * 3 + 0.1]);
        for (const nodeName of ['a', 'b', 'missing']) {
            const node = new AnimationNode();
            node._name = nodeName;
            for (let k = 0; k < keyCount; k++) {
                const time = keyCount === 1 ? 0 : anim.duration * k / (keyCount - 1);
                node._keys.push(new AnimationKey(time, new Vec3(random() * 4 - 2, random() * 4 - 2, random() * 4 - 2),
                    quat(), new Vec3(random() + 0.5, random() + 0.5, random() + 0.5)));
            }
            anim.addNode(node);
        }
        return anim;
    };

    const glbTrack = (name) => {
        const duration = pick(random, [0.5, 1, 2, random() * 3 + 0.1]);
        const keyCount = pick(random, [2, 3, 4]);
        const times = [];
        for (let k = 0; k < keyCount; k++) times.push(duration * k / (keyCount - 1));
        const positions = [];
        const rotations = [];
        for (let k = 0; k < keyCount; k++) {
            positions.push(random() * 4 - 2, random() * 4 - 2, random() * 4 - 2);
            const q = quat();
            rotations.push(q.x, q.y, q.z, q.w);
        }
        const curves = [
            new AnimCurve([{ entityPath: ['a'], component: 'graph', propertyPath: ['localPosition'] }], 0, 0,
                pick(random, [INTERPOLATION_LINEAR, INTERPOLATION_STEP])),
            new AnimCurve([{ entityPath: ['b'], component: 'graph', propertyPath: ['localRotation'] }], 0, 1,
                INTERPOLATION_LINEAR)
        ];
        const events = new AnimEvents([
            { time: duration * random(), name: 'evtA' },
            { time: duration * random(), name: 'evtB', value: 7 }
        ]);
        return new AnimTrack(name, duration, [new AnimData(1, times)], [new AnimData(3, positions), new AnimData(4, rotations)],
            curves, events);
    };

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];

        const glb = bool();
        const makeAnim = name => (glb ? glbTrack(name) : jsonAnimation(name));

        const entity = new Entity('animated', app);
        app.root.addChild(entity);
        const makeModel = () => {
            const root = new GraphNode('modelroot');
            const a = new GraphNode('a');
            const b = new GraphNode('b');
            root.addChild(a);
            a.addChild(b);
            entity.addChild(root);
            const model = new Model();
            model.graph = root;
            return model;
        };
        const models = [makeModel(), makeModel()];

        const assets = NAMES.map((name) => {
            const asset = new Asset(name, 'animation', null);
            asset.resource = makeAnim(name);
            return asset;
        });
        const registered = new Set();
        const register = (asset) => {
            if (!registered.has(asset)) {
                registered.add(asset);
                app.assets.add(asset);
            }
        };

        const dict = () => {
            const d = {};
            for (const name of NAMES) if (bool()) d[name] = makeAnim(name);
            return d;
        };
        const assetList = () => {
            const list = [];
            for (const asset of assets) {
                if (!bool()) continue;
                if (bool()) register(asset);
                list.push(bool() ? asset : asset.id);
            }
            return list;
        };

        const options = {};
        if (bool()) options.activate = bool();
        if (random() < 0.3) options.enabled = bool();
        if (bool()) options.loop = bool();
        if (bool()) options.speed = pick(random, [1, 0.5, 2, -1, 0]);
        if (bool()) options.assets = assetList();

        const listen = (comp) => {
            comp.on('evtA', e => log.push(['evtA', e.time]));
            comp.on('evtB', e => log.push(['evtB', e.time, e.value]));
        };
        const add = () => {
            entity.addComponent('animation', { ...options });
            listen(entity.animation);
            if (bool()) entity.animation.setModel(pick(random, models));
            if (bool()) entity.animation.animations = dict();
        };
        add();

        const transform = (node) => {
            const p = node.getLocalPosition();
            const r = node.getLocalRotation();
            const s = node.getLocalScale();
            return [p.x, p.y, p.z, r.x, r.y, r.z, r.w, s.x, s.y, s.z];
        };
        const snapshot = (label) => {
            const anim = entity.animation;
            if (anim) {
                const clips = () => anim.animEvaluator?.clips.map(cl => [cl.name, cl.time, cl.speed, cl.loop, cl.blendWeight]) ?? null;
                log.push(['get', label, ...[
                    () => anim.enabled, () => anim.currAnim, () => anim.prevAnim, () => anim.playing ?? false,
                    () => anim.blending, () => anim.blend, () => anim.blendSpeed, () => anim.speed, () => anim.loop,
                    () => anim.activate, () => anim.currentTime, () => anim.duration, () => Object.keys(anim.animations),
                    () => Object.entries(anim.animationsIndex), () => anim.assets.length, () => !!anim.skeleton,
                    () => !!anim.animEvaluator, clips
                ].map(attempt)]);
            }
            for (const model of models) {
                const root = model.graph;
                log.push(['nodes', transform(root.findByName('a')), transform(root.findByName('b'))]);
            }
        };
        snapshot('init');

        const ops = pick(random, [5, 10, 20, 30]);
        for (let o = 0; o < ops; o++) {
            const anim = entity.animation;
            const r = Math.floor(random() * 20);
            const label = `op${r}`;
            const thrown = attempt(() => {
                if (anim && r <= 2) anim.play(pick(random, [...NAMES, 'nope']), pick(random, [0, 0, 0.25, 0.5, 1]));
                else if (r <= 7) {
                    const steps = pick(random, [1, 2, 5]);
                    for (let s = 0; s < steps; s++) app.systems.fire('update', pick(random, [1 / 60, 0.1, 0.35, 0]));
                } else if (anim && r === 8) anim.speed = pick(random, [1, 0.5, 2, -1, 0, -0.25]);
                else if (anim && r === 9) anim.loop = bool();
                else if (anim && r === 10) anim.currentTime = random() * 2;
                else if (anim && r === 11) anim.enabled = !anim.enabled;
                else if (r === 12) entity.enabled = !entity.enabled;
                else if (anim && r === 13) anim.setModel(pick(random, [...models, null]));
                else if (anim && r === 14) anim.animations = dict();
                else if (anim && r === 15) anim.assets = assetList();
                else if (r === 16) {
                    const asset = pick(random, assets);
                    if (bool()) register(asset);
                    else asset.resource = makeAnim(asset.name);
                } else if (r === 17) {
                    const asset = pick(random, assets);
                    if (registered.has(asset)) {
                        registered.delete(asset);
                        app.assets.remove(asset);
                    }
                } else if (anim && r === 18) {
                    const copy = entity.clone();
                    app.root.addChild(copy);
                    const ca = copy.animation;
                    log.push(['clone', ca.enabled, ca.loop, ca.speed, ca.activate, ca.assets.length, ca.assets === anim.assets,
                        Object.keys(ca.animations), Object.entries(ca.animationsIndex), ca.currAnim]);
                    copy.destroy();
                } else if (r === 19) {
                    if (anim) entity.removeComponent('animation');
                    else add();
                }
            });
            if (Array.isArray(thrown)) log.push([label, thrown]);
            snapshot(label);
        }

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
