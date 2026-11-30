// Differential test: upstream TextElement (framework/components/element/text-element.js) vs the lane's
// (src/components/element/text-element.lil) inside a whole Application (driver: app-differential.mjs).
//
// Each case builds a text element on a seeded screen (or none) with the Roboto test fonts, as one texture page or
// split over two, and applies a seeded operation list: text (words, line breaks, tabs, CJK, bidi controls, missing
// characters, surrogate pairs, markup color/outline/shadow tags), font, fontSize, lineHeight, spacing,
// letterSpacing, wrapLines, maxLines, justify, alignment, autoWidth/autoHeight, autoFitWidth/autoFitHeight, min and
// max font size, width/height/pivot/anchor, rtlReorder (with a registered reorder), enableMarkup, color, opacity,
// outline and shadow, and the render range. After every operation it logs the public getters, the line data
// (`lines`, `_lineWidths`, `_lineGaps`, `_rtl`, `_scaledLineHeight`), every page's count, quad, mesh instance
// parameters, primitive, visibility and bounds, a hash of the vertex and index buffer bytes, and every warning and
// element event; both sides' logs must be identical (numbers exact).
//
// node test/lanes/components/text-element.differential.mjs [cases] [build]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick, engine, root } from './app-differential.mjs';
import { exportNames } from '../../../scripts/lib/export-names.mjs';

