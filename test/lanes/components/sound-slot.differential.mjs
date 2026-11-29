// Differential test: upstream SoundSlot (framework/components/sound/slot.js) vs the lane's
// (src/components/sound/slot.lil, from the lane build).
//
// Each case builds one slot per side over identical mock worlds: a SoundComponent stand-in (an EventHandler whose
// fire is traced), a sound manager with a fake Web Audio context (or none: inert instances), a registry of real
// upstream Assets holding real upstream Sounds. Both sides create real upstream SoundInstance/SoundInstance3d
// objects. The same seeded operation list runs on both: property writes (volume, pitch, loop, autoPlay, overlap,
// startTime, duration, asset) with numbers, -0, NaN, Infinity, strings, null, undefined, booleans and Assets;
// play/pause/resume/stop/load; registry add/load/remove events; instance end events; component volume, pitch,
// positional and enabled edits; external nodes; updatePosition. After every operation both sides must agree exactly
// (Object.is) on every public getter, every instance's state and settings, the listener counts on every mock and
// the trace of slot events, component events, registry loads and console warnings/errors.
//
// node test/lanes/components/sound-slot.differential.mjs [lane build] [cases]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { EventHandler } from '../../../upstream/engine/src/core/event-handler.js';
import { Asset } from '../../../upstream/engine/src/framework/asset/asset.js';
import { Sound } from '../../../upstream/engine/src/platform/sound/sound.js';
import { SoundSlot } from '../../../upstream/engine/src/framework/components/sound/slot.js';

const modulePath = process.argv[2] ?? '.tmp/lanes/components.mjs';
const caseCount = Number(process.argv[3] ?? 4000);
const { SoundSlot: LaneSlot } = await import(pathToFileURL(resolve(modulePath)).href);
assert.notEqual(LaneSlot, SoundSlot);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const pick = (random, values) => values[Math.floor(random() * values.length)];

const SCALARS = [0, -0, 1, 0.5, 2, 3.5, 6, 100, -1, -4.2, NaN, Infinity, -Infinity, 0.004, 1e-12, '2', '0.3', 'x', '',
    null, undefined, true, false];
const ASSETS = [null, undefined, 0, 1, 2, 3, 4, 99, '1', '3', 'asset1', 'asset3'];
const EVENTS = ['play', 'pause', 'resume', 'stop', 'end', 'load'];

// A fake Web Audio graph: every node connects, every source starts and stops; `currentTime` advances by op.
function makeContext(trace) {
    const param = () => ({ value: 0 });
    const node = extra => ({ connect() {}, disconnect() {}, ...extra });
    const ctx = {
        currentTime: 0,
        destination: node({ label: 'speakers' }),
        createGain: () => node({ gain: param() }),
        createPanner: () => node({ positionX: param(), positionY: param(), positionZ: param() }),
        createBufferSource: () => {
            const s = node({ playbackRate: param(), loop: false, loopStart: 0, loopEnd: 0, buffer: null, onended: null,
                start: (...a) => trace.push(`start ${a.map(String).join(',')}`), stop: () => {} });
            ctx.sources.push(s);
            return s;
        },
        sources: []
    };
    return ctx;
}

function makeWorld(trace, withContext) {
    const listeners = [];
    const handler = (label) => { const h = new EventHandler(); listeners.push([label, h]); return h; };
    const assets = handler('assets');
    const byId = new Map();
    assets.get = id => byId.get(id) ?? byId.get(Number(id));
    assets.load = (asset) => { trace.push(`registry load ${asset.id}`); };
    const manager = handler('manager');
    manager.context = withContext ? makeContext(trace) : null;
    manager.suspended = false;
    manager.volume = 1;
    const position = { x: 1, y: 2, z: 3 };
    const component = handler('component');
    Object.assign(component, {
        volume: 1, pitch: 1, positional: false, enabled: true,
        maxDistance: 10, refDistance: 1, rollOffFactor: 1, distanceModel: 'linear',
        entity: { enabled: true, getPosition: () => position },
        system: { app: { assets }, manager }
    });
    component.fire = function (name, slot, instance) {
        trace.push(`component ${name} ${slot === this.slot} ${instance?.__id}`);
        return EventHandler.prototype.fire.call(this, name, slot, instance);
    };
    // Assets 1..4: 1 and 2 loaded (durations 4 and 2.5), 3 added later, 4 registered without a resource.
    const made = [];
    for (let id = 1; id <= 4; id++) {
        const a = new Asset(`a${id}`, 'audio', null);
        a.id = id;
        if (id === 1) a.resource = new Sound({ duration: 4 });
        if (id === 2) a.resource = new Sound({ duration: 2.5 });
        made.push(a);
        listeners.push([`asset${id}`, a]);
        if (id !== 3) byId.set(id, a);
    }
    const nodes = [{ label: 'n0', connect() {}, disconnect() {} }, { label: 'n1', connect() {}, disconnect() {} }];
    return { assets, byId, manager, component, made, listeners, nodes, position };
}

