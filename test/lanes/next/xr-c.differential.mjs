// Differential test, xr group C: upstream XrPlaneDetection, XrMeshDetection and XrImageTracking (with their XrPlane,
// XrMesh and XrTrackedImage) vs the lane's native classes. Each side gets its own fake XrManager (an upstream
// EventHandler with a session) and the same scripted WebXR objects and frames; the logs of events (in order, with
// their arguments), returned values and observable attributes after every step must be equal.
//
// node test/lanes/next/xr-c.differential.mjs [--build <lane build .mjs>]   (default test-output/lane-next.mjs)
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// WebXR "support" for both sides: platform.browser needs a window, the classes look for XRPlane, XRMesh and
// XRImageTrackingResult on it. Set before either side's platform module loads.
globalThis.window = globalThis;
globalThis.XRPlane = class XRPlane {};
globalThis.XRMesh = class XRMesh {};
globalThis.XRImageTrackingResult = class XRImageTrackingResult {};
let bitmaps = 0;
globalThis.createImageBitmap = image => Promise.resolve({ bitmapOf: image, n: ++bitmaps, closed: 0, close() { this.closed++; } });

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/lane-next.mjs');

const up = '../../../upstream/engine/src';
const { EventHandler } = await import(`${up}/core/event-handler.js`);
const upstream = {
    XrPlane: (await import(`${up}/framework/xr/xr-plane.js`)).XrPlane,
    XrPlaneDetection: (await import(`${up}/framework/xr/xr-plane-detection.js`)).XrPlaneDetection,
    XrMesh: (await import(`${up}/framework/xr/xr-mesh.js`)).XrMesh,
    XrMeshDetection: (await import(`${up}/framework/xr/xr-mesh-detection.js`)).XrMeshDetection,
    XrTrackedImage: (await import(`${up}/framework/xr/xr-tracked-image.js`)).XrTrackedImage,
    XrImageTracking: (await import(`${up}/framework/xr/xr-image-tracking.js`)).XrImageTracking
};
const lane = await import(pathToFileURL(build).href);

class FakeManager extends EventHandler {
    constructor(enabledFeatures) {
        super();
        this.active = false;
        this._referenceSpace = { space: 'local' };
        this.session = { enabledFeatures, scores: null, getTrackedImageScores: () => this.session.scores };
    }

    start() {
        this.active = true;
        this.fire('start');
    }

    end() {
        this.fire('end');
        this.active = false;
    }
}

// Every space of a frame has a pose derived from the space's own seed, so positions differ per object.
const frameOf = (fields, poses = true) => ({
    ...fields,
    getPose: (space, base) => {
        if (!poses || space.seed % 5 === 0) return null;
        const s = space.seed + (base.space === 'local' ? 0 : 1000);
        return { transform: { position: { x: s, y: -s / 2, z: s * 3 }, orientation: { x: 0, y: 0, z: Math.sin(s), w: Math.cos(s) } } };
    }
});

const vec = v => [v.x, v.y, v.z, v.w];

// Statics, accessors and methods upstream publishes (private `_` members may be redesigned), as `impl` has them.
function surface(impl, name, log) {
    const a = upstream[name], b = impl[name];
    assert.equal(typeof b, 'function', `${name} exported`);
    log.push([name, b.name, b.length]);
    for (const key of Object.keys(a)) log.push([name, 'static', key, b[key]]);
    for (const key of Object.getOwnPropertyNames(a.prototype)) {
        if (key.startsWith('_')) continue;
        const d = Object.getOwnPropertyDescriptor(b.prototype, key);
        log.push([name, key, typeof d?.get, typeof d?.set, typeof d?.value, d?.value?.length, d?.enumerable]);
    }
}

