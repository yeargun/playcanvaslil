// A screen-space UI over a 3D scene: buttons with hover and press tints recolour and spin a torus,
// and a counter text tracks the clicks. Click or tap the buttons, or press 1, 2, 3 and space.
import { assetUrl, createApp, loadAssets } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas, { elementInput: true });
    const device = app.graphicsDevice;
    const font = new pc.Asset('roboto', 'font', { url: assetUrl('fonts/roboto-extralight.json') });
    await loadAssets(pc, app, [font]);

    app.scene.ambientLight = new pc.Color(0.2, 0.22, 0.25);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.05, 0.07, 0.07),
        fov: 40,
        toneMapping: pc.TONEMAP_ACES
    });
    camera.setPosition(0, 0, 7);
    app.root.addChild(camera);

    const light = new pc.Entity('light');
    light.addComponent('light', { type: 'directional', intensity: 1.6, color: new pc.Color(1, 0.97, 0.92) });
    light.setEulerAngles(35, 30, 0);
    app.root.addChild(light);

    const material = new pc.StandardMaterial();
    material.useMetalness = true;
    material.metalness = 0.2;
    material.gloss = 0.75;
    const torus = new pc.Entity('torus');
    torus.addComponent('render', { type: 'torus', material });
    torus.setLocalScale(1.7, 1.7, 1.7);
    app.root.addChild(torus);

    const colors = [
        { label: 'Acid', color: new pc.Color(0.84, 1, 0.26) },
        { label: 'Coral', color: new pc.Color(1, 0.43, 0.29) },
        { label: 'Cyan', color: new pc.Color(0.4, 0.91, 0.85) }
    ];
    const INK = new pc.Color(0.03, 0.06, 0.06);
    const PAPER = new pc.Color(0.91, 0.92, 0.87);
    const PANEL = new pc.Color(0.06, 0.11, 0.1);

    const screen = new pc.Entity('screen');
    screen.addComponent('screen', {
        screenSpace: true,
        referenceResolution: new pc.Vec2(1280, 720),
        scaleMode: pc.SCALEMODE_BLEND,
        scaleBlend: 0.5
    });
    app.root.addChild(screen);

    // portrait canvases get a portrait reference, scaled to the tighter axis so all of it fits
    const layout = () => {
        const portrait = device.height > device.width;
        const reference = portrait ? new pc.Vec2(540, 960) : new pc.Vec2(1280, 720);
        screen.screen.referenceResolution = reference;
        screen.screen.scaleBlend = device.width / reference.x > device.height / reference.y ? 1 : 0;
    };
    device.on('resizecanvas', layout);
    layout();

    const text = (parent, value, fontSize, color, y = 0) => {
        const entity = new pc.Entity(`text ${value}`);
        entity.addComponent('element', {
            type: pc.ELEMENTTYPE_TEXT,
            fontAsset: font.id,
            text: value,
            fontSize,
            color,
            anchor: new pc.Vec4(0.5, 0.5, 0.5, 0.5),
            pivot: new pc.Vec2(0.5, 0.5)
        });
        entity.setLocalPosition(0, y, 0);
        parent.addChild(entity);
        return entity;
    };

    const panel = new pc.Entity('panel');
    panel.addComponent('element', {
        type: pc.ELEMENTTYPE_IMAGE,
        anchor: new pc.Vec4(0.5, 0, 0.5, 0),
        pivot: new pc.Vec2(0.5, 0),
        width: 500,
        height: 250,
        color: PANEL,
        opacity: 0.88
    });
    panel.setLocalPosition(0, 24, 0);
    screen.addChild(panel);

    text(panel, 'Pick a finish', 34, PAPER, 82);
    const counter = text(panel, 'clicks 0', 22, new pc.Color(0.6, 0.67, 0.65), 46);

    let clicks = 0;
    let spinning = true;
    const paint = (index) => {
        material.diffuse = colors[index].color;
        material.update();
    };
    const choose = (index) => {
        paint(index);
        clicks++;
        counter.element.text = `clicks ${clicks}`;
    };

    // the resting colour is the hover colour dimmed, so hovering visibly lights a button up
    const button = (label, x, y, width, color, onClick) => {
        const entity = new pc.Entity(`button ${label}`);
        entity.addComponent('element', {
            type: pc.ELEMENTTYPE_IMAGE,
            anchor: new pc.Vec4(0.5, 0.5, 0.5, 0.5),
            pivot: new pc.Vec2(0.5, 0.5),
            width,
            height: 56,
            color: new pc.Color(color.r * 0.82, color.g * 0.82, color.b * 0.82),
            useInput: true
        });
        entity.addComponent('button', {
            imageEntity: entity,
            hoverTint: color,
            pressedTint: new pc.Color(color.r * 0.6, color.g * 0.6, color.b * 0.6),
            fadeDuration: 90
        });
        entity.setLocalPosition(x, y, 0);
        panel.addChild(entity);
        entity.button.on('click', onClick);
        return { entity, label: text(entity, label, 26, INK) };
    };

    colors.forEach(({ label, color }, i) => button(label, (i - 1) * 150, -10, 136, color, () => choose(i)));
    const spin = button('Pause spin', 0, -82, 436, PAPER, () => {
        spinning = !spinning;
        spin.label.element.text = spinning ? 'Pause spin' : 'Resume spin';
    });
    paint(0);

    app.on('update', (dt) => {
        const keyboard = app.keyboard;
        if (keyboard.wasPressed(pc.KEY_1)) choose(0);
        if (keyboard.wasPressed(pc.KEY_2)) choose(1);
        if (keyboard.wasPressed(pc.KEY_3)) choose(2);
        if (keyboard.wasPressed(pc.KEY_SPACE)) spin.entity.button.fire('click');
        if (spinning) torus.rotate(30 * dt, 45 * dt, 0);
    });
    torus.setLocalEulerAngles(70, 0, 0);
    torus.setLocalPosition(0, 0.9, 0);

    app.start();
    return { app, destroy };
}
