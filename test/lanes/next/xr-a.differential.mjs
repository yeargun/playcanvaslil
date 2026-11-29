// Differential test, xr group A: upstream XrJoint, XrFinger, XrHand, XrInputSource and XrInput vs the lane's native
// ones. Each scenario runs once per side against a manager built from that side's EventHandler/Vec3/Quat/Mat4 and
// fresh fake WebXR objects (session, frames, input sources, 25-joint hands). Poses come from a seeded hash of
// (frame, space), so both sides see the same data whatever order they ask in; every event, getter value and call
// into the fakes is logged (floats exactly, -0 and NaN included) and the logs must be deeply equal.
//
// PLAYCANVASLIL_LANE_NEXT_BUILD=<build.mjs> node test/lanes/next/xr-a.differential.mjs   (default test-output/lane-next.mjs)
// XRA_DUMP=<scenario> prints that scenario's upstream log.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Browser/WebXR environment, set before either side's modules load (both read it at load time).
globalThis.window = globalThis;
globalThis.XRHand = class XRHand {};
let clock = 1000;
performance.now = () => clock;

const build = process.env.PLAYCANVASLIL_LANE_NEXT_BUILD ?? resolve(import.meta.dirname, '../../../test-output/lane-next.mjs');
const up = '../../../upstream/engine/src';
const lane = await import(pathToFileURL(build).href);
const upstreamModule = async path => import(`${up}/${path}`);
const upPlatform = (await upstreamModule('core/platform.js')).platform;
const sides = {
    upstream: {
        EventHandler: (await upstreamModule('core/event-handler.js')).EventHandler,
        Vec3: (await upstreamModule('core/math/vec3.js')).Vec3,
        Quat: (await upstreamModule('core/math/quat.js')).Quat,
        Mat4: (await upstreamModule('core/math/mat4.js')).Mat4,
        Ray: (await upstreamModule('core/shape/ray.js')).Ray,
        XrJoint: (await upstreamModule('framework/xr/xr-joint.js')).XrJoint,
        XrFinger: (await upstreamModule('framework/xr/xr-finger.js')).XrFinger,
        XrInputSource: (await upstreamModule('framework/xr/xr-input-source.js')).XrInputSource,
        XrInput: (await upstreamModule('framework/xr/xr-input.js')).XrInput,
        XrHitTestSource: (await upstreamModule('framework/xr/xr-hit-test-source.js')).XrHitTestSource
    },
    lane: {
        EventHandler: lane.EventHandler, Vec3: lane.Vec3, Quat: lane.Quat, Mat4: lane.Mat4, Ray: lane.Ray,
        XrJoint: lane.XrJoint, XrFinger: lane.XrFinger, XrInputSource: lane.XrInputSource, XrInput: lane.XrInput,
        XrHitTestSource: lane.XrHitTestSource
    }
};
for (const [name, lib] of Object.entries(sides)) {
    for (const [k, v] of Object.entries(lib)) assert.ok(v, `${name} side has no ${k}`);
}
upPlatform.browser = true;
lane.platform.browser = true;

const JOINT_NAMES = [
    'wrist',
    'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
    'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
    'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
    'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
    'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'
];
assert.equal(JOINT_NAMES.length, 25);

// ---- deterministic data ----------------------------------------------------------------------------------------

// A value in [0, 1) from integers (mulberry32 over a mixed seed).
function hash(...parts) {
    let a = 0x9e3779b9;
    for (const p of parts) a = Math.imul(a ^ (typeof p === 'number' ? p : strHash(p)), 0x85ebca6b) + 0x7f4a7c15 | 0;
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function strHash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h;
}

// Set by the perturbation self-check: shifts one pose component of one frame.
let perturb = null;

const unitQuat = (...seed) => {
    const x = hash(...seed, 'qx') - 0.5, y = hash(...seed, 'qy') - 0.5, z = hash(...seed, 'qz') - 0.5, w = hash(...seed, 'qw') + 0.1;
    const l = Math.sqrt(x * x + y * y + z * z + w * w);
    return { x: x / l, y: y / l, z: z / l, w: w / l };
};

