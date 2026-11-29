// Differential test: upstream ScreenComponent / ScreenComponentSystem (framework/components/screen/component.js,
// system.js) vs the lane's (src/components/screen/component.lil, system.lil) inside a whole Application (driver:
// app-differential.mjs).
//
// Each case adds a screen with seeded options (screenSpace, scaleMode including unknown strings, scaleBlend,
// priority including out-of-range values, resolution and referenceResolution as Vec2 or arrays, some given before
// and some after element children exist) and applies a seeded operation list: every public setter, canvas
// resizes, element children added, removed, reordered and nested (with their own sub-screens), syncDrawOrder,
// prerender, update, screen removal and re-addition, and clone. After every operation the case logs the getters,
// `scale`, `cull`, the 16 floats of `_screenMatrix`, the system's window resolution, every child's drawOrder and
// screen binding, and every screen event with its arguments; both sides' logs must be identical (numbers exact).
//
// node test/lanes/components/screen.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/screen/component.js',
    'src/framework/components/screen/system.js'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '600';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`screen differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { ELEMENTTYPE_GROUP } = await import('../../../upstream/engine/src/framework/components/element/constants.js');

    const random = rng(0x5c4ee);
    const dim = () => pick(random, [0, 1, 320, 640, 1280, 720, Math.floor(random() * 2000), random() * 1500]);
    const vec = () => (random() < 0.5 ? [dim(), dim()] : new Vec2(dim(), dim()));
    const scaleMode = () => pick(random, ['none', 'blend', 'blend', 'other', '']);
    const blend = () => pick(random, [0, 0.5, 1, random(), -0.25, 1.5]);
    const priority = () => (random() < 0.1 ? pick(random, [-3, 200, 2.5]) : Math.floor(random() * 128));

    console.error = () => {};
    console.warn = () => {};

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        const v2 = v => (v ? [v.x, v.y] : v);

        const screenEntity = new Entity('screen', app);
        const elements = [];
        const makeElement = (name) => {
            const e = new Entity(name, app);
            e.addComponent('element', { type: ELEMENTTYPE_GROUP, width: dim() / 10, height: dim() / 10 });
            elements.push(e);
            return e;
        };
        const attachRandom = (e) => {
            const parents = [screenEntity, ...screenEntity.find(n => n.element && n !== screenEntity)];
            const parent = pick(random, parents);
            if (parent.children.length && random() < 0.4) parent.insertChild(e, Math.floor(random() * parent.children.length));
            else parent.addChild(e);
        };

        const options = {};
        if (random() < 0.5) options.screenSpace = random() < 0.6;
        if (random() < 0.5) options.scaleMode = scaleMode();
        if (random() < 0.5) options.scaleBlend = blend();
        if (random() < 0.5) options.priority = priority();
        if (random() < 0.5) options.resolution = vec();
        if (random() < 0.5) options.referenceResolution = vec();
        if (random() < 0.1) options.enabled = false;

        const listen = (screen) => {
            for (const name of ['set:resolution', 'set:referenceresolution', 'set:screenspace', 'set:scalemode', 'set:scaleblend', 'syncdraworder', 'remove']) {
                screen.on(name, (a) => log.push(['event', name, a instanceof Vec2 ? v2(a) : a]));
            }
        };
        const addScreen = () => {
            const screen = screenEntity.addComponent('screen', options);
            listen(screen);
        };

        // Some children exist before the screen (the system binds them in initializeComponentData).
        const before = pick(random, [0, 1, 3]);
        for (let i = 0; i < before; i++) attachRandom(makeElement(`pre${i}`));
        addScreen();
        app.root.addChild(screenEntity);
        const after = pick(random, [0, 1, 2, 5]);
        for (let i = 0; i < after; i++) attachRandom(makeElement(`post${i}`));

        const snapshot = (label) => {
            const s = screenEntity.screen;
            if (s) {
                log.push(['get', label, s.enabled, v2(s.resolution), v2(s.referenceResolution), s.screenSpace, s.scaleMode,
                    s.scaleBlend, s.priority, s.scale, s.cull, Array.from(s._screenMatrix.data), s._elements.size]);
            }
            log.push(['window', v2(app.systems.screen.windowResolution)]);
            for (const e of screenEntity.find(n => !!n.element)) {
                log.push(['element', e.name, e.element.drawOrder, e.element.screen?.name ?? null]);
            }
        };
        snapshot('init');

        const ops = pick(random, [3, 6, 10, 16]);
        for (let o = 0; o < ops; o++) {
            const s = screenEntity.screen;
            const r = Math.floor(random() * 17);
            const label = `op${r}`;
            const live = elements.filter(e => !e._destroyed && e.parent);
            const target = live.length ? pick(random, live) : null;
            if (s && r === 0) s.resolution = new Vec2(dim(), dim());
            else if (s && r === 1) s.referenceResolution = new Vec2(dim(), dim());
            else if (s && r === 2) s.screenSpace = !s.screenSpace;
            else if (s && r === 3) s.scaleMode = scaleMode();
            else if (s && r === 4) s.scaleBlend = blend();
            else if (s && r === 5) s.priority = priority();
            else if (r === 6) app.graphicsDevice.fire('resizecanvas', dim(), dim());
            else if (r === 7) attachRandom(makeElement(`add${o}`));
            else if (target && r === 8) target.parent.removeChild(target);
            else if (target && r === 9) { target.parent.removeChild(target); attachRandom(target); }
            else if (s && r === 10) s.syncDrawOrder();
            else if (r === 11) app.fire('prerender');
            else if (r === 12) app.systems.fire('update', 1 / 60);
            else if (s && r === 13 && random() < 0.4) screenEntity.removeComponent('screen');
            else if (!s && r === 13) addScreen();
            else if (s && r === 14) {
                const copy = screenEntity.clone();
                app.root.addChild(copy);
                const cs = copy.screen;
                if (cs) log.push(['clone', v2(cs.resolution), v2(cs.referenceResolution), cs.screenSpace, cs.scaleMode, cs.scaleBlend, cs.priority, cs.scale, Array.from(cs._screenMatrix.data)]);
                copy.destroy();
            } else if (target && r === 15 && random() < 0.3) {
                // A nested screen: its subtree leaves this screen.
                target.addComponent('screen', { screenSpace: random() < 0.5 });
            } else if (s && r === 16) s.enabled = !s.enabled;
            snapshot(label);
        }
        app.fire('prerender');
        snapshot('end');

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
