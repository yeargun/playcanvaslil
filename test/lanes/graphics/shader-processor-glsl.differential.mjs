// Differential test: upstream ShaderProcessorGLSL.run and WebglShaderProcessorGLSL.run vs the lane's native
// processors. Each case processes the same sources against equivalent processing options (view uniform format,
// bind group formats, vertex format, view textures) built from each side's own classes, and the results must agree
// exactly: both generated sources, the attribute map, the mesh uniform buffer layout, the mesh and view bind group
// formats, or the thrown error's type and message. Inputs are random declaration soups and pre-processed engine
// chunks. Console output is muted (upstream's debug assertions are stripped from the lane build).
// usage: node test/lanes/graphics/shader-processor-glsl.differential.mjs [--build file.mjs] [--cases N] [--seed S]
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const build = resolve(root, opt('--build', '.tmp/lane-graphics/graphics.mjs'));
const cases = Number(opt('--cases', '5000'));
let seed = Number(opt('--seed', '1'));

const src = (file) => import(resolve(root, 'upstream/engine/src', file));
const upstream = {
  ...(await src('platform/graphics/shader-processor-glsl.js')),
  ...(await src('platform/graphics/webgl/webgl-shader-processor-glsl.js')),
  ...(await src('platform/graphics/shader-processor-options.js')),
  ...(await src('platform/graphics/uniform-buffer-format.js')),
  ...(await src('platform/graphics/bind-group-format.js')),
  ...(await src('platform/graphics/scope-space.js'))
};
const lane = await import(build);
const { Preprocessor } = await src('core/preprocessor.js');
const C = await src('platform/graphics/constants.js');
const glsl = (await src('scene/shader-lib/glsl/collections/shader-chunks-glsl.js')).shaderChunksGLSL;

