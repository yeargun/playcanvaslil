// Shared setup for the gallery examples. Everything here uses the public PlayCanvas API only, so
// the same code runs on the upstream engine and on playcanvaslil: the engine namespace is passed in.

/**
 * Creates an application on `canvas` with mouse, touch and keyboard input, sized to the canvas's
 * parent element and kept in sync with it.
 *
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 * @param {{ elementInput?: boolean }} [options] - Pass `elementInput` for UI examples.
 * @returns {{ app: import('playcanvas').Application, destroy: () => void }} The app and its teardown.
 */
export function createApp(pc, canvas, { elementInput = false } = {}) {
    const app = new pc.Application(canvas, {
        mouse: new pc.Mouse(canvas),
        touch: new pc.TouchDevice(canvas),
        keyboard: new pc.Keyboard(window),
        elementInput: elementInput ? new pc.ElementInput(canvas) : undefined,
        graphicsDeviceOptions: { antialias: true, alpha: false }
    });
    app.graphicsDevice.maxPixelRatio = Math.min(window.devicePixelRatio, 2);
    app.setCanvasFillMode(pc.FILLMODE_NONE);
    app.setCanvasResolution(pc.RESOLUTION_AUTO);

    const host = canvas.parentElement;
    const fit = () => app.resizeCanvas(host.clientWidth, host.clientHeight);
    const observer = new ResizeObserver(fit);
    observer.observe(host);
    fit();

    return {
        app,
        destroy() {
            observer.disconnect();
            app.destroy();
        }
    };
}

/**
 * Loads assets into the app's registry and resolves once all of them are ready.
 *
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {import('playcanvas').AppBase} app - The application.
 * @param {import('playcanvas').Asset[]} assets - The assets to load.
 * @returns {Promise<void>} Resolves when loaded, rejects on the first failure.
 */
export function loadAssets(pc, app, assets) {
    return new Promise((resolve, reject) => {
        new pc.AssetListLoader(assets, app.assets).load((err, failed) => {
            if (err) reject(new Error(`Failed to load ${failed.map(asset => asset.name).join(', ')}: ${err}`));
            else resolve();
        });
    });
}

/**
 * The URL of a file in the site's shared example assets folder.
 *
 * @param {string} path - Path below `examples-assets/`.
 * @returns {string} The absolute URL.
 */
export function assetUrl(path) {
    return new URL(`../../examples-assets/${path}`, import.meta.url).href;
}

/**
 * Unifies mouse and touch into drag, zoom and tap callbacks, in canvas CSS pixels. Mouse drags
 * use the left button; touch drags use one finger and pinch zooms with two. A press that moves
 * less than a few pixels is a tap.
 *
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {import('playcanvas').AppBase} app - The application with mouse and touch devices.
 * @param {{
 *   drag?: (dx: number, dy: number) => void,
 *   zoom?: (amount: number) => void,
 *   tap?: (x: number, y: number) => void,
 *   hover?: (x: number, y: number) => void
 * }} handlers - Callbacks; zoom receives a positive amount to zoom out.
 */
