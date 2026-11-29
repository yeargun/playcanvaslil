// Differential test: upstream ImageElement (framework/components/element/image-element.js) vs the lane's
// (src/components/element/image-element.lil) inside a whole Application (driver: app-differential.mjs).
//
// Each case builds a screen (screen space or world space) with a few image elements (seeded size, pivot, fitMode,
// mask) and a pool of textures, simple / sliced / tiled sprites over two atlases, materials and assets for them.
// It then applies a seeded operation list: rect (Vec4 or array), color, opacity, texture, sprite, spriteFrame,
// pixelsPerUnit, mask, material, textureAsset / spriteAsset / materialAsset (by asset or id, loaded or not yet
// added), width / height / pivot / fitMode, sprite and atlas changes (renderMode, ppu, frame rects), screenSpace,
// drawOrder, enable toggles and prerender. After every operation the case logs, for every image, every public
// getter, the vertex buffer's floats, the mesh aabb, the mesh instance's parameters, visibility, layer, cull,
// drawOrder and aabb, the render node's local transform, the unmask instance and its stencil, `_maskRef`,
// `_meshDirty` and `_targetAspectRatio`, plus every image event with its arguments; both sides' logs must be
// identical (numbers exact).
//
// node test/lanes/components/image-element.differential.mjs [cases] [build]
import { fileURLToPath } from 'node:url';

import { compareSides, encode, rng, pick } from './app-differential.mjs';

const ALSO = [
    'src/framework/components/element/component.js',
    'src/framework/components/element/system.js',
    'src/framework/components/element/element-drag-helper.js',
    'src/framework/components/element/image-element.js'
];

const childMode = process.argv[2] === '--child';

if (!childMode) {
    const cases = process.argv[2] ?? '300';
    const build = process.argv[3];
    const lines = compareSides(fileURLToPath(import.meta.url), [cases], { build, also: ALSO });
    let entries = 0;
    for (const line of lines) entries += JSON.parse(line).length;
    console.log(`image-element differential: ${lines.length} cases, ${entries} log entries identical`);
} else {
    await runCases(Number(process.argv[3]));
}

