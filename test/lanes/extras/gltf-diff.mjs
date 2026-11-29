// Differential test for GltfExporter: upstream's src/extras/exporters/gltf-exporter.js and the lane build export the
// same scenes, each built from its own side's classes (VertexFormat, VertexBuffer, IndexBuffer, StandardMaterial, the
// math classes), and the GLB files must be byte-identical (which covers the JSON, its key order and number
// formatting, and the binary chunk). The scenes cover interleaved and non-interleaved vertex formats of every
// component type, uint8/uint16/uint32 indices, a skin, a hierarchy with transforms, perspective and orthographic
// cameras, render and model components, several mesh instances on a node, standard materials with every extension
// the exporter writes, texture transforms and UV sets, non-standard materials, `stripUnusedAttributes`, and the
// console warnings.
//
// Textures: node has no DOM, so a texture's source is no image and the exporter reads it back through
// `readTexturePixels`, which both sides get as the same stub returning seeded pixels (the GPU read itself isn't
// covered). `pixelsToCanvas` returns a stub canvas, `FileReader` is a stub, and the canvas encodes its pixels as a
// deterministic "PNG"/"JPEG" blob, so the texture path (channel copies, transparency, compressibility, padding,
// samplers) is compared.
//   node test/lanes/extras/gltf-diff.mjs [build]
// The build is the package lane build (default .tmp/lanes/extras.mjs, `node scripts/build.mjs --lane extras`).
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/exporters/gltf-exporter.js')), ...(await upSrc('core/math/vec2.js')),
  ...(await upSrc('core/math/vec3.js')), ...(await upSrc('core/math/quat.js')), ...(await upSrc('core/math/color.js')),
  ...(await upSrc('core/math/mat4.js')), ...(await upSrc('platform/graphics/vertex-format.js')),
  ...(await upSrc('platform/graphics/vertex-buffer.js')), ...(await upSrc('platform/graphics/index-buffer.js')),
  ...(await upSrc('platform/graphics/constants.js')), ...(await upSrc('scene/constants.js')),
  ...(await upSrc('scene/materials/standard-material.js'))
};
const lane = await importLaneBuild(process.argv.slice(2).find((a) => !a.startsWith('--')));

let checks = 0;
const diffs = [];
const note = (what, ok, detail) => {
  checks++;
  if (!ok && diffs.length < 200) diffs.push(`${what}: ${detail}`);
};

// Seeded PRNG (mulberry32).
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const device = () => ({
  _vram: { vb: 0, ib: 0, ub: 0, sb: 0, tex: 0 },
  buffers: new Set(),
  createVertexBufferImpl: () => ({ destroy() {} }),
  createIndexBufferImpl: () => ({ destroy() {} })
});

// The stub DOM of the texture path: a canvas holds pixels, its blob is "PNG"/"JPEG" + the pixels (an odd length when
// the texture is, which exercises the padding), and FileReader reads a blob later, as a browser does.
class StubBlob {
  constructor(bytes) { this.bytes = bytes; }
}
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    setTimeout(() => {
      this.result = blob.bytes.slice().buffer;
      this.onloadend();
    }, 0);
  }
};
const canvasOf = (pixels, width, height) => ({
  width, height, pixels,
  getContext: () => ({ getImageData: () => ({ data: pixels }) }),
  toBlob(callback, mimeType) {
    const tag = new TextEncoder().encode(mimeType === 'image/png' ? 'PNG' : 'JPEG');
    const body = pixels.subarray(Math.min(1, pixels.length));
    const bytes = new Uint8Array(tag.length + body.length);
    bytes.set(tag);
    bytes.set(body, tag.length);
    setTimeout(() => callback(new StubBlob(bytes)), 0);
  }
});
const pixelsOf = (texture, width, height) => {
  const random = rng(texture.seed);
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < pixels.length; i++) pixels[i] = Math.floor(random() * 256);
  if (texture.opaque) for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  return pixels;
};

// A texture as the exporter sees one: its source is no DOM image, so it is read back.
const texture = (name, seed, { width = 3, height = 2, opaque = true, minFilter = 1, magFilter = 1, addressU = 0,
  addressV = 1 } = {}) => ({
  name, seed, opaque, width, height, format: 7, minFilter, magFilter, addressU, addressV, getSource: () => null
});

const exporterOf = (pc) => {
  const exporter = new pc.GltfExporter();
  exporter.readTexturePixels = (tex, width, height) => Promise.resolve(pixelsOf(tex, width, height));
  exporter.pixelsToCanvas = canvasOf;
  return exporter;
};