function genOps(random, n) {
    const ops = [];
    const props = ['volume', 'pitch', 'loop', 'autoPlay', 'overlap', 'startTime', 'duration'];
    for (let i = 0; i < n; i++) {
        const k = Math.floor(random() * 24);
        switch (k) {
            case 0: case 1: case 2: ops.push(['set', pick(random, props), pick(random, SCALARS)]); break;
            case 3: ops.push(['asset', pick(random, ASSETS)]); break;
            case 4: case 5: case 6: ops.push(['play']); break;
            case 7: ops.push(['pause']); break;
            case 8: ops.push(['resume']); break;
            case 9: ops.push(['stop']); break;
            case 10: ops.push(['load']); break;
            case 11: ops.push(['add3', random() < 0.6]); break;
            case 12: ops.push(['assetLoad', 1 + Math.floor(random() * 4), pick(random, [null, 0, 3, 1.5])]); break;
            case 13: ops.push(['assetRemove', 1 + Math.floor(random() * 4)]); break;
            case 14: case 15: ops.push(['ended', Math.floor(random() * 4)]); break;
            case 16: ops.push(['compVolume', pick(random, [1, 0.5, 0, 2])]); break;
            case 17: ops.push(['compPitch', pick(random, [1, 0.5, 2])]); break;
            case 18: ops.push(['positional', random() < 0.5]); break;
            case 19: ops.push(['enabled', random() < 0.7, random() < 0.8]); break;
            case 20: ops.push(['nodes', Math.floor(random() * 4)]); break;
            case 21: ops.push(['clearNodes']); break;
            case 22: ops.push(['updatePosition']); break;
            default: ops.push(['time', pick(random, [0.1, 0.5, 2])]); break;
        }
    }
    return ops;
}

// Warnings and errors join the trace of the side that printed them.
let consoleTrace = null;
console.warn = (...a) => consoleTrace.push(`warn ${a.join(' ')}`);
console.error = (...a) => consoleTrace.push(`error ${a.join(' ')}`);

