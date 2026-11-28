// Text markup evaluation (what a text element with `enableMarkup` runs on every text change): upstream Markup vs
// the lane's. Same symbol arrays, same thread, both warmed; median microseconds per Markup.evaluate over
// alternating runs.
//
// node benchmarks/lanes/components/markup.bench.mjs [built markup.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Markup } from '../../../upstream/engine/src/framework/components/element/markup.js';

const modulePath = process.argv[2] ?? '.tmp/lane-components/r3/markup.mjs';
const { Markup: LaneMarkup } = await import(pathToFileURL(resolve(modulePath)).href);

const words = ['lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit'];
function paragraph(n, styled) {
    let out = '';
    for (let i = 0; i < n; i++) {
        const word = words[i % words.length];
        if (styled && i % 3 === 0) {
            out += `[color="#ff${(i % 100).toString().padStart(2, '0')}00"]${word}[/color] `;
        } else if (styled && i % 7 === 1) {
            out += `[outline color="#000000" thickness="0.5"][shadow color="#333333" offset="0.1"]${word}` +
                '[/shadow][/outline] ';
        } else {
            out += `${word} `;
        }
    }
    return Array.from(out);
}

const CASES = [
    ['plain text, 100 words', paragraph(100, false)],
    ['styled, 20 words', paragraph(20, true)],
    ['styled, 200 words', paragraph(200, true)],
    ['styled, 2000 words', paragraph(2000, true)]
];

function time(markup, symbols, iterations) {
    const start = process.hrtime.bigint();
    for (let i = 0; i < iterations; ++i) markup.evaluate(symbols);
    return Number(process.hrtime.bigint() - start) / 1000 / iterations;
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
}

const runs = 15;
console.log('| Markup | Symbols | Upstream µs | LilScript µs | Ratio |');
console.log('| --- | ---: | ---: | ---: | ---: |');
for (const [label, symbols] of CASES) {
    const iterations = Math.max(10, Math.round(400000 / symbols.length));
    for (let w = 0; w < 5; ++w) { time(Markup, symbols, iterations); time(LaneMarkup, symbols, iterations); }
    const up = [];
    const us = [];
    for (let r = 0; r < runs; ++r) {
        up.push(time(Markup, symbols, iterations));
        us.push(time(LaneMarkup, symbols, iterations));
    }
    const a = median(up);
    const b = median(us);
    console.log(`| ${label} | ${symbols.length} | ${a.toFixed(2)} | ${b.toFixed(2)} | ${(b / a).toFixed(3)} |`);
}
