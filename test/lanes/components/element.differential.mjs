// Differential test: upstream ElementComponent / ElementComponentSystem / ElementDragHelper
// (framework/components/element/component.js, system.js, element-drag-helper.js) vs the lane's
// (src/components/element/*.lil) inside a whole Application (driver: app-differential.mjs).
//
// Each case builds a screen (screen space or world space, seeded resolution and scale) with a seeded tree of group
// and image elements (some image elements masks), plus elements outside any screen, all created with seeded data
// (anchors and pivots as Vec4/Vec2 or arrays, split and point anchors, margins, left/right/top/bottom, sizes,
// fitMode, layers, batchGroupId, useInput) under entities with seeded positions, rotations and scales. It then
// applies a seeded operation list: every layout setter, entity setLocalPosition/setPosition/rotation/scale,
// reparenting (into and out of the screen), screen resolution and screenSpace changes, prerender (mask sync),
// enable toggles, type changes, component removal, clones and drags through ElementDragHelper (start, moves on a
// free or constrained axis, end). After every operation the case logs, for every element, its getters, the local
// position, the world transform, the screen, world and canvas corners, drawOrder, screen and mask binding, the
// image's stencil reference, and every element and drag event with its arguments; both sides' logs must be
// identical (numbers exact).
//
// node test/lanes/components/element.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/element/component.js',
    'src/framework/components/element/system.js',
    'src/framework/components/element/element-drag-helper.js'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '400';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`element differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { Vec3 } = await import('../../../upstream/engine/src/core/math/vec3.js');
    const { Vec4 } = await import('../../../upstream/engine/src/core/math/vec4.js');
    const { ElementDragHelper } = await import('../../../upstream/engine/src/framework/components/element/element-drag-helper.js');

    const random = rng(0xe1e3e7);
    const coord = () => pick(random, [0, 1, -1, 10, -25, 100, 0.5, random() * 200 - 100, Math.floor(random() * 50)]);
    const size = () => pick(random, [0, 1, 32, 100, 64.5, random() * 300, Math.floor(random() * 400)]);
    const unit = () => pick(random, [0, 0.5, 1, 0.25, 0.75, random(), -0.1, 1.2]);
    const anchor = () => {
        let a;
        if (random() < 0.5) {
            const x = unit();
            const y = unit();
            a = [x, y, x, y];
        } else {
            a = [unit(), unit(), unit(), unit()];
        }
        return random() < 0.5 ? a : new Vec4(...a);
    };
    const pivot = () => (random() < 0.5 ? [unit(), unit()] : new Vec2(unit(), unit()));
    const marginData = () => (random() < 0.5 ? [coord(), coord(), coord(), coord()] : new Vec4(coord(), coord(), coord(), coord()));
    const angle = () => pick(random, [0, 0, 90, 45, -30, random() * 360]);
    const scale = () => pick(random, [1, 1, 2, 0.5, -1, random() * 3]);

    console.error = () => {};
    console.warn = () => {};
    console.log = () => {};

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        const v = a => (a && typeof a.x === 'number' ? (a.w !== undefined ? [a.x, a.y, a.z, a.w] : a.z !== undefined ? [a.x, a.y, a.z] : [a.x, a.y]) : a);
        const corners = cs => cs.map(v);

        const cameraEntity = new Entity('camera', app);
        cameraEntity.addComponent('camera');
        cameraEntity.setLocalPosition(0, 0, 500);
        app.root.addChild(cameraEntity);

        const screenEntity = new Entity('screen', app);
        const screenSpace = random() < 0.6;
        screenEntity.addComponent('screen', {
            screenSpace,
            resolution: new Vec2(pick(random, [640, 1280, 300]), pick(random, [320, 720, 480])),
            scaleMode: pick(random, ['none', 'blend']),
            referenceResolution: new Vec2(640, 480)
        });
        if (!screenSpace) screenEntity.setLocalScale(0.01, 0.01, 0.01);
        app.root.addChild(screenEntity);

        const elements = [];
        const listen = (e) => {
            for (const name of ['set:anchor', 'set:pivot', 'set:margin', 'set:width', 'set:height', 'set:calculatedWidth',
                'set:calculatedHeight', 'resize', 'set:screen', 'set:draworder', 'set:useInput', 'screen:set:resolution',
                'screen:set:screenspace', 'enableelement', 'disableelement']) {
                e.element.on(name, (a, b) => log.push(['event', e.name, name, v(a?.name ?? a), v(b?.name ?? b)]));
            }
        };
        const elementData = () => {
            const data = {};
            data.type = random() < 0.3 ? 'image' : 'group';
            if (random() < 0.7) data.anchor = anchor();
            if (random() < 0.6) data.pivot = pivot();
            if (random() < 0.3) data.margin = marginData();
            for (const side of ['left', 'right', 'top', 'bottom']) if (random() < 0.15) data[side] = coord();
            if (random() < 0.5) data.width = size();
            if (random() < 0.5) data.height = size();
            if (random() < 0.2) data.fitMode = pick(random, ['stretch', 'contain', 'cover']);
            if (random() < 0.2) data.useInput = random() < 0.5;
            if (random() < 0.1) data.batchGroupId = pick(random, [null, -1]);
            if (random() < 0.1) data.layers = [0, 4];
            if (data.type === 'image' && random() < 0.4) data.mask = true;
            if (random() < 0.05) data.enabled = false;
            return data;
        };
        const makeElement = (name) => {
            const e = new Entity(name, app);
            if (random() < 0.5) e.setLocalPosition(coord(), coord(), pick(random, [0, 0, 1, -2]));
            if (random() < 0.3) e.setLocalEulerAngles(0, 0, angle());
            if (random() < 0.3) e.setLocalScale(scale(), scale(), 1);
            const parents = [screenEntity, ...screenEntity.find(n => n.element && n !== screenEntity)];
            if (random() < 0.1) parents.push(app.root);
            const parent = pick(random, parents);
            if (random() < 0.5) {
                parent.addChild(e);
                e.addComponent('element', elementData());
            } else {
                e.addComponent('element', elementData());
                parent.addChild(e);
            }
            listen(e);
            elements.push(e);
            return e;
        };
        const count = pick(random, [1, 2, 4, 7]);
        for (let i = 0; i < count; i++) makeElement(`e${i}`);

        let drag = null;
        let dragElement = null;
        const dragEvents = (helper, name) => {
            for (const ev of ['drag:start', 'drag:end', 'drag:move']) helper.on(ev, a => log.push(['drag', name, ev, v(a)]));
        };

        const snapshot = (label) => {
            log.push(['op', label]);
            for (const e of elements) {
                const el = e.element;
                if (!el) {
                    log.push(['gone', e.name]);
                    continue;
                }
                log.push(['element', e.name, el.type, el.enabled, v(el.anchor), v(el.pivot), v(el.margin), el.left, el.right, el.top,
                    el.bottom, el.width, el.height, el.calculatedWidth, el.calculatedHeight, el.drawOrder, el.fitMode,
                    el.useInput, el.batchGroupId, el.layers.slice(), el.screen?.name ?? null, el.maskedBy?.name ?? null,
                    el._image ? el._image._maskRef : null, el.textWidth, el.textHeight]);
                log.push(['pos', e.name, v(e.getLocalPosition()), Array.from(e.getWorldTransform().data)]);
                log.push(['corners', e.name, corners(el.screenCorners), corners(el.worldCorners), corners(el.canvasCorners)]);
                log.push(['offset', e.name, v(el.getOffsetPosition(3, -2))]);
            }
        };
        app.fire('prerender');
        snapshot('init');

        const ops = pick(random, [4, 8, 14, 20]);
        for (let o = 0; o < ops; o++) {
            const live = elements.filter(e => e.element && !e._destroyed);
            const e = live.length ? pick(random, live) : null;
            const el = e?.element;
            const r = Math.floor(random() * 26);
            if (drag && random() < 0.5) {
                // keep dragging: free or along the helper's axis
                dragElement.fire('selectmove', { x: coord() + 200, y: coord() + 200, camera: cameraEntity.camera });
                log.push(['dragging', drag.isDragging]);
            } else if (!el) {
                makeElement(`n${o}`);
            } else if (r === 0) el.anchor = anchor();
            else if (r === 1) el.pivot = pivot();
            else if (r === 2) el.margin = new Vec4(coord(), coord(), coord(), coord());
            else if (r === 3) el.left = coord();
            else if (r === 4) el.right = coord();
            else if (r === 5) el.top = coord();
            else if (r === 6) el.bottom = coord();
            else if (r === 7) el.width = size();
            else if (r === 8) el.height = size();
            else if (r === 9) el.calculatedWidth = size();
            else if (r === 10) e.setLocalPosition(coord(), coord(), pick(random, [0, 1]));
            else if (r === 11) e.setPosition(random() < 0.5 ? new Vec3(coord(), coord(), 0) : coord(), coord(), 0);
            else if (r === 12) e.setLocalEulerAngles(0, 0, angle());
            else if (r === 13) e.setLocalScale(scale(), scale(), 1);
            else if (r === 14) {
                const targets = [screenEntity, app.root, ...live.filter(n => n !== e && !n.isDescendantOf(e))];
                const parent = pick(random, targets);
                e.reparent(parent);
            } else if (r === 15) screenEntity.screen.resolution = new Vec2(size() + 1, size() + 1);
            else if (r === 16) screenEntity.screen.screenSpace = !screenEntity.screen.screenSpace;
            else if (r === 17) app.fire('prerender');
            else if (r === 18) el.enabled = !el.enabled;
            else if (r === 19) el.drawOrder = pick(random, [0, 5, 1e8, 3.5]);
            else if (r === 20 && random() < 0.3) {
                e.removeComponent('element');
            } else if (r === 21) {
                const copy = e.clone();
                copy.name = `${e.name}c${o}`;
                e.parent?.addChild(copy);
                if (copy.element) {
                    listen(copy);
                    elements.push(copy);
                }
            } else if (r === 22 && !drag) {
                drag = new ElementDragHelper(el, pick(random, [undefined, null, 'x', 'y']));
                dragElement = el;
                dragEvents(drag, e.name);
                const camera = cameraEntity.camera;
                el.fire('mousedown', { x: coord() + 200, y: coord() + 200, camera });
                log.push(['dragging', drag.isDragging, drag.enabled, drag._axis]);
            } else if (r === 23 && drag) {
                dragElement.fire('selectmove', { x: coord() + 200, y: coord() + 200, camera: cameraEntity.camera });
                log.push(['dragging', drag.isDragging]);
            } else if (r === 24 && drag) {
                if (random() < 0.5) dragElement.fire('selectend');
                drag.destroy();
                drag = null;
            } else if (r === 25) el.fitMode = pick(random, ['stretch', 'contain', 'cover']);
            snapshot(`op${r}`);
        }
        app.fire('prerender');
        snapshot('end');

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
