// Differential test: upstream CollisionComponent / CollisionComponentSystem / RigidBodyComponent /
// RigidBodyComponentSystem (framework/components/collision, rigid-body) vs the lane's (src/components/collision,
// rigid-body) inside a whole Application (driver: app-differential.mjs).
//
// Each case installs a recording physics world, builds a small hierarchy (a few entities, some nested under a
// compound parent) and applies a seeded operation list: collision type/size/offset/axis/convex-hull setters (valid
// and unknown types), rigid-body property setters (every type string, factors as arrays or Vec3, velocities,
// forces, impulses, teleports), enabling and disabling components and entities, removal and re-addition, clone,
// reparenting, scaling, and physics steps. Each step the world plays a scripted contact pass (random pairs of the
// live bodies, trigger or not, with seeded contact points) through the contact listener. The log holds every world
// and body call with its arguments (shape and body descriptors with sorted keys, vectors as numbers), every
// contact/collision/trigger event with its payload, and after every operation every public getter of both
// components plus the stored collisions; both sides' logs must be identical.
//
// node test/lanes/components/physics.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/collision/component.js',
    'src/framework/components/collision/system.js',
    'src/framework/components/rigid-body/component.js',
    'src/framework/components/rigid-body/system.js'
];

const COLLISION_GETTERS = [
    'enabled', 'type', 'halfExtents', 'linearOffset', 'angularOffset', 'radius', 'axis', 'height', 'convexHull',
    'checkVertexDuplicates', 'asset', 'renderAsset', 'model', 'render'
];

const RIGIDBODY_GETTERS = [
    'enabled', 'type', 'mass', 'linearDamping', 'angularDamping', 'linearFactor', 'angularFactor', 'friction',
    'rollingFriction', 'gravityScale', 'restitution', 'group', 'mask'
];

