// Layout-group reflow through the public API: upstream LayoutCalculator vs the lane's (JsValue edge over the
// native LayoutSolver). Same inputs, same thread, both warmed; median microseconds per calculateLayout over
// alternating runs.
//
// node benchmarks/lanes/components/layout-calculator.bench.mjs [built layout-calculator.mjs] [children...]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Vec2 } from '../../../upstream/engine/src/core/math/vec2.js';
import { Vec4 } from '../../../upstream/engine/src/core/math/vec4.js';
import { LayoutCalculator } from '../../../upstream/engine/src/framework/components/layout-group/layout-calculator.js';

const modulePath = process.argv[2] ?? '.tmp/lane-components/out/layout-calculator.mjs';
const sizes = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [10, 100, 1000];
const { LayoutCalculator: LaneLayoutCalculator } = await import(pathToFileURL(resolve(modulePath)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function makeElements(random, n) {
    const elements = [];
    for (let i = 0; i < n; ++i) {
        const position = { x: 0, y: 0, z: 0 };
        const child = random() < 0.5 ? {
            enabled: true, excludeFromLayout: false, minWidth: 10, minHeight: null, maxWidth: 80 + random() * 100,
            maxHeight: undefined, width: null, height: null, fitWidthProportion: random(), fitHeightProportion: 1
        } : undefined;
        elements.push({
            pivot: new Vec2(0.5, 0.5),
            anchor: new Vec4(0, 0, 0, 0),
            width: 20 + random() * 60,
            height: 20 + random() * 40,
            calculatedWidth: 0,
            calculatedHeight: 0,
            entity: {
                layoutchild: child,
                getLocalPosition: () => position,
                setLocalPosition: (x, y, z) => { position.x = x; position.y = y; position.z = z; }
            }
        });
    }
    return elements;
}

const OPTION_SETS = [
    ['row, stretch both, wrap', { orientation: 0, widthFitting: 3, heightFitting: 1, wrap: true }],
    ['column, shrink, no wrap', { orientation: 1, widthFitting: 0, heightFitting: 2, wrap: false }]
];

function options(base, n) {
    return {
        reverseX: false, reverseY: false,
        alignment: new Vec2(0.5, 0), padding: new Vec4(4, 4, 4, 4), spacing: new Vec2(3, 3),
        containerSize: new Vec2(Math.sqrt(n) * 60, Math.sqrt(n) * 45),
        ...base
    };
}

function time(fn, elements, opts, iterations) {
    const start = process.hrtime.bigint();
    for (let i = 0; i < iterations; ++i) fn(elements, opts);
    return Number(process.hrtime.bigint() - start) / 1000 / iterations;
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
}

const upstream = new LayoutCalculator();
const upstreamFn = (e, o) => upstream.calculateLayout(e, o);
const lane = new LaneLayoutCalculator();
const oursFn = (e, o) => lane.calculateLayout(e, o);
const runs = 15;

console.log(`| Layout | Children | Upstream µs | LilScript µs | Ratio |`);
console.log(`| --- | ---: | ---: | ---: | ---: |`);
for (const [label, base] of OPTION_SETS) {
    for (const n of sizes) {
        const elements = makeElements(rng(n), n);
        const opts = options(base, n);
        const iterations = Math.max(20, Math.round(200000 / (n * 10)));
        for (let w = 0; w < 5; ++w) { time(upstreamFn, elements, opts, iterations); time(oursFn, elements, opts, iterations); }
        const up = [];
        const us = [];
        for (let r = 0; r < runs; ++r) {
            up.push(time(upstreamFn, elements, opts, iterations));
            us.push(time(oursFn, elements, opts, iterations));
        }
        const a = median(up);
        const b = median(us);
        console.log(`| ${label} | ${n} | ${a.toFixed(2)} | ${b.toFixed(2)} | ${(b / a).toFixed(3)} |`);
    }
}