function planeScenario(impl) {
    const log = [];
    const manager = new FakeManager(undefined);
    const detection = new impl.XrPlaneDetection(manager);
    const describe = p => [p.id, p.orientation, p.label, p.points, vec(p.getPosition()), vec(p.getRotation())];
    for (const event of ['available', 'unavailable', 'add', 'remove']) {
        detection.on(event, (plane) => {
            log.push([event, plane ? describe(plane) : null, detection.planes.length, detection.available]);
            if (event === 'add') {
                plane.on('change', () => log.push(['change', plane.id, plane.orientation, plane.label]));
                plane.on('remove', () => log.push(['plane-remove', plane.id, plane.label, detection.planes.length]));
            }
        });
    }
    log.push(['init', detection.supported, detection.available, detection.planes.length]);

    const xrPlanes = Array.from({ length: 8 }, (_, i) => ({
        planeSpace: { seed: i + 1 },
        polygon: [{ x: i, y: 0, z: 0 }],
        orientation: i % 3 === 0 ? 'horizontal' : i % 3 === 1 ? 'vertical' : undefined,
        semanticLabel: i % 2 ? 'wall' : undefined,
        lastChangedTime: 1
    }));
    const frames = [
        [], [0, 1, 2], [0, 1, 2], [1, 2, 3, 4], [4, 3, 2, 1, 0], [5], [], [6, 7, 0], [7, 0, 6]
    ];
    // no enabledFeatures: availability comes from the first non-empty frame
    frames.forEach((ids, f) => {
        if (f === 4) { xrPlanes[1].lastChangedTime = 2; xrPlanes[2].orientation = 'vertical'; xrPlanes[2].semanticLabel = 'floor'; }
        if (f === 8) xrPlanes[0].lastChangedTime = 5;
        detection.update(frameOf({ detectedPlanes: new Set(ids.map(i => xrPlanes[i])) }, f !== 6));
        log.push(['frame', f, detection.available, detection.planes.map(describe)]);
    });
    manager.end();
    log.push(['ended', detection.available, detection.planes.length]);

    // a session with enabledFeatures
    manager.session.enabledFeatures = ['plane-detection'];
    manager.start();
    detection.update(frameOf({ detectedPlanes: new Set([xrPlanes[3]]) }));
    log.push(['frame2', detection.planes.map(describe)]);
    manager.end();
    manager.session.enabledFeatures = ['hit-test'];
    manager.start();
    detection.update(frameOf({ detectedPlanes: new Set([xrPlanes[3]]) }));
    log.push(['frame3', detection.available, detection.planes.length]);
    manager.end();

    // a plane outside a detection, as the upstream test builds them
    const lone = new impl.XrPlane({ _manager: { _referenceSpace: { space: 'other' } } }, xrPlanes[4]);
    lone.update(frameOf({}));
    log.push(['lone', describe(lone).slice(1)]);
    return log;
}

function meshScenario(impl) {
    const log = [];
    const manager = new FakeManager(['mesh-detection']);
    const detection = new impl.XrMeshDetection(manager);
    const describe = m => [m.label, m.vertices, m.indices, vec(m.getPosition()), vec(m.getRotation()), m.xrMesh.meshSpace.seed];
    for (const event of ['available', 'unavailable', 'add', 'remove']) {
        detection.on(event, (mesh) => {
            log.push([event, mesh ? describe(mesh) : null, detection.meshes.length, detection.available]);
            if (event === 'add') {
                mesh.on('change', () => log.push(['change', mesh.label]));
                mesh.on('remove', () => log.push(['mesh-remove', mesh.label, detection.meshes.length]));
            }
        });
    }
    log.push(['init', detection.supported, detection.available]);
    const xrMeshes = Array.from({ length: 6 }, (_, i) => ({
        meshSpace: { seed: i + 2 },
        vertices: new Float32Array([i, 0, 0]),
        indices: new Uint32Array([0]),
        semanticLabel: i % 2 ? 'couch' : '',
        lastChangedTime: 10
    }));
    // before start: not available, frames ignored
    detection.update(frameOf({ detectedMeshes: new Set([xrMeshes[0]]) }));
    manager.start();
    [[0, 1], [1, 2, 3], [3, 2], [], [4, 5, 0]].forEach((ids, f) => {
        if (f === 2) { xrMeshes[3].lastChangedTime = 11; xrMeshes[3].semanticLabel = 'table'; }
        detection.update(frameOf({ detectedMeshes: new Set(ids.map(i => xrMeshes[i])) }));
        log.push(['frame', f, detection.meshes.map(describe)]);
    });
    manager.end();
    log.push(['ended', detection.available, detection.meshes.length]);
    manager.end();
    log.push(['ended-again', detection.available]);
    return log;
}