// What the hand does in a frame: open, closed (all four fingers folded), or tracking trouble.
function handMode(n) {
    if (n < 2) return 'nopose';
    if (n < 10) return 'open';
    if (n < 20) return 'closed';
    if (n < 25) return 'flaky';
    if (n < 28) return 'hidden';
    if (n < 30) return 'open';
    if (n === 30 || n === 44) return 'nowrist';
    if (n < 35) return 'closed';
    if (n < 38) return 'hidden';
    return n % 2 ? 'closed' : 'open';
}

const FINGER_CLOSED_Z = [0, -1, -2, -1, -2];
function jointPose(handedness, name, n, mode) {
    const index = JOINT_NAMES.indexOf(name);
    if (mode === 'nopose') return null;
    if (name === 'wrist' && mode === 'nowrist') return null;
    if (name !== 'wrist' && mode === 'flaky' && (n + index) % 3 === 0) return null;
    const side = handedness === 'left' ? -1 : 1;
    const finger = index <= 4 ? 0 : 1 + Math.floor((index - 5) / 5);
    const k = index === 0 ? 0 : index <= 4 ? index - 1 : (index - 5) % 5;
    const closed = mode === 'closed' && index > 0;
    const jitter = c => (hash(handedness, index, n, c) - 0.5) * 0.004;
    const z = index === 0 ? 0 : -(closed && finger > 0 ? -FINGER_CLOSED_Z[k] : k) * 0.03;
    const position = {
        x: side * (0.1 + finger * 0.02 + 0.3 * Math.sin(n / 9)) + jitter('x'),
        y: 1 + 0.05 * k + 0.2 * Math.cos(n / 7) + jitter('y'),
        z: -0.4 + z + jitter('z'),
        w: 1
    };
    if (perturb && perturb.frame === n && perturb.name === name) position.x += perturb.delta;
    // some joints report no radius at all, some a zero radius: both fall back to the default
    const r = hash(handedness, index, 'r');
    return {
        transform: { position, orientation: unitQuat(handedness, index, n) },
        radius: r < 0.2 ? undefined : r < 0.3 ? 0 : 0.004 + r * 0.01
    };
}

// ---- fake WebXR -----------------------------------------------------------------------------------------------

class FakeSession {
    constructor(rec) {
        this.rec = rec;
        this.listeners = new Map();
        this.inputSources = [];
        this.visibilityState = 'visible';
    }

    addEventListener(type, fn) {
        this.rec('session', 'addEventListener', type);
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
    }

    removeEventListener(type, fn) {
        const list = this.listeners.get(type) ?? [];
        const at = list.indexOf(fn);
        this.rec('session', 'removeEventListener', type, at !== -1);
        if (at !== -1) list.splice(at, 1);
    }

    dispatch(type, evt) {
        for (const fn of [...(this.listeners.get(type) ?? [])]) fn(evt);
    }
}

function fakeXrInputSource(id, { handedness = 'right', targetRayMode = 'tracked-pointer', grip = true, hand = null, profiles = ['generic-trigger'], gamepad } = {}) {
    const source = {
        id: `xr:${id}`, handedness, targetRayMode, profiles,
        gripSpace: grip ? { id: `${id}:grip` } : null,
        targetRaySpace: { id: `${id}:ray` },
        hand: null,
        gamepad
    };
    if (hand) {
        source.hand = new Map();
        for (const name of hand) source.hand.set(name, { id: `${id}:${name}` });
    }
    return source;
}

