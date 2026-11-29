// Differential test: upstream ButtonComponent + ButtonComponentSystem (framework/components/button/*.js) vs the
// lane's (src/components/button/*.lil).
//
// Each case builds one world per side: a button entity and three image entities (real upstream GraphNodes) with
// element stand-ins modeled on ElementComponent/ImageElement (image, text or group; color/opacity/sprite setters
// firing set:* like upstream), a mock app whose `systems` fires 'update', and the side's ButtonComponentSystem.
// Both sides then apply the same seeded operation list: transition mode (including unknown modes), tints (Color,
// arrays, falsy values, equal values), fade durations, sprite assets and frames, active and enabled toggles, hit
// padding, imageEntity swaps (entity, guid string, unknown guid, null), element input events (mouse, touch, xr
// select, click), user edits of the image element, element removal and re-adding, clock advances with system
// updates, clones and component removal. After every operation both sides must agree exactly (Object.is) on every
// button getter, every element's color/opacity/sprite, the listener counts on every element and entity, and the
// full trace of fired button events (with their event objects) and element writes.
//
// node test/lanes/components/button.differential.mjs [built lane .mjs] [cases]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Both `now` implementations capture Date.now when their module loads: install the scripted clock first.
let clock = 1000;
Date.now = () => clock;

const { EventHandler } = await import('../../../upstream/engine/src/core/event-handler.js');
const { GraphNode } = await import('../../../upstream/engine/src/scene/graph-node.js');
const { Color: UpColor } = await import('../../../upstream/engine/src/core/math/color.js');
const { Vec4: UpVec4 } = await import('../../../upstream/engine/src/core/math/vec4.js');
const { ButtonComponentSystem: UpSystem } = await import('../../../upstream/engine/src/framework/components/button/system.js');

const modulePath = process.argv[2] ?? '.tmp/lanes/components.mjs';
const caseCount = Number(process.argv[3] ?? 3000);
const lane = await import(pathToFileURL(resolve(modulePath)).href);

const UPSTREAM = { name: 'upstream', System: UpSystem, Color: UpColor, Vec4: UpVec4 };
const LANE = { name: 'lane', System: lane.ButtonComponentSystem, Color: lane.Color, Vec4: lane.Vec4 };

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const pick = (random, values) => values[Math.floor(random() * values.length)];

const BUTTON_EVENTS = ['mousedown', 'mouseup', 'mouseenter', 'mouseleave', 'click', 'touchstart', 'touchend',
    'touchcancel', 'touchleave', 'selectstart', 'selectend', 'selectenter', 'selectleave', 'hoverstart', 'hoverend',
    'pressedstart', 'pressedend'];
const INPUT_EVENTS = ['mouseenter', 'mouseleave', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'touchleave',
    'touchcancel', 'selectstart', 'selectend', 'selectenter', 'selectleave', 'click'];
const ELEMENT_EVENTS = ['beforeremove', 'set:color', 'set:opacity', 'set:spriteAsset', 'set:spriteFrame', ...INPUT_EVENTS];
const COMPONENTS = ['r', 'g', 'b', 'a'];
const SCALARS = [0, 1, 0.5, 0.25, 0.75, 0.1, 0.9, 0.333, 1e-7, 2, -0.5];
const FADES = [0, 0, 100, 250, 16.7, 1000, -0, 3];
const DTS = [0, 1, 16, 16.7, 33, 50, 99, 100, 120, 250, 400, 1000];
const ASSETS = [null, 0, 1, 2, 3, 7];
const FRAMES = [0, 1, 2, 3, -0, 3.5, NaN, 0.5, null];
const MODES = [0, 1, 0, 1, 2, -0, -1];
const TYPES = ['image', 'image', 'image', 'text', 'group'];

// The element stand-in: ElementComponent's `_setValue` routing over ImageElement/TextElement setters.
class MockElement extends EventHandler {
    constructor(type, Color, trace, label) {
        super();
        this.type = type;
        this.label = label;
        this._trace = trace;
        this._color = new Color(1, 1, 1, 1);
        this._spriteAsset = null;
        this._spriteFrame = 0;
    }

    get color() { return this.type === 'group' ? null : this._color; }

    set color(value) {
        this._trace.push(`${this.label}.color=${value.r},${value.g},${value.b}`);
        if (this.type === 'group') return;
        const { r, g, b } = value;
        if (this.type === 'text' && this._color.r === r && this._color.g === g && this._color.b === b) return;
        this._color.r = r; this._color.g = g; this._color.b = b;
        this.fire('set:color', this._color);
    }

