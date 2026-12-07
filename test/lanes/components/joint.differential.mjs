// Differential test: upstream JointComponent / JointComponentSystem (framework/components/joint/component.js,
// system.js) vs the lane's (src/components/joint/component.lil, system.lil) inside a whole Application (driver:
// app-differential.mjs).
//
// The rigid body system runs on a recording physics world: every createJoint (type, bodies, both frames bit-exact,
// enableCollision and every settings getter), destroyJoint, joint update/setBreakImpulse/isBroken call and body
// activation is logged. Each case adds two body entities and a joint with seeded options (every joint type and
// invalid ones, motions including unknown values, limits and spring vectors as Vec or array, finite and infinite
// break impulses, entity references as entities, GUIDs, unknown GUIDs, the joint entity itself or null) and applies a
// seeded operation list: every public setter, entity reassignment, refreshFrames, moving the entities, enabling the
// component, the joint entity and the rigid bodies, removing and re-adding a rigid body, update/postUpdate steps
// with seeded break reports, clone, and destroying a referenced entity. After every operation the case logs every
// getter, the pending/breakable membership and whether a joint exists; both sides' logs must be identical.
//
// node test/lanes/components/joint.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/joint/component.js',
    'src/framework/components/joint/system.js'
];

const VEC_GETTERS = [
    'limits', 'linearLimitsX', 'linearLimitsY', 'linearLimitsZ', 'linearStiffness', 'linearDamping',
    'linearEquilibrium', 'angularLimitsX', 'angularLimitsY', 'angularLimitsZ', 'angularStiffness', 'angularDamping',
    'angularEquilibrium'
];