const EVENTS = ['contact', 'collisionstart', 'collisionend', 'triggerenter', 'triggerleave'];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '300';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`physics differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import('../../../upstream/engine/src/framework/entity.js');
    const { Vec3 } = await import('../../../upstream/engine/src/core/math/vec3.js');
    const { Quat } = await import('../../../upstream/engine/src/core/math/quat.js');
    const { PhysicsWorld } = await import('../../../upstream/engine/src/framework/physics/physics-world.js');
    const { PhysicsBody } = await import('../../../upstream/engine/src/framework/physics/physics-body.js');

    const random = rng(0x5eed7);
    const bool = () => random() < 0.5;
    const size = () => pick(random, [0, 0.25, 0.5, 1, 2, random() * 3, -1]);
    const num = () => pick(random, [0, 0.5, 1, -1, random() * 10 - 5]);
    const collisionType = () => pick(random, ['box', 'sphere', 'capsule', 'cylinder', 'cone', 'compound', 'compound', 'mesh', 'box']);
    const bodyType = () => pick(random, ['static', 'dynamic', 'dynamic', 'kinematic']);
    const vecArg = () => (bool() ? [num(), num(), num()] : new Vec3(num(), num(), num()));

    console.error = () => {};
    console.warn = () => {};
    console.log = () => {};

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const log = [];

        // values in the log: vectors and quaternions as numbers, entities by name, shapes and bodies by id
        const ids = new Map();
        const idOf = (o, prefix) => {
            if (!ids.has(o)) ids.set(o, `${prefix}${ids.size}`);
            return ids.get(o);
        };
        const value = (v) => {
            if (v === null || v === undefined || typeof v !== 'object') return v;
            if (v instanceof Entity) return `entity:${v.name}`;
            if (v instanceof Quat) return ['q', v.x, v.y, v.z, v.w];
            if (v instanceof Vec3) return ['v', v.x, v.y, v.z];
            if (v instanceof RecordingBody) return idOf(v, 'body');
            if (v.isShape) return v.id;
            if (Array.isArray(v)) return v.map(value);
            const out = {};
            for (const k of Object.keys(v).sort()) out[k] = value(v[k]);
            return out;
        };
        const record = (name, ...args) => log.push(['call', name, ...args.map(value)]);

        class RecordingBody extends PhysicsBody {
            constructor(desc) {
                super();
                this.entity = desc.entity ?? null;
                this.group = -1;
                this.active = false;
                this.tick = 0;
            }

            setFriction(v) { record('body.setFriction', this, v); }
            setRollingFriction(v) { record('body.setRollingFriction', this, v); }
            setRestitution(v) { record('body.setRestitution', this, v); }
            setDamping(a, b) { record('body.setDamping', this, a, b); }
            setLinearFactor(v) { record('body.setLinearFactor', this, v); }
            setAngularFactor(v) { record('body.setAngularFactor', this, v); }
            setGravityScale(v) { record('body.setGravityScale', this, v); }
            setLinearVelocity(v) { record('body.setLinearVelocity', this, v); }
            getLinearVelocity(v) { record('body.getLinearVelocity', this); v.set(this.tick, 1, -2); }
            setAngularVelocity(v) { record('body.setAngularVelocity', this, v); }
            getAngularVelocity(v) { record('body.getAngularVelocity', this); v.set(-1, this.tick, 0.5); }
            setMass(v) { record('body.setMass', this, v); }
            isActive() { record('body.isActive', this); return this.active; }
            activate() { record('body.activate', this); this.active = true; }
            setTransform(p, r) { record('body.setTransform', this, p, r); }
            getTransform(p, r) {
                this.tick++;
                record('body.getTransform', this);
                p.set(this.tick * 0.5, 1 - this.tick, 0.25);
                r.setFromEulerAngles(this.tick * 10, 5, -this.tick * 3);
            }
            setKinematicTarget(p, r) { record('body.setKinematicTarget', this, p, r); }
            applyForce(f, p) { record('body.applyForce', this, f, p); }
            applyTorque(t) { record('body.applyTorque', this, t); }
            applyImpulse(i, p) { record('body.applyImpulse', this, i, p); }
            applyTorqueImpulse(t) { record('body.applyTorqueImpulse', this, t); }
        }

        let shapeCount = 0;
        const shapes = new Map();
        const bodies = [];

        class RecordingWorld extends PhysicsWorld {
            get supportsMeshScaling() { return true; }
            destroy() { record('destroy'); }
            setGravity(g) { record('setGravity', g); }
            step(dt, maxSubSteps, fixedTimeStep) {
                record('step', dt, maxSubSteps, fixedTimeStep);
                this.playContacts();
            }
            flushContacts() { record('flushContacts'); }
            createBody(desc) {
                record('createBody', desc);
                return new RecordingBody(desc);
            }
            destroyBody(body) { record('destroyBody', body); }
            addBody(body, group, mask) {
                record('addBody', body, group, mask);
                body.group = group;
                if (!bodies.includes(body)) bodies.push(body);
            }
            removeBody(body) {
                record('removeBody', body);
                const i = bodies.indexOf(body);
                if (i >= 0) bodies.splice(i, 1);
            }
            createShape(desc) {
                const shape = { isShape: true, id: `shape${shapeCount++}`, children: 0 };
                record('createShape', desc);
                shapes.set(shape.id, shape);
                return shape;
            }
            destroyShape(shape) { record('destroyShape', shape); }
            addCompoundChild(compound, child, p, r) {
                record('addCompoundChild', compound, child, p, r);
                if (compound) compound.children++;
            }
            updateCompoundChild(compound, child, p, r) { record('updateCompoundChild', compound, child, p, r); }
            removeCompoundChild(compound, child) {
                record('removeCompoundChild', compound, child);
                if (compound) compound.children = Math.max(0, compound.children - 1);
            }
            getCompoundChildCount(compound) {
                record('getCompoundChildCount', compound);
                return compound ? compound.children : 0;
            }
            raycastFirst(start, end, options) { record('raycastFirst', start, end); return null; }
            raycastAll(start, end, options) { record('raycastAll', start, end); return []; }

            // a scripted contact pass over the bodies currently in the world
            playContacts() {
                const listener = this.contactListener;
                listener.onContactsBegin();
                const live = bodies.filter(b => b.entity);
                const pairs = live.length > 1 ? pick(random, [0, 1, 2, 3]) : 0;
                for (let p = 0; p < pairs; p++) {
                    const a = pick(random, live);
                    let b = pick(random, live);
                    if (a === b) b = live[(live.indexOf(a) + 1) % live.length];
                    const contactCount = pick(random, [1, 2, 3]);
                    const base = random();
                    listener.onContactPair({
                        entityA: a.entity,
                        entityB: b.entity,
                        triggerA: a.group === 1,
                        triggerB: b.group === 1,
                        contactCount,
                        readContact(j, cp) {
                            cp.localPoint.set(base, j, 1);
                            cp.localPointOther.set(-base, j, 2);
                            cp.point.set(base + j, 0.5, 3);
                            cp.pointOther.set(base - j, -0.5, 4);
                            cp.normal.set(0, 1, base);
                            cp.impulse = base * (j + 1);
                        }
                    });
                }
                listener.onContactsEnd();
            }
        }

        const system = app.systems.rigidbody;
        system.setPhysicsWorld(new RecordingWorld());
        system.on('contact', r => log.push(['system.contact', value(r.a), value(r.b), value(r.localPointA),
            value(r.localPointB), value(r.pointA), value(r.pointB), value(r.normal), r.impulse]));

        const listen = (entity, component, name) => {
            for (const ev of EVENTS) {
                entity[component].on(ev, (arg) => {
                    if (arg instanceof Entity) log.push(['event', entity.name, component, ev, arg.name]);
                    else log.push(['event', entity.name, component, ev, value(arg.other), arg.contacts.map(cp => [
                        value(cp.localPoint), value(cp.localPointOther), value(cp.point), value(cp.pointOther),
                        value(cp.normal), cp.impulse])]);
                });
            }
        };

        // the hierarchy: free entities and children of a compound parent
        const entities = [];
        for (let i = 0; i < 4; i++) {
            const e = new Entity(`e${i}`, app);
            e.setLocalPosition(num(), num(), num());
            e.setLocalEulerAngles(num() * 30, num() * 30, num() * 30);
            if (bool()) e.setLocalScale(pick(random, [1, 2, -1]), 1, pick(random, [1, 0.5]));
            const parent = i > 1 && entities.length && bool() ? pick(random, entities) : app.root;
            parent.addChild(e);
            entities.push(e);
        }

        const collisionData = () => {
            const data = {};
            if (bool()) data.type = collisionType();
            if (bool()) data.halfExtents = vecArg();
            if (bool()) data.radius = size();
            if (bool()) data.height = size();
            if (bool()) data.axis = pick(random, [0, 1, 2]);
            if (bool()) data.linearOffset = vecArg();
            if (bool()) data.angularOffset = bool() ? [num() * 20, num() * 20, 0] : new Quat().setFromEulerAngles(num() * 20, 0, 5);
            if (random() < 0.2) data.enabled = bool();
            return data;
        };
        const bodyData = () => {
            const data = {};
            if (bool()) data.type = bodyType();
            if (bool()) data.mass = size();
            if (bool()) data.friction = num();
            if (bool()) data.restitution = num();
            if (bool()) data.linearDamping = num();
            if (bool()) data.linearFactor = vecArg();
            if (bool()) data.angularFactor = vecArg();
            if (bool()) data.gravityScale = pick(random, [1, 0, 2]);
            if (bool()) data.group = pick(random, [1, 2, 4, 8, 32]);
            if (bool()) data.mask = pick(random, [65535, 65533, 3]);
            if (random() < 0.2) data.enabled = bool();
            return data;
        };
        const addCollision = (e) => {
            try {
                e.addComponent('collision', collisionData());
                listen(e, 'collision');
            } catch (err) {
                log.push(['threw', 'addCollision', e.name]);
            }
        };
        const addBody = (e) => {
            e.addComponent('rigidbody', bodyData());
            listen(e, 'rigidbody');
        };
        for (const e of entities) {
            if (random() < 0.8) addCollision(e);
            if (random() < 0.6) addBody(e);
        }

        const collisionSetters = [
            col => { col.type = collisionType(); },
            col => { col.halfExtents = vecArg(); },
            col => { col.radius = size(); },
            col => { col.height = size(); },
            col => { col.axis = pick(random, [0, 1, 2]); },
            col => { col.linearOffset = vecArg(); },
            col => { col.angularOffset = bool() ? [num() * 20, num() * 20, num()] : new Quat().setFromEulerAngles(num() * 20, 5, 0); },
            col => { col.convexHull = bool(); },
            col => { col.checkVertexDuplicates = bool(); },
            col => { col.enabled = !col.enabled; }
        ];
        const bodySetters = [
            rb => { rb.type = bodyType(); },
            rb => { rb.mass = size(); },
            rb => { rb.friction = num(); },
            rb => { rb.rollingFriction = num(); },
            rb => { rb.restitution = num(); },
            rb => { rb.linearDamping = num(); },
            rb => { rb.angularDamping = num(); },
            rb => { rb.linearFactor = vecArg(); },
            rb => { rb.angularFactor = vecArg(); },
            rb => { rb.gravityScale = pick(random, [1, 0, 0.5, 2]); },
            rb => { rb.group = pick(random, [1, 2, 4, 8]); },
            rb => { rb.mask = pick(random, [65535, 65533, 7]); },
            rb => { rb.linearVelocity = new Vec3(num(), num(), num()); },
            rb => { rb.angularVelocity = new Vec3(num(), num(), num()); },
            rb => { log.push(['get', 'linearVelocity', value(rb.linearVelocity)]); },
            rb => { log.push(['get', 'angularVelocity', value(rb.angularVelocity)]); },
            rb => { rb.applyForce(num(), num(), num(), num(), num(), num()); },
            rb => { rb.applyForce(new Vec3(num(), num(), num())); },
            rb => { rb.applyForce(new Vec3(num(), num(), num()), new Vec3(num(), num(), num())); },
            rb => { rb.applyImpulse(num(), num(), num()); },
            rb => { rb.applyTorque(new Vec3(num(), num(), num())); },
            rb => { rb.applyTorqueImpulse(num(), num(), num()); },
            rb => { rb.teleport(num(), num(), num()); },
            rb => { rb.teleport(new Vec3(num(), num(), num()), new Quat().setFromEulerAngles(num() * 10, 0, 0)); },
            rb => { rb.teleport(new Vec3(num(), num(), num()), num() * 10, num() * 10, 0); },
            rb => { log.push(['get', 'isActive', rb.isActive()]); },
            rb => { rb.activate(); },
            rb => { rb.enabled = !rb.enabled; }
        ];

        const snapshot = (label) => {
            const row = [label];
            for (const e of entities) {
                const col = e.collision;
                const rb = e.rigidbody;
                row.push(e.name, value(e.getPosition()), value(e.getRotation()));
                row.push(col ? [...COLLISION_GETTERS.map(n => value(col[n])), value(col.shape)] : null);
                row.push(rb ? [...RIGIDBODY_GETTERS.map(n => value(rb[n])), value(rb.body), rb.isStatic(), rb.isKinematic(), rb.isStaticOrKinematic()] : null);
            }
            const stored = system.collisions;
            row.push(Object.keys(stored).map(guid => [stored[guid].entity.name, stored[guid].others.map(o => o.name)]));
            log.push(row);
        };
        snapshot('init');

        const ops = pick(random, [4, 8, 14, 20]);
        for (let o = 0; o < ops; o++) {
            const e = pick(random, entities);
            const r = Math.floor(random() * 14);
            const label = `op${r}:${e.name}`;
            try {
                if (r <= 2 && e.collision) pick(random, collisionSetters)(e.collision);
                else if (r <= 5 && e.rigidbody) pick(random, bodySetters)(e.rigidbody);
                else if (r <= 7) app.update(1 / 60);
                else if (r === 8) e.enabled = !e.enabled;
                else if (r === 9) {
                    if (e.collision) e.removeComponent('collision');
                    else addCollision(e);
                } else if (r === 10) {
                    if (e.rigidbody) e.removeComponent('rigidbody');
                    else addBody(e);
                } else if (r === 11) {
                    e.setLocalScale(pick(random, [1, 2, -1, 0.5]), pick(random, [1, 3]), 1);
                    e.setLocalPosition(num(), num(), num());
                } else if (r === 12) {
                    const parent = pick(random, [app.root, ...entities.filter(p => p !== e && !p.isDescendantOf(e))]);
                    e.reparent(parent);
                } else if (r === 13) {
                    const copy = e.clone();
                    copy.name = `${e.name}c`;
                    app.root.addChild(copy);
                    snapshotClone(copy);
                    copy.destroy();
                }
            } catch (err) {
                log.push(['threw', label]);
            }
            snapshot(label);
        }

        function snapshotClone(copy) {
            const col = copy.collision;
            const rb = copy.rigidbody;
            log.push(['clone', col ? COLLISION_GETTERS.map(n => value(col[n])) : null,
                rb ? RIGIDBODY_GETTERS.map(n => value(rb[n])) : null]);
        }

        const start = new Vec3(0, 10, 0);
        const end = new Vec3(0, -10, 0);
        log.push(['raycast', value(system.raycastFirst(start, end)), system.raycastAll(start, end, { sort: true }).length]);

        process.stdout.write(`${encode(log)}\n`);
        app.destroy();
        jsdomTeardown();
    }
}
