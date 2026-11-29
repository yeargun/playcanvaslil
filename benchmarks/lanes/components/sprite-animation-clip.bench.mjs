// Sprite animation stepping (what SpriteComponentSystem runs per playing clip every frame): upstream
// SpriteAnimationClip vs the lane's. N playing clips over an 8-frame sprite, the current clip of a component whose
// _showFrame is a no-op, stepped with dt = 1/60 (frame changes, wraps and 'loop' events included); then frame/time
// writes. Each side runs in its own process (in one process the side allocated second loses up to 2x at 10k clips
// to memory placement), alternating; median nanoseconds per clip operation over the runs.
//
// node benchmarks/lanes/components/sprite-animation-clip.bench.mjs [built sprite-clip.js]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { EventHandler } from '../../../upstream/engine/src/core/event-handler.js';
import { SpriteAnimationClip } from '../../../upstream/engine/src/framework/components/sprite/sprite-animation-clip.js';

const modulePath = resolve(process.argv[2] ?? '.tmp/lane-components/r4/z/sprite-clip.js');
const side = process.argv[3];

function world(Clip, n) {
    const assets = new EventHandler();
    assets.get = () => undefined;
    const sprite = new EventHandler();
    sprite.frameKeys = new Array(8).fill(0);
    sprite.atlas = null;
    sprite.renderMode = 0;
    const clips = [];
    for (let i = 0; i < n; i++) {
        const component = new EventHandler();
        Object.assign(component, { speed: 1 + (i % 3) * 0.5, enabled: true, entity: { enabled: true },
            system: { app: { assets } }, _meshInstance: null, addToLayers() {}, removeFromLayers() {}, _showFrame() {} });
        const clip = new Clip(component, { fps: 10 + (i % 7), loop: true, name: 'c' });
        component.currentClip = clip;
        clip.sprite = sprite;
        clip.play();
        clips.push(clip);
    }
    return clips;
}

const step = (clips, frames) => { for (let f = 0; f < frames; f++) for (const c of clips) c._update(1 / 60); };
const seek = (clips, frames) => { for (let f = 0; f < frames; f++) for (const c of clips) { c.frame = f & 7; c.time = f * 0.013; } };

function time(fn, clips, frames) {
    const start = process.hrtime.bigint();
    fn(clips, frames);
    return Number(process.hrtime.bigint() - start) / (clips.length * frames);
}
const median = v => [...v].sort((a, b) => a - b)[v.length >> 1];

const CASES = [['_update, 100 clips', step, 100], ['_update, 10k clips', step, 10000], ['frame + time writes, 1k clips', seek, 1000]];

if (side) {
    // Child: one side, every case, warmed; prints ns/op per case.
    const Clip = side === 'lane' ? (await import(pathToFileURL(modulePath).href)).SpriteAnimationClip : SpriteAnimationClip;
    const out = [];
    for (const [, fn, n] of CASES) {
        const clips = world(Clip, n);
        const frames = Math.max(20, Math.round(2e6 / n));
        for (let w = 0; w < 5; ++w) time(fn, clips, frames);
        const runs = [];
        for (let r = 0; r < 9; ++r) runs.push(time(fn, clips, frames));
        out.push(median(runs));
    }
    console.log(JSON.stringify(out));
} else {
    const up = CASES.map(() => []), us = CASES.map(() => []);
    for (let r = 0; r < 7; ++r) {
        for (const [name, into] of r % 2 ? [['lane', us], ['upstream', up]] : [['upstream', up], ['lane', us]]) {
            const res = JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname, modulePath, name], { encoding: 'utf8' }));
            res.forEach((v, i) => into[i].push(v));
        }
    }
    console.log('| Sprite clips | Upstream ns/op | LilScript ns/op | Ratio |');
    console.log('| --- | ---: | ---: | ---: |');
    CASES.forEach(([label], i) => {
        const mu = median(up[i]), ml = median(us[i]);
        console.log(`| ${label} | ${mu.toFixed(1)} | ${ml.toFixed(1)} | ${(ml / mu).toFixed(2)} |`);
    });
}