// Redirected like the merged package (scripts/lanes/components/test.mjs): every file PORT_STATUS.md lists as
// converted, from all lanes, that the build exports, since the native text element meets other lanes' native
// classes (GraphNode, the default material, DeviceCache).
function packageFiles(build) {
    const built = exportNames(build);
    const files = ['src/framework/components/element/text-element.js'];
    for (const line of readFileSync(join(root, 'PORT_STATUS.md'), 'utf8').split('\n')) {
        const m = line.match(/^\| `([^`]+)` \| \d \| [\d,]+ \| (converted|verified) \|/);
        if (m && [...exportNames(join(engine, m[1]))].some(n => built.has(n))) files.push(m[1]);
    }
    return files;
}

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '300';
    const build = process.argv[3] ?? join(root, '.tmp/lanes/components.mjs');
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: packageFiles(build) });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`text-element differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

// FNV-1a over the bytes of a buffer.
function hashBytes(buffer) {
    const bytes = new Uint8Array(buffer);
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) {
        h ^= bytes[i];
        h = Math.imul(h, 0x01000193);
    }
    return `${bytes.length}:${(h >>> 0).toString(16)}`;
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { Vec4 } = await import('../../../upstream/engine/src/core/math/vec4.js');
    const { Color } = await import('../../../upstream/engine/src/core/math/color.js');
    const { Font } = await import('../../../upstream/engine/src/framework/font/font.js');
    const { Texture } = await import('../../../upstream/engine/src/platform/graphics/texture.js');

    const fontJson = [
        JSON.parse(readFileSync(join(engine, 'test/assets/fonts/roboto-regular.json'), 'utf8')),
        JSON.parse(readFileSync(join(engine, 'test/assets/fonts/roboto-bold.json'), 'utf8'))
    ];

    const random = rng(0x7e47e1);
    const chance = p => random() < p;
    const unit = () => pick(random, [0, 0.5, 1, 0.25, random()]);

    const words = ['a', 'the', 'quick', 'brown', 'fox', 'jumps', 'over', 'lazy', 'dog', 'Hello', 'world', 'x', 'WWWWWWWWWWWW',
        'mm', 'well-known', 'ii', '12345', 'AVA', 'To', '日本語', '漢字テキスト', 'ゃっ', '한국어', 'é', '\u{1F600}', '​',
        '‎', 'Ünïcödé', '「引用」', 'ー', ',', '.', '!?'];
    const separators = [' ', ' ', ' ', '  ', '\n', '\t', '\r\n', '', '\n\n'];
    const plainText = () => {
        const n = pick(random, [0, 1, 2, 4, 8, 16, 30]);
        let s = '';
        for (let i = 0; i < n; i++) {
            if (i > 0) s += pick(random, separators);
            s += pick(random, words);
        }
        if (chance(0.1)) s = ' ' + s;
        if (chance(0.1)) s += ' ';
        return s;
    };
    const markupText = () => {
        let s = '';
        const n = pick(random, [1, 2, 3, 5]);
        for (let i = 0; i < n; i++) {
            const inner = plainText();
            const tag = pick(random, ['color', 'outline', 'shadow', 'none', 'bad']);
            if (tag === 'color') {
                s += `[color="${pick(random, ['#ff0000', '#00FF00', '#0000ff', '#12ab9f', 'red', '#fff'])}"]${inner}[/color]`;
            } else if (tag === 'outline') {
                const attrs = [];
                if (chance(0.7)) attrs.push(`color="${pick(random, ['#ff000080', '#00ff00', '#123456ff'])}"`);
                if (chance(0.7)) attrs.push(`thickness="${pick(random, ['0.5', '1', '0.123', 'abc'])}"`);
                s += `[outline ${attrs.join(' ')}]${inner}[/outline]`;
            } else if (tag === 'shadow') {
                const attrs = [];
                if (chance(0.6)) attrs.push(`color="${pick(random, ['#00000080', '#ff00ff', '#abcdef12'])}"`);
                if (chance(0.4)) attrs.push(`offset="${pick(random, ['0.5', '-0.25', '1'])}"`);
                if (chance(0.3)) attrs.push(`offsetX="${pick(random, ['0.1', '-1'])}"`);
                if (chance(0.3)) attrs.push(`offsetY="${pick(random, ['0.2', '0.75'])}"`);
                s += `[shadow ${attrs.join(' ')}]${inner}[/shadow]`;
            } else if (tag === 'bad') {
                s += `[color="#ff0000"]${inner}`;
            } else {
                s += inner;
            }
            s += pick(random, separators);
        }
        return s;
    };
    const colorValue = () => (chance(0.5) ? new Color(unit(), unit(), unit(), unit()) : [unit(), unit(), unit(), unit()]);

    const warnings = [];
    console.error = () => {};
    console.log = () => {};
    console.warn = (...args) => warnings.push(args.map(String).join(' '));

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        warnings.length = 0;

        // a reorder that reverses runs of the text containing a Hebrew-range marker (the CJK and emoji words stay)
        if (chance(0.7)) {
            app.systems.element.registerRtlReorder((symbols) => {
                const rtl = symbols.some(s => s === 'é' || s === 'x');
                const mapping = symbols.map((s, i) => (rtl ? symbols.length - 1 - i : i));
                return { mapping, rtl };
            });
        }

        const texture = new Texture(app.graphicsDevice, { width: 1024, height: 512 });
        const makeFont = () => {
            const data = structuredClone(pick(random, fontJson));
            const pages = chance(0.3) ? 2 : 1;
            if (pages === 2) {
                data.info.maps.push({ width: 512, height: 256 });
                for (const key of Object.keys(data.chars)) if (chance(0.4)) data.chars[key].map = 1;
            }
            const textures = pages === 2 ? [texture, texture] : [texture];
            return new Font(textures, data);
        };

        let parent = app.root;
        if (chance(0.5)) {
            const screen = new Entity('screen', app);
            screen.addComponent('screen', { screenSpace: chance(0.5), resolution: new Vec2(640, 480) });
            app.root.addChild(screen);
            parent = screen;
        }

        const entity = new Entity('text', app);
        const data = { type: 'text' };
        if (chance(0.5)) data.width = pick(random, [50, 100, 200, 333.5]);
        if (chance(0.3)) data.height = pick(random, [20, 64, 150]);
        if (chance(0.3)) data.autoWidth = chance(0.5);
        if (chance(0.3)) data.autoHeight = chance(0.5);
        if (chance(0.4)) data.wrapLines = chance(0.7);
        if (chance(0.3)) data.pivot = new Vec2(unit(), unit());
        if (chance(0.2)) data.enableMarkup = true;
        parent.addChild(entity);
        entity.addComponent('element', data);
        const element = entity.element;
        for (const name of ['set:color', 'set:opacity', 'set:outline', 'set:width', 'set:height', 'resize']) {
            element.on(name, (a, b) => log.push(['event', name, a instanceof Color ? [a.r, a.g, a.b, a.a] : a, b]));
        }
        element.font = makeFont();
        element.text = plainText();

        const vec = a => (a && typeof a.x === 'number' ? (a.z !== undefined ? [a.x, a.y, a.z] : [a.x, a.y]) : a);
        const snapshot = (label) => {
            const text = element._text;
            const entry = [label, element.text, element.width, element.height, element.fontSize, element.lines,
                text._lineWidths, text._lineGaps, text._rtl, text._scaledLineHeight, text.width, text.height,
                element.textWidth, element.textHeight, text.symbols, text.symbolColors, text.symbolOutlineParams,
                text.symbolShadowParams, element.rangeStart, element.rangeEnd, element.maxLines, element.autoWidth,
                element.autoHeight, vec(element.alignment), text.rtl];
            const pages = [];
            for (const info of text._meshInfo) {
                const mi = info.meshInstance;
                const page = [info.count, info.quad];
                if (mi) {
                    const mesh = mi.mesh;
                    const p = mesh.primitive[0];
                    const param = name => {
                        const v = mi.getParameter(name);
                        return v ? (ArrayBuffer.isView(v.data) ? Array.from(v.data) : v.data === texture ? 'texture' : v.data) : null;
                    };
                    page.push(mi.name, mi.visible, mi.cull, mi.screenSpace, mi.drawOrder, p.base, p.count, p.indexed,
                        hashBytes(mesh.vertexBuffer.storage), hashBytes(mesh.indexBuffer[0].storage),
                        vec(mesh.aabb.center), vec(mesh.aabb.halfExtents), param('mesh_color'), param('outline_color'),
                        param('outline_thickness'), param('shadow_color'), param('shadow_offset'), param('font_pxrange'),
                        param('font_sdfIntensity'), param('texture_msdfMap'), param('texture_emissiveMap'));
                }
                pages.push(page);
            }
            entry.push(pages, text._model.meshInstances.length);
            if (chance(0.3)) {
                const aabb = element.aabb;
                entry.push(aabb ? [vec(aabb.center), vec(aabb.halfExtents)] : null);
            }
            entry.push(warnings.splice(0));
            log.push(entry);
        };

        const ops = [
            ['text', () => { element.text = plainText(); }],
            ['text', () => { element.text = plainText(); }],
            ['markup', () => { element.enableMarkup = true; element.text = markupText(); }],
            ['markupText', () => { element.text = markupText(); }],
            ['enableMarkup', () => { element.enableMarkup = chance(0.5); }],
            ['font', () => { element.font = makeFont(); }],
            ['fontSize', () => { element.fontSize = pick(random, [8, 16, 24, 32, 40, 64, 13.5]); }],
            ['lineHeight', () => { element.lineHeight = pick(random, [16, 32, 40, 64, 20.25]); }],
            ['spacing', () => { element.spacing = pick(random, [1, 0.5, 2, 1.25]); }],
            ['letterSpacing', () => { element.letterSpacing = pick(random, [0, 0.1, -0.05, 0.5]); }],
            ['wrapLines', () => { element.wrapLines = chance(0.7); }],
            ['maxLines', () => { element.maxLines = pick(random, [null, -1, 1, 2, 3, 5]); }],
            ['justify', () => { element.justify = chance(0.6); }],
            ['alignment', () => { element.alignment = chance(0.5) ? new Vec2(unit(), unit()) : [unit(), unit()]; }],
            ['autoWidth', () => { element.autoWidth = chance(0.5); }],
            ['autoHeight', () => { element.autoHeight = chance(0.5); }],
            ['autoFitWidth', () => { element.autoFitWidth = chance(0.6); }],
            ['autoFitHeight', () => { element.autoFitHeight = chance(0.6); }],
            ['minFontSize', () => { element.minFontSize = pick(random, [4, 8, 12, 20]); }],
            ['maxFontSize', () => { element.maxFontSize = pick(random, [16, 32, 48, 64]); }],
            ['width', () => { element.width = pick(random, [10, 50, 100, 150.5, 200, 400]); }],
            ['height', () => { element.height = pick(random, [10, 32, 64, 100, 300]); }],
            ['pivot', () => { element.pivot = new Vec2(unit(), unit()); }],
            ['anchor', () => { element.anchor = chance(0.5) ? new Vec4(0, 0, 1, 1) : new Vec4(0.5, 0.5, 0.5, 0.5); }],
            ['rtlReorder', () => { element.rtlReorder = chance(0.6); }],
            ['color', () => { element.color = new Color(unit(), unit(), unit()); }],
            ['colorSelf', () => { element.color = element.color; }],
            ['opacity', () => { element.opacity = unit(); }],
            ['outlineColor', () => { element.outlineColor = colorValue(); }],
            ['outlineThickness', () => { element.outlineThickness = pick(random, [0, 0.2, 0.5, 1]); }],
            ['shadowColor', () => { element.shadowColor = colorValue(); }],
            ['shadowOffset', () => { element.shadowOffset = chance(0.5) ? new Vec2(unit() - 0.5, unit()) : [unit(), -unit()]; }],
            ['rangeStart', () => { element.rangeStart = Math.floor(random() * 12) - 2; }],
            ['rangeEnd', () => { element.rangeEnd = Math.floor(random() * 40) - 2; }],
            ['drawOrder', () => { element.drawOrder = Math.floor(random() * 10); }],
            ['enabled', () => { element.enabled = !element.enabled; }]
        ];

        snapshot('init');
        const steps = pick(random, [4, 8, 12, 20]);
        for (let s = 0; s < steps; s++) {
            const [name, op] = pick(random, ops);
            op();
            snapshot(name);
        }

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