async function imageScenario(impl) {
    const log = [];
    const manager = new FakeManager(['image-tracking']);
    const tracking = new impl.XrImageTracking(manager);
    tracking.on('error', err => log.push(['error', err.message, tracking.available]));
    const describe = t => [t.image?.name ?? null, t.width, t.trackable, t.tracking, t.emulated, t._measuredWidth, vec(t.getPosition()), vec(t.getRotation())];
    log.push(['init', tracking.supported, tracking.available, tracking.images.length]);

    const added = ['a', 'b', 'c', 'd'].map((name, i) => tracking.add({ name }, 0.1 * (i + 1)));
    added.forEach((t, i) => {
        t.on('tracked', () => log.push(['tracked', i]));
        t.on('untracked', () => log.push(['untracked', i]));
    });
    added[1].width = 0.75;
    tracking.remove(added[3]);
    tracking.remove(added[3]);
    log.push(['added', tracking.images.map(describe), added[3].image]);

    const prepared = [];
    await new Promise(done => tracking.prepareImages((err, list) => {
        prepared.push(err, list.map(p => [p.image.bitmapOf.name, p.widthInMeters]));
        done();
    }));
    // a second prepare reuses the bitmaps synchronously
    log.push(['prepared', prepared, tracking.images.map(t => t.prepare().image.bitmapOf.name)]);

    manager.session.scores = Promise.resolve(['trackable', 'untrackable', 'trackable']);
    manager.start();
    log.push(['add-while-active', tracking.add({}, 1)]);
    tracking.remove(added[0]);
    log.push(['before-scores', tracking.available, tracking.images.length]);
    tracking.update(frameOf({ getImageTrackingResults: () => [] }));
    await manager.session.scores;
    await null;
    log.push(['scores', tracking.available, tracking.images.map(describe)]);

    const result = (index, state) => ({ index, trackingState: state, measuredWidthInMeters: index + 0.5, imageSpace: { seed: index + 7 } });
    const frames = [[result(0, 'tracked')], [result(2, 'emulated'), result(0, 'tracked')], [], [result(1, 'tracked'), result(2, 'tracked')], [result(1, 'emulated')]];
    frames.forEach((results, f) => {
        tracking.update(frameOf({ getImageTrackingResults: () => results }, f !== 3));
        log.push(['frame', f, tracking.images.map(describe)]);
    });
    manager.end();
    log.push(['ended', tracking.available, tracking.images.map(describe)]);

    manager.session.scores = Promise.reject(new Error('no scores'));
    manager.start();
    await manager.session.scores.catch(() => {});
    await null;
    await null;
    log.push(['failed', tracking.available]);
    manager.end();

    // destroy closes the bitmap and drops the image
    const bitmap = tracking.images[0]._bitmap;
    tracking.remove(tracking.images[0]);
    log.push(['removed', tracking.images.length, bitmap.closed, added[0].image]);

    // prepare failures reach the callback
    const failing = new FakeManager([]);
    const other = new impl.XrImageTracking(failing);
    const image = other.add({ name: 'x' }, 1);
    image.prepare = () => Promise.reject(new Error('decode failed'));
    const outcome = await new Promise(done => other.prepareImages((err, list) => done([err?.message, list])));
    const empty = new impl.XrImageTracking(failing);
    const none = await new Promise(done => empty.prepareImages((err, list) => done([err, list])));
    log.push(['prepare-failure', outcome, none]);
    return log;
}

let diffs = 0;
function compare(name, a, b) {
    try {
        assert.deepStrictEqual(b, a);
        console.log(`${name}: ${a.length} log entries equal`);
    } catch (err) {
        diffs++;
        console.error(`DIFF ${name}: ${err.message.slice(0, 2000)}`);
    }
}

// XrMesh is internal upstream (not in `src/index.js`), so the package does not export it; its surface is reached
// through XrMeshDetection's meshes in the scenario below.
const surfaceUp = [], surfaceLane = [];
for (const name of Object.keys(upstream).filter(n => n !== 'XrMesh')) {
    surface(upstream, name, surfaceUp);
    surface(lane, name, surfaceLane);
}
compare('surface', surfaceUp, surfaceLane);
compare('planes', planeScenario(upstream), planeScenario(lane));
compare('meshes', meshScenario(upstream), meshScenario(lane));
bitmaps = 0;
const imagesUp = await imageScenario(upstream);
bitmaps = 0;
compare('images', imagesUp, await imageScenario(lane));

console.log(diffs ? `${diffs} differences` : 'xr group C: upstream and lane agree');
process.exitCode = diffs ? 1 : 0;
