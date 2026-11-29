// Hardware instancing: 5,184 columns drawn in one call, their matrices rewritten every frame into a
// dynamic vertex buffer. Tap or click the field to drop a ripple, drag to orbit, wheel or pinch to
// zoom, space to calm the water.
import { createApp, orbitCamera } from '../shared/app.js';

const GRID = 72;
const SPACING = 0.3;
const MAX_RIPPLES = 6;

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    const device = app.graphicsDevice;
    app.scene.ambientLight = new pc.Color(0.12, 0.14, 0.16);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.03, 0.05, 0.06),
        fov: 45,
        farClip: 120,
        toneMapping: pc.TONEMAP_ACES
    });
    app.root.addChild(camera);

    const sun = new pc.Entity('sun');
    sun.addComponent('light', { type: 'directional', color: new pc.Color(1, 0.95, 0.85), intensity: 1.4 });
    sun.setEulerAngles(50, 40, 0);
    app.root.addChild(sun);
    const sky = new pc.Entity('sky');
    sky.addComponent('light', { type: 'directional', color: new pc.Color(0.35, 0.8, 0.9), intensity: 0.5 });
    sky.setEulerAngles(-120, -60, 0);
    app.root.addChild(sky);

    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color(0.4, 0.91, 0.85);
    material.useMetalness = true;
    material.metalness = 0.6;
    material.gloss = 0.6;
    material.update();

    const field = new pc.Entity('field');
    field.addComponent('render', { type: 'box', material });
    app.root.addChild(field);

    const count = GRID * GRID;
    const matrices = new Float32Array(count * 16);
    const format = pc.VertexFormat.getDefaultInstancingFormat(device);
    const instances = new pc.VertexBuffer(device, format, count, { usage: pc.BUFFER_DYNAMIC, data: matrices });
    const meshInstance = field.render.meshInstances[0];
    meshInstance.setInstancing(instances);
    // the box's own bounds do not cover the instances
    meshInstance.cull = false;

    const half = (GRID - 1) * SPACING * 0.5;
    const columnWidth = SPACING * 0.7;
    const ripples = new Float32Array(MAX_RIPPLES * 3); // x, z, age per ripple
    ripples.fill(1e3);
    let nextRipple = 0;
    let calm = 0;

    const addRipple = (x, z) => {
        ripples[nextRipple * 3] = x;
        ripples[nextRipple * 3 + 1] = z;
        ripples[nextRipple * 3 + 2] = 0;
        nextRipple = (nextRipple + 1) % MAX_RIPPLES;
    };

    // where a screen point's ray meets the ground plane
    const near = new pc.Vec3();
    const far = new pc.Vec3();
    const tap = (x, y) => {
        camera.camera.screenToWorld(x, y, camera.camera.nearClip, near);
        camera.camera.screenToWorld(x, y, camera.camera.farClip, far);
        const dy = far.y - near.y;
        if (Math.abs(dy) < 1e-6) return;
        const t = -near.y / dy;
        if (t < 0 || t > 1) return;
        addRipple(near.x + (far.x - near.x) * t, near.z + (far.z - near.z) * t);
    };

    orbitCamera(pc, app, camera, { yaw: 30, pitch: -28, distance: 30, minDistance: 8, maxDistance: 60, autoSpin: 5, tap });

    let time = 0;
    const writeMatrices = () => {
        const swell = 1 - calm;
        let o = 0;
        for (let iz = 0; iz < GRID; iz++) {
            const z = iz * SPACING - half;
            for (let ix = 0; ix < GRID; ix++) {
                const x = ix * SPACING - half;
                let h = (Math.sin(x * 0.55 + time * 1.4) + Math.cos(z * 0.45 - time * 1.1)) * 0.35 * swell;
                for (let r = 0; r < MAX_RIPPLES; r++) {
                    const age = ripples[r * 3 + 2];
                    if (age > 6) continue;
                    const dx = x - ripples[r * 3];
                    const dz = z - ripples[r * 3 + 1];
                    const d = Math.sqrt(dx * dx + dz * dz);
                    const front = d - age * 6;
                    h += Math.cos(front * 2.2) * Math.exp(-front * front * 0.4) * (1 - age / 6) * 1.3;
                }
                const height = Math.max(0.1, 1.4 + h);
                // column-major scale and translation only: no rotation needed
                matrices[o] = columnWidth;
                matrices[o + 5] = height;
                matrices[o + 10] = columnWidth;
                matrices[o + 12] = x;
                matrices[o + 13] = height * 0.5;
                matrices[o + 14] = z;
                matrices[o + 15] = 1;
                o += 16;
            }
        }
        instances.setData(matrices);
    };

    app.on('update', (dt) => {
        time += dt;
        if (app.keyboard.wasPressed(pc.KEY_SPACE)) calm = calm > 0.5 ? 0 : 1;
        for (let r = 0; r < MAX_RIPPLES; r++) ripples[r * 3 + 2] += dt;
        writeMatrices();
    });
    writeMatrices();
    addRipple(0, 0);

    app.start();
    return {
        app,
        destroy() {
            instances.destroy();
            destroy();
        }
    };
}
