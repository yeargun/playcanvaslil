// Differential test: upstream Markup (framework/components/element/markup.js) vs the lane's Markup
// (src/components/element/markup.lil).
//
// Both sides evaluate the same seeded symbol arrays: well-formed nested markup (colors, outlines, shadows with
// attributes, zero-length and overlapping tags, names that shadow Object.prototype, integer-like names and
// attribute keys), random tag soup, and arrays of multi-character symbols. Compared per case:
// - the returned symbols (and, on a markup error, that the input array itself comes back),
// - per visible symbol: null or the style object, as JSON with own-key order,
// - which symbols share one style object (upstream reuses one object per edge run),
// - the console.warn messages.
//
// node test/lanes/components/markup.differential.mjs [built markup.mjs] [cases]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { Markup } from '../../../upstream/engine/src/framework/components/element/markup.js';

const modulePath = process.argv[2] ?? '.tmp/lane-components/r3/markup.mjs';
const caseCount = Number(process.argv[3] ?? 20000);
const { Markup: LaneMarkup } = await import(pathToFileURL(resolve(modulePath)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const pick = (random, values) => values[Math.floor(random() * values.length)];

const NAMES = ['color', 'outline', 'shadow', 'b', 'i', 'hasOwnProperty', 'constructor', '__proto__', 'toString',
    'value', 'attributes', '1', '0', '10', 'a/b', 'x_y', 'a|b'];
const KEYS = ['color', 'thickness', 'offset', 'value', 'attributes', '__proto__', '2', '1', 'k', 'constructor'];
const VALUES = ['#ff0000', '#00ff00', '1', '0.5', '', ' spaced value ', 'a]b', 'q=r', '[x]', '😀', '\\'];
const TEXT = ['h', 'i', ' ', 'hello', 'é', '😀', '世界', '\\', '\\[', '\t', '\n', '‏', '_', 'Z'];

function attributes(random) {
    let out = '';
    const n = Math.floor(random() * 3);
    for (let i = 0; i < n; i++) {
        out += pick(random, [' ', '  ', '\t', '\n ']) + pick(random, KEYS) + pick(random, ['=', ' = ', '= ']) +
            `"${pick(random, VALUES)}"`;
    }
    return out;
}

// Well-formed markup: a random tree of tags around text, sometimes empty.
function wellFormed(random, depth) {
    let out = '';
    const parts = 1 + Math.floor(random() * 4);
    for (let p = 0; p < parts; p++) {
        if (depth < 4 && random() < 0.55) {
            const name = pick(random, NAMES);
            const value = random() < 0.6 ? `=${pick(random, ['"', '"'])}${pick(random, VALUES)}"` : '';
            const inner = random() < 0.15 ? '' : wellFormed(random, depth + 1);
            out += `[${name}${value}${attributes(random)}${random() < 0.2 ? ' ' : ''}]${inner}[/${name}]`;
        } else {
            const n = Math.floor(random() * 4);
            for (let i = 0; i < n; i++) out += pick(random, TEXT);
        }
    }
    return out;
}

// Overlapping (not nested) tags: close tags in a random order.
function overlapping(random) {
    const open = [];
    let out = '';
    const steps = 2 + Math.floor(random() * 10);
    for (let s = 0; s < steps; s++) {
        const r = random();
        if (r < 0.4) {
            const name = pick(random, NAMES);
            open.push(name);
            out += `[${name}="${pick(random, VALUES)}"${attributes(random)}]`;
        } else if (r < 0.7 && open.length) {
            const [name] = open.splice(Math.floor(random() * open.length), 1);
            out += `[/${name}]`;
        } else {
            out += pick(random, TEXT);
        }
    }
    while (open.length && random() < 0.9) out += `[/${open.splice(Math.floor(random() * open.length), 1)[0]}]`;
    return out;
}

const SOUP = ['[', ']', '=', '"', '/', '\\', ' ', '\t', '\r', '\v', '\f', 'a', 'b', 'color', '1', '#', '😀', '[/',
    '[color]', '[/color]', '="x"', '[b]', '[/b]', 'é', '|', '_'];

function soup(random) {
    let out = '';
    const n = Math.floor(random() * 16);
    for (let i = 0; i < n; i++) out += pick(random, SOUP);
    return out;
}

// Symbols that are not single code points: what a caller other than the text element may pass.
const ODD = ['', 'ab', ' \t', '\t\n', '\r\n', '\n\r', '[', ']', '"', '=', 'a', '/', ' ', 'x', '😀', '\\'];

function oddSymbols(random) {
    const n = Math.floor(random() * 12);
    const out = [];
    for (let i = 0; i < n; i++) out.push(pick(random, ODD));
    return out;
}

function makeCase(random) {
    const r = random();
    if (r < 0.4) return Array.from(wellFormed(random, 0));
    if (r < 0.6) return Array.from(overlapping(random));
    if (r < 0.75) {
        // A mostly valid string with one random edit.
        const symbols = Array.from(wellFormed(random, 0));
        if (symbols.length) symbols.splice(Math.floor(random() * symbols.length), 1, pick(random, SOUP));
        return symbols;
    }
    if (r < 0.92) return Array.from(soup(random));
    return oddSymbols(random);
}

function run(markup, symbols) {
    const warnings = [];
    const warn = console.warn;
    console.warn = (...args) => warnings.push(args.map(String).join(' '));
    let result;
    let thrown = null;
    try {
        result = markup.evaluate(symbols);
    } catch (e) {
        thrown = String(e);
    } finally {
        console.warn = warn;
    }
    if (thrown) return { thrown, warnings };
    const tags = result.tags;
    let styles = null;
    let sharing = null;
    if (tags !== null) {
        const seen = new Map();
        styles = [];
        sharing = [];
        for (let i = 0; i < tags.length; i++) {
            const style = tags[i];
            styles.push(style === null ? null : JSON.stringify(style));
            if (style !== null && !seen.has(style)) seen.set(style, i);
            sharing.push(style === null ? -1 : seen.get(style));
        }
    }
    return {
        keys: Object.keys(result),
        sameInput: result.symbols === symbols,
        symbols: [...result.symbols],
        tagsLength: tags === null ? null : tags.length,
        styles,
        sharing,
        warnings
    };
}

const random = rng(20261128);
let withTags = 0;
let failures = 0;
let styled = 0;
for (let c = 0; c < caseCount; c++) {
    const symbols = makeCase(random);
    const expected = run(Markup, symbols.slice());
    const input = symbols.slice();
    const actual = run(LaneMarkup, input);
    try {
        assert.deepEqual(actual, expected);
    } catch (e) {
        console.error(`case ${c}: ${JSON.stringify(symbols)}`);
        throw e;
    }
    if (expected.styles) {
        withTags++;
        styled += expected.styles.filter(s => s !== null).length;
    }
    if (expected.warnings.length) failures++;
}

// The upstream unit test's own cases, as a smoke check of the lane module alone.
const lane = text => LaneMarkup.evaluate(Array.from(text));
assert.equal(lane('[color="#ff0000"]hi[/color]').tags[0].color.value, '#ff0000');
assert.equal(lane('[hasOwnProperty]hi[/hasOwnProperty]').tags[0].hasOwnProperty.value, null);
assert.equal({}.value, undefined);

console.log(`markup differential: ${caseCount} cases identical (${withTags} with tags, ${styled} styled symbols, ` +
    `${failures} markup errors)`);
