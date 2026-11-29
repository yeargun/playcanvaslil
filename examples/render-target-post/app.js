// Render to texture plus a post effect: one camera draws the scene into a render target, a second
// camera draws a full-screen quad whose shader samples it with radial chromatic aberration, a
// lens warp, scanlines and a vignette. Move or drag to aim the lens centre, space to bypass.
import { createApp, seededRandom, watchPointer } from '../shared/app.js';

const POST_VERTEX = /* glsl */ `
attribute vec3 aPosition;
varying vec2 vUv0;
void main(void) {
    // the unit plane lies in XZ; spread it over clip space
    vUv0 = vec2(aPosition.x + 0.5, 0.5 - aPosition.z);
    gl_Position = vec4(aPosition.x * 2.0, -aPosition.z * 2.0, 0.0, 1.0);
}
`;

const POST_FRAGMENT = /* glsl */ `
uniform sampler2D uScene;
uniform vec2 uCenter;
uniform float uStrength;
uniform float uTime;
uniform float uLines;
varying vec2 vUv0;
void main(void) {
    vec2 offset = vUv0 - uCenter;
    float radius = dot(offset, offset);
    vec2 uv = uCenter + offset * (1.0 + radius * 0.18 * uStrength);
    vec2 shift = offset * radius * 0.06 * uStrength;
    vec3 color = vec3(
        texture2D(uScene, uv + shift).r,
        texture2D(uScene, uv).g,
        texture2D(uScene, uv - shift).b
    );
    float scan = 0.94 + 0.06 * sin(vUv0.y * uLines + uTime * 4.0);
    float vignette = smoothstep(1.1, 0.25, length(vUv0 - 0.5) * (1.0 + 0.6 * uStrength));
    gl_FragColor = vec4(color * mix(1.0, scan * vignette, min(uStrength, 1.0)), 1.0);
}
`;

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);
    const device = app.graphicsDevice;
    const random = seededRandom(3);
    app.scene.ambientLight = new pc.Color(0.15, 0.16, 0.18);

    const worldLayer = app.scene.layers.getLayerByName('World');
    const postLayer = new pc.Layer({ name: 'Post' });
    app.scene.layers.push(postLayer);

    // the scene: a slowly tumbling cluster of coloured blocks around a glowing core
    const cluster = new pc.Entity('cluster');
    app.root.addChild(cluster);
    const palette = [
        new pc.Color(0.84, 1, 0.26),
        new pc.Color(1, 0.43, 0.29),
        new pc.Color(0.4, 0.91, 0.85),
        new pc.Color(0.91, 0.92, 0.87)
    ];
    const materials = palette.map((color) => {
        const material = new pc.StandardMaterial();
        material.diffuse = color;
        material.useMetalness = true;
        material.metalness = 0.2;
        material.gloss = 0.65;
        material.update();
        return material;
    });
    for (let i = 0; i < 60; i++) {
        const block = new pc.Entity(`block ${i}`);
        block.addComponent('render', { type: 'box', material: materials[i % materials.length] });
        const direction = new pc.Vec3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1).normalize();
        block.setLocalPosition(direction.mulScalar(2 + random() * 2.5));
        const size = 0.3 + random() * 0.6;
        block.setLocalScale(size, size, size);
        block.setLocalEulerAngles(random() * 360, random() * 360, random() * 360);
        cluster.addChild(block);
    }
    const coreMaterial = new pc.StandardMaterial();
    coreMaterial.emissive = new pc.Color(1, 0.6, 0.35);
    coreMaterial.emissiveIntensity = 2;
    coreMaterial.useLighting = false;
    coreMaterial.update();
    const core = new pc.Entity('core');
    core.addComponent('render', { type: 'sphere', material: coreMaterial });
    core.setLocalScale(1.4, 1.4, 1.4);
    cluster.addChild(core);

    const light = new pc.Entity('light');
    light.addComponent('light', { type: 'directional', intensity: 1.4, color: new pc.Color(1, 0.96, 0.9) });
    light.setEulerAngles(40, 30, 0);
    app.root.addChild(light);
    const glow = new pc.Entity('glow');
    glow.addComponent('light', { type: 'omni', intensity: 2, range: 7, color: new pc.Color(1, 0.6, 0.35) });
    app.root.addChild(glow);

    // camera 1 renders the world into the render target
    const sceneCamera = new pc.Entity('scene camera');
    sceneCamera.addComponent('camera', {
        layers: [worldLayer.id],
        clearColor: new pc.Color(0.05, 0.07, 0.07),
        fov: 45,
        priority: 0,
        toneMapping: pc.TONEMAP_ACES
    });
    sceneCamera.setPosition(0, 0, 12);
    app.root.addChild(sceneCamera);

    // camera 2 draws only the full-screen quad on the post layer, after camera 1
    const postCamera = new pc.Entity('post camera');
    postCamera.addComponent('camera', {
        layers: [postLayer.id],
        clearColorBuffer: false,
        clearDepthBuffer: false,
        frustumCulling: false,
        priority: 1
    });
    app.root.addChild(postCamera);

    const post = new pc.ShaderMaterial({
        uniqueName: 'GalleryPostEffect',
        vertexGLSL: POST_VERTEX,
        fragmentGLSL: POST_FRAGMENT,
        attributes: { aPosition: pc.SEMANTIC_POSITION }
    });
    post.cull = pc.CULLFACE_NONE;
    post.depthTest = false;
    post.depthWrite = false;
    post.update();

    const quad = new pc.Entity('post quad');
    quad.addComponent('render', { type: 'plane', material: post, layers: [postLayer.id], castShadows: false });
    quad.render.meshInstances[0].cull = false;
    app.root.addChild(quad);

    /** @type {import('playcanvas').RenderTarget | null} */
    let target = null;
    const createTarget = () => {
        const width = Math.max(device.width, 1);
        const height = Math.max(device.height, 1);
        if (target && target.width === width && target.height === height) return;
        if (target) {
            target.colorBuffer.destroy();
            target.destroy();
        }
        const color = new pc.Texture(device, {
            name: 'scene color',
            width,
            height,
            format: pc.PIXELFORMAT_RGBA8,
            mipmaps: false,
            minFilter: pc.FILTER_LINEAR,
            magFilter: pc.FILTER_LINEAR,
            addressU: pc.ADDRESS_CLAMP_TO_EDGE,
            addressV: pc.ADDRESS_CLAMP_TO_EDGE
        });
        target = new pc.RenderTarget({ name: 'scene', colorBuffer: color, depth: true, samples: 4 });
        sceneCamera.camera.renderTarget = target;
        post.setParameter('uScene', color);
    };
    createTarget();
    device.on('resizecanvas', createTarget);

    const center = new pc.Vec2(0.5, 0.5);
    const aim = new pc.Vec2(0.5, 0.5);
    const aimAt = (x, y) => {
        const rect = device.clientRect;
        aim.set(pc.math.clamp(x / Math.max(rect.width, 1), 0, 1), pc.math.clamp(1 - y / Math.max(rect.height, 1), 0, 1));
    };
    watchPointer(pc, app, {
        hover: aimAt,
        tap: aimAt,
        drag(dx, dy) {
            const rect = device.clientRect;
            aimAt(aim.x * rect.width + dx, (1 - aim.y) * rect.height + dy);
        }
    });

    let strength = 1;
    let enabled = true;
    let time = 0;
    app.on('update', (dt) => {
        time += dt;
        if (app.keyboard.wasPressed(pc.KEY_SPACE)) enabled = !enabled;
        const ease = 1 - Math.exp(-dt * 6);
        strength += ((enabled ? 1 : 0) - strength) * ease;
        center.lerp(center, aim, ease);
        cluster.rotate(8 * dt, 14 * dt, 0);
        post.setParameter('uCenter', [center.x, center.y]);
        post.setParameter('uStrength', strength * (1.6 + 0.4 * Math.sin(time * 0.7)));
        post.setParameter('uTime', time);
        post.setParameter('uLines', device.height * 0.5);
    });

    app.start();
    return {
        app,
        destroy() {
            device.off('resizecanvas', createTarget);
            if (target) {
                target.colorBuffer.destroy();
                target.destroy();
            }
            destroy();
        }
    };
}