export function watchPointer(pc, app, { drag, zoom, tap, hover }) {
    const TAP_SLOP = 6;
    let mouseDown = false;
    let travel = 0;

    const mouse = app.mouse;
    mouse.on(pc.EVENT_MOUSEDOWN, (event) => {
        if (event.button !== pc.MOUSEBUTTON_LEFT) return;
        mouseDown = true;
        travel = 0;
    });
    mouse.on(pc.EVENT_MOUSEUP, (event) => {
        if (mouseDown && travel < TAP_SLOP) tap?.(event.x, event.y);
        mouseDown = false;
    });
    mouse.on(pc.EVENT_MOUSEMOVE, (event) => {
        // a release outside the canvas is not reported, so check the button state too
        if (mouseDown && !mouse.isPressed(pc.MOUSEBUTTON_LEFT)) mouseDown = false;
        if (mouseDown) {
            travel += Math.abs(event.dx) + Math.abs(event.dy);
            drag?.(event.dx, event.dy);
        } else {
            hover?.(event.x, event.y);
        }
    });
    if (zoom) {
        mouse.on(pc.EVENT_MOUSEWHEEL, (event) => {
            zoom(event.wheelDelta);
            event.event.preventDefault();
        });
    }

    const touch = app.touch;
    if (!touch) return;
    let lastX = 0;
    let lastY = 0;
    let pinch = 0;
    const spread = touches => Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y);
    const track = (touches) => {
        lastX = touches[0].x;
        lastY = touches[0].y;
        pinch = touches.length > 1 ? spread(touches) : 0;
    };
    touch.on(pc.EVENT_TOUCHSTART, (event) => {
        if (event.touches.length === 1) travel = 0;
        else travel = TAP_SLOP;
        track(event.touches);
        event.event.preventDefault();
    });
    touch.on(pc.EVENT_TOUCHMOVE, (event) => {
        const touches = event.touches;
        if (touches.length > 1) {
            const distance = spread(touches);
            if (pinch > 0) zoom?.((pinch - distance) * 0.02);
        } else {
            const dx = touches[0].x - lastX;
            const dy = touches[0].y - lastY;
            travel += Math.abs(dx) + Math.abs(dy);
            drag?.(dx, dy);
        }
        track(touches);
        event.event.preventDefault();
    });
    touch.on(pc.EVENT_TOUCHEND, (event) => {
        if (event.touches.length === 0 && travel < TAP_SLOP) {
            const ended = event.changedTouches[0];
            tap?.(ended.x, ended.y);
        }
        if (event.touches.length > 0) track(event.touches);
        travel = TAP_SLOP;
    });
}

/**
 * A small seeded random generator (mulberry32), so scenes are laid out the same way on both
 * engines and on every run.
 *
 * @param {number} seed - The seed.
 * @returns {() => number} A function returning numbers in [0, 1).
 */
export function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * An orbit camera: yaw/pitch/distance around a target, eased toward the requested values. Drag to
 * orbit, wheel or pinch to zoom, arrow keys to orbit with the keyboard.
 *
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {import('playcanvas').AppBase} app - The application.
 * @param {import('playcanvas').Entity} camera - The camera entity it moves.
 * @param {{ target?: import('playcanvas').Vec3, yaw?: number, pitch?: number, distance?: number,
 *   minDistance?: number, maxDistance?: number, autoSpin?: number, tap?: (x: number, y: number) => void,
 *   hover?: (x: number, y: number) => void }} [options] - Initial pose and limits.
 */
export function orbitCamera(pc, app, camera, options = {}) {
    const target = options.target ?? new pc.Vec3();
    const minDistance = options.minDistance ?? 2;
    const maxDistance = options.maxDistance ?? 40;
    const autoSpin = options.autoSpin ?? 0;
    const goal = { yaw: options.yaw ?? 30, pitch: options.pitch ?? -25, distance: options.distance ?? 10 };
    const pose = { ...goal };
    let idle = 0;

    watchPointer(pc, app, {
        drag(dx, dy) {
            goal.yaw -= dx * 0.3;
            goal.pitch = pc.math.clamp(goal.pitch - dy * 0.3, -85, 5);
            idle = 0;
        },
        zoom(amount) {
            goal.distance = pc.math.clamp(goal.distance * (1 + amount * 0.1), minDistance, maxDistance);
        },
        tap: options.tap,
        hover: options.hover
    });

    const place = () => {
        camera.setLocalEulerAngles(pose.pitch, pose.yaw, 0);
        camera.setPosition(target);
        camera.translateLocal(0, 0, pose.distance);
    };

    app.on('update', (dt) => {
        const keyboard = app.keyboard;
        if (keyboard) {
            const turn = 90 * dt;
            if (keyboard.isPressed(pc.KEY_LEFT)) goal.yaw += turn;
            if (keyboard.isPressed(pc.KEY_RIGHT)) goal.yaw -= turn;
            if (keyboard.isPressed(pc.KEY_UP)) goal.pitch = Math.max(goal.pitch - turn, -85);
            if (keyboard.isPressed(pc.KEY_DOWN)) goal.pitch = Math.min(goal.pitch + turn, 5);
        }
        idle += dt;
        if (autoSpin && idle > 2) goal.yaw += autoSpin * dt;
        const ease = 1 - Math.exp(-dt * 10);
        pose.yaw += (goal.yaw - pose.yaw) * ease;
        pose.pitch += (goal.pitch - pose.pitch) * ease;
        pose.distance += (goal.distance - pose.distance) * ease;
        place();
    });
    place();
}