// A frame whose poses derive from `n`; `mode(n)` decides a hand's behaviour, `rig` the controller poses.
function makeFrame(n, session, rec, { hands = {}, velocities = false } = {}) {
    return {
        n,
        id: `frame:${n}`,
        session,
        getPose(space, base) {
            rec('frame', n, 'getPose', space.id, base.id);
            const [source, kind] = space.id.split(':');
            if (kind === 'grip' && (n % 7 === 3 || n >= 30 && n < 34)) return null;
            if (kind === 'ray' && n % 11 === 5) return null;
            const position = { x: hash(source, kind, n, 'x') * 2 - 1, y: hash(source, kind, n, 'y') + 0.5, z: -hash(source, kind, n, 'z'), w: 1 };
            if (perturb && perturb.frame === n && perturb.name === kind) position.x += perturb.delta;
            const pose = { transform: { position, orientation: unitQuat(source, kind, n) } };
            if (velocities && n % 5 !== 1) pose.linearVelocity = { x: hash(source, n, 'vx'), y: -hash(source, n, 'vy'), z: hash(source, n, 'vz') * 3, w: 0 };
            return pose;
        },
        getJointPose(space, base) {
            rec('frame', n, 'getJointPose', space.id, base.id);
            const [source, name] = space.id.split(':');
            return jointPose(hands[source] ?? 'right', name, n, handMode(n));
        }
    };
}

// ---- logging ----------------------------------------------------------------------------------------------------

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
        if (v instanceof lib.Mat4) return ['mat4', ...v.data];
        if (v instanceof lib.Ray) return ['ray', ser(v.origin), ser(v.direction)];
        if (v instanceof lib.XrJoint) return `joint:${v.id}`;
        if (v instanceof lib.XrFinger) return `finger:${v.index}`;
        if (v instanceof lib.XrInputSource) return name(v, 'source');
        if (v.constructor?.name === 'XrHand') return name(v, 'hand');
        if (v instanceof lib.XrHitTestSource) return name(v, 'hittest');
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
    return { log, rec, listen, ser };
}

const INPUT_EVENTS = ['add', 'remove', 'select', 'selectstart', 'selectend', 'squeeze', 'squeezestart', 'squeezeend'];
const SOURCE_EVENTS = ['remove', 'select', 'selectstart', 'selectend', 'squeeze', 'squeezestart', 'squeezeend',
    'hittest:add', 'hittest:remove', 'hittest:result'];

// The manager both sides share: that side's EventHandler plus the fields the xr classes read.
function makeManager(lib, session, rec, { velocitySupport = false } = {}) {
    const manager = new lib.EventHandler();
    manager.session = session;
    manager.active = true;
    manager._referenceSpace = { id: 'refspace' };
    manager.camera = null;
    manager.hitTest = new lib.EventHandler();
    manager.hitTest.sources = [];
    manager.hitTest.start = (options) => {
        rec('hitTest.start', options.profile, options.inputSource, Object.keys(options).sort());
        const source = new lib.XrHitTestSource(manager, { id: `hts${manager.hitTest.sources.length}`, cancel: () => rec('cancel') }, true, options.inputSource);
        manager.hitTest.sources.push(source);
        options.callback(null, source);
    };
    // XrInput reads the browser's XRPose at construction
    if (velocitySupport) globalThis.XRPose = class XRPose { get linearVelocity() { return null; } };
    else delete globalThis.XRPose;
    manager.input = new lib.XrInput(manager);
    return manager;
}

// ---- state snapshots --------------------------------------------------------------------------------------------

const sourceState = (rec, label, s) => rec(label, 'source', s.id - (rec.idBase ??= s.id), s.inputSource, s.targetRayMode, s.handedness, s.profiles, s.grip,
    s.selecting, s.squeezing, s.elementInput, s.elementEntity, s.gamepad, s.hand, s.hitTestSources, s.hitTestSources.length);

function sourcePoses(rec, label, s) {
    const pos = s.getPosition();
    const rot = s.getRotation();
    rec(label, 'pose', pos, rot, s.getLocalPosition(), s.getLocalRotation(), s.getLinearVelocity(),
        s.getOrigin(), s.getDirection(), pos === s.getPosition(), rot === s.getRotation(), s.getOrigin() === s.getOrigin());
}

