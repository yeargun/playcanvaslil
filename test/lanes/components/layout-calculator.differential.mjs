// Differential test: upstream LayoutCalculator (framework/components/layout-group/layout-calculator.js)
// vs the lane's LayoutCalculator (src/components/layout-group/layout-calculator.lil, the public JsValue edge,
// over LayoutSolver in layout-solver.lil).
//
// Both sides run on the same seeded random element sets and options. Every observable write (anchor resets,
// calculatedWidth/calculatedHeight, setLocalPosition) goes into one ordered log per side; the logs and the
// returned bounds must match exactly (numbers compared with Object.is, so -0 and NaN count).
//
// node test/lanes/components/layout-calculator.differential.mjs [built layout-calculator.mjs] [cases]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Vec2 } from '../../../upstream/engine/src/core/math/vec2.js';
import { Vec4 } from '../../../upstream/engine/src/core/math/vec4.js';
import { LayoutCalculator } from '../../../upstream/engine/src/framework/components/layout-group/layout-calculator.js';

const modulePath = process.argv[2] ?? '.tmp/lane-components/out/layout-calculator.mjs';
const caseCount = Number(process.argv[3] ?? 4000);
const { LayoutCalculator: LaneLayoutCalculator } = await import(pathToFileURL(resolve(modulePath)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// A plain element exposing exactly what the calculator touches, logging every write.
function mockElement(spec, id, log) {
    const position = { x: 0, y: 0, z: spec.z };
    const element = {
        pivot: new Vec2(spec.pivot[0], spec.pivot[1]),
        width: spec.width,
        height: spec.height,
        _anchor: new Vec4(...spec.anchor),
        get anchor() { return this._anchor; },
        set anchor(v) { log.push(['anchor', id, v.x, v.y, v.z, v.w]); this._anchor = v; },
        set calculatedWidth(v) { log.push(['calculatedWidth', id, v]); },
        set calculatedHeight(v) { log.push(['calculatedHeight', id, v]); },
        entity: {
            layoutchild: spec.child ? { ...spec.child } : undefined,
            getLocalPosition: () => position,
            setLocalPosition: (x, y, z) => { log.push(['setLocalPosition', id, x, y, z]); }
        }
    };
    return element;
}

function pick(random, values) {
    return values[Math.floor(random() * values.length)];
}

function size(random) {
    const r = random();
    if (r < 0.08) return 0;
    if (r < 0.1) return -0;
    if (r < 0.4) return Math.floor(random() * 200);
    return random() * 250;
}

function optional(random, make) {
    const r = random();
    if (r < 0.3) return undefined;
    if (r < 0.4) return null;
    return make();
}

function randomCase(random) {
    const count = pick(random, [0, 1, 1, 2, 3, 4, 5, 6, 8, 12, 20, 40]);
    const specs = [];
    for (let i = 0; i < count; ++i) {
        const spec = {
            width: size(random),
            height: size(random),
            pivot: [pick(random, [0, 0.5, 1, random()]), pick(random, [0, 0.5, 1, random()])],
            anchor: random() < 0.2 ? [random(), 0, 1, random()] : [0, 0, 0, 0],
            z: random() * 4 - 2
        };
        if (random() < 0.6) {
            spec.child = {
                enabled: random() < 0.85,
                excludeFromLayout: random() < 0.15,
                minWidth: optional(random, () => pick(random, [0, -10, size(random)])),
                minHeight: optional(random, () => pick(random, [0, -10, size(random)])),
                maxWidth: optional(random, () => pick(random, [Infinity, size(random), size(random) * 0.3])),
                maxHeight: optional(random, () => pick(random, [Infinity, size(random), size(random) * 0.3])),
                width: optional(random, () => size(random)),
                height: optional(random, () => size(random)),
                fitWidthProportion: optional(random, () => pick(random, [0, 1, random(), random() * 3, random() * 2e-5])),
                fitHeightProportion: optional(random, () => pick(random, [0, 1, random(), random() * 3, random() * 2e-5]))
            };
        }
        specs.push(spec);
    }
    const options = {
        orientation: pick(random, [0, 1]),
        reverseX: random() < 0.3,
        reverseY: random() < 0.3,
        alignment: new Vec2(pick(random, [0, 0.5, 1, random()]), pick(random, [0, 0.5, 1, random()])),
        padding: random() < 0.5 ? new Vec4(0, 0, 0, 0) : new Vec4(random() * 20, random() * 20, random() * 20, random() * 20),
        spacing: random() < 0.4 ? new Vec2(0, 0) : new Vec2(random() * 15, pick(random, [0, random() * 15, -3])),
        widthFitting: pick(random, [0, 1, 2, 3]),
        heightFitting: pick(random, [0, 1, 2, 3]),
        wrap: random() < 0.5,
        containerSize: new Vec2(pick(random, [0, 100, random() * 600]), pick(random, [0, 100, random() * 600]))
    };
    // Unusual and invalid option values: upstream's lookup and `===` rules decide which ones throw.
    if (random() < 0.05) options.orientation = pick(random, [2, '0', '1', -0, null, 1.5]);
    if (random() < 0.05) options.widthFitting = pick(random, [4, '1', null, undefined, -0]);
    if (random() < 0.05) options.heightFitting = pick(random, [4, '2', null, 3.5]);
    return { specs, options };
}

function run(calculate, log) {
    try {
        return calculate();
    } catch (error) {
        log.push(['throw', error instanceof Error, String(error.message)]);
        return null;
    }
}

function sameValue(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return Object.is(a, b);
    return a === b;
}

function compareLogs(expected, actual, label) {
    assert.equal(actual.length, expected.length, `${label}: log length`);
    for (let i = 0; i < expected.length; ++i) {
        const e = expected[i];
        const a = actual[i];
        const same = e.length === a.length && e.every((v, k) => sameValue(v, a[k]));
        if (!same) assert.fail(`${label}: entry ${i} differs\n  upstream ${JSON.stringify(e)}\n  lane     ${JSON.stringify(a)}`);
    }
}

const isMain = import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
    const upstream = new LayoutCalculator();
    const lane = new LaneLayoutCalculator();
    const random = rng(0x1a7007);
    let writes = 0;
    let throws = 0;
    let elementsLaidOut = 0;
    for (let c = 0; c < caseCount; ++c) {
        const { specs, options } = randomCase(random);
        const upstreamLog = [];
        const oursLog = [];
        const upstreamElements = specs.map((s, i) => mockElement(s, i, upstreamLog));
        const oursElements = specs.map((s, i) => mockElement(s, i, oursLog));
        const expected = run(() => upstream.calculateLayout(upstreamElements, options), upstreamLog);
        const actual = run(() => lane.calculateLayout(oursElements, options), oursLog);
        const label = `case ${c} (${specs.length} elements, ${JSON.stringify({ ...options })})`;
        compareLogs(upstreamLog, oursLog, label);
        if (expected === null || actual === null) {
            assert.equal(actual === null, expected === null, `${label}: only one side threw`);
            throws++;
            continue;
        }
        const eb = expected.bounds;
        const ab = actual.bounds;
        for (const k of ['x', 'y', 'z', 'w']) {
            if (!Object.is(eb[k], ab[k])) assert.fail(`${label}: bounds.${k} upstream ${eb[k]} lane ${ab[k]}`);
        }
        writes += upstreamLog.length;
        elementsLaidOut += specs.length;
    }
    console.log(`layout-calculator differential: ${caseCount} cases, ${elementsLaidOut} elements, ${writes} writes and ${throws} throws identical`);
}