function random() {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (a) => a[Math.floor(random() * a.length)];
const chance = (p) => random() < p;

const valueTypes = ['float', 'vec2', 'vec3', 'vec4', 'int', 'ivec2', 'ivec3', 'ivec4', 'uint', 'uvec2', 'uvec3', 'uvec4',
  'bool', 'bvec2', 'bvec3', 'bvec4', 'mat2', 'mat3', 'mat4'];
const samplerTypes = ['sampler2D', 'samplerCube', 'sampler3D', 'sampler2DArray', 'sampler2DShadow', 'samplerCubeShadow',
  'sampler2DArrayShadow', 'isampler2D', 'usampler2D', 'isampler3D', 'usampler3D', 'isamplerCube', 'usamplerCube',
  'isampler2DArray', 'usampler2DArray'];
const precisions = ['', '', 'lowp ', 'mediump ', 'highp '];
const blanks = ['', ' ', '\t', '  '];
const semantics = ['POSITION', 'NORMAL', 'TANGENT', 'BLENDWEIGHT', 'BLENDINDICES', 'COLOR', 'TEXCOORD0', 'TEXCOORD1',
  'TEXCOORD2', 'ATTR8', 'ATTR15'];
const dataTypes = [C.TYPE_INT8, C.TYPE_UINT8, C.TYPE_INT16, C.TYPE_UINT16, C.TYPE_INT32, C.TYPE_UINT32, C.TYPE_FLOAT32, C.TYPE_FLOAT16];
const viewUniforms = [['viewValue', C.UNIFORMTYPE_FLOAT, 0], ['viewColors', C.UNIFORMTYPE_VEC4, 2], ['matrix_view', C.UNIFORMTYPE_MAT4, 0]];
const materialTextures = ['texture_diffuseMap', 'texture_normalMap'];

// Names keep one type per case, as a shared uniform must.
function uniformPool() {
  const pool = [];
  for (let k = 0; k < 12; k++) {
    const sampler = chance(0.4);
    const array = !sampler && chance(0.25) ? `[${pick(['1', '2', '4', '16'])}]` : '';
    pool.push({ type: sampler ? pick(samplerTypes) : pick(valueTypes), name: pick(['u', 'tex', 'light0_', 'light12_c', 'lightX_', 'm']) + k, array });
  }
  pool.push({ type: 'float', name: 'viewValue', array: '' }, { type: 'vec4', name: 'viewColors', array: '[2]' },
    { type: 'sampler2D', name: 'texture_diffuseMap', array: '' }, { type: 'sampler2D', name: 'uSceneDepthMap', array: '' },
    { type: 'sampler2D', name: 'uSceneColorMap', array: '' });
  return pool;
}

function line(pool, attributes, varyings, vertex) {
  const b = pick(blanks);
  switch (Math.floor(random() * 10)) {
    case 0: case 1: case 2: {
      const u = pick(pool);
      return `${b}uniform${pick([' ', '  ', '\t'])}${pick(precisions)}${u.type} ${u.name}${u.array}${pick([';', ';;', ' ;'])}`;
    }
    case 3: if (vertex) return `${b}attribute ${pick(precisions)}${pick(['vec2', 'vec3', 'vec4', 'float'])} ${pick(attributes)};`;
      // falls through
    case 4: return `${b}varying ${pick(['', 'flat ', 'highp '])}${pick(['vec2', 'vec3', 'vec4', 'float'])} ${pick(varyings)};`;
    case 5: return pick(['void main() {', '}', 'gl_Position = vec4(0.0);', '#define X 1', 'vec3 c = uniformColor;', 'float varyingX = 1.0;']);
    case 6: return `${b}${pick(['uniforms', 'myuniform', '_uniform', 'attribute_x', 'xvarying'])} ${pick(['= 1;', 'q;'])}`;
    case 7: return `out highp vec4 pcFragColor${Math.floor(random() * 3)};`;
    default: return `float v${Math.floor(random() * 50)} = ${pick(['1.0', 'u0', 'texture(tex1, uv).r'])};`;
  }
}

function sourceText(pool, attributes, varyings, vertex) {
  let s = chance(0.5) ? '#version 300 es\n' : '';
  for (let k = Math.floor(random() * 30); k > 0; k--) s += line(pool, attributes, varyings, vertex) + pick(['\n', '\n', '\r\n', ' ', '\n\n']);
  return s;
}

// Pre-processed engine chunks, the realistic input.
const chunks = [];
for (const [name, chunk] of Object.entries(glsl)) {
  if (!/VS$|PS$/.test(name)) continue;
  const saved = console.error;
  console.error = () => {};
  try {
    const text = Preprocessor.run(chunk, new Map(Object.entries(glsl)), { stripDefines: true, sourceName: name });
    if (typeof text === 'string' && /\b(uniform|attribute|varying)\b/.test(text)) chunks.push({ name, text, vertex: name.endsWith('VS') });
  } catch { /* chunks that need defines from their caller */ }
  console.error = saved;
}

// The processing options of one case, described once and built from each side's own classes.
function optionsSpec(attributes) {
  return {
    view: chance(0.8) ? viewUniforms.filter(() => chance(0.7)) : null,
    material: chance(0.6) ? materialTextures.filter(() => chance(0.7)) : null,
    vertex: chance(0.7) ? attributes.map((name, i) => ({ name: semantics[i % semantics.length], dataType: pick(dataTypes), normalize: chance(0.3), asInt: chance(0.2) })) : undefined,
    viewTextures: chance(0.4) ? ['uSceneDepthMap', 'uSceneColorMap', 'tex3'].filter(() => chance(0.7)) : undefined,
    webgpu: chance(0.5)
  };
}

function makeOptions(api, spec) {
  const device = { scope: new api.ScopeSpace('Device'), isWebGPU: spec.webgpu, on() {}, createBindGroupFormatImpl: () => ({ destroy() {} }) };
  const view = spec.view ? new api.UniformBufferFormat(device, spec.view.map(([n, t, c]) => new api.UniformFormat(n, t, c))) : null;
  const options = new api.ShaderProcessorOptions(view, spec.vertex ? { elements: spec.vertex, shaderProcessingHashString: 'h' } : undefined,
    spec.viewTextures ? new Set(spec.viewTextures) : undefined);
  if (spec.material) {
    options.uniformFormats[2] = new api.UniformBufferFormat(device, [new api.UniformFormat('material_opacity', C.UNIFORMTYPE_FLOAT)]);
    options.bindGroupFormats[2] = new api.BindGroupFormat(device, spec.material.map((n) => new api.BindTextureFormat(n, C.SHADERSTAGE_FRAGMENT)));
  }
  return { device, options };
}

// A non-numeric array size fails the shader; upstream's UniformFormat then keeps a NaN count where the lane's
// uniform-buffer-format.lil keeps 0, so the counts of a failed shader are left out (and tallied as `failedShaders`).
const snapshotUniforms = (f, failed) => f && (failed ? { uniforms: f.uniforms.map((u) => u.name) } :
  { byteSize: f.byteSize, key: f.key, uniforms: f.uniforms.map((u) => [u.name, u.type, u.count, u.offset, u.byteSize]) });
const snapshotBindGroup = (f) => f && { key: f.key, textures: f.textureFormats.map((t) => [t.name, t.slot, t.visibility, t.textureDimension, t.sampleType, t.hasSampler, t.samplerName]) };

function run(api, spec, definition, webgl) {
  const saved = [console.error, console.warn, console.log];
  console.error = console.warn = console.log = () => {};
  try {
    const { device, options } = makeOptions(api, spec);
    const def = { ...definition, processingOptions: options };
    const shader = { name: 'case', label: 'case', failed: false };
    if (webgl) {
      const r = api.WebglShaderProcessorGLSL.run(device, def, shader);
      return { vshader: r.vshader, fshader: r.fshader, key: options.generateKey(device) };
    }
    const r = api.ShaderProcessorGLSL.run(device, def, shader);
    return {
      vshader: r.vshader, fshader: r.fshader, attributes: [...r.attributes], key: options.generateKey(device), failed: shader.failed,
      mesh: snapshotUniforms(r.meshUniformBufferFormat, shader.failed), meshGroup: snapshotBindGroup(r.meshBindGroupFormat),
      viewGroup: snapshotBindGroup(r.viewBindGroupFormat)
    };
  } catch (e) {
    return { threw: `${e?.constructor?.name}: ${e?.message}` };
  } finally {
    [console.error, console.warn, console.log] = saved;
  }
}

let failures = 0;
const started = performance.now();
const total = { generated: 0, chunks: 0, threw: 0, viewGroups: 0, failedShaders: 0 };
for (let i = 0; i < cases; i++) {
  const attributes = ['vertex_position', 'vertex_normal', 'vertex_texCoord0', 'aColor'].filter(() => chance(0.8));
  const varyings = ['vUv0', 'vNormalW', 'vColor', 'vPositionW'];
  const pool = uniformPool();
  let vshader, fshader;
  if (i % 3 === 2 && chunks.length) {
    const a = chunks[i % chunks.length];
    const b = chunks[Math.floor(random() * chunks.length)];
    vshader = a.text;
    fshader = b.text;
    total.chunks++;
  } else {
    vshader = sourceText(pool, attributes, varyings, true);
    fshader = sourceText(pool, attributes, varyings.filter(() => chance(0.8)), false);
    total.generated++;
  }
  // a cut source can end inside a declaration, which upstream's line match fails on
  if (chance(0.05)) fshader = fshader.slice(0, Math.floor(random() * fshader.length));
  if (chance(0.03)) fshader += `uniform vec4 ${pick(['u1', 'tints[N]', 'x[2'])}`;
  const definitionAttributes = {};
  attributes.forEach((name, k) => { if (chance(0.85)) definitionAttributes[name] = semantics[k % semantics.length]; });
  const definition = { vshader, fshader, attributes: definitionAttributes };
  const spec = optionsSpec(attributes);
  for (const webgl of [false, true]) {
    const a = run(upstream, spec, definition, webgl);
    const b = run(lane, spec, definition, webgl);
    if (a.threw) total.threw++;
    if (a.viewGroup) total.viewGroups++;
    if (a.failed) total.failedShaders++;
    if (!isDeepStrictEqual(a, b)) {
      failures++;
      if (failures <= 5) console.log(JSON.stringify({ case: i, webgl, spec, definition, upstream: a, lane: b }, null, 1).slice(0, 6000));
    }
  }
}
console.log(JSON.stringify({ cases, ...total, failures, seconds: +((performance.now() - started) / 1000).toFixed(1) }));
process.exit(failures ? 1 : 0);
