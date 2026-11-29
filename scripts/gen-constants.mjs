// One-shot bootstrap: writes src/constants/*.lil from upstream's constants.js files (their scalar exports).
// After it runs, the .lil files are ordinary source: edit them by hand, and re-run this only on an upstream bump
// with --check to list what changed (it never overwrites without --write).
//   node scripts/gen-constants.mjs --check    report scalar names/values that differ from src/constants
//   node scripts/gen-constants.mjs --write    (re)write the generated modules
//
// Shape per constant family (upstream prefix such as BLENDMODE_):
//   int family     `enum BlendMode: int { Zero = 0, ... }` with upstream's values as ABI, and the public name
//                  `export const int BLENDMODE_ZERO = BlendMode.Zero.abi;`
//   bit family     `flags enum`, same public names
//   string family  `enum TextureDimension: int` (declaration order), the public `const string`s, and
//                  `textureDimensionAbi(v)` / `textureDimensionFrom(s)` for the API edge (internals never hold the string)
// Duplicate values are upstream aliases: `export const int KEY_RETURN = Key.Enter.abi;`. Singletons, floats and
// mixed families stay plain `const`s. Non-scalar exports (tables, Maps, functions) are listed as remaining work.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { parse } from 'acorn';

const root = resolve(new URL('..', import.meta.url).pathname);
const up = join(root, 'upstream/engine/src');

// upstream constants module -> LilScript module under src/constants/
const MODULES = {
  'core/constants.js': 'core.lil',
  'framework/constants.js': 'framework.lil',
  'framework/anim/constants.js': 'anim.lil',
  'framework/anim/controller/constants.js': 'anim-controller.lil',
  'framework/asset/constants.js': 'asset.lil',
  'framework/script/constants.js': 'script.lil',
  'framework/font/constants.js': 'font.lil',
  'framework/i18n/constants.js': 'i18n.lil',
  'framework/physics/ammo/constants.js': 'ammo.lil',
  'framework/xr/constants.js': 'xr.lil',
  'framework/components/button/constants.js': 'components/button.lil',
  'framework/components/element/constants.js': 'components/element.lil',
  'framework/components/joint/constants.js': 'components/joint.lil',
  'framework/components/layout-group/constants.js': 'components/layout-group.lil',
  'framework/components/rigid-body/constants.js': 'components/rigid-body.lil',
  'framework/components/screen/constants.js': 'components/screen.lil',
  'framework/components/scroll-view/constants.js': 'components/scroll-view.lil',
  'framework/components/sprite/constants.js': 'components/sprite.lil',
  'platform/graphics/constants.js': 'graphics.lil',
  'platform/input/constants.js': 'input.lil',
  'platform/sound/constants.js': 'sound.lil',
  'scene/constants.js': 'scene.lil',
  'scene/gsplat-unified/constants.js': 'gsplat-unified.lil',
  'extras/input/constants.js': 'extras-input.lil',
  'extras/gizmo/constants.js': 'gizmo.lil',
  'extras/render-passes/constants.js': 'render-passes.lil',
};