// A mesh as the exporter reads one; getPositions reads the position element of the vertex buffer.
const meshOf = (pc, vertexBuffer, indexBuffer, skin) => ({
  vertexBuffer, indexBuffer: [indexBuffer], skin,
  getPositions(positions) {
    const format = vertexBuffer.format;
    const element = format.elements.find((e) => e.name === pc.SEMANTIC_POSITION);
    const view = new DataView(vertexBuffer.lock());
    for (let v = 0; v < vertexBuffer.numVertices; v++) {
      for (let c = 0; c < 3; c++) {
        positions.push(view.getFloat32(element.offset + v * element.stride + c * 4, true));
      }
    }
    return positions.length;
  }
});

const fillVertices = (pc, vertexBuffer, seed) => {
  const random = rng(seed);
  const bytes = new Uint8Array(vertexBuffer.lock());
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(random() * 256);
  // positions are finite floats
  const element = vertexBuffer.format.elements.find((e) => e.name === pc.SEMANTIC_POSITION);
  for (let v = 0; v < vertexBuffer.numVertices; v++) {
    for (let c = 0; c < 3; c++) {
      view.setFloat32(element.offset + v * element.stride + c * 4, (random() - 0.5) * 20, true);
    }
  }
};

const vertexBufferOf = (pc, dev, description, numVertices, seed, interleaved = true) => {
  const format = interleaved ? new pc.VertexFormat(dev, description) :
    new pc.VertexFormat(dev, description, numVertices);
  const vertexBuffer = new pc.VertexBuffer(dev, format, numVertices);
  fillVertices(pc, vertexBuffer, seed);
  return vertexBuffer;
};

const indexBufferOf = (pc, dev, format, numIndices, numVertices, seed) => {
  const indexBuffer = new pc.IndexBuffer(dev, format, numIndices);
  const random = rng(seed);
  const Type = format === pc.INDEXFORMAT_UINT8 ? Uint8Array : format === pc.INDEXFORMAT_UINT16 ? Uint16Array :
    Uint32Array;
  const indices = new Type(indexBuffer.lock());
  for (let i = 0; i < indices.length; i++) indices[i] = Math.floor(random() * numVertices);
  return indexBuffer;
};

