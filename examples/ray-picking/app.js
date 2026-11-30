// Ray picking with an orbit camera: a ray from the camera through the pointer is tested against
// each shape's world bounds. Hover to highlight, click or tap to select (it hops), drag to orbit,
// wheel or pinch to zoom, arrow keys to orbit, Escape to clear the selection.
import { createApp, orbitCamera, seededRandom } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    const random = seededRandom(42);
    app.scene.ambientLight = new pc.Color(0.2, 0.22, 0.24);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.05, 0.07, 0.07),
        fov: 45,
        toneMapping: pc.TONEMAP_ACES
    });
    app.root.addChild(camera);

    const sun = new pc.Entity('sun');
    sun.addComponent('light', {
        type: 'directional',
        intensity: 1.5,
        castShadows: true,
        shadowDistance: 30,
        shadowResolution: 2048,
        shadowBias: 0.2,
        normalOffsetBias: 0.05
    });
    sun.setEulerAngles(50, 30, 0);
    app.root.addChild(sun);

    const floorMaterial = new pc.StandardMaterial();
    floorMaterial.diffuse = new pc.Color(0.22, 0.25, 0.25);
    floorMaterial.update();
    const floor = new pc.Entity('floor');
    floor.addComponent('render', { type: 'plane', material: floorMaterial });
    floor.setLocalScale(16, 1, 16);
    app.root.addChild(floor);

    const types = ['box', 'sphere', 'cone', 'cylinder', 'capsule', 'torus'];
    const base = new pc.Color(0.6, 0.66, 0.64);
    const HOVER = new pc.Color(0.4, 0.91, 0.85);
    const PICKED = new pc.Color(0.84, 1, 0.26);

    /** @type {{ entity: import('playcanvas').Entity, material: import('playcanvas').StandardMaterial, rest: number, hop: number }[]} */
    const shapes = [];
    for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
            const type = types[(row * 4 + column) % types.length];
            const material = new pc.StandardMaterial();
            material.diffuse = base;
            material.useMetalness = true;
            material.metalness = 0.15;
            material.gloss = 0.6;
            material.update();
            const entity = new pc.Entity(type);
            entity.addComponent('render', { type, material });
            const size = 0.8 + random() * 0.5;
            entity.setLocalScale(size, size, size);
            const rest = type === 'torus' ? size * 0.12 : size * 0.5;
            entity.setLocalPosition((column - 1.5) * 2.6 + (random() - 0.5), rest, (row - 1.5) * 2.6 + (random() - 0.5));
            entity.setLocalEulerAngles(0, random() * 360, 0);
            app.root.addChild(entity);
            shapes.push({ entity, material, rest, hop: 0 });
        }
    }

    const origin = new pc.Vec3();
    const end = new pc.Vec3();
    const ray = new pc.Ray();
    const hit = new pc.Vec3();
    /** finds the nearest shape whose world bounds the screen point's ray enters */
    const pick = (x, y) => {
        camera.camera.screenToWorld(x, y, camera.camera.nearClip, origin);
        camera.camera.screenToWorld(x, y, camera.camera.farClip, end);
        ray.set(origin, end.sub(origin).normalize());
        let best = null;
        let bestDistance = Infinity;
        for (const shape of shapes) {
            const bounds = shape.entity.render.meshInstances[0].aabb;
            if (bounds.intersectsRay(ray, hit)) {
                const distance = hit.distance(origin);
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = shape;
                }
            }
        }
        return best;
    };

    let hovered = null;
    let selected = null;
    const paint = () => {
        for (const shape of shapes) {
            const color = shape === selected ? PICKED : shape === hovered ? HOVER : null;
            shape.material.emissive = color ?? pc.Color.BLACK;
            shape.material.emissiveIntensity = color ? 0.35 : 1;
            shape.material.diffuse = color ?? base;
            shape.material.update();
        }
    };

    orbitCamera(pc, app, camera, {
        yaw: 35,
        pitch: -40,
        distance: 15,
        minDistance: 5,
        maxDistance: 30,
        tap(x, y) {
            selected = pick(x, y);
            if (selected) selected.hop = 0.5;
            paint();
        },
        hover(x, y) {
            const next = pick(x, y);
            if (next === hovered) return;
            hovered = next;
            paint();
        }
    });

    app.on('update', (dt) => {
        if (app.keyboard.wasPressed(pc.KEY_ESCAPE)) {
            selected = null;
            paint();
        }
        for (const shape of shapes) {
            if (shape.hop <= 0) continue;
            shape.hop = Math.max(0, shape.hop - dt);
            const phase = 1 - shape.hop / 0.5;
            const position = shape.entity.getLocalPosition();
            shape.entity.setLocalPosition(position.x, shape.rest + Math.sin(phase * Math.PI) * 0.8, position.z);
        }
        if (selected) selected.entity.rotate(0, 60 * dt, 0);
    });

    app.start();
    return { app, destroy };
}