function jointState(rec, joint) {
    rec('joint', joint.id, joint.index, joint.isWrist, joint.isTip, joint.finger, joint.hand, joint.radius,
        joint.getPosition(), joint.getRotation(), joint.getPosition() === joint.getPosition());
}

function handState(rec, label, hand) {
    rec(label, 'hand', hand.tracking, hand.wrist, hand.joints.length, hand.tips, hand.fingers.length);
    for (const joint of hand.joints) jointState(rec, joint);
}

function handStructure(rec, hand) {
    rec('structure', hand.fingers.map(f => [f.index, f.hand === hand, f.joints, f.tip]),
        hand.joints, hand.tips, hand.wrist, hand.joints.map(j => hand.getJointById(j.id) === j));
    rec('byId', ...JOINT_NAMES.map(n => hand.getJointById(n)), hand.getJointById('nope'), hand.getJointById(''));
    rec('identity', hand.fingers === hand.fingers, hand.joints === hand.joints, hand.tips === hand.tips);
}

// ---- scenarios --------------------------------------------------------------------------------------------------

function listenSource(rec, listen, label, source) {
    listen(source, label, SOURCE_EVENTS);
    if (source.hand) listen(source.hand, `${label}:hand`, ['tracking', 'trackinglost']);
}

function startSession(lib, rec, listen, { velocitySupport, sources }) {
    const session = new FakeSession(rec);
    session.inputSources = sources;
    const manager = makeManager(lib, session, rec, { velocitySupport });
    listen(manager.input, 'input', INPUT_EVENTS);
    manager.input.on('add', (s) => {
        listenSource(rec, listen, `src${manager.input.inputSources.indexOf(s)}`, s);
    });
    rec('before start', manager.input.inputSources, manager.input.velocitiesSupported, manager.input.manager === manager);
    manager.fire('start');
    rec('started', manager.input.inputSources, manager.input.inputSources === manager.input.inputSources);
    return { session, manager };
}