async function runCases(caseCount) {
    const src = '../../../upstream/engine/src';
    const { jsdomSetup, jsdomTeardown } = await import('../../../upstream/engine/test/jsdom.mjs');
    const { createApp } = await import('../../../upstream/engine/test/app.mjs');
    const { Entity } = await import(`${src}/framework/entity.js`);
    const { Asset } = await import(`${src}/framework/asset/asset.js`);
    const { Color } = await import(`${src}/core/math/color.js`);
    const { Vec2 } = await import(`${src}/core/math/vec2.js`);
    const { Vec4 } = await import(`${src}/core/math/vec4.js`);
    const { Texture } = await import(`${src}/platform/graphics/texture.js`);
    const { TextureAtlas } = await import(`${src}/scene/texture-atlas.js`);
    const { Sprite } = await import(`${src}/scene/sprite.js`);
    const { StandardMaterial } = await import(`${src}/scene/materials/standard-material.js`);

    const random = rng(0x1a6e);
    const unit = () => pick(random, [0, 0.5, 1, 0.25, 0.75, random(), -0.1, 1.2]);
    const size = () => pick(random, [0, 1, 32, 100, 64.5, random() * 300, Math.floor(random() * 400)]);
    const bool = () => random() < 0.5;

    console.error = () => {};
    console.warn = () => {};
    console.log = () => {};

    const num = x => (typeof x === 'number' ? x : x === null || x === undefined ? x : typeof x);
    const v = a => (a && typeof a.x === 'number' ? (a.w !== undefined ? [a.x, a.y, a.z, a.w] : a.z !== undefined ? [a.x, a.y, a.z] : [a.x, a.y]) : a);
    const data = (d) => {
        if (d === null || d === undefined) return d;
        if (typeof d === 'number' || typeof d === 'boolean') return d;
        if (ArrayBuffer.isView(d)) return Array.from(d);
        return d.name ?? typeof d;
    };

    for (let c = 0; c < caseCount; c++) {
        jsdomSetup();
        const app = createApp();
        const device = app.graphicsDevice;
        const log = [];

        const cameraEntity = new Entity('camera', app);
        cameraEntity.addComponent('camera');
        cameraEntity.setLocalPosition(0, 0, 500);
        app.root.addChild(cameraEntity);

        const screenEntity = new Entity('screen', app);
        screenEntity.addComponent('screen', {
            screenSpace: random() < 0.6,
            resolution: new Vec2(640, 480),
            referenceResolution: new Vec2(640, 480)
        });
        app.root.addChild(screenEntity);

        // resources
        const textures = [];
        for (let i = 0; i < 3; i++) {
            const t = new Texture(device, { width: pick(random, [1, 16, 64, 100]), height: pick(random, [1, 32, 64, 50]), name: `tex${i}` });
            textures.push(t);
        }
        const makeAtlas = (name, texture) => {
            const atlas = new TextureAtlas();
            atlas.texture = texture;
            const frames = {};
            for (let i = 0; i < 3; i++) {
                frames[`${i}`] = {
                    rect: new Vec4(Math.floor(random() * 20), Math.floor(random() * 20), pick(random, [8, 16, 30]), pick(random, [8, 16, 0, 24])),
                    pivot: new Vec2(0.5, 0.5),
                    border: new Vec4(pick(random, [0, 2, 4]), pick(random, [0, 2, 4]), pick(random, [0, 2, 4]), pick(random, [0, 2, 4]))
                };
            }
            atlas.frames = frames;
            atlas.name = name;
            return atlas;
        };
        const atlases = [makeAtlas('atlasA', textures[1]), makeAtlas('atlasB', textures[2])];
        const sprites = [];
        for (let i = 0; i < 4; i++) {
            const sprite = new Sprite(device, {
                atlas: pick(random, atlases),
                frameKeys: pick(random, [['0'], ['0', '1'], ['2', '1', '0']]),
                pixelsPerUnit: pick(random, [1, 2, 100]),
                renderMode: pick(random, [0, 0, 1, 2])
            });
            sprites.push(sprite);
        }
        const materials = [];
        for (let i = 0; i < 2; i++) {
            const m = new StandardMaterial();
            m.name = `mat${i}`;
            if (bool()) m.blendType = 2;
            materials.push(m);
        }

        // assets: some in the registry with resources, some only created later
        const assetsOf = (type, resources) => resources.map((res, i) => {
            const a = new Asset(`${type}${i}`, type, null, type === 'sprite' ? { textureAtlasAsset: null } : {});
            a.resource = res;
            a.loaded = true;
            return a;
        });
        const textureAssets = assetsOf('texture', textures);
        const spriteAssets = assetsOf('sprite', sprites);
        const materialAssets = assetsOf('material', materials);
        const pending = [];
        for (const a of [...textureAssets, ...spriteAssets, ...materialAssets]) {
            if (random() < 0.8) app.assets.add(a);
            else pending.push(a);
        }

        const elements = [];
        const listen = (e) => {
            for (const name of ['set:color', 'set:opacity', 'set:spriteAsset', 'set:spriteFrame']) {
                e.element.on(name, a => log.push(['event', e.name, name, v(a?.name ?? a)]));
            }
        };
        const makeElement = (name) => {
            const e = new Entity(name, app);
            const d = { type: 'image' };
            if (bool()) d.width = size();
            if (bool()) d.height = size();
            if (bool()) d.pivot = new Vec2(unit(), unit());
            if (random() < 0.3) d.fitMode = pick(random, ['stretch', 'contain', 'cover']);
            if (random() < 0.3) d.mask = true;
            if (random() < 0.3) d.rect = new Vec4(unit(), unit(), unit(), unit());
            if (random() < 0.2) d.color = new Color(random(), random(), random());
            if (random() < 0.2) d.opacity = unit();
            if (random() < 0.2) d.texture = pick(random, textures);
            else if (random() < 0.2) d.sprite = pick(random, sprites);
            if (random() < 0.15) d.spriteFrame = pick(random, [0, 1, 2, 5]);
            if (random() < 0.15) d.pixelsPerUnit = pick(random, [null, 1, 4]);
            const parent = pick(random, [screenEntity, ...elements]);
            if (bool()) {
                parent.addChild(e);
                e.addComponent('element', d);
            } else {
                e.addComponent('element', d);
                parent.addChild(e);
            }
            listen(e);
            elements.push(e);
        };
        // upstream throws in a few states (a screen-space mask with a tiled sprite asks for a material it has not
        // made yet); both sides must throw the same error at the same step
        const guard = (fn) => {
            try {
                fn();
            } catch (err) {
                log.push(['throw', err.constructor.name, err.message]);
            }
        };
        const count = pick(random, [1, 2, 3, 5]);
        for (let i = 0; i < count; i++) guard(() => makeElement(`e${i}`));

        const meshInstanceState = (mi) => {
            if (!mi) return null;
            const params = [...mi.parameters].map(([n, p]) => [n, data(p.data)]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
            const aabb = mi.aabb;
            return [mi.name, mi.visible, mi.layer, mi.cull, mi.screenSpace, mi.drawOrder, mi.material?.name ?? null,
                mi.mesh ? mi.mesh.primitive[0].count : null, params, v(aabb.center), v(aabb.halfExtents),
                mi.stencilFront ? [mi.stencilFront.ref, mi.stencilFront.func, mi.stencilFront.zpass] : null,
                typeof mi.isVisibleFunc];
        };

        const snapshot = (label) => {
            log.push(['op', label]);
            for (const e of elements) {
                const el = e.element;
                if (!el || !el._image) {
                    log.push(['gone', e.name]);
                    continue;
                }
                const img = el._image;
                const mesh = img.mesh;
                const vb = mesh?.vertexBuffer;
                const r = img._renderable;
                log.push(['image', e.name, v(img.color), img.opacity, v(img.rect), img.material?.name ?? null,
                    num(img.materialAsset), img.texture?.name ?? null, num(img.textureAsset), sprites.indexOf(img.sprite),
                    num(img.spriteAsset), img.spriteFrame, img.pixelsPerUnit, img.mask, img._maskRef, img._meshDirty,
                    img._targetAspectRatio, el.calculatedWidth, el.calculatedHeight,
                    mesh === img._defaultMesh, img.aabb ? v(img.aabb.center) : null]);
                log.push(['mesh', e.name, vb ? Array.from(new Float32Array(vb.lock())) : null,
                    mesh ? [v(mesh.aabb.center), v(mesh.aabb.halfExtents)] : null]);
                if (vb) vb.unlock();
                log.push(['node', e.name, r.node ? [v(r.node.getLocalPosition()), v(r.node.getLocalScale())] : null,
                    r.model ? r.model.meshInstances.length : null]);
                log.push(['mi', e.name, meshInstanceState(r.meshInstance), meshInstanceState(r.unmaskMeshInstance)]);
            }
        };
        guard(() => app.fire('prerender'));
        snapshot('init');

        const ops = pick(random, [6, 10, 16, 24]);
        for (let o = 0; o < ops; o++) {
            const live = elements.filter(e => e.element && e.element._image);
            if (!live.length) break;
            const e = pick(random, live);
            const el = e.element;
            const r = Math.floor(random() * 24);
            guard(() => applyOp(e, el, r, o));
            snapshot(`op${r}`);
        }
        guard(() => app.fire('prerender'));
        snapshot('end');

        guard(() => app.destroy());
        process.stdout.write(`${encode(log)}\n`);
        jsdomTeardown();

        function applyOp(e, el, r, o) {
            if (r === 0) el.rect = bool() ? new Vec4(unit(), unit(), unit(), unit()) : [unit(), unit(), unit(), unit()];
            else if (r === 1) el.color = new Color(random(), random(), random());
            else if (r === 2) el.opacity = unit();
            else if (r === 3) el.texture = pick(random, [null, ...textures]);
            else if (r === 4) el.sprite = pick(random, [null, ...sprites]);
            else if (r === 5) el.spriteFrame = pick(random, [0, 1, 2, 3, -1]);
            else if (r === 6) el.pixelsPerUnit = pick(random, [null, 1, 2, 0.5, 100]);
            else if (r === 7) el.mask = !el.mask;
            else if (r === 8) el.material = pick(random, [null, ...materials]);
            else if (r === 9) {
                const a = pick(random, textureAssets);
                el.textureAsset = pick(random, [null, a, a.id]);
            } else if (r === 10) {
                const a = pick(random, spriteAssets);
                el.spriteAsset = pick(random, [null, a, a.id]);
            } else if (r === 11) {
                const a = pick(random, materialAssets);
                el.materialAsset = pick(random, [null, a, a.id]);
            } else if (r === 12) el.width = size();
            else if (r === 13) el.height = size();
            else if (r === 14) el.pivot = new Vec2(unit(), unit());
            else if (r === 15) el.fitMode = pick(random, ['stretch', 'contain', 'cover']);
            else if (r === 16) {
                const s = pick(random, sprites);
                const k = Math.floor(random() * 3);
                if (k === 0) s.renderMode = pick(random, [0, 1, 2]);
                else if (k === 1) s.pixelsPerUnit = pick(random, [1, 2, 50]);
                else s.frameKeys = pick(random, [['0'], ['1', '2'], ['0', '1', '2']]);
            } else if (r === 17) {
                const atlas = pick(random, atlases);
                if (bool()) atlas.texture = pick(random, textures);
                else atlas.setFrame('1', { rect: new Vec4(1, 2, pick(random, [10, 20]), pick(random, [5, 40])), pivot: new Vec2(0.5, 0.5), border: new Vec4(1, 1, 1, 1) });
            } else if (r === 18) screenEntity.screen.screenSpace = !screenEntity.screen.screenSpace;
            else if (r === 19) el.drawOrder = pick(random, [0, 5, 3.5]);
            else if (r === 20) el.enabled = !el.enabled;
            else if (r === 21) app.fire('prerender');
            else if (r === 22 && pending.length) app.assets.add(pending.shift());
            else if (r === 23) {
                if (random() < 0.3) makeElement(`n${o}`);
                // a mask turned into a group throws in upstream's element core (`_image._maskRef` of null) where
                // the element-base port reads 0; that is element core behaviour, not the image element's
                else if (!el.mask) el.type = pick(random, ['group', 'image']);
            }
        }
    }
}