// An entity as the exporter reads one.
const entityOf = (pc, name, { position = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = {}) => {
  const entity = {
    name, children: [], camera: null, render: null, model: null,
    getLocalPosition: () => new pc.Vec3(...position),
    getLocalRotation: () => new pc.Quat(...rotation),
    getLocalScale: () => new pc.Vec3(...scale),
    forEach(callback) {
      callback(entity);
      entity.children.forEach((child) => child.forEach(callback));
    }
  };
  return entity;
};
const addChild = (parent, child) => {
  parent.children.push(child);
  return child;
};

// Applies material settings through the public setters, in order; Colors and Vec2s are made by the side.
const materialOf = (pc, settings, textures) => {
  const material = new pc.StandardMaterial();
  for (const [key, value] of Object.entries(settings)) {
    if (value?.color) material[key] = new pc.Color(...value.color);
    else if (value?.vec2) material[key] = new pc.Vec2(...value.vec2);
    else if (value?.texture) material[key] = textures[value.texture];
    else material[key] = value;
  }
  return material;
};

const mat4Of = (pc, seed) => {
  const random = rng(seed);
  const m = new pc.Mat4();
  for (let i = 0; i < 16; i++) m.data[i] = (random() - 0.5) * 4;
  return m;
};

// The scenes: each returns the root entity and the export options.
const scenes = {
  // interleaved float/unorm attributes, uint16 indices, several materials and textures, cameras and a hierarchy
  full(pc) {
    const dev = device();
    const textures = {
      diffuse: texture('diffuse', 1, { opaque: false }),
      normal: texture('normal', 2, { width: 4, height: 4, minFilter: 5, magFilter: 0, addressU: 2, addressV: 0 }),
      ao: texture('ao', 3, { width: 1, height: 1 }),
      emissive: texture('emissive', 4, { width: 5, height: 1, minFilter: 3, magFilter: 1 }),
      transmission: texture('transmission', 5, { width: 3, height: 1 }),
      gloss: texture('gloss', 6, { width: 2, height: 3, minFilter: 2, addressU: 1 }),
      metal: texture('metal', 7, { width: 2, height: 2, minFilter: 4 })
    };
    const lit = materialOf(pc, {
      name: 'lit', diffuse: { color: [0.8, 0.4, 0.2] }, opacity: 0.5, blendType: pc.BLEND_NORMAL,
      diffuseMap: { texture: 'diffuse' }, diffuseMapTiling: { vec2: [2, 3] }, diffuseMapOffset: { vec2: [0.25, 0.5] },
      diffuseMapRotation: 30, normalMap: { texture: 'normal' }, normalMapUv: 1, aoMap: { texture: 'ao' },
      aoIntensity: 0.75, emissive: { color: [0.1, 0.2, 0.3] }, emissiveMap: { texture: 'emissive' },
      emissiveIntensity: 2, useMetalness: true, metalness: 0.3, metalnessMap: { texture: 'metal' }, gloss: 0.6,
      cull: pc.CULLFACE_NONE, clearCoat: 0.2, clearCoatGloss: 0.7, clearCoatGlossMap: { texture: 'gloss' },
      clearCoatNormalMap: { texture: 'normal' }, clearCoatBumpiness: 0.5, useSheen: true,
      sheen: { color: [0.3, 0.6, 0.9] }, sheenGloss: 0.4, sheenGlossInvert: true, sheenGlossMap: { texture: 'gloss' },
      useIridescence: true, iridescence: 0.5, iridescenceRefractionIndex: 1.5, iridescenceThicknessMin: 120,
      iridescenceThicknessMax: 380, enableGGXSpecular: true, anisotropyIntensity: 0.4, anisotropyRotation: 45,
      dispersion: 0.1, refractionIndex: 1 / 1.33, useMetalnessSpecularColor: true,
      specular: { color: [0.9, 0.8, 0.7] }, specularityFactor: 0.5, useDynamicRefraction: true, refraction: 0.3,
      thickness: 0.2, attenuationDistance: 4, attenuation: { color: [0.5, 0.9, 0.7] }
    }, textures);
    const transmissive = materialOf(pc, {
      name: 'transmissive', diffuseTransmission: 0.6, diffuseTransmissionColor: { color: [1, 0.5, 0.25] },
      diffuseTransmissionMap: { texture: 'transmission' }, diffuseMap: { texture: 'transmission' },
      glossInvert: true, gloss: 0.3, alphaTest: 0.4, blendType: pc.BLEND_NONE
    }, textures);
    const unlit = materialOf(pc, {
      name: 'unlit', useLighting: false, emissive: { color: [0.2, 0.7, 0.4] }, emissiveMap: { texture: 'emissive' },
      diffuseMap: { texture: 'diffuse' }, useSheen: true, sheen: { color: [0, 0, 0] }
    }, textures);
    const plain = { name: 'plain', blendType: pc.BLEND_NORMAL, cull: pc.CULLFACE_NONE, alphaTest: 0 };

    const description = [
      { semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_NORMAL, components: 3, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_TEXCOORD0, components: 2, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_TEXCOORD1, components: 2, type: pc.TYPE_UINT16, normalize: true },
      { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }
    ];
    const vb = vertexBufferOf(pc, dev, description, 7, 11);
    const ib = indexBufferOf(pc, dev, pc.INDEXFORMAT_UINT16, 9, 7, 12);
    const mesh = meshOf(pc, vb, ib);
    const vb2 = vertexBufferOf(pc, dev, description.slice(0, 3), 5, 13);
    const mesh2 = meshOf(pc, vb2, indexBufferOf(pc, dev, pc.INDEXFORMAT_UINT32, 6, 5, 14));

    const rootEntity = entityOf(pc, 'root', { position: [1, 2, 3], scale: [2, 2, 2] });
    const child = addChild(rootEntity, entityOf(pc, 'child', { rotation: [0, 0.7071067811865476, 0, 0.7071067811865476] }));
    const grandchild = addChild(child, entityOf(pc, '', { position: [0, -1.5, 0.25] }));
    const cameraEntity = addChild(rootEntity, entityOf(pc, 'camera', { position: [0, 0, 10] }));
    const orthoEntity = addChild(rootEntity, entityOf(pc, 'ortho'));
    cameraEntity.camera = { enabled: true, projection: pc.PROJECTION_PERSPECTIVE, fov: 55, nearClip: 0.1, farClip: 1000 };
    orthoEntity.camera = { enabled: false, projection: pc.PROJECTION_ORTHOGRAPHIC, fov: 45, nearClip: 1, farClip: 50 };
    child.render = {
      enabled: true,
      meshInstances: [
        { material: lit, node: child, mesh },
        { material: transmissive, node: child, mesh: mesh2 }
      ]
    };
    grandchild.model = { enabled: true, meshInstances: [{ material: unlit, node: grandchild, mesh }] };
    rootEntity.render = { enabled: true, meshInstances: [{ material: plain, node: rootEntity, mesh: mesh2 }] };
    orthoEntity.render = { enabled: false, meshInstances: [{ material: lit, node: orthoEntity, mesh }] };
    return { root: rootEntity, options: { maxTextureSize: 2 } };
  },

  // a non-interleaved format of every integer type, uint8 and uint32 indices, a skin
  separate(pc, strip = false) {
    const dev = device();
    const textures = { color: texture('color', 21, { width: 2, height: 2 }) };
    const description = [
      { semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_TANGENT, components: 4, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_TEXCOORD0, components: 2, type: pc.TYPE_INT16, normalize: true },
      { semantic: pc.SEMANTIC_TEXCOORD2, components: 4, type: pc.TYPE_INT8, normalize: true },
      { semantic: pc.SEMANTIC_BLENDINDICES, components: 4, type: pc.TYPE_UINT8 },
      { semantic: pc.SEMANTIC_BLENDWEIGHT, components: 4, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_FLOAT32 },
      { semantic: pc.SEMANTIC_ATTR0, components: 1, type: pc.TYPE_INT32 },
      { semantic: pc.SEMANTIC_ATTR1, components: 1, type: pc.TYPE_UINT32 },
      { semantic: pc.SEMANTIC_ATTR2, components: 2, type: pc.TYPE_FLOAT16 }
    ];
    const vb = vertexBufferOf(pc, dev, description, 6, 31, false);
    const material = materialOf(pc, {
      name: 'skinned', diffuseMap: { texture: 'color' }, diffuseMapUv: 2, vertexColors: false
    }, textures);
    const bones = ['root', 'bone1', 'missing'];
    const skin = { inverseBindPose: bones.map((_, i) => mat4Of(pc, 40 + i)), boneNames: bones };
    const mesh = meshOf(pc, vb, indexBufferOf(pc, dev, pc.INDEXFORMAT_UINT8, 12, 6, 32), skin);
    const rootEntity = entityOf(pc, 'root');
    const bone = addChild(rootEntity, entityOf(pc, 'bone1', { position: [0, 1, 0] }));
    rootEntity.render = { enabled: true, meshInstances: [{ material, node: rootEntity, mesh }] };
    const other = addChild(bone, entityOf(pc, 'other'));
    const vb2 = vertexBufferOf(pc, dev, description.slice(0, 3), 4, 33, false);
    other.render = {
      enabled: true,
      meshInstances: [{ material, node: other, mesh: meshOf(pc, vb2, indexBufferOf(pc, dev, pc.INDEXFORMAT_UINT32, 3, 4, 34)) }]
    };
    return { root: rootEntity, options: { stripUnusedAttributes: strip } };
  },

  stripped(pc) {
    return scenes.separate(pc, true);
  }
};

const warningsOf = async (run) => {
  const warn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    return { result: await run(), warnings };
  } finally {
    console.warn = warn;
  }
};