// Controllers: gripful, gripless and transient sources, select/squeeze events, velocity paths, hit tests, hot-plugging.
function controllersScenario(velocitySupport) {
    return (lib) => {
        const { log, rec, listen } = recorder(lib);
        const gamepad = { id: 'gamepad:right' };
        const right = fakeXrInputSource('right', { handedness: 'right', gamepad });
        const left = fakeXrInputSource('left', { handedness: 'left', targetRayMode: 'gaze', grip: false, profiles: [] });
        const touch = fakeXrInputSource('touch', { handedness: 'none', targetRayMode: 'screen', grip: false, profiles: ['generic-touchscreen', 'x'] });
        touch.gripSpace = undefined;
        const { session, manager } = startSession(lib, rec, listen, { velocitySupport, sources: [right, left] });
        const input = manager.input;
        const all = [right, left, touch];
        const dispatch = (type, xr, frame) => {
            const evt = { id: `evt:${type}:${frame.n}`, inputSource: xr, frame };
            session.dispatch(type, evt);
            rec('dispatched', type, input.inputSources.map(s => s.selecting), input.inputSources.map(s => s.squeezing));
        };
        let transform = null;

        const frameCount = 48;
        for (let n = 0; n < frameCount; n++) {
            clock += n === 12 ? 0 : 16 + hash('clock', n) * 4;
            if (n === 4) {
                // a camera whose parent carries the tracking space
                transform = new lib.Mat4().setTRS(new lib.Vec3(1, -2, 3), new lib.Quat().setFromEulerAngles(10, 40, -20), new lib.Vec3(1.5, 1.5, 1.5));
                manager.camera = { parent: { getWorldTransform: () => transform } };
            }
            if (n === 28) transform.setTRS(new lib.Vec3(0, 0.5, 0), new lib.Quat().setFromEulerAngles(0, 90, 0), new lib.Vec3(1, 1, 1));
            if (n === 40) manager.camera = null;
            if (n === 42) manager.camera = { parent: null };
            const frame = makeFrame(n, session, rec, { velocities: velocitySupport });
            if (n === 8) {
                // hot-plugging: one added, one removed, a duplicate add and an unknown removal
                session.inputSources = [right, touch];
                session.dispatch('inputsourceschange', { id: 'change:1', added: [touch, right], removed: [left, left] });
                rec('after change', input.inputSources);
            }
            input.update(frame);
            for (const s of input.inputSources) {
                sourceState(rec, `frame${n}`, s);
                sourcePoses(rec, `frame${n}`, s);
            }
            if (n === 3) dispatch('selectstart', right, frame);
            if (n === 5) dispatch('select', right, frame);
            if (n === 6) dispatch('selectend', right, frame);
            if (n === 9) { dispatch('squeezestart', touch, frame); dispatch('selectstart', touch, frame); }
            if (n === 10) { dispatch('squeeze', touch, frame); dispatch('squeezeend', touch, frame); }
            if (n === 11) dispatch('selectend', touch, frame);
            if (n === 15) {
                const s = input.inputSources[0];
                s.elementInput = false;
                s.elementInput = false;
                rec('elementInput', s.elementInput, s.elementEntity);
                s.elementInput = true;
                rec('elementInput', s.elementInput, s.elementEntity);
            }
            if (n === 16) {
                // hit tests through the source, with and without options and callback
                const s = input.inputSources[0];
                s.hitTestStart({ callback: (err, source) => rec('hitTestStart:cb', err, source) });
                s.hitTestStart();
                s.hitTestStart({ entityTypes: ['plane'] });
                rec('hitTestSources', s.hitTestSources, s.hitTestSources === s.hitTestSources);
            }
            if (n >= 17 && n < 24) {
                const hits = (id, p) => ({ id, getPose: (base) => { rec('hit.getPose', id, base.id); return p; } });
                const hitFrame = {
                    getHitTestResultsForTransientInput: () => [
                        { inputSource: touch, results: [hits(`t${n}`, null), hits(`u${n}`, { transform: { position: { x: n, y: 1, z: 2, w: 1 }, orientation: unitQuat('hit', n) } })] },
                        { inputSource: right, results: [hits(`r${n}`, { transform: { position: { x: -n, y: 4, z: 5, w: 1 }, orientation: unitQuat('hit2', n) } })] },
                        { inputSource: null, results: [] },
                        { inputSource: left, results: [hits(`l${n}`, { transform: { position: { x: 0, y: 0, z: 0, w: 1 }, orientation: unitQuat('hit3', n) } })] }
                    ]
                };
                for (const hts of [...manager.hitTest.sources]) hts.update(hitFrame);
            }
            if (n === 24) {
                const s = input.inputSources[0];
                if (s.hitTestSources.length) s.hitTestSources[s.hitTestSources.length - 1].remove();
                rec('hitTest removed', s.hitTestSources.length, manager.hitTest.sources.length);
            }
            if (n === 30) dispatch('squeezestart', right, frame);
            if (n === 32) { dispatch('squeeze', right, frame); dispatch('squeezeend', right, frame); }
            if (n === 36) {
                // unplugged with hit test sources still attached: they are removed first
                session.dispatch('inputsourceschange', { id: 'change:2', added: [left], removed: [right] });
                rec('after change 2', input.inputSources, manager.hitTest.sources.length);
            }
            if (n === 44) {
                // an input source the manager does not know is ignored by removal
                session.dispatch('inputsourceschange', { id: 'change:3', added: [], removed: [right, fakeXrInputSource('ghost')] });
                rec('after change 3', input.inputSources);
            }
        }
        for (const x of all) {
            const s = input._getByInputSource(x);
            rec('lookup', x, s);
        }
        const remaining = [...input.inputSources];
        manager.camera = { parent: { getWorldTransform: () => transform } };
        manager.fire('end');
        manager.active = false;
        rec('ended', input.inputSources, remaining.map(s => [s.hitTestSources.length]), [...session.listeners].map(([t, l]) => [t, l.length]));
        return log;
    };
}