    get opacity() { return this.type === 'group' ? null : this._color.a; }

    set opacity(value) {
        this._trace.push(`${this.label}.opacity=${value}`);
        if (this.type === 'group') return;
        this._color.a = value;
        this.fire('set:opacity', value);
    }

    get spriteAsset() { return this.type === 'image' ? this._spriteAsset : null; }

    set spriteAsset(value) {
        this._trace.push(`${this.label}.spriteAsset=${value}`);
        if (this.type !== 'image') return;
        this._spriteAsset = value;
        this.fire('set:spriteAsset', value);
    }

    get spriteFrame() { return this.type === 'image' ? this._spriteFrame : null; }

    set spriteFrame(value) {
        this._trace.push(`${this.label}.spriteFrame=${value}`);
        if (this.type !== 'image') return;
        this._spriteFrame = value;
        this.fire('set:spriteFrame', value);
    }
}

function makeEntity(name, guid) {
    const e = new GraphNode(name);
    e.guid = guid;
    e.c = {};
    Object.defineProperty(e, 'enabled', { value: true, writable: true, configurable: true });
    return e;
}

function makeWorld(side, types, trace) {
    const systems = new EventHandler();
    const byGuid = new Map();
    const app = { systems, getEntityFromIndex: guid => byGuid.get(guid) };
    const system = new side.System(app);
    const entities = ['button', 'image1', 'image2', 'clone'].map((n, i) => makeEntity(n, `guid-${i}`));
    for (const e of entities) byGuid.set(e.guid, e);
    const elements = [];
    const addElement = (i, type) => {
        const el = new MockElement(type, side.Color, trace, `${entities[i].name}#${elements.length}`);
        elements.push(el);
        entities[i].element = el;
        entities[i].fire('element:add', el);
    };
    const removeElement = (i) => {
        const el = entities[i].element;
        if (!el) return;
        el.fire('beforeremove');
        entities[i].element = undefined;
    };
    addElement(0, types[0]);
    addElement(1, types[1]);
    if (types[2]) addElement(2, types[2]);
    return { side, app, system, entities, elements, addElement, removeElement };
}

function genData(random) {
    const data = {};
    const maybe = (key, values) => { if (random() < 0.3) data[key] = pick(random, values); };
    maybe('enabled', [true, false, undefined]);
    maybe('active', [true, false, undefined]);
    maybe('imageEntity', ['entity0', 'entity1', 'guid-2', 'guid-9', null, undefined]);
    maybe('transitionMode', MODES);
    maybe('hoverTint', ['color', 'arr3', 'arr4', null, undefined]);
    maybe('pressedTint', ['color', 'arr4', null]);
    maybe('inactiveTint', ['color', 'arr3']);
    maybe('fadeDuration', FADES);
    maybe('hitPadding', ['vec', 'arr4', null, undefined, 0]);
    maybe('hoverSpriteAsset', ASSETS);
    maybe('hoverSpriteFrame', FRAMES);
    maybe('pressedSpriteAsset', ASSETS);
    maybe('pressedSpriteFrame', FRAMES);
    maybe('inactiveSpriteAsset', ASSETS);
    maybe('inactiveSpriteFrame', FRAMES);
    return data;
}

function genColor(random) {
    return [pick(random, SCALARS), pick(random, SCALARS), pick(random, SCALARS), pick(random, SCALARS)];
}

