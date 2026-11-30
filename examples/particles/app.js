// GPU particles: a fountain of sparks over drifting embers. Drag to steer the fountain, space to
// pause and resume both systems.
import { assetUrl, createApp, loadAssets, watchPointer } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    const spark = new pc.Asset('spark', 'texture', { url: assetUrl('textures/spark.png') });
    await loadAssets(pc, app, [spark]);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', { clearColor: new pc.Color(0.02, 0.025, 0.035), fov: 45 });
    camera.setPosition(0, 1.5, 12);
    camera.lookAt(0, 1.5, 0);
    app.root.addChild(camera);

    // sparks: thrown up and out, pulled down by growing gravity, cooling from white to coral
    const fountain = new pc.Entity('fountain');
    fountain.addComponent('particlesystem', {
        numParticles: 600,
        lifetime: 2.2,
        rate: 0.004,
        emitterShape: pc.EMITTERSHAPE_SPHERE,
        emitterRadius: 0.15,
        colorMap: spark.resource,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        localVelocityGraph: new pc.CurveSet([[0, -2.5], [0, 9], [0, -2.5]]),
        localVelocityGraph2: new pc.CurveSet([[0, 2.5], [0, 6], [0, 2.5]]),
        velocityGraph: new pc.CurveSet([[0, 0], [0, 0, 1, -14], [0, 0]]),
        scaleGraph: new pc.Curve([0, 0.35, 0.6, 0.22, 1, 0.05]),
        rotationSpeedGraph: new pc.Curve([0, 180]),
        colorGraph: new pc.CurveSet([
            [0, 1, 0.4, 1, 1, 1],
            [0, 1, 0.3, 0.7, 1, 0.35],
            [0, 1, 0.2, 0.45, 1, 0.25]
        ]),
        alphaGraph: new pc.Curve([0, 1, 0.7, 0.8, 1, 0])
    });
    fountain.setLocalPosition(0, -1.5, 0);
    app.root.addChild(fountain);

    // embers: a slow, wide cloud of cyan motes rising through the scene
    const embers = new pc.Entity('embers');
    embers.addComponent('particlesystem', {
        numParticles: 300,
        lifetime: 6,
        rate: 0.02,
        emitterShape: pc.EMITTERSHAPE_BOX,
        emitterExtents: new pc.Vec3(14, 1, 4),
        colorMap: spark.resource,
        blendType: pc.BLEND_ADDITIVE,
        depthWrite: false,
        velocityGraph: new pc.CurveSet([[0, -0.2], [0, 0.8], [0, 0]]),
        velocityGraph2: new pc.CurveSet([[0, 0.2], [0, 1.4], [0, 0]]),
        scaleGraph: new pc.Curve([0, 0.12, 1, 0.04]),
        colorGraph: new pc.CurveSet([[0, 0.4], [0, 0.91], [0, 0.85]]),
        alphaGraph: new pc.Curve([0, 0, 0.2, 0.8, 1, 0])
    });
    embers.setLocalPosition(0, -3, 0);
    app.root.addChild(embers);

    const reach = new pc.Vec2(5, 3);
    const steer = new pc.Vec3(0, -1.5, 0);
    watchPointer(pc, app, {
        drag(dx, dy) {
            const scale = 14 / Math.max(app.graphicsDevice.clientRect.height, 1);
            steer.x = pc.math.clamp(steer.x + dx * scale, -reach.x, reach.x);
            steer.y = pc.math.clamp(steer.y - dy * scale, -1.5 - reach.y, -1.5 + reach.y);
        }
    });

    let paused = false;
    const position = new pc.Vec3();
    app.on('update', (dt) => {
        if (app.keyboard.wasPressed(pc.KEY_SPACE)) {
            paused = !paused;
            for (const system of [fountain.particlesystem, embers.particlesystem]) {
                if (paused) system.pause();
                else system.unpause();
            }
        }
        position.lerp(fountain.getLocalPosition(), steer, 1 - Math.exp(-dt * 8));
        fountain.setLocalPosition(position);
    });

    app.start();
    return { app, destroy };
}
