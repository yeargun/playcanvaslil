// A glTF character driven by an anim state graph. Tap, click or press space to make it flip; the
// graph blends back to idle near the end of the jump. Drag to orbit, wheel or pinch to zoom.
import { assetUrl, createApp, loadAssets, orbitCamera } from '../shared/app.js';

/**
 * @param {typeof import('playcanvas')} pc - The engine namespace.
 * @param {HTMLCanvasElement} canvas - The canvas to render into.
 */
export async function start(pc, canvas) {
    const { app, destroy } = createApp(pc, canvas);

    const character = new pc.Asset('character', 'container', { url: assetUrl('bitmoji/bitmoji.glb') });
    const idle = new pc.Asset('idle', 'container', { url: assetUrl('bitmoji/idle.glb') });
    const jump = new pc.Asset('jump', 'container', { url: assetUrl('bitmoji/jump-flip.glb') });
    await loadAssets(pc, app, [character, idle, jump]);

    app.scene.ambientLight = new pc.Color(0.45, 0.47, 0.5);

    const camera = new pc.Entity('camera');
    camera.addComponent('camera', {
        clearColor: new pc.Color(0.06, 0.08, 0.09),
        fov: 40,
        toneMapping: pc.TONEMAP_ACES
    });
    app.root.addChild(camera);

    const sun = new pc.Entity('sun');
    sun.addComponent('light', {
        type: 'directional',
        color: new pc.Color(1, 0.96, 0.9),
        intensity: 1.8,
        castShadows: true,
        shadowDistance: 8,
        shadowResolution: 2048,
        shadowBias: 0.2,
        normalOffsetBias: 0.05,
        shadowType: pc.SHADOW_PCF3_32F
    });
    sun.setEulerAngles(55, 35, 0);
    app.root.addChild(sun);

    const floorMaterial = new pc.StandardMaterial();
    floorMaterial.diffuse = new pc.Color(0.3, 0.34, 0.33);
    floorMaterial.gloss = 0.3;
    floorMaterial.update();
    const floor = new pc.Entity('floor');
    floor.addComponent('render', { type: 'cylinder', material: floorMaterial });
    floor.setLocalScale(4, 0.1, 4);
    floor.setLocalPosition(0, -0.05, 0);
    app.root.addChild(floor);

    const player = new pc.Entity('player');
    player.addChild(character.resource.instantiateRenderEntity({ castShadows: true }));
    player.addComponent('anim', { activate: true });
    app.root.addChild(player);

    player.anim.loadStateGraph({
        layers: [{
            name: 'base',
            states: [
                { name: 'START' },
                { name: 'Idle', speed: 1 },
                { name: 'Jump', speed: 1 },
                { name: 'END' }
            ],
            transitions: [
                { from: 'START', to: 'Idle', time: 0, priority: 0 },
                {
                    from: 'Idle',
                    to: 'Jump',
                    time: 0.15,
                    priority: 0,
                    conditions: [{ parameterName: 'jump', predicate: pc.ANIM_EQUAL_TO, value: true }]
                },
                { from: 'Jump', to: 'Idle', time: 0.25, priority: 0, exitTime: 0.85 }
            ]
        }],
        parameters: {
            jump: { name: 'jump', type: pc.ANIM_PARAMETER_TRIGGER, value: false }
        }
    });
    const layer = player.anim.baseLayer;
    layer.assignAnimation('Idle', idle.resource.animations[0].resource);
    layer.assignAnimation('Jump', jump.resource.animations[0].resource);

    const leap = () => {
        if (layer.activeState === 'Idle') player.anim.setTrigger('jump');
    };
    orbitCamera(pc, app, camera, {
        target: new pc.Vec3(0, 0.9, 0),
        yaw: 20,
        pitch: -12,
        distance: 4.2,
        minDistance: 1.8,
        maxDistance: 10,
        autoSpin: 10,
        tap: leap
    });
    app.on('update', () => {
        if (app.keyboard.wasPressed(pc.KEY_SPACE)) leap();
    });

    app.start();
    return { app, destroy };
}