const SCALAR_GETTERS = [
    'enabled', 'type', 'enableCollision', 'breakImpulse', 'isBroken', 'enableLimits', 'motorSpeed', 'maxMotorForce',
    'swingLimitY', 'swingLimitZ', 'twistLimit', 'linearMotionX', 'linearMotionY', 'linearMotionZ', 'angularMotionX',
    'angularMotionY', 'angularMotionZ'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '400';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`joint differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec2 } = await import('../../../upstream/engine/src/core/math/vec2.js');
    const { Vec3 } = await import('../../../upstream/engine/src/core/math/vec3.js');
    const { NullPhysicsWorld } = await import('../../../upstream/engine/src/framework/physics/null/null-physics-world.js');
    const { PhysicsJoint } = await import('../../../upstream/engine/src/framework/physics/physics-joint.js');

    const random = rng(0x7a1e7);
    const bool = () => random() < 0.5;
    const type = () => pick(random, ['fixed', 'ball', 'hinge', 'slider', '6dof', '6dof', 'hinge', 'spring', 3, undefined]);
    const motion = () => pick(random, ['free', 'limited', 'locked', 'locked', 'LOCKED', 2, null]);
    const num = () => pick(random, [0, 1, -1, 10, 45, 90, random() * 100 - 50, 0.5]);
    const vec2 = () => (bool() ? new Vec2(num(), num()) : [num(), num()]);
    const vec3 = () => (bool() ? new Vec3(num(), num(), num()) : [num(), num(), num()]);
    const impulse = () => pick(random, [Infinity, Infinity, 0, 50, 500, random() * 1000]);

    console.error = () => {};
    console.warn = () => {};

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];
        const v = x => (x instanceof Vec3 ? [x.x, x.y, x.z] : x instanceof Vec2 ? [x.x, x.y] : x);
        const settings = s => [...SCALAR_GETTERS.slice(1).map(n => s[n]), ...VEC_GETTERS.map(n => v(s[n]))];

        let jointIds = 0;
        let bodyIds = 0;
        const bodyName = new Map();
        class RecordingJoint extends PhysicsJoint {
            constructor() {
                super();
                this.id = jointIds++;
                this.nativeJoint = { joint: this.id };
            }

            updateLimits(s) { log.push(['updateLimits', this.id, settings(s)]); return bool(); }

            updateMotor(s) { log.push(['updateMotor', this.id, settings(s)]); return bool(); }

            updateSpring(s) { log.push(['updateSpring', this.id, settings(s)]); return bool(); }

            setBreakImpulse(i) { log.push(['setBreakImpulse', this.id, i]); }

            isBroken() {
                const r = pick(random, [false, false, false, true, null]);
                log.push(['isBroken', this.id, r]);
                return r;
            }
        }
        class RecordingWorld extends NullPhysicsWorld {
            createBody(desc) {
                const body = super.createBody(desc);
                const id = bodyIds++;
                bodyName.set(body, id);
                const activate = body.activate;
                body.activate = function () {
                    log.push(['activate', id]);
                    return activate?.call(this);
                };
                return body;
            }

            createJoint(desc) {
                const joint = new RecordingJoint();
                log.push(['createJoint', joint.id, desc.type, bodyName.get(desc.bodyA) ?? null,
                    desc.bodyB ? bodyName.get(desc.bodyB) : desc.bodyB, [...desc.frameA.data], [...desc.frameB.data],
                    desc.enableCollision, desc.settings === app.root.findByName('joint')?.joint, settings(desc.settings)]);
                return joint;
            }

            destroyJoint(joint) { log.push(['destroyJoint', joint.id]); }
        }
        app.systems.rigidbody.setPhysicsWorld(new RecordingWorld());

        const place = (e) => {
            e.setPosition(num() / 10, num() / 10, num() / 10);
            e.setEulerAngles(num(), num(), num());
        };
        const addBody = (e) => {
            if (!e.collision) e.addComponent('collision');
            e.addComponent('rigidbody', { type: pick(random, ['dynamic', 'dynamic', 'static', 'kinematic']) });
        };
        const bodies = ['bodyA', 'bodyB'].map((name) => {
            const e = new Entity(name, app);
            app.root.addChild(e);
            place(e);
            if (random() < 0.85) addBody(e);
            return e;
        });
        const jointEntity = new Entity('joint', app);
        app.root.addChild(jointEntity);
        place(jointEntity);

        const entityRef = () => pick(random, [bodies[0], bodies[1], bodies[0].getGuid(), bodies[1].getGuid(),
            'no-such-guid', null, jointEntity, 7]);

        const setters = [
            j => { j.type = type(); },
            j => { j.enableCollision = bool(); },
            j => { j.breakImpulse = impulse(); },
            j => { j.enableLimits = bool(); },
            j => { j.limits = vec2(); },
            j => { j.motorSpeed = num(); },
            j => { j.maxMotorForce = num(); },
            j => { j.swingLimitY = num(); },
            j => { j.swingLimitZ = num(); },
            j => { j.twistLimit = num(); },
            j => { j[pick(random, ['linearMotionX', 'linearMotionY', 'linearMotionZ', 'angularMotionX', 'angularMotionY', 'angularMotionZ'])] = motion(); },
            j => { j[pick(random, ['linearLimitsX', 'linearLimitsY', 'linearLimitsZ', 'angularLimitsX', 'angularLimitsY', 'angularLimitsZ'])] = vec2(); },
            j => { j[pick(random, ['linearStiffness', 'linearDamping', 'linearEquilibrium', 'angularStiffness', 'angularDamping', 'angularEquilibrium'])] = vec3(); },
            j => { j.limits.set(num(), num()); },
            j => { j.entityA = entityRef(); },
            j => { j.entityB = entityRef(); },
            j => { j.refreshFrames(); }
        ];

        const options = {};
        if (bool()) options.type = type();
        if (bool()) options.enableCollision = bool();
        if (bool()) options.breakImpulse = impulse();
        if (bool()) options.enableLimits = bool();
        if (bool()) options.limits = vec2();
        if (bool()) options.motorSpeed = num();
        if (bool()) options.maxMotorForce = num();
        if (bool()) options.linearMotionX = motion();
        if (bool()) options.angularMotionY = motion();
        if (bool()) options.linearLimitsX = vec2();
        if (bool()) options.angularStiffness = vec3();
        if (random() < 0.8) options.entityA = entityRef();
        if (bool()) options.entityB = entityRef();
        if (bool()) options.enabled = bool();

        const add = () => jointEntity.addComponent('joint', { ...options });
        add();

        const snapshot = (label) => {
            const j = jointEntity.joint;
            if (j) {
                const sys = app.systems.joint;
                log.push(['get', label, ...SCALAR_GETTERS.map(n => j[n]), ...VEC_GETTERS.map(n => v(j[n])),
                    j.entityA?.name ?? j.entityA, j.entityB?.name ?? j.entityB, j.constraint, sys._pending.has(j),
                    sys._breakable.has(j)]);
            }
        };
        snapshot('init');

        const ops = pick(random, [4, 8, 14, 24]);
        for (let o = 0; o < ops; o++) {
            const j = jointEntity.joint;
            const r = Math.floor(random() * 16);
            const label = `op${r}`;
            if (j && r <= 6) pick(random, setters)(j);
            else if (j && r === 7) j.enabled = !j.enabled;
            else if (r === 8) jointEntity.enabled = !jointEntity.enabled;
            else if (r === 9) {
                const b = pick(random, bodies);
                if (b.rigidbody) b.rigidbody.enabled = !b.rigidbody.enabled;
            } else if (r === 10) {
                const b = pick(random, bodies);
                if (b.rigidbody) b.removeComponent('rigidbody');
                else if (!b._destroying && b.parent) addBody(b);
            } else if (r === 11 || r === 12) {
                app.systems.fire('update', 1 / 60);
                app.systems.fire('postUpdate', 1 / 60);
            } else if (r === 13) {
                place(pick(random, [...bodies, jointEntity]));
            } else if (j && r === 14) {
                const copy = jointEntity.clone();
                app.root.addChild(copy);
                const cj = copy.joint;
                log.push(['clone', ...SCALAR_GETTERS.map(n => cj[n]), ...VEC_GETTERS.map(n => v(cj[n])),
                    cj.limits === j.limits, cj.entityA?.name ?? cj.entityA, cj.entityB?.name ?? cj.entityB]);
                copy.destroy();
            } else if (r === 15) {
                if (random() < 0.3) {
                    const b = pick(random, bodies);
                    if (b.parent) b.destroy();
                } else if (j) jointEntity.removeComponent('joint');
                else add();
            }
            snapshot(label);
        }

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