function genOps(random, n) {
    const ops = [];
    for (let i = 0; i < n; i++) {
        const k = Math.floor(random() * 30);
        switch (k) {
            case 0: ops.push(['transitionMode', pick(random, MODES)]); break;
            case 1: case 2: ops.push(['tint', pick(random, ['hoverTint', 'pressedTint', 'inactiveTint']),
                pick(random, ['color', 'color', 'arr3', 'arr4', 'same', null, undefined, 0]), genColor(random)]); break;
            case 3: ops.push(['fadeDuration', pick(random, FADES)]); break;
            case 4: ops.push(['spriteAsset', pick(random, ['hover', 'pressed', 'inactive']), pick(random, ASSETS)]); break;
            case 5: ops.push(['spriteFrame', pick(random, ['hover', 'pressed', 'inactive']), pick(random, FRAMES)]); break;
            case 6: ops.push(['active', random() < 0.6]); break;
            case 7: ops.push(['hitPadding', pick(random, ['vec', 'arr4', null, 0, undefined]), genColor(random)]); break;
            case 8: case 9: case 10: case 11: case 12:
                ops.push(['input', pick(random, INPUT_EVENTS)]); break;
            case 13: case 14: case 15: ops.push(['tick', pick(random, DTS)]); break;
            case 16: ops.push(['imageEntity', pick(random, ['entity0', 'entity1', 'entity2', 'guid-1', 'guid-2', 'guid-9', null])]); break;
            case 17: ops.push(['userColor', pick(random, [0, 1, 2]), genColor(random)]); break;
            case 18: ops.push(['userOpacity', pick(random, [0, 1, 2]), pick(random, SCALARS)]); break;
            case 19: ops.push(['userSprite', pick(random, [0, 1, 2]), pick(random, ASSETS), pick(random, FRAMES)]); break;
            case 20: ops.push(['removeElement', pick(random, [0, 1, 2])]); break;
            case 21: ops.push(['addElement', pick(random, [0, 1, 2]), pick(random, TYPES)]); break;
            case 22: ops.push(['enabled', random() < 0.6]); break;
            case 23: ops.push(['entityEnabled', random() < 0.7]); break;
            case 24: ops.push(['clone']); break;
            case 25: ops.push(['remove']); break;
            case 26: ops.push(['readd', genData(random)]); break;
            case 27: ops.push(['onUpdate']); break;
            default: ops.push(['tick', pick(random, DTS)]); break;
        }
    }
    return ops;
}

function value(w, spec, rgba) {
    const { Color, Vec4 } = w.side;
    switch (spec) {
        case 'color': return new Color(rgba[0], rgba[1], rgba[2], rgba[3]);
        case 'vec': return new Vec4(rgba[0], rgba[1], rgba[2], rgba[3]);
        case 'arr3': return rgba.slice(0, 3);
        case 'arr4': return rgba.slice();
        case 'entity0': return w.entities[0];
        case 'entity1': return w.entities[1];
        case 'entity2': return w.entities[2];
        default: return spec;
    }
}

function resolveData(w, data) {
    const out = {};
    const rgba = [0.2, 0.4, 0.6, 0.8];
    for (const [k, v] of Object.entries(data)) out[k] = typeof v === 'string' ? value(w, v, rgba) : v;
    return out;
}

function describe(w, x) {
    const { Color, Vec4 } = w.side;
    if (x instanceof Color) return `Color(${COMPONENTS.map(c => Object.is(x[c], -0) ? '-0' : String(x[c])).join(',')})`;
    if (x instanceof Vec4) return `Vec4(${x.x},${x.y},${x.z},${x.w})`;
    const i = w.entities.indexOf(x);
    if (i >= 0) return `entity${i}`;
    if (x && typeof x === 'object') return `object ${x.constructor?.name}`;
    return Object.is(x, -0) ? '-0' : typeof x === 'number' ? String(x) : `${typeof x}:${String(x)}`;
}

function snapshot(w, button) {
    const out = [];
    const b = button;
    if (b) {
        for (const p of ['enabled', 'active', 'imageEntity', 'hitPadding', 'transitionMode', 'hoverTint', 'pressedTint',
            'inactiveTint', 'fadeDuration', 'hoverSpriteAsset', 'hoverSpriteFrame', 'pressedSpriteAsset',
            'pressedSpriteFrame', 'inactiveSpriteAsset', 'inactiveSpriteFrame']) {
            out.push(`${p}=${describe(w, b[p])}`);
        }
    }
    for (const el of w.elements) {
        out.push(`${el.label}:${el.type}:${describe(w, el._color)}:${describe(w, el._spriteAsset)}:${describe(w, el._spriteFrame)}:` +
            ELEMENT_EVENTS.map(n => el._callbacks.get(n)?.length ?? 0).join(','));
    }
    for (const e of w.entities) out.push(`${e.name}:${e._callbacks.get('element:add')?.length ?? 0}:${e.button === b}`);
    out.push(`systems:${w.app.systems._callbacks.get('update')?.length ?? 0}`);
    return out.join(' | ');
}