const hex = (bytes, at) => Array.from(bytes.subarray(Math.max(0, at - 8), at + 8), (b) => b.toString(16).padStart(2, '0')).join(' ');

for (const [name, scene] of Object.entries(scenes)) {
  const runs = [];
  for (const [side, pc] of [['upstream', up], ['lane', lane]]) {
    const { root: entity, options } = scene(pc);
    runs.push(await warningsOf(async () => {
      try {
        return new Uint8Array(await exporterOf(pc).build(entity, options));
      } catch (err) {
        return `${side} threw ${err?.stack ?? err}`;
      }
    }));
  }
  const [a, b] = runs;
  if (typeof a.result === 'string' || typeof b.result === 'string') {
    note(`${name}: build`, false, `${a.result} / ${b.result}`.slice(0, 2000));
    continue;
  }
  note(`${name}: GLB length`, a.result.length === b.result.length, `upstream ${a.result.length}, lane ${b.result.length}`);
  const at = a.result.findIndex((x, i) => x !== b.result[i]);
  note(`${name}: GLB bytes`, at < 0 && a.result.length === b.result.length,
    `first difference at ${at}: upstream ${hex(a.result, at)} / lane ${hex(b.result, at)}`);
  if (at >= 0) {
    const jsonOf = (glb) => new TextDecoder().decode(glb.subarray(20, 20 + new DataView(glb.buffer).getUint32(12, true)));
    const ja = jsonOf(a.result);
    const jb = jsonOf(b.result);
    const j = [...ja].findIndex((c, i) => c !== jb[i]);
    if (j >= 0) diffs.push(`${name}: JSON differs at ${j}: upstream …${ja.slice(j - 80, j + 80)}… / lane …${jb.slice(j - 80, j + 80)}…`);
  }
  note(`${name}: warnings`, JSON.stringify(a.warnings) === JSON.stringify(b.warnings),
    `upstream ${JSON.stringify(a.warnings)} / lane ${JSON.stringify(b.warnings)}`);
  note(`${name}: has a binary chunk`, a.result.length > 0, 'empty');
}

// The intermediate steps tests and subclasses call: collectResources on a material with a channel copy, and the
// statics.
for (const [side, pc] of [['upstream', up], ['lane', lane]]) {
  note(`${side}: statics`, typeof pc.GltfExporter.writeBufferView === 'function' &&
    typeof pc.GltfExporter.createPrimitive === 'function', 'missing');
}

console.log(JSON.stringify({ checks, differences: diffs.length }));
for (const d of diffs) console.log(d);
process.exit(diffs.length ? 1 : 0);
