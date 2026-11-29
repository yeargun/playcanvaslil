// Clustered lighting: coloured omni and spot lights orbit a field of pillars, each casting shadows
// into the shared shadow atlas, under a shadowed directional sun. Drag to orbit, wheel or pinch to
// zoom, space to pause the lights.
import { createApp, orbitCamera, seededRandom } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    const random = seededRandom(7);

    app.scene.clusteredLightingEnabled = true;
    app.scene.ambientLight = new pc.Color(0.05, 0.06, 0.07);
    const lighting = app.scene.lighting;
    lighting.cells = new pc.Vec3(12, 4, 12);
    lighting.maxLightsPerCell = 8;
    lighting.shadowsEnabled = true;
    lighting.shadowType = pc.SHADOW_PCF3_32F;
    lighting.shadowAtlasResolution = 2048;

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.03, 0.04, 0.05),
        fov: 50,
        farClip: 100,
        toneMapping: pc.TONEMAP_ACES
    });
    app.root.addChild(camera);
    orbitCamera(pc, app, camera, {
        target: new pc.Vec3(0, 1, 0),
        yaw: 35,
        pitch: -32,
        distance: 17,
        minDistance: 6,
        maxDistance: 34,
        autoSpin: 6
    });

    const surface = (color, gloss) => {
        const material = new pc.StandardMaterial();
        material.diffuse = color;
        material.gloss = gloss;
        material.useMetalness = true;
        material.metalness = 0;
        material.update();
        return material;
    };
    const stone = surface(new pc.Color(0.75, 0.76, 0.72), 0.35);
    const floor = surface(new pc.Color(0.5, 0.52, 0.5), 0.55);

    const ground = new pc.Entity('ground');
    ground.addComponent('render', { type: 'plane', material: floor });
    ground.setLocalScale(28, 1, 28);
    app.root.addChild(ground);

    // a ring of pillars and boulders for the lights to weave between
    const shapes = ['box', 'cylinder', 'sphere', 'capsule'];
    for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2;
        const radius = i % 2 ? 7.5 : 4.5;
        const type = shapes[i % shapes.length];
        const height = type === 'sphere' ? 1.2 : 1 + random() * 2.5;
        const prop = new pc.Entity(`prop ${i}`);
        prop.addComponent('render', { type, material: stone });
        prop.setLocalScale(type === 'sphere' ? 1.2 : 0.8, height, type === 'sphere' ? 1.2 : 0.8);
        prop.setLocalPosition(Math.cos(angle) * radius, height * 0.5, Math.sin(angle) * radius);
        prop.setLocalEulerAngles(0, random() * 90, 0);
        app.root.addChild(prop);
    }

    const sun = new pc.Entity('sun');
    sun.addComponent('light', {
        type: 'directional',
        color: new pc.Color(0.55, 0.6, 0.75),
        intensity: 0.35,
        castShadows: true,
        shadowDistance: 40,
        shadowResolution: 2048,
        shadowBias: 0.2,
        normalOffsetBias: 0.05,
        shadowType: pc.SHADOW_PCF3_32F
    });
    sun.setEulerAngles(55, 25, 0);
    app.root.addChild(sun);

    const palette = [
        new pc.Color(1, 0.43, 0.29),
        new pc.Color(0.4, 0.91, 0.85),
        new pc.Color(0.84, 1, 0.26),
        new pc.Color(0.7, 0.45, 1),
        new pc.Color(1, 0.8, 0.35)
    ];

    /** @type {{ entity: import('playcanvas').Entity, radius: number, speed: number, phase: number, height: number }[]} */
    const movers = palette.map((color, i) => {
        const entity = new pc.Entity(`omni ${i}`);
        entity.addComponent('light', {
            type: 'omni',
            color,
            intensity: 2.2,
            range: 9,
            castShadows: true,
            shadowBias: 0.2,
            normalOffsetBias: 0.1,
            shadowResolution: 512
        });
        const bulb = new pc.StandardMaterial();
        bulb.emissive = color;
        bulb.emissiveIntensity = 3;
        bulb.useLighting = false;
        bulb.update();
        entity.addComponent('render', { type: 'sphere', material: bulb, castShadows: false });
        entity.setLocalScale(0.25, 0.25, 0.25);
        app.root.addChild(entity);
        return { entity, radius: 2.5 + i * 1.3, speed: 0.35 + i * 0.08, phase: i * 1.7, height: 1.3 + (i % 3) * 0.6 };
    });

    const spot = new pc.Entity('spot');
    spot.addComponent('light', {
        type: 'spot',
        color: new pc.Color(1, 0.95, 0.85),
        intensity: 3,
        range: 20,
        innerConeAngle: 18,
        outerConeAngle: 26,
        castShadows: true,
        shadowBias: 0.2,
        normalOffsetBias: 0.05,
        shadowResolution: 1024
    });
    spot.setLocalPosition(0, 9, 0);
    app.root.addChild(spot);

    let time = 0;
    let paused = false;
    app.on('update', (dt) => {
        if (app.keyboard.wasPressed(pc.KEY_SPACE)) paused = !paused;
        if (paused) return;
        time += dt;
        for (const mover of movers) {
            const angle = time * mover.speed + mover.phase;
            mover.entity.setLocalPosition(
                Math.cos(angle) * mover.radius,
                mover.height + Math.sin(time * 1.3 + mover.phase) * 0.4,
                Math.sin(angle) * mover.radius
            );
        }
        spot.setLocalEulerAngles(Math.sin(time * 0.6) * 25, 0, Math.cos(time * 0.45) * 25);
    });

    app.start();
    return { app, destroy };
}
