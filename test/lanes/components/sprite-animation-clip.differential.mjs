// Differential test: upstream SpriteAnimationClip (framework/components/sprite/sprite-animation-clip.js) vs the
// lane's (src/components/sprite/sprite-animation-clip.lil).
//
// Each case builds one clip per side over identical mock worlds (a SpriteComponent stand-in, sprites with atlases,
// a registry of real upstream Assets) and applies the same seeded operation list: fps/loop/speed edits (0, -0,
// NaN, negative), frame/time writes, _update steps, play/pause/resume/stop, sprite and spriteAsset swaps by id,
// by Asset and to unknown ids, registry add/load events, sprite/atlas change events, current-clip switches and
// _destroy. After every operation both sides must agree exactly (Object.is) on frame, time, duration, flags,
// sprite and spriteAsset, the listener counts on every mock, and the trace of component calls and clip events.
//
// node test/lanes/components/sprite-animation-clip.differential.mjs [built sprite-clip.js] [cases]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { EventHandler } from '../../../upstream/engine/src/core/event-handler.js';
import { Asset } from '../../../upstream/engine/src/framework/asset/asset.js';
import { SpriteAnimationClip } from '../../../upstream/engine/src/framework/components/sprite/sprite-animation-clip.js';

const modulePath = process.argv[2] ?? '.tmp/lane-components/r4/x/sprite-clip.js';
const caseCount = Number(process.argv[3] ?? 5000);
const { SpriteAnimationClip: LaneClip } = await import(pathToFileURL(resolve(modulePath)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const pick = (random, values) => values[Math.floor(random() * values.length)];

const FPS = [0, -0, 12, -8, 0.5, 30, 7.3, -2.25, NaN, 60, 1e-9];
const SPEED = [1, 0, -1, 2.5, 0.37, -0.8];
const DT = [0, 1 / 60, 0.016, 0.1, 0.5, 1.7, 5, -0.03, 1e-7];
const SCALARS = [0, -0, 1, 2, 3.5, 7, 100, -1, -4.2, NaN, Infinity, 0.999, 1e-12];
const EVENTS = ['play', 'pause', 'resume', 'stop', 'end', 'loop'];

// One mock world per side; ids are stable so both sides see the same structure.
function makeWorld(trace) {
    const listeners = [];
    const handler = (label) => { const h = new EventHandler(); listeners.push([label, h]); return h; };
    const assets = handler('assets');
    const byId = new Map();
    assets.get = id => byId.get(id) ?? byId.get(Number(id));
    assets.load = (asset) => { trace.push(`load ${asset.id}`); };
    assets.add = (asset) => { byId.set(asset.id, asset); assets.fire(`add:${asset.id}`, asset); };

    const atlases = [0, 1].map((i) => {
        const a = handler(`atlas${i}`);
        a.texture = i === 0 ? { tex: 0 } : null;
        return a;
    });
    const sprites = [[5, 0, 0], [1, 1, 1], [0, 0, 2], [8, -1, 0], [3, 0, 1]].map(([frames, atlas, mode], i) => {
        const s = handler(`sprite${i}`);
        s.frameKeys = new Array(frames).fill(0);
        s.atlas = atlas < 0 ? null : atlases[atlas];
        s.renderMode = mode;
        s.index = i;
        return s;
    });
    const mi = {
        setParameter: (name, v) => trace.push(`set ${name} ${v?.tex}`),
        deleteParameter: name => trace.push(`del ${name}`)
    };
    const component = handler('component');
    Object.assign(component, {
        currentClip: null, _meshInstance: mi, speed: 1, enabled: true, entity: { enabled: true },
        system: { app: { assets } },
        addToLayers: () => trace.push('addToLayers'),
        removeFromLayers: () => trace.push('removeFromLayers'),
        _showFrame: f => trace.push(['show', f])
    });
    component.fire = function (name, clip) {
        trace.push(`component ${name} ${clip === this.clip}`);
        return EventHandler.prototype.fire.call(this, name, clip);
    };
    // Asset ids 1..4: 1 and 2 registered with atlas-ready sprites, 3 registered without a resource, 4 added later,
    // 5 a sprite without atlas waiting for its texture atlas asset 9.
    const made = [];
    for (let id = 1; id <= 5; id++) {
        const a = new Asset(`a${id}`, 'sprite', null, { textureAtlasAsset: 9 });
        a.id = id;
        if (id === 1) a.resource = sprites[0];
        if (id === 2) a.resource = sprites[4];
        if (id === 5) a.resource = sprites[3];
        made.push(a);
        listeners.push([`asset${id}`, a]);
        if (id !== 4) byId.set(id, a);
    }
    return { assets, sprites, atlases, component, made, listeners };
}

function genOps(random, n) {
    const ops = [];
    for (let i = 0; i < n; i++) {
        const k = Math.floor(random() * 22);
        switch (k) {
            case 0: ops.push(['fps', pick(random, FPS)]); break;
            case 1: ops.push(['loop', random() < 0.5]); break;
            case 2: ops.push(['speed', pick(random, SPEED)]); break;
            case 3: ops.push(['current', random() < 0.75]); break;
            case 4: ops.push(['frame', pick(random, SCALARS)]); break;
            case 5: ops.push(['time', pick(random, SCALARS)]); break;
            case 6: case 7: case 8: ops.push(['update', pick(random, DT)]); break;
            case 9: ops.push([pick(random, ['play', 'pause', 'resume', 'stop'])]); break;
            case 10: ops.push(['sprite', Math.floor(random() * 6) - 1]); break;
            case 11: ops.push(['spriteAsset', pick(random, [null, 0, 1, 2, 3, 4, 5, 77, '1', 'asset1', 'asset5'])]); break;
            case 12: ops.push(['addAsset4', Math.floor(random() * 3)]); break;
            case 13: ops.push(['assetLoad', 1 + Math.floor(random() * 5)]); break;
            case 14: ops.push(['assetRemove', 1 + Math.floor(random() * 5)]); break;
            case 15: ops.push(['atlasLoad']); break;
            case 16: ops.push(['spriteEvent', Math.floor(random() * 5), pick(random, ['set:meshes', 'set:pixelsPerUnit', 'set:atlas'])]); break;
            case 17: ops.push(['atlasTexture', Math.floor(random() * 2)]); break;
            case 18: ops.push(['enabled', random() < 0.7, random() < 0.8]); break;
            case 19: ops.push(['destroy']); break;
            case 20: ops.push(['assetResource', 1 + Math.floor(random() * 5), Math.floor(random() * 6) - 1]); break;
            default: ops.push(['update', pick(random, DT)]); break;
        }
    }
    return ops;
}

function run(Clip, data, ops) {
    const trace = [];
    const w = makeWorld(trace);
    const resolveAsset = v => (typeof v === 'string' && v.startsWith('asset') ? w.made[Number(v.slice(5)) - 1] : v);
    const clip = new Clip(w.component, { ...data, spriteAsset: resolveAsset(data.spriteAsset) });
    w.component.clip = clip;
    for (const e of EVENTS) clip.on(e, () => trace.push(`clip ${e}`));
    const states = [];
    for (const op of ops) {
        try {
            switch (op[0]) {
                case 'fps': clip.fps = op[1]; break;
                case 'loop': clip.loop = op[1]; break;
                case 'speed': w.component.speed = op[1]; break;
                case 'current': w.component.currentClip = op[1] ? clip : null; break;
                case 'frame': clip.frame = op[1]; break;
                case 'time': clip.time = op[1]; break;
                case 'update': clip._update(op[1]); break;
                case 'play': clip.play(); break;
                case 'pause': clip.pause(); break;
                case 'resume': clip.resume(); break;
                case 'stop': clip.stop(); break;
                case 'sprite': clip.sprite = op[1] < 0 ? null : w.sprites[op[1]]; break;
                case 'spriteAsset': clip.spriteAsset = resolveAsset(op[1]); break;
                case 'addAsset4': {
                    const a = w.made[3];
                    a.resource = op[1] === 0 ? null : w.sprites[op[1] === 1 ? 1 : 3];
                    w.assets.add(a);
                    break;
                }
                case 'assetLoad': w.made[op[1] - 1].fire('load', w.made[op[1] - 1]); break;
                case 'assetRemove': w.made[op[1] - 1].fire('remove', w.made[op[1] - 1]); break;
                case 'atlasLoad': w.assets.fire('load:9', { id: 9 }); break;
                case 'spriteEvent': w.sprites[op[1]].fire(op[2]); break;
                case 'atlasTexture': w.atlases[op[1]].fire('set:texture'); break;
                case 'enabled': w.component.enabled = op[1]; w.component.entity.enabled = op[2]; break;
                case 'destroy': clip._destroy(); break;
                case 'assetResource': w.made[op[1] - 1].resource = op[2] < 0 ? null : w.sprites[op[2]]; break;
            }
        } catch (err) {
            trace.push(`throw ${err.constructor.name}`);
        }
        const sprite = clip.sprite;
        const sa = clip.spriteAsset;
        states.push([
            clip.frame, clip.time, clip.duration, clip.isPlaying, clip.isPaused, clip.fps, !!clip.loop, clip.name,
            sprite ? sprite.index : sprite, sa instanceof Asset ? `asset${sa.id}` : sa,
            w.listeners.map(([label, h]) => `${label}:${[...h._callbacks].map(([n, l]) => `${n}=${l.length}`).join(',')}`).join(' '),
            trace.splice(0)
        ]);
    }
    return states;
}

const random = rng(0x5be1a);
let opsTotal = 0;
let showFrames = 0;
for (let c = 0; c < caseCount; c++) {
    const data = {
        fps: pick(random, [undefined, ...FPS]), loop: pick(random, [undefined, false, true]),
        name: pick(random, ['walk', undefined, 'run']),
        spriteAsset: pick(random, [undefined, null, 1, 2, 3, 4, 5, 'asset1', 'asset2', 'asset4'])
    };
    const ops = genOps(random, 10 + Math.floor(random() * 50));
    opsTotal += ops.length;
    const a = run(SpriteAnimationClip, data, ops);
    const b = run(LaneClip, data, ops);
    for (let i = 0; i < ops.length; i++) {
        const sa = a[i], sb = b[i];
        for (let j = 0; j < sa.length; j++) {
            const same = j === sa.length - 1 ?
                sa[j].length === sb[j].length && sa[j].every((x, k) => (Array.isArray(x) ? Array.isArray(sb[j][k]) && Object.is(x[1], sb[j][k][1]) : x === sb[j][k])) :
                Object.is(sa[j], sb[j]);
            if (!same) {
                assert.fail(`case ${c} op ${i} ${JSON.stringify(ops[i])} field ${j}: upstream ${JSON.stringify(sa[j])} vs lane ${JSON.stringify(sb[j])}\n` +
                    `data ${JSON.stringify(data)} ops ${JSON.stringify(ops.slice(0, i + 1))}`);
            }
        }
        showFrames += sa[sa.length - 1].filter(Array.isArray).length;
    }
}
console.log(JSON.stringify({ cases: caseCount, ops: opsTotal, showFrames, identical: true }));