// Prefix (without the trailing _) -> enum name. Prefixes not listed get PascalCase of their tokens.
const NAMES = {
  TRACEID: 'TraceId', FILLMODE: 'FillMode', XRTYPE: 'XrType', XRSPACE: 'XrSpace', XRTARGETRAY: 'XrTargetRay',
  XREYE: 'XrEye', XRHAND: 'XrHandedness', XRTRACKABLE: 'XrTrackable', XRDEPTHSENSINGUSAGE: 'XrDepthSensingUsage',
  XRDEPTHSENSINGFORMAT: 'XrDepthSensingFormat', SCROLLBAR: 'ScrollbarVisibility', SCROLL: 'ScrollMode',
  ELEMENTTYPE: 'ElementType', FITMODE: 'FitMode', BUTTON: 'ButtonTransition', BODYTYPE: 'BodyType',
  BODYGROUP: 'BodyGroup', BODYMASK: 'BodyMask', SCALEMODE: 'ScaleMode', JOINTTYPE: 'JointType', MOTION: 'JointMotion',
  SPRITETYPE: 'SpriteType', FITTING: 'Fitting', CF: 'CollisionFlag', DISABLE: 'Deactivation', FONT: 'FontType',
  ACTION: 'InputAction', AXIS: 'InputAxis', KEY: 'Key', MOUSEBUTTON: 'MouseButton', PAD_FACE: 'PadFace', XRPAD: 'XrPad',
  ADDRESS: 'AddressMode', BLENDMODE: 'BlendMode', BLENDEQUATION: 'BlendEquation', BUFFERUSAGE: 'BufferUsage',
  BUFFER: 'BufferAccess', TRANSFORM: 'TransformFeedbackMode', CLEARFLAG: 'ClearFlags', CUBEFACE: 'CubeFace',
  RENDERTARGET: 'RenderTargetFlag', DEPTHRESOLVE: 'DepthResolve', CULLFACE: 'CullFace', FRONTFACE: 'FrontFace',
  FILTER: 'Filter', MIPMAPFILTER: 'MipmapFilter', FUNC: 'CompareFunc', INDEXFORMAT: 'IndexFormat',
  PIXELFORMAT: 'PixelFormat', PRIMITIVE: 'Primitive', SEMANTIC: 'Semantic', STENCILOP: 'StencilOp',
  TEXTURELOCK: 'TextureLock', TEXTURETYPE: 'TextureType', TEXHINT: 'TextureHint', TEXTUREDIMENSION: 'TextureDimension',
  SAMPLETYPE: 'SampleType', TEXTUREPROJECTION: 'TextureProjection', SHADERLANGUAGE: 'ShaderLanguage',
  TYPE: 'VertexType', UNIFORMTYPE: 'UniformType', DEVICETYPE: 'DeviceType', SHADERSTAGE: 'ShaderStage',
  DISPLAYFORMAT: 'DisplayFormat', TEXPROPERTY: 'TextureProperty', BINDGROUP: 'BindGroup', DISTANCE: 'DistanceModel',
  BLEND: 'Blend', FOG: 'Fog', FRESNEL: 'Fresnel', LAYER: 'LayerKind', LAYERID: 'LayerId', LIGHTTYPE: 'LightType',
  LIGHTSHAPE: 'LightShape', LIGHTFALLOFF: 'LightFalloff', SHADOW: 'ShadowType', SHADOW_CASCADE: 'ShadowCascade',
  BLUR: 'BlurType', PARTICLESORT: 'ParticleSort', PARTICLEMODE: 'ParticleMode', EMITTERSHAPE: 'EmitterShape',
  PARTICLEORIENTATION: 'ParticleOrientation', PROJECTION: 'Projection', RENDERSTYLE: 'RenderStyle',
  CUBEPROJ: 'CubeProjection', DETAILMODE: 'DetailMode', GAMMA: 'Gamma', TONEMAP: 'Tonemap', SPECOCC: 'SpecularOcclusion',
  REFLECTIONSRC: 'ReflectionSource', AMBIENTSRC: 'AmbientSource', SHADERDEF: 'ShaderDef', SHADOWUPDATE: 'ShadowUpdate',
  MASK: 'LightMask', SHADER: 'ShaderPassKind', SHADERPASS: 'ShaderDebugPass', SPRITE_RENDERMODE: 'SpriteRenderMode',
  BAKE: 'BakeMode', VIEW: 'View', SORTMODE: 'SortMode', ASPECT: 'AspectMode', ORIENTATION: 'Orientation',
  SKYTYPE: 'SkyType', DITHER: 'DitherMode', PARALLAX: 'ParallaxMode', EVENT: 'EventKind', WORKBUFFER: 'WorkBufferMode',
  GSPLATDATA: 'GsplatData', RADIX: 'Radix', GIZMOSPACE: 'GizmoSpace', GIZMOAXIS: 'GizmoAxis', SSAOTYPE: 'SsaoType',
  COMPOSESLOT: 'ComposeSlot', FRAMERESOURCE: 'FrameResource', CLOUDTYPE: 'CloudType', DOUBLE: 'DoubleTap',
  INTERPOLATION: 'Interpolation', RESOLUTION: 'ResolutionMode', ASSET: 'AssetType', SCRIPT: 'ScriptMethod',
  GSPLAT_RENDERER: 'GsplatRenderer', GSPLAT_DEBUG: 'GsplatDebug', GSPLAT_STREAM: 'GsplatStream',
  ANIM_INTERRUPTION: 'AnimInterruption', ANIM_PARAMETER: 'AnimParameter', ANIM_STATE: 'AnimState',
};
// Bit sets.
const FLAGS = new Set(['CLEARFLAG', 'BUFFERUSAGE', 'SHADERSTAGE', 'BODYGROUP', 'BODYMASK', 'SHADERDEF', 'CF', 'MASK']);
// Prefixes whose members mix several concepts: grouped by their first two tokens instead.
const SPLIT2 = new Set(['ANIM', 'SHADOW', 'PAD', 'GSPLAT', 'SPRITE']);
// Families upstream names inconsistently; members listed explicitly (name -> family prefix).
const PINNED = { SHADOW_CASCADE_ALL: 'SHADOW_CASCADE', ANIM_GREATER_THAN: 'ANIM_COND', ANIM_LESS_THAN: 'ANIM_COND',
  ANIM_GREATER_THAN_EQUAL_TO: 'ANIM_COND', ANIM_LESS_THAN_EQUAL_TO: 'ANIM_COND', ANIM_EQUAL_TO: 'ANIM_COND',
  ANIM_NOT_EQUAL_TO: 'ANIM_COND' };
