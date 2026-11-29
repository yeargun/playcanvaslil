// Differential test: upstream LayoutGroupComponent / LayoutGroupComponentSystem
// (framework/components/layout-group/component.js, system.js) vs the lane's (src/components/layout-group/
// component.lil, system.lil) inside a whole Application (driver: app-differential.mjs).
//
// Each case builds a group (element + layoutgroup with seeded options: orientation, reverseX/Y, alignment,
// padding, spacing, width/height fitting, wrap) over random children (element sizes, pivots, anchors, optional
// layoutchild settings) and applies a seeded operation list: every layout option (rarely an out-of-range value
// such as -0, "0", 2 or 4), container resize and pivot, child size/pivot/enable, child element and layoutchild
// enable, layoutchild properties, child add/remove/reorder, element and layoutchild component removal and
// re-addition, group enable/disable, layoutgroup removal and clone. After every operation the case runs
// `postUpdate` and logs each child's local position and calculated size, every 'reflow' event (bounds), every
// reflow call, every throw and the getter values; both sides' logs must be identical (numbers exact).
//
// node test/lanes/components/layout-group.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/layout-group/component.js',
    'src/framework/components/layout-group/system.js'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '600';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`layout-group differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { Vec4 } = await import('../../../upstream/engine/src/core/math/vec4.js');
    const { ELEMENTTYPE_GROUP } = await import('../../../upstream/engine/src/framework/components/element/constants.js');

    const random = rng(0x1a70);
    const size = () => pick(random, [0, 10, 50, Math.floor(random() * 120), random() * 150]);
    const fraction = () => pick(random, [0, 0.5, 1, random()]);
    const anchor = () => (random() < 0.2 ? [random() * 0.5, 0, 0.5 + random() * 0.5, random()] : [0, 0, 0, 0]);
    const orientation = () => (random() < 0.06 ? pick(random, [-0, '0', 2, 1.5]) : pick(random, [0, 1]));
    const fitting = () => (random() < 0.06 ? pick(random, [-0, '1', 4]) : pick(random, [0, 1, 2, 3]));

    console.warn = () => {};

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        const step = (label) => {
            try {
                app.systems.fire('postUpdate', 0);
            } catch (e) {
                log.push(['throw', label, String(e?.message)]);
            }
        };

        const group = new Entity('group', app);
        group.addComponent('element', { type: ELEMENTTYPE_GROUP, width: size() * 3, height: size() * 3,
            pivot: new Vec2(fraction(), fraction()), anchor: [0, 0, 0, 0] });
        const groupOptions = {};
        if (random() < 0.7) groupOptions.orientation = orientation();
        if (random() < 0.5) groupOptions.reverseX = random() < 0.5;
        if (random() < 0.5) groupOptions.reverseY = random() < 0.5;
        if (random() < 0.5) groupOptions.alignment = random() < 0.5 ? [fraction(), fraction()] : new Vec2(fraction(), fraction());
        if (random() < 0.5) groupOptions.padding = random() < 0.5 ? [size() / 5, size() / 5, size() / 5, size() / 5] : new Vec4(1, 2, 3, 4);
        if (random() < 0.5) groupOptions.spacing = random() < 0.5 ? [size() / 5, size() / 5] : new Vec2(random() * 8, -1);
        if (random() < 0.6) groupOptions.widthFitting = fitting();
        if (random() < 0.6) groupOptions.heightFitting = fitting();
        if (random() < 0.5) groupOptions.wrap = random() < 0.5;
        if (random() < 0.1) groupOptions.enabled = false;

        const children = [];
        const makeChild = (i) => {
            const e = new Entity(`child${i}`, app);
            e.addComponent('element', { type: ELEMENTTYPE_GROUP, width: size(), height: size(),
                pivot: new Vec2(fraction(), fraction()), anchor: anchor() });
            if (random() < 0.6) addLayoutChild(e);
            e.setLocalPosition(0, 0, random() * 3);
            return e;
        };
        const addLayoutChild = (e) => {
            const data = {};
            if (random() < 0.3) data.minWidth = size();
            if (random() < 0.3) data.minHeight = size();
            if (random() < 0.3) data.maxWidth = pick(random, [null, size(), size() * 2]);
            if (random() < 0.3) data.maxHeight = pick(random, [null, size(), size() * 2]);
            if (random() < 0.5) data.fitWidthProportion = pick(random, [0, 1, random() * 2]);
            if (random() < 0.5) data.fitHeightProportion = pick(random, [0, 1, random() * 2]);
            if (random() < 0.1) data.excludeFromLayout = true;
            if (random() < 0.1) data.enabled = false;
            e.addComponent('layoutchild', data);
        };
        const n = pick(random, [0, 1, 2, 3, 4, 6, 9]);
        for (let i = 0; i < n; i++) {
            const e = makeChild(i);
            group.addChild(e);
            children.push(e);
        }

        // Half the cases add the layout group before the hierarchy is attached, half after.
        const addGroup = () => {
            group.addComponent('layoutgroup', groupOptions);
            group.layoutgroup.on('reflow', info => log.push(['reflow', info.bounds.x, info.bounds.y, info.bounds.z, info.bounds.w]));
            const reflow = group.layoutgroup.reflow;
            group.layoutgroup.reflow = function () {
                log.push(['reflow-call']);
                return reflow.call(this);
            };
        };
        if (random() < 0.5) addGroup();
        app.root.addChild(group);
        if (!group.layoutgroup) addGroup();

        const snapshot = (label) => {
            step(label);
            const lg = group.layoutgroup;
            if (lg) {
                log.push(['get', label, lg.enabled, lg.orientation, lg.reverseX, lg.reverseY, lg.alignment.x, lg.alignment.y,
                    lg.padding.x, lg.padding.y, lg.padding.z, lg.padding.w, lg.spacing.x, lg.spacing.y,
                    lg.widthFitting, lg.heightFitting, lg.wrap]);
            }
            for (const e of group.children) {
                const p = e.getLocalPosition();
                const el = e.element;
                log.push(['child', e.name, p.x, p.y, p.z, el?.calculatedWidth, el?.calculatedHeight,
                    el?.anchor.x, el?.anchor.y, el?.anchor.z, el?.anchor.w]);
            }
        };
        snapshot('init');

        const ops = pick(random, [3, 6, 10, 16]);
        for (let o = 0; o < ops; o++) {
            const lg = group.layoutgroup;
            const live = group.children;
            const target = live.length ? pick(random, live) : null;
            const r = Math.floor(random() * 24);
            let label = `op${r}`;
            if (lg && r === 0) lg.orientation = orientation();
            else if (lg && r === 1) lg.reverseX = random() < 0.5;
            else if (lg && r === 2) lg.reverseY = random() < 0.5;
            else if (lg && r === 3) lg.alignment = new Vec2(fraction(), fraction());
            else if (lg && r === 4) lg.padding = new Vec4(size() / 4, size() / 4, size() / 4, size() / 4);
            else if (lg && r === 5) lg.spacing = new Vec2(size() / 4, size() / 4);
            else if (lg && r === 6) lg.widthFitting = fitting();
            else if (lg && r === 7) lg.heightFitting = fitting();
            else if (lg && r === 8) lg.wrap = !lg.wrap;
            else if (r === 9) { group.element.width = size() * 3; group.element.height = size() * 3; }
            else if (target?.element && r === 10) { target.element.width = size(); target.element.height = size(); }
            else if (target?.element && r === 11) target.element.pivot = new Vec2(fraction(), fraction());
            else if (target && r === 12) target.enabled = !target.enabled;
            else if (target?.element && r === 13) target.element.enabled = !target.element.enabled;
            else if (target && r === 14) {
                if (target.layoutchild) target.layoutchild.enabled = !target.layoutchild.enabled;
                else addLayoutChild(target);
            } else if (target && r === 15 && target.layoutchild) {
                const lc = target.layoutchild;
                const k = pick(random, ['minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'fitWidthProportion', 'fitHeightProportion', 'excludeFromLayout']);
                lc[k] = k === 'excludeFromLayout' ? !lc[k] : (k.startsWith('max') ? pick(random, [null, size()]) : size() / 10);
            } else if (r === 16) {
                const e = makeChild(children.length);
                children.push(e);
                if (live.length && random() < 0.5) group.insertChild(e, Math.floor(random() * live.length));
                else group.addChild(e);
            } else if (target && r === 17) group.removeChild(target);
            else if (target && r === 18) {
                if (target.element) target.removeComponent('element');
                else target.addComponent('element', { type: ELEMENTTYPE_GROUP, width: size(), height: size() });
            } else if (target && r === 19 && target.layoutchild) target.removeComponent('layoutchild');
            else if (lg && r === 20) lg.enabled = !lg.enabled;
            else if (r === 21) group.enabled = !group.enabled;
            else if (lg && r === 22 && random() < 0.3) {
                group.removeComponent('layoutgroup');
                label += ' removed';
            } else if (r === 23) {
                // Clone the group: the clone's layout group must lay out its own copies identically.
                const copy = group.clone();
                app.root.addChild(copy);
                step('clone');
                for (const e of copy.children) {
                    const p = e.getLocalPosition();
                    log.push(['clone-child', p.x, p.y, e.element?.calculatedWidth, e.element?.calculatedHeight]);
                }
                if (copy.layoutgroup) log.push(['clone-get', copy.layoutgroup.orientation, copy.layoutgroup.widthFitting, copy.layoutgroup.wrap]);
                copy.destroy();
            } else if (!lg && r === 22) {
                addGroup();
                label += ' readded';
            }
            snapshot(label);
        }

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