function run(side, types, data, ops) {
    clock = 1000;
    const trace = [];
    const w = makeWorld(side, types, trace);
    const listen = (b, tag) => {
        for (const name of BUTTON_EVENTS) {
            b.on(name, (evt, extra) => trace.push(`${tag} ${name} ${evt?.tag ?? describe(w, evt)} ${extra === undefined}`));
        }
    };
    let eventSeq = 0;
    let button = w.system.addComponent(w.entities[0], resolveData(w, data));
    listen(button, 'b');
    const states = [];
    for (const op of ops) {
        try {
            switch (op[0]) {
                case 'transitionMode': button.transitionMode = op[1]; break;
                case 'tint': {
                    const v = op[2] === 'same' ? button[op[1]]?.clone?.() ?? null : value(w, op[2], op[3]);
                    button[op[1]] = v;
                    break;
                }
                case 'fadeDuration': button.fadeDuration = op[1]; break;
                case 'spriteAsset': button[`${op[1]}SpriteAsset`] = op[2]; break;
                case 'spriteFrame': button[`${op[1]}SpriteFrame`] = op[2]; break;
                case 'active': button.active = op[1]; break;
                case 'hitPadding': button.hitPadding = value(w, op[1], op[2]); break;
                case 'input': {
                    const el = w.entities[0].element;
                    if (el) {
                        const tag = `evt${eventSeq++}`;
                        el.fire(op[1], { tag, event: { preventDefault: () => trace.push(`preventDefault ${tag}`) } });
                    }
                    break;
                }
                case 'tick': clock += op[1]; w.app.systems.fire('update', op[1] / 1000); break;
                case 'imageEntity': button.imageEntity = value(w, op[1]); break;
                case 'userColor': {
                    const el = w.entities[op[1]].element;
                    if (el) el.color = new side.Color(op[2][0], op[2][1], op[2][2]);
                    break;
                }
                case 'userOpacity': { const el = w.entities[op[1]].element; if (el) el.opacity = op[2]; break; }
                case 'userSprite': {
                    const el = w.entities[op[1]].element;
                    if (el) { el.spriteAsset = op[2]; el.spriteFrame = op[3]; }
                    break;
                }
                case 'removeElement': w.removeElement(op[1]); break;
                case 'addElement': if (!w.entities[op[1]].element) w.addElement(op[1], op[2]); break;
                case 'enabled': button.enabled = op[1]; break;
                case 'entityEnabled': w.entities[0].enabled = op[1]; break;
                case 'clone': {
                    const target = w.entities[3];
                    if (target.button) w.system.removeComponent(target);
                    const c = w.system.cloneComponent(w.entities[0], target);
                    c.resolveDuplicatedEntityReferenceProperties(button, { 'guid-1': w.entities[2], 'guid-2': w.entities[1] });
                    trace.push(`clone ${snapshot(w, c)}`);
                    w.system.removeComponent(target);
                    break;
                }
                case 'remove': if (w.entities[0].button) w.system.removeComponent(w.entities[0]); break;
                case 'readd':
                    if (!w.entities[0].button) {
                        button = w.system.addComponent(w.entities[0], resolveData(w, op[1]));
                        listen(button, `b${eventSeq++}`);
                    }
                    break;
                case 'onUpdate': button.onUpdate(); break;
            }
        } catch (err) {
            trace.push(`throw ${err.constructor.name}`);
        }
        states.push([snapshot(w, button), trace.splice(0)]);
    }
    return states;
}

const random = rng(0xb0770);
let opsTotal = 0;
let events = 0;
for (let c = 0; c < caseCount; c++) {
    const types = [pick(random, TYPES), pick(random, TYPES), random() < 0.7 ? pick(random, TYPES) : null];
    const data = genData(random);
    if (random() < 0.6) data.imageEntity = pick(random, ['entity0', 'entity1']);
    const ops = genOps(random, 10 + Math.floor(random() * 60));
    opsTotal += ops.length;
    const a = run(UPSTREAM, types, data, ops);
    const b = run(LANE, types, data, ops);
    for (let i = 0; i < ops.length; i++) {
        const [sa, ta] = a[i];
        const [sb, tb] = b[i];
        if (sa !== sb || ta.length !== tb.length || ta.some((x, k) => x !== tb[k])) {
            assert.fail(`case ${c} op ${i} ${JSON.stringify(ops[i])}\nupstream ${sa}\n  ${ta.join('\n  ')}\nlane     ${sb}\n  ${tb.join('\n  ')}\n` +
                `types ${JSON.stringify(types)} data ${JSON.stringify(data)} ops ${JSON.stringify(ops.slice(0, i + 1))}`);
        }
        events += ta.length;
    }
}
console.log(JSON.stringify({ cases: caseCount, ops: opsTotal, traceEntries: events, identical: true }));
