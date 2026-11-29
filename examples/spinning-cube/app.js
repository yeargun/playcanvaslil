// A lit cube. Drag (or swipe) to fling it, arrow keys to spin it, space to reset.
import { createApp, watchPointer } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    app.scene.ambientLight = new pc.Color(0.16, 0.18, 0.2);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.05, 0.07, 0.07),
        fov: 40,
        toneMapping: pc.TONEMAP_ACES
    });
    camera.setPosition(0, 0.4, 4.6);
    camera.lookAt(pc.Vec3.ZERO);
    app.root.addChild(camera);

    const key = new pc.Entity('key light');
    key.addComponent('light', { type: 'directional', color: new pc.Color(1, 0.96, 0.88), intensity: 1.6 });
    key.setEulerAngles(40, 30, 0);
    app.root.addChild(key);

    const rim = new pc.Entity('rim light');
    rim.addComponent('light', { type: 'directional', color: new pc.Color(0.4, 0.9, 0.85), intensity: 0.8 });
    rim.setEulerAngles(-150, -40, 0);
    app.root.addChild(rim);

    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color(0.84, 1, 0.26);
    material.useMetalness = true;
    material.metalness = 0.1;
    material.gloss = 0.7;
    material.update();

    const cube = new pc.Entity('cube');
    cube.addComponent('render', { type: 'box', material });
    cube.setLocalScale(1.4, 1.4, 1.4);
    app.root.addChild(cube);

    // angular velocity in degrees per second; drags add to it, friction pulls it back to a slow spin
    const REST_SPIN = 24;
    const spin = new pc.Vec2(REST_SPIN * 0.5, REST_SPIN);
    const step = new pc.Quat();

    watchPointer(pc, app, {
        drag(dx, dy) {
            spin.x += dy * 6;
            spin.y += dx * 6;
        }
    });

    app.on('update', (dt) => {
        const keyboard = app.keyboard;
        const push = 360 * dt;
        if (keyboard.isPressed(pc.KEY_LEFT)) spin.y -= push;
        if (keyboard.isPressed(pc.KEY_RIGHT)) spin.y += push;
        if (keyboard.isPressed(pc.KEY_UP)) spin.x -= push;
        if (keyboard.isPressed(pc.KEY_DOWN)) spin.x += push;
        if (keyboard.wasPressed(pc.KEY_SPACE)) {
            spin.set(REST_SPIN * 0.5, REST_SPIN);
            cube.setLocalRotation(pc.Quat.IDENTITY);
        }

        const friction = 1 - Math.exp(-dt * 1.5);
        spin.x += (REST_SPIN * 0.5 - spin.x) * friction;
        spin.y += (REST_SPIN - spin.y) * friction;

        // rotate in world space so the drag direction matches the screen
        step.setFromEulerAngles(spin.x * dt, spin.y * dt, 0);
        cube.setRotation(step.mul(cube.getRotation()));
    });

    app.start();
    return { app, destroy };
}
