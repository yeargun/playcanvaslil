// Differential test of xr group B: upstream XrHitTest, XrHitTestSource, XrAnchors, XrAnchor, XrLightEstimation and
// XrDomOverlay (framework/xr/*.js) vs the lane's native ones. Each scenario runs once per side, against a manager
// built from that side's EventHandler and fresh stand-ins for the WebXR objects; the logs of events, callbacks,
// getters and calls into WebXR (values serialized, objects by identity) must be equal.
//
// PLAYCANVASLIL_LANE_NEXT_BUILD=<build.mjs> node test/lanes/next/xr-b.differential.mjs   (default test-output/lane-next.mjs)
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { EventHandler as UpEventHandler } from '../../../upstream/engine/src/core/event-handler.js';
import { platform as upPlatform } from '../../../upstream/engine/src/core/platform.js';
import { Vec3 as UpVec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { Quat as UpQuat } from '../../../upstream/engine/src/core/math/quat.js';
import { Color as UpColor } from '../../../upstream/engine/src/core/math/color.js';
import { Ray as UpRay } from '../../../upstream/engine/src/core/shape/ray.js';
import { XrHitTest as UpXrHitTest } from '../../../upstream/engine/src/framework/xr/xr-hit-test.js';
import { XrHitTestSource as UpXrHitTestSource } from '../../../upstream/engine/src/framework/xr/xr-hit-test-source.js';
import { XrAnchors as UpXrAnchors } from '../../../upstream/engine/src/framework/xr/xr-anchors.js';
import { XrAnchor as UpXrAnchor } from '../../../upstream/engine/src/framework/xr/xr-anchor.js';
import { XrLightEstimation as UpXrLightEstimation } from '../../../upstream/engine/src/framework/xr/xr-light-estimation.js';
import { XrDomOverlay as UpXrDomOverlay } from '../../../upstream/engine/src/framework/xr/xr-dom-overlay.js';

const build = process.env.PLAYCANVASLIL_LANE_NEXT_BUILD ?? resolve(import.meta.dirname, '../../../test-output/lane-next.mjs');
const lane = await import(pathToFileURL(build).href);

const sides = {
    upstream: {
        EventHandler: UpEventHandler, platform: upPlatform, Vec3: UpVec3, Quat: UpQuat, Color: UpColor, Ray: UpRay,
        XrHitTest: UpXrHitTest, XrHitTestSource: UpXrHitTestSource, XrAnchors: UpXrAnchors, XrAnchor: UpXrAnchor,
        XrLightEstimation: UpXrLightEstimation, XrDomOverlay: UpXrDomOverlay
    },
    lane: {
        EventHandler: lane.EventHandler, platform: lane.platform, Vec3: lane.Vec3, Quat: lane.Quat, Color: lane.Color,
        Ray: lane.Ray, XrHitTest: lane.XrHitTest, XrHitTestSource: lane.XrHitTestSource, XrAnchors: lane.XrAnchors,
        XrAnchor: lane.XrAnchor, XrLightEstimation: lane.XrLightEstimation, XrDomOverlay: lane.XrDomOverlay
    }
};
for (const [name, lib] of Object.entries(sides)) {
    for (const [k, v] of Object.entries(lib)) assert.ok(v, `${name} side has no ${k}`);
}

const flush = () => new Promise((ok) => { setTimeout(ok); });

// WebXR globals: the classes the engine detects features by, and the constructors it calls.
class FakeHitTestResult {
    constructor(id, pose, anchor) {
        this.id = id;
        this.pose = pose;
        this.anchor = anchor;
    }

    getPose() {
        return this.pose;
    }

    createAnchor() {
        return this.anchor ? Promise.resolve(this.anchor) : Promise.reject(new Error(`no anchor for ${this.id}`));
    }
}
globalThis.window = {
    XRSession: class {
        requestHitTestSource() {}

        restorePersistentAnchor() {}
    },
    XRAnchor: class {},
    XRDOMOverlayState: class {},
    XRHitTestResult: FakeHitTestResult
};
globalThis.XRHitTestResult = FakeHitTestResult;
globalThis.XRRigidTransform = class {
    constructor(position, orientation) {
        this.position = position ? [position.x, position.y, position.z] : null;
        this.orientation = orientation ? [orientation.x, orientation.y, orientation.z, orientation.w] : null;
    }
};
globalThis.DOMPoint = class {
    constructor(x, y, z, w) {
        Object.assign(this, { x, y, z, w });
    }
};
globalThis.XRRay = class {
    constructor(origin, direction) {
        this.origin = origin;
        this.direction = direction;
    }
};
upPlatform.browser = true;
lane.platform.browser = true;

const pose = (x, y, z, qx = 0, qy = 0, qz = 0, qw = 1) => ({
    transform: { position: { x, y, z, w: 1 }, orientation: { x: qx, y: qy, z: qz, w: qw } }
});

// Turns a value into plain data: engine math by value, engine and host objects by a stable per-run name.
function serializer(lib) {
    const names = new Map();
    const name = (obj, prefix) => {
        if (!names.has(obj)) names.set(obj, `${prefix}#${names.size}`);
        return names.get(obj);
    };
    const ser = (v) => {
        if (v === undefined) return '<undefined>';
        if (v === null || typeof v !== 'object' && typeof v !== 'function') return v;
        if (v instanceof lib.Vec3) return ['vec3', v.x, v.y, v.z];
        if (v instanceof lib.Quat) return ['quat', v.x, v.y, v.z, v.w];
        if (v instanceof lib.Color) return ['color', v.r, v.g, v.b, v.a];
        if (v instanceof Float32Array) return ['f32', ...v];
        if (v instanceof Error) return ['error', v.message];
        if (v instanceof lib.XrAnchor) return name(v, 'anchor');
        if (v instanceof lib.XrHitTestSource) return name(v, 'source');
        if (Array.isArray(v)) return v.map(ser);
        if (typeof v.id === 'string') return v.id;
        return name(v, 'object');
    };
    return ser;
}

function recorder(lib) {
    const log = [];
    const ser = serializer(lib);
    const rec = (...entry) => log.push(entry.map(ser));
    const listen = (target, label, events) => {
        for (const e of events) target.on(e, (...args) => rec(label, e, ...args));
    };
    const cb = label => (...args) => rec(label, ...args);
    return { log, rec, listen, cb, ser };
}

function makeManager(lib, session, type = 'immersive-ar') {
    const manager = new lib.EventHandler();
    manager.session = session;
    manager._session = session;
    manager.active = !!session;
    manager.type = type;
    manager._referenceSpace = { id: 'refspace' };
    manager.input = { _getByInputSource: xr => ({ id: `input:${xr.id}` }) };
    return manager;
}

// A host XRAnchor; `invalid` anchors throw when their space is read, as WebXR does for a lost anchor.
function makeXrAnchor(id, calls, { invalid = false, uuid = null } = {}) {
    const anchor = {
        id,
        delete: () => calls.push(['delete', id]),
        requestPersistentHandle: () => (uuid ? Promise.resolve(uuid) : Promise.reject(new Error(`persist ${id}`)))
    };
    Object.defineProperty(anchor, 'anchorSpace', {
        get() {
            if (invalid) throw new Error('invalid');
            return { id: `space:${id}` };
        }
    });
    return anchor;
}

async function anchorsScenario(lib) {
    const { log, rec, listen, cb } = recorder(lib);
    const calls = [];
    const anchors1 = makeXrAnchor('xa1', calls, { uuid: 'uuid-1' });
    const anchors2 = makeXrAnchor('xa2', calls);
    const hitAnchor = makeXrAnchor('xa3', calls);
    const restored = makeXrAnchor('xa4', calls);
    const invalid = makeXrAnchor('xa5', calls, { invalid: true });
    const created = [anchors1, anchors2];
    const session = {
        enabledFeatures: ['anchors'],
        persistentAnchors: ['uuid-1', 'uuid-9'],
        restorePersistentAnchor: uuid => (uuid === 'uuid-9' ? Promise.resolve(restored) : Promise.reject(new Error(`restore ${uuid}`))),
        deletePersistentAnchor: uuid => (uuid === 'uuid-1' ? Promise.resolve() : Promise.reject(new Error(`delete ${uuid}`)))
    };
    const manager = makeManager(lib, null);
    const poses = new Map();
    const frame = {
        trackedAnchors: new Set(),
        createAnchor: (transform, space) => {
            calls.push(['createAnchor', transform.position, transform.orientation, space.id]);
            const next = created.shift();
            return next ? Promise.resolve(next) : Promise.reject(new Error('create failed'));
        },
        getPose: (space, base) => poses.get(space.id) ?? null
    };

    const anchors = new lib.XrAnchors(manager);
    listen(anchors, 'anchors', ['available', 'unavailable', 'error', 'add', 'destroy']);
    rec('supported', anchors.supported, anchors.persistence, anchors.available, anchors.uuids, anchors.list);

    // not available yet
    anchors.create(new lib.Vec3(1, 2, 3), new lib.Quat(), cb('create:early'));
    anchors.restore('uuid-9', cb('restore:early'));
    anchors.forget('uuid-9', cb('forget:early'));

    manager.session = session;
    manager.active = true;
    manager.fire('start');
    rec('available', anchors.available, anchors.uuids);

    const onAnchor = (anchor, label) => {
        listen(anchor, label, ['destroy', 'change', 'persist', 'forget']);
    };
    anchors.on('add', anchor => onAnchor(anchor, `anchor:${anchors.list.indexOf(anchor)}`));

    anchors.create(new lib.Vec3(1, 2, 3), new lib.Quat(0, 0, 0, 1), cb('create:1'));
    anchors.create(new lib.Vec3(4, 5, 6), new lib.Quat(0, 1, 0, 0), cb('create:2'));
    anchors.create(new lib.Vec3(7, 8, 9), new lib.Quat(), cb('create:3'));
    anchors.update(frame);
    await flush();

    poses.set('space:xa1', pose(1, 2, 3));
    poses.set('space:xa2', pose(4, 5, 6, 0, 1, 0, 0));
    frame.trackedAnchors.add(anchors1).add(anchors2).add(invalid);
    anchors.update(frame);
    rec('list', anchors.list, anchors.list.map(a => [a.getPosition(), a.getRotation(), a.uuid, a.persistent]));

    // unchanged poses fire nothing; a moved one fires change
    anchors.update(frame);
    poses.set('space:xa2', pose(4, 5, 7, 0, 1, 0, 0));
    anchors.update(frame);
    rec('moved', anchors.list[1].getPosition());

    // from a hit test result
    anchors.create(new FakeHitTestResult('hit', null, hitAnchor), cb('hit:1'));
    anchors.create(new FakeHitTestResult('miss', null, null), cb('hit:2'));
    await flush();
    rec('after hit', anchors.list);

    // persistence: two requests share one handle; a failing one reports to every request
    const first = anchors.list[0];
    first.persist(cb('persist:a'));
    first.persist(cb('persist:b'));
    first.persist();
    await flush();
    rec('persisted', first.uuid, first.persistent);
    first.persist(cb('persist:again'));
    const second = anchors.list[1];
    second.persist(cb('persist:c'));
    second.persist(cb('persist:d'));
    await flush();
    second.forget(cb('forget:not persistent'));
    first.forget(cb('forget:first'));
    await flush();
    rec('forgotten', first.uuid, first.persistent);
    anchors.forget('uuid-0', cb('forget:missing'));
    await flush();

    anchors.restore('uuid-9', cb('restore:ok'));
    anchors.restore('uuid-x', cb('restore:fail'));
    await flush();
    rec('restored', anchors.list);

    // an anchor that stops being tracked is destroyed
    poses.set('space:xa3', pose(0, 1, 0));
    frame.trackedAnchors.add(hitAnchor).add(restored);
    anchors.update(frame);
    rec('tracked', anchors.list.map(a => a.getPosition()));
    frame.trackedAnchors.delete(anchors2);
    anchors.update(frame);
    rec('untracked', anchors.list);

    // the user destroys one
    rec('before destroy', anchors.list);
    const victim = anchors.list[0];
    if (victim) {
        victim.destroy();
        victim.destroy();
    }
    rec('destroyed', anchors.list);

    // the session ends with a request pending
    anchors.create(new lib.Vec3(), new lib.Quat(), cb('create:pending'));
    anchors.create(new lib.Vec3(), new lib.Quat());
    const list = anchors.list;
    manager.active = false;
    manager.fire('end');
    rec('ended', anchors.available, anchors.list, list === anchors.list, anchors.uuids);

    // a session that does not list its features: availability is checked by creating an anchor
    const manager2 = makeManager(lib, { persistentAnchors: [] });
    const anchors3 = new lib.XrAnchors(manager2);
    listen(anchors3, 'anchors3', ['available', 'error']);
    manager2.fire('start');
    created.push(makeXrAnchor('probe', calls));
    anchors3.update({ ...frame, trackedAnchors: new Set() });
    anchors3.update({ ...frame, trackedAnchors: new Set() });
    await flush();
    rec('checked', anchors3.available);

    log.push(['calls', ...calls]);
    return log;
}

async function lightScenario(lib) {
    const { log, rec, listen } = recorder(lib);
    let probes = 0;
    let reject = false;
    const session = {
        requestLightProbe: () => (reject ? Promise.reject(new Error('probe refused')) : Promise.resolve({ id: `probe${probes++}` }))
    };
    const manager = makeManager(lib, null, 'immersive-vr');
    const light = new lib.XrLightEstimation(manager);
    listen(light, 'light', ['available', 'error']);
    const state = label => rec(label, light.supported, light.available, light.intensity, light.color, light.rotation,
        light.sphericalHarmonics);
    state('initial');

    light.start();
    manager.session = session;
    light.start();
    manager.type = 'immersive-ar';
    light.start();
    manager.active = true;
    manager.fire('start');
    state('started');

    const estimates = [
        { pli: [0.5, 0.25, 0.75], dir: [0, 1, 0] },
        { pli: [3, 6, 1.5], dir: [0.3, 0.8, -0.52] },
        { pli: [2, NaN, 1], dir: [-1, 0, 0] },
        { pli: [0, 0, 0], dir: [0.1, -0.9, 0.42] }
    ];
    let estimate = null;
    const frame = {
        getLightEstimate: (probe) => {
            rec('getLightEstimate', probe);
            return estimate;
        }
    };
    light.update(frame);
    light.start();
    light.start();
    await flush();
    light.update(frame);
    state('no estimate');
    for (let i = 0; i < estimates.length; i++) {
        const { pli, dir } = estimates[i];
        estimate = {
            primaryLightIntensity: { x: pli[0], y: pli[1], z: pli[2], w: 1 },
            primaryLightDirection: { x: dir[0], y: dir[1], z: dir[2], w: 0 },
            sphericalHarmonicsCoefficients: new Float32Array(27).map((_, k) => (k + 1) * (i + 0.5) / 27)
        };
        light.update(frame);
        state(`estimate ${i}`);
    }

    light.end();
    state('end');
    light.start();
    light.end();
    await flush();
    light.update(frame);
    state('end while requested');

    reject = true;
    light.start();
    await flush();
    reject = false;
    light.start();
    manager.active = false;
    await flush();
    manager.active = true;

    manager.fire('end');
    state('session end');
    return log;
}

async function domOverlayScenario(lib) {
    const { log, rec } = recorder(lib);
    const manager = makeManager(lib, null);
    const overlay = new lib.XrDomOverlay(manager);
    const state = label => rec(label, overlay.supported, overlay.available, overlay.state, overlay.root);
    state('initial');
    overlay.root = { id: 'root1' };
    state('root set');
    const session = { domOverlayState: null };
    manager._session = session;
    manager.active = true;
    state('active, no state');
    session.domOverlayState = { type: 'screen' };
    state('active, screen');
    overlay.root = { id: 'root2' };
    state('root while active');
    session.domOverlayState = undefined;
    state('active, undefined state');
    manager.active = false;
    overlay.root = null;
    state('root cleared');
    return log;
}

async function hitTestScenario(lib) {
    const { log, rec, listen, cb } = recorder(lib);
    const calls = [];
    let sources = 0;
    const session = {
        enabledFeatures: ['hit-test'],
        requestReferenceSpace: (type) => {
            calls.push(['requestReferenceSpace', type]);
            return type === 'broken' ? Promise.reject(new Error('no space')) : Promise.resolve({ id: `space:${type}` });
        },
        requestHitTestSource: (options) => {
            calls.push(['requestHitTestSource', options.space, options.entityTypes, options.offsetRay ?
                [options.offsetRay.origin, options.offsetRay.direction].map(p => [p.x, p.y, p.z, p.w]) : options.offsetRay]);
            return Promise.resolve({ id: `hts${sources++}`, cancel: () => calls.push(['cancel']) });
        },
        requestHitTestSourceForTransientInput: (options) => {
            calls.push(['requestTransient', options.profile, options.entityTypes, options.offsetRay]);
            return options.profile === 'bad' ? Promise.reject(new Error('bad profile')) :
                Promise.resolve({ id: `transient${sources++}`, cancel: () => calls.push(['cancel transient']) });
        }
    };
    const manager = makeManager(lib, null);
    const hitTest = new lib.XrHitTest(manager);
    manager.hitTest = hitTest;
    listen(hitTest, 'hitTest', ['available', 'unavailable', 'add', 'remove', 'result', 'error']);
    rec('initial', hitTest.supported, hitTest.available, hitTest.sources);

    hitTest.start({ callback: cb('start:early') });
    manager.session = session;
    manager.active = true;
    manager.fire('start');
    rec('available', hitTest.available);

    const options = { callback: cb('start:viewer') };
    hitTest.start(options);
    rec('options', options.spaceType);
    hitTest.start({ spaceType: 'local', entityTypes: ['plane', 'mesh'], offsetRay: new lib.Ray(new lib.Vec3(1, 2, 3), new lib.Vec3(0, -1, 0)), callback: cb('start:ray') });
    hitTest.start({ spaceType: 'broken', callback: cb('start:broken') });
    hitTest.start({ profile: 'generic-touchscreen', inputSource: { id: 'input' }, callback: cb('start:transient') });
    hitTest.start({ profile: 'bad', callback: cb('start:bad') });
    hitTest.start({ profile: 'any' });
    await flush();
    rec('sources', hitTest.sources);
    for (const source of hitTest.sources) listen(source, `source:${hitTest.sources.indexOf(source)}`, ['remove', 'result']);

    const hit = (id, p) => ({ id, getPose: (base) => { calls.push(['getPose', id, base.id]); return p; } });
    const frame = {
        getHitTestResults: (source) => {
            calls.push(['results', source.id]);
            return source.id.startsWith('hts') ? [hit('r0', null), hit('r1', pose(0, 0, -2)), hit('r2', pose(0, 0, -4))] : [];
        },
        getHitTestResultsForTransientInput: (source) => {
            calls.push(['transient results', source.id]);
            return [
                { inputSource: { id: 'other' }, results: [hit('t0', pose(1, 1, 1))] },
                { inputSource: null, results: [] },
                { inputSource: { id: 'x' }, results: [hit('t1', pose(2, 2, 2, 0, 0, 1, 0))] }
            ];
        }
    };
    hitTest.update(frame);

    // a source removed by the user, and again
    hitTest.sources[1].remove();
    rec('after remove', hitTest.sources);
    const removed = hitTest.sources[0];
    removed.remove();
    removed.remove();

    // a source granted after the session ended
    hitTest.start({ spaceType: 'local', callback: cb('start:late') });
    await Promise.resolve();
    manager.session = null;
    await flush();

    manager.session = session;
    manager.fire('end');
    rec('ended', hitTest.available, hitTest.sources);
    hitTest.start({ callback: cb('start:after end') });

    // a source made directly, as XrInputSource code and the upstream tests do
    const direct = new lib.XrHitTestSource(manager, { id: 'direct', cancel: () => calls.push(['cancel direct']) }, false);
    listen(direct, 'direct', ['remove', 'result']);
    direct.update({ getHitTestResults: () => [hit('d0', pose(5, 6, 7))] });
    direct.update({ getHitTestResults: () => [] });
    direct.onStop();

    log.push(['calls', ...calls]);
    return log;
}

const scenarios = { anchors: anchorsScenario, light: lightScenario, domOverlay: domOverlayScenario, hitTest: hitTestScenario };
// XRB_DUMP=<scenario> prints that scenario's upstream log
if (process.env.XRB_DUMP) {
    for (const entry of await scenarios[process.env.XRB_DUMP](sides.upstream)) console.log(JSON.stringify(entry));
    process.exit(0);
}
let failed = 0;
for (const [name, scenario] of Object.entries(scenarios)) {
    const up = await scenario(sides.upstream);
    const ours = await scenario(sides.lane);
    try {
        assert.deepStrictEqual(ours, up);
        console.log(`ok ${name}: ${up.length} log entries identical`);
    } catch (e) {
        failed++;
        console.log(`FAIL ${name}`);
        console.log(e.message.split('\n').slice(0, 60).join('\n'));
    }
}
if (failed) process.exit(1);