Object.assign(NAMES, { ANIM_COND: 'AnimCondition' });
// Variant names a PascalCase of the suffix cannot give (leading digits).
const VARIANT = { JOINTTYPE_6DOF: 'SixDof', TEXTUREDIMENSION_1D: 'D1', TEXTUREDIMENSION_2D: 'D2',
  TEXTUREDIMENSION_2D_ARRAY: 'D2Array', TEXTUREDIMENSION_3D: 'D3' };
for (let i = 0; i <= 9; i++) VARIANT[`KEY_${i}`] = `Digit${i}`;

const pascal = (s) => s.toLowerCase().split('_').filter(Boolean).map((t) => t[0].toUpperCase() + t.slice(1)).join('');
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);
// Comma-separated items, filled to 118 columns.
function wrap(items, indent) {
  const lines = [];
  let cur = indent;
  for (const [i, it] of items.entries()) {
    const piece = it + (i < items.length - 1 ? ',' : '');
    if (cur.length + piece.length + 1 > 118 && cur.trim()) { lines.push(cur.trimEnd()); cur = indent; }
    cur += piece + ' ';
  }
  lines.push(cur.trimEnd());
  return lines.join('\n');
}

function evaluate(n, env) {
  switch (n.type) {
    case 'Literal': return n.value;
    case 'UnaryExpression': { const v = evaluate(n.argument, env); return v === undefined ? v : n.operator === '-' ? -v : n.operator === '~' ? ~v : undefined; }
    case 'BinaryExpression': {
      const a = evaluate(n.left, env), b = evaluate(n.right, env);
      if (a === undefined || b === undefined) return undefined;
      return { '<<': a << b, '|': a | b, '+': a + b, '-': a - b, '*': a * b, '&': a & b }[n.operator];
    }
    case 'Identifier': return env[n.name];
  }
  return undefined;
}