function run(Slot, withContext, options, ops) {
    const trace = [];
    consoleTrace = trace;
    const w = makeWorld(trace, withContext);
    const resolveAsset = v => (typeof v === 'string' && v.startsWith('asset') ? w.made[Number(v.slice(5)) - 1] : v);
    let ids = 0;
    const idOf = (inst) => {
        if (inst && inst.__id === undefined) inst.__id = ids++;
        return inst?.__id;
    };
    const opts = { ...options };
    if ('asset' in opts) opts.asset = resolveAsset(opts.asset);
    const slot = options === undefined ? new Slot(w.component) : new Slot(w.component, 'S', opts);
    w.component.slot = slot;
    for (const e of EVENTS) slot.on(e, (x) => trace.push(`slot ${e} ${e === 'load' ? x?.duration : idOf(x)}`));
    const states = [];
    for (const op of ops) {
        try {
            switch (op[0]) {
                case 'set': slot[op[1]] = op[2]; break;
                case 'asset': slot.asset = resolveAsset(op[1]); break;
                case 'play': trace.push(`play -> ${idOf(slot.play())}`); break;
                case 'pause': trace.push(`pause -> ${slot.pause()}`); break;
                case 'resume': trace.push(`resume -> ${slot.resume()}`); break;
                case 'stop': trace.push(`stop -> ${slot.stop()}`); break;
                case 'load': slot.load(); break;
                case 'add3': {
                    const a = w.made[2];
                    a.resource = op[1] ? new Sound({ duration: 3 }) : null;
                    w.byId.set(3, a);
                    w.assets.fire('add:3', a);
                    break;
                }
                case 'assetLoad': {
                    const a = w.made[op[1] - 1];
                    a.resource = op[2] === null ? null : new Sound({ duration: op[2] });
                    a.fire('load', a);
                    break;
                }
                case 'assetRemove': w.made[op[1] - 1].fire('remove', w.made[op[1] - 1]); break;
                case 'ended': {
                    const inst = slot.instances[op[1]];
                    if (inst?.source?.onended) inst.source.onended();
                    break;
                }
                case 'compVolume': w.component.volume = op[1]; break;
                case 'compPitch': w.component.pitch = op[1]; break;
                case 'positional': w.component.positional = op[1]; break;
                case 'enabled': w.component.enabled = op[1]; w.component.entity.enabled = op[2]; break;
                case 'nodes': slot.setExternalNodes(op[1] < 2 ? w.nodes[op[1]] : op[1] === 2 ? null : w.nodes[0],
                    op[1] === 3 ? w.nodes[1] : undefined); break;
                case 'clearNodes': slot.clearExternalNodes(); break;
                case 'updatePosition': slot.updatePosition({ x: 4, y: 5, z: 6 }); break;
                case 'time': if (w.manager.context) w.manager.context.currentTime += op[1]; break;
            }
        } catch (err) {
            trace.push(`throw ${err.constructor.name} ${err.message}`);
        }
        const a = slot.asset;
        states.push([
            slot.volume, slot.pitch, slot.loop, slot.autoPlay, slot.overlap, slot.startTime, slot.duration,
            a instanceof Asset ? `asset${a.id}` : a, slot.isLoaded, slot.isPaused, slot.isPlaying, slot.isStopped,
            slot.name, slot.getExternalNodes().map(n => n?.label ?? n).join(','),
            JSON.stringify(slot.instances.map(i => [idOf(i), i.isPlaying, i.isPaused, i.isStopped, i.volume, i.pitch,
                i.loop, i.startTime, i.duration, i.sound?.duration, i._playWhenLoaded, i.constructor.name])),
            w.listeners.map(([label, h]) => `${label}:${[...h._callbacks].map(([n, l]) => `${n}=${l.length}`).join(',')}`).join(' '),
            slot._callbacks instanceof Map ? [...slot._callbacks].map(([n, l]) => `${n}=${l.length}`).join(',') : '',
            trace.splice(0).join('|')
        ]);
    }
    return states;
}

const random = rng(0x50a7d);
let opsTotal = 0;
let plays = 0;
for (let c = 0; c < caseCount; c++) {
    let options;
    if (random() < 0.9) {
        options = {};
        for (const key of ['volume', 'pitch', 'loop', 'startTime', 'duration', 'overlap', 'autoPlay']) {
            if (random() < 0.5) options[key] = pick(random, SCALARS);
        }
        if (random() < 0.85) options.asset = pick(random, ASSETS);
    }
    const withContext = random() < 0.7;
    const ops = genOps(random, 10 + Math.floor(random() * 50));
    opsTotal += ops.length;
    const a = run(SoundSlot, withContext, options, ops);
    const b = run(LaneSlot, withContext, options, ops);
    for (let i = 0; i < ops.length; i++) {
        const sa = a[i], sb = b[i];
        for (let j = 0; j < sa.length; j++) {
            if (!Object.is(sa[j], sb[j])) {
                assert.fail(`case ${c} op ${i} ${JSON.stringify(ops[i])} field ${j}: upstream ${JSON.stringify(sa[j])} vs lane ${JSON.stringify(sb[j])}\n` +
                    `options ${JSON.stringify(options)} context ${withContext} ops ${JSON.stringify(ops.slice(0, i + 1))}`);
            }
        }
        plays += sa[sa.length - 1].split('|').filter(t => t.startsWith('slot play')).length;
    }
}
console.log(JSON.stringify({ cases: caseCount, ops: opsTotal, instancePlays: plays, identical: true }));