// Hands: all 25 joints for both hands, plus partial hands, over 50 frames of open/closed/lost tracking.
function handsScenario(velocitySupport) {
    return (lib) => {
        const { log, rec, listen } = recorder(lib);
        const handedness = { rl: 'left', rr: 'right', pl: 'left', pr: 'right' };
        const full = fakeXrInputSource('rl', { handedness: 'left', targetRayMode: 'tracked-pointer', hand: JOINT_NAMES, profiles: ['generic-hand'] });
        const fullRight = fakeXrInputSource('rr', { handedness: 'right', targetRayMode: 'tracked-pointer', hand: JOINT_NAMES, profiles: ['generic-hand'] });
        // no thumb tip: the pointing ray is not computed; no little finger tip
        const partial = fakeXrInputSource('pl', { handedness: 'left', hand: JOINT_NAMES.filter(n => n !== 'thumb-tip'), profiles: ['generic-hand'] });
        const partial2 = fakeXrInputSource('pr', { handedness: 'right', hand: JOINT_NAMES.filter(n => n !== 'pinky-finger-tip'), profiles: [] });
        const { session, manager } = startSession(lib, rec, listen, { velocitySupport, sources: [full, fullRight] });
        const input = manager.input;

        for (const s of input.inputSources) handStructure(rec, s.hand);
        // before any frame
        for (const s of input.inputSources) handState(rec, 'initial', s.hand);
        for (const s of input.inputSources) sourcePoses(rec, 'initial', s);

        for (let n = 0; n < 56; n++) {
            clock += 16.6;
            const frame = makeFrame(n, session, rec, { hands: handedness });
            if (n === 3) {
                session.inputSources = [full, fullRight, partial, partial2];
                session.dispatch('inputsourceschange', { id: 'hand-change', added: [partial, partial2], removed: [] });
                for (const s of input.inputSources.slice(2)) handStructure(rec, s.hand);
            }
            if (n === 6) {
                manager.camera = { parent: { getWorldTransform: () => new lib.Mat4().setTRS(new lib.Vec3(0, 1, 0), new lib.Quat().setFromEulerAngles(0, 30, 0), new lib.Vec3(1, 1, 1)) } };
            }
            session.visibilityState = handMode(n) === 'hidden' ? 'hidden' : 'visible';
            input.update(frame);
            for (const s of input.inputSources) {
                handState(rec, `frame${n}`, s.hand);
                sourceState(rec, `frame${n}`, s);
                sourcePoses(rec, `frame${n}`, s);
            }
            if (n === 12) {
                // pinch select events on a hand source update it from the event's frame
                const evt = { id: 'evt:selectstart', inputSource: full, frame };
                session.dispatch('selectstart', evt);
                session.dispatch('selectend', { id: 'evt:selectend', inputSource: full, frame });
            }
            if (n === 33) session.dispatch('squeezestart', { id: 'evt:squeezestart', inputSource: fullRight, frame });
            if (n === 36) session.dispatch('squeezeend', { id: 'evt:squeezeend', inputSource: fullRight, frame });
            if (n === 50) {
                session.dispatch('inputsourceschange', { id: 'hand-change2', added: [], removed: [fullRight] });
                rec('removed hand', input.inputSources);
            }
        }
        manager.fire('end');
        rec('ended', input.inputSources);
        return log;
    };
}