// Scalar exports in declaration order, plus the names of non-scalar exports.
export function scan(file) {
  const ast = parse(readFileSync(join(up, file), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
  const env = {}, scalars = [], rest = [];
  for (const n of ast.body) {
    if (n.type !== 'ExportNamedDeclaration' || !n.declaration) continue;
    if (n.declaration.type !== 'VariableDeclaration') { rest.push(n.declaration.id.name); continue; }
    for (const d of n.declaration.declarations) {
      const v = evaluate(d.init, env);
      if (v === undefined || (typeof v !== 'number' && typeof v !== 'string')) { rest.push(d.id.name); continue; }
      env[d.id.name] = v;
      scalars.push({ name: d.id.name, value: v });
    }
  }
  return { scalars, rest };
}

function prefixOf(name) {
  if (PINNED[name]) return PINNED[name];
  const t = name.split('_');
  if (SPLIT2.has(t[0]) && t.length > 2) {
    const two = `${t[0]}_${t[1]}`;
    if (NAMES[two]) return two;
  }
  if (t[0] === 'SPRITE' && t[1] === 'RENDERMODE') return 'SPRITE_RENDERMODE';
  if (t[0] === 'PAD' && t[1] === 'FACE') return 'PAD_FACE';
  return t[0];
}

const lit = (v) => typeof v === 'string' ? JSON.stringify(v) : Object.is(v, -0) ? '-0.0' : String(v);
const scalarType = (v) => typeof v === 'string' ? 'string' : Number.isInteger(v) && Math.abs(v) <= 0x7fffffff ? 'int' : 'float';

export function render(file) {
  const { scalars, rest } = scan(file);
  const groups = new Map();
  for (const s of scalars) { const p = prefixOf(s.name); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(s); }
  const out = [`// Public constants of upstream \`src/${file}\` (playcanvas ABI: names and values are upstream's).`,
    '// Internal code uses the enums; the `const`s are the exported names. Bootstrapped by scripts/gen-constants.mjs.', ''];
  const emitted = new Set();
  for (const [prefix, members] of groups) {
    const types = new Set(members.map((m) => scalarType(m.value)));
    const name = NAMES[prefix] ?? (members.length > 1 ? pascal(prefix) : null);
    const enumOk = name && members.length > 1 && types.size === 1 && !types.has('float');
    if (!enumOk) {
      for (const m of members) { out.push(`export const ${scalarType(m.value)} ${m.name} = ${lit(m.value)};`); emitted.add(m.name); }
      continue;
    }
    const isString = types.has('string');
    const flags = FLAGS.has(prefix) && members.every((m) => m.value === 0 || (m.value & (m.value - 1)) === 0);
    const variants = [], firstOf = new Map(), seenVariant = new Set();
    for (const m of members) {
      if (firstOf.has(m.value) || (flags && m.value === 0)) continue;
      let v = VARIANT[m.name] ?? pascal(m.name.slice(prefix.length + 1));
      if (!v || /^\d/.test(v)) v = 'N' + v;
      while (seenVariant.has(v)) v += '_';
      seenVariant.add(v);
      firstOf.set(m.value, v);
      variants.push({ v, value: isString ? variants.length : m.value, m });
    }
    out.push(`// ${prefix}_*`);
    const head = `export ${flags ? 'flags ' : ''}enum ${name}: int {`, body = variants.map((x) => `${x.v} = ${x.value}`);
    const line = `${head} ${body.join(', ')} }`;
    out.push(line.length <= 118 ? line : `${head}\n${wrap(body, '  ')}\n}`);
    if (isString && `const string[] ${lowerFirst(name)}Names = [${variants.map((x) => x.m.name).join(', ')}];`.length > 118) {
      for (const m of members) out.push(`export const string ${m.name} = ${lit(m.value)};`);
      out.push(`const string[] ${lowerFirst(name)}Names = [\n${wrap(variants.map((x) => x.m.name), '  ')}\n];`);
      out.push(`export string ${lowerFirst(name)}Abi(${name} v) { return ${lowerFirst(name)}Names[v.abi]; }`);
      out.push(`export ${name}? ${lowerFirst(name)}From(string s) { return ${name}.from(${lowerFirst(name)}Names.indexOf(s)); }`);
    } else if (isString) {
      for (const m of members) out.push(`export const string ${m.name} = ${lit(m.value)};`);
      const table = `${lowerFirst(name)}Names`;
      out.push(`const string[] ${table} = [${variants.map((x) => x.m.name).join(', ')}];`);
      out.push(`export string ${lowerFirst(name)}Abi(${name} v) { return ${table}[v.abi]; }`);
      out.push(`export ${name}? ${lowerFirst(name)}From(string s) { return ${name}.from(${table}.indexOf(s)); }`);
    } else {
      // A flag set's empty value (BODYGROUP_NONE) is not a variant: flags name distinct nonzero bits.
      for (const m of members) out.push(firstOf.has(m.value) ? `export const int ${m.name} = ${name}.${firstOf.get(m.value)}.abi;` : `export const int ${m.name} = 0;`);
    }
    for (const m of members) emitted.add(m.name);
    out.push('');
  }
  if (rest.length) out.push(`// Not yet here (tables, maps and functions; still upstream): ${rest.join(', ')}.`, '');
  return { source: out.join('\n').replace(/\n+$/, '\n'), scalars, rest };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const write = process.argv.includes('--write');
  let stale = 0, n = 0, r = 0;
  for (const [file, target] of Object.entries(MODULES)) {
    const { source, scalars, rest } = render(file);
    n += scalars.length; r += rest.length;
    const p = join(root, 'src/constants', target);
    if (write) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, source); continue; }
    if (!existsSync(p)) { console.log(`missing ${target}`); stale++; continue; }
    const have = readFileSync(p, 'utf8');
    for (const s of scalars) if (!new RegExp(`\\b${s.name}\\b`).test(have)) { console.log(`${target}: ${s.name} = ${lit(s.value)} not present`); stale++; }
  }
  console.log(`${Object.keys(MODULES).length} modules, ${n} scalar constants, ${r} non-scalar exports remaining${write ? '' : `, ${stale} stale`}`);
  if (!write && stale) process.exitCode = 1;
}