// A session that ends while a hand is closed and tracked, and one with an empty input list.
function edgeScenario(lib) {
    const { log, rec, listen } = recorder(lib);
    const hand = fakeXrInputSource('edge', { handedness: 'left', hand: JOINT_NAMES });
    const { session, manager } = startSession(lib, rec, listen, { velocitySupport: false, sources: [hand] });
    const frame = (n) => makeFrame(n, session, rec, { hands: { edge: 'left' } });
    // frames 10..14 are closed: squeeze starts, then the session ends while squeezing
    for (let n = 10; n < 15; n++) manager.input.update(frame(n));
    handState(rec, 'closed', manager.input.inputSources[0].hand);
    manager.fire('end');
    rec('ended', manager.input.inputSources);

    const empty = startSession(lib, rec, listen, { velocitySupport: true, sources: [] });
    empty.manager.input.update(makeFrame(0, empty.session, rec));
    empty.manager.fire('end');
    rec('empty ended', empty.manager.input.inputSources, empty.manager.input.velocitiesSupported);

    // sources without a grip pose ever, targetRay always null on odd frames
    const odd = fakeXrInputSource('odd', { grip: true });
    const s3 = startSession(lib, rec, listen, { velocitySupport: false, sources: [odd] });
    for (const n of [3, 10, 17, 24]) {
        s3.manager.input.update(makeFrame(n, s3.session, rec));
        const s = s3.manager.input.inputSources[0];
        sourceState(rec, `odd${n}`, s);
        rec('odd', s.getPosition(), s.getRotation(), s.getLocalPosition(), s.getLocalRotation(), s.getLinearVelocity(), s.getOrigin(), s.getDirection());
    }
    return log;
}

const scenarios = {
    'controllers (no velocity support)': controllersScenario(false),
    'controllers (velocity support)': controllersScenario(true),
    'hands (no velocity support)': handsScenario(false),
    'hands (velocity support)': handsScenario(true),
    edge: edgeScenario
};

// XRA_DUMP=<scenario> prints that scenario's upstream log
if (process.env.XRA_DUMP) {
    for (const entry of scenarios[process.env.XRA_DUMP](sides.upstream)) console.log(JSON.stringify(entry));
    process.exit(0);
}

const run = (scenario, lib) => {
    clock = 1000;
    return scenario(lib);
};

let failed = 0;
for (const [name, scenario] of Object.entries(scenarios)) {
    const upLog = run(scenario, sides.upstream);
    const ourLog = run(scenario, sides.lane);
    try {
        assert.deepStrictEqual(ourLog, upLog);
        console.log(`ok ${name}: ${upLog.length} log entries identical`);
    } catch (e) {
        failed++;
        console.log(`FAIL ${name} (upstream ${upLog.length} entries, lane ${ourLog.length})`);
        const at = upLog.findIndex((entry, i) => JSON.stringify(entry) !== JSON.stringify(ourLog[i]));
        if (at >= 0) console.log(`first difference at ${at}:\n  upstream ${JSON.stringify(upLog[at])}\n  lane     ${JSON.stringify(ourLog[at])}`);
        console.log(e.message.split('\n').slice(0, 30).join('\n'));
    }
}

// Self-check: the harness must notice a one-ulp-sized change in one joint pose, in one controller pose, and a -0.
const checks = [
    ['hand joint pose', handsScenario(false), { frame: 15, name: 'index-finger-tip', delta: 1e-12 }],
    ['controller grip pose', controllersScenario(false), { frame: 20, name: 'grip', delta: 1e-12 }],
    ['controller ray pose', controllersScenario(true), { frame: 22, name: 'ray', delta: 1e-12 }]
];
for (const [what, scenario, delta] of checks) {
    const base = run(scenario, sides.upstream);
    perturb = delta;
    const changed = run(scenario, sides.upstream);
    perturb = null;
    assert.throws(() => assert.deepStrictEqual(changed, base), undefined, `harness missed a perturbed ${what}`);
}
assert.throws(() => assert.deepStrictEqual([0], [-0]), undefined, 'harness cannot tell -0 from 0');
console.log('ok self-check: perturbed poses and -0 are detected');

if (failed) process.exit(1);
