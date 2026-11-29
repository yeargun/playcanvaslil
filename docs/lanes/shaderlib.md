# Lane `shaderlib`

Owns upstream (v2.24.3, the latest stable release) `src/scene/shader-lib/**`, `src/scene/materials/**`, `src/scene/shader-pass.js`
and `src/scene/camera-shader-params.js`: 565 files, 1,343,738 bytes. LilScript lives in `src/shaderlib/`.
Ledger: `docs/lanes/shaderlib.status.json`, written by `node scripts/lanes/shaderlib/status.mjs`.

| Part | Files | Bytes | State |
| --- | ---: | ---: | --- |
| GLSL/WGSL chunks + 8 collections | 532 | 948,208 | generated from v2.24.3; byte-identical differential; redirect pending scaffolding |
| `chunk-validation.js` (dev-only) | 1 | ~6 K | todo, ported with `ShaderChunks` |
| `chunk-utils.js` | 1 | 686 | verified (differential + upstream suite redirected) |
| `shader-chunks`, `get-program-library`, `programs/{shader-generator,lit-options-utils,lit-shader-options}` | 5 | 14,919 | verified (differential + upstream suite redirected), round 3 |
| `shader-chunk-map.js` | 1 | 5,034 | todo: blocked on C6 (a LilScript class cannot extend the host `Map`); imported from upstream |
| program generators, library, utils (rest of `shader-lib/*.js`, `programs/*`) | 7 | ~83 K | todo (design below) |
| materials | 16 | 265,149 | todo (design below) |
| `shader-pass.js` | 1 | 6,178 | verified (differential + upstream suite redirected) |
| `camera-shader-params.js` | 1 | 10,402 | converted (suite redirected; differential equal except the internal hash value, see below) |

## Tools

- `scripts/lanes/shaderlib/upstream.mjs`: every lane tool reads upstream from `TARGET` (v2.24.3). While
  `main` still pins v2.24.2 in the submodule, the release's `src/` is extracted once with `git archive`
  into `.tmp/upstream/v2.24.3/src`, so the shared submodule checkout is never moved. Override with
  `SHADERLIB_UPSTREAM=<tag>`.
- `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node test/lanes/shaderlib/leaves.test.mjs
  [--effort N] [--no-suite]` builds `test/lanes/shaderlib/leaves.entry.lil` (the hand-written ports not
  yet wired into the package), runs the differential against upstream, then the unchanged upstream suite
  with those files redirected (`test/redirect-loader.mjs`) and compares every test with
  `test/upstream-baseline.json`. Last run (round 3, 8 files redirected): 5,717 differential checks
  equal, 1,540 hash classes equal; suite 4,815 tests, 0 failed, 44 pending, identical to the baseline
  (117 s). The leaves build at `--effort 16` is 9,104 B raw, 3,456 B gzip.

- `node scripts/lanes/shaderlib/gen-chunks.mjs [--check]` regenerates `src/shaderlib/chunks/**` from the
  upstream submodule. It imports every upstream chunk module in Node, so the strings are upstream's exact
  values; it never hand-copies. Output: one module per upstream chunk directory
  (`chunks/glsl/lit-frag.lil` ← `glsl/chunks/lit/frag/*.js`, 56 modules), `chunks/<lang>/collections.lil`,
  and `chunks/manifest.json` (upstream `file#binding` → module + name). `--check` fails on drift, so an
  upstream bump shows up as a diff.
- `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node test/lanes/shaderlib/chunks.differential.mjs
  [--effort N]` compiles all chunk modules through one entry and compares every one of the 538 upstream
  bindings and 511 collection entries (names, order, code) with upstream. Last run: all identical at
  `--profile dev` and `--effort 12` (build 18.3 s).

## Data layout

### Chunks (done)

- Each chunk is `export const string <name>` with the name upstream's collections (or, outside them,
  upstream's importers) give it, so other lanes import the same names: `import { litMainPS } from
  "../shaderlib/chunks/glsl/lit-frag"`. GLSL and WGSL share names, so cross-language users alias.
- The three WGSL chunks that interpolate other chunks (`compute-gsplat-*-indirect-args`) are
  concatenations of the chunk constants (plain `string`, see C1), not copies.
- Each upstream collection object (`shaderChunksGLSL`, `composeChunksWGSL`, ...) is two parallel const
  arrays, `shaderChunkNamesGLSL: string[]` and `shaderChunkCodeGLSL: string[]`, in upstream key order
  (`ShaderChunkMap.add` iterates `Object.entries`, so the order is observable through the map).
  Registering defaults is one indexed loop, no object bag.
- `chunk-validation.js` is a Debug-only table; it ports with `ShaderChunks.registerValidation` and is
  stripped from release like upstream.

### Chunk maps (API edge)

`ShaderChunkMap extends Map<string, string>` is public: users `set('litMainPS', code)`, read `key`,
`copy`, `add(object)`. It stays a real `Map` subclass with string keys (open world observes `instanceof
Map`, iteration order and `size`). Internally:
- The dirty flags are `bool` fields; the `key` string is built only when `_keyDirty`, as upstream.
- Generation no longer copies the whole engine map (`new Map(engineChunks)` per shader, ~330 entries):
  lookup is a two-level overlay (user map, then engine map). That needs the preprocessor to accept an
  include resolver instead of a `Map`; request R1 to the graphics lane. Until then, copy as upstream.

### Enums (internal ints; strings converted once at the API edge)

Upstream exposes these as strings; setters convert once, getters return the upstream string.
- `enum ReflectionSource: int { None, EnvAtlas, EnvAtlasHQ, CubeMap, SphereMap, Planar }`
  (`REFLECTIONSRC_*`, strings upstream).
- `enum AmbientSource: int { Constant, AmbientSH, EnvAtlas }` (`AMBIENTSRC_*`).
- `enum TextureEncoding: int { Linear, Srgb, Rgbm, Rgbe, Rgbp, Xy, Xyz }` (texture `encoding` strings);
  `ChunkUtils.decodeFunc/encodeFunc` become `match` over it returning const strings; the public static
  methods keep string in/out.
- `enum FogType`, `enum DitherMode`, `enum ParallaxMode`, `enum DetailMode` (`FOG_*`, `DITHER_*`,
  `PARALLAX_*`, `DETAILMODE_*` strings). These live in the shared scene constants once the integrator
  converts `scene/constants.js`; until then this lane declares private `enum X: int` with a
  `fromAbi(string)` at the edge.
- Already int upstream, used as is from the shared constants: `BLEND_*`, `SHADER_*` passes, `SHADERDEF_*`
  (a `flags enum`), `TONEMAP_*`, `GAMMA_*`, `FRESNEL_*`, `SPECOCC_*`, `CUBEPROJ_*`, `LIGHTSHAPE_*`,
  `SPRITE_RENDERMODE_*`, `SHADERLANGUAGE_*`.
- `enum TexSlot: int` for the 27 standard-material maps in upstream's `_defineTex2D` order (Diffuse,
  Specular, Emissive, Thickness, SpecularityFactor, Normal, Metalness, Gloss, Opacity, Refraction,
  Height, Ao, Light, Msdf, DiffuseDetail, NormalDetail, AoDetail, ClearCoat, ClearCoatGloss,
  ClearCoatNormal, Sheen, SheenGloss, Iridescence, IridescenceThickness, Anisotropy,
  DiffuseTransmission, DiffuseTransmissionColor). Upstream's `_matTex2D` Map (name → channel count)
  becomes a const `Int8Array`-style table indexed by slot.
- Channel swizzles (`'g'`, `'rgb'`, `'aaa'`) are a packed `int` (count in bits 0-2, 2 bits per
  component). The GLSL text (`.g`, `.rgb`) is a const table lookup at generation time only.

### Material options and variant keys

Upstream builds a string per `getShaderVariant` miss: `standard.generateKey` concatenates every option
key + value (~150 props, plus `LitOptionsUtils.generateKey` over ~70 lit props, sorted), then
`hashCode`s it. It is the hottest path on scene changes.

Native shape:
- `StandardMaterialOptions` and `LitShaderOptions` stay public classes with upstream's field names
  (users read them in `onUpdateShader`, `LitMaterial` and custom generators; tests spy
  `standard.generateKey`). Internally the builder writes a `struct StdKey` of int words in the same
  pass: `flags` bitsets (one bit per bool option), per-slot words (uv 3 bits, transform id, channel code,
  vertex-color channel, identifier slot 5 bits), and small ints (pass, blend, fog, tonemap, gamma,
  fresnel, cubeProj, nineSliced, clustered shadow type, area-light shapes, light-mask, defines hash,
  shaderChunks key hash, lights key hash).
- `generateKey(options)` returns the hash of those words when `options` is the shared
  `optionsContext`/`optionsContextMin` and nothing replaced it (`onUpdateShader` absent); otherwise
  (user options, a patched `generateKey`, an `onUpdateShader` callback that may write any field) it
  falls back to upstream's string algorithm, so the key equality upstream guarantees is preserved.
  The key string is built only on that fallback path; debug builds still attach the string.
- The `lights` key keeps upstream's slot-indexed semantics (`i:light.key`), as int pairs.
- `ProgramLibrary` caches stay `Map`s keyed by the combined numeric key (public `processedCache` and
  `definitionsCache` stay observable); the `${generationKey}#${processingKey}` string is replaced by an
  int pair folded into one number where the scene lane's processing key allows it.

### Program generation

- `LitShader` keeps its public observable products (`vshader`, `fshader`, `attributes`, `vDefines`,
  `fDefines`, `includes`, `chunks`) because `shader:generate` hands the definition to user code.
  Internally define-setting is a straight-line sequence of `match`es over the int options, define names
  are const strings, and values come from const tables (`ditherNames`, `tonemapNames`, ...).
- `standard._addMapDefines` builds ~12 strings per map from `propName` today (`${propName}Map`,
  `STD_${CAPS}_TEXTURE_UV`, ...). Natively each slot has a const record of its define names
  (`StdSlotNames[slot].textureUv`, ...) generated once, so no per-call string building except the uv
  expression, which is cached per (uv, transform, parallax) triple.
- The output GLSL/WGSL is byte-identical by construction (same chunks, same defines, same order of
  `Map.set` calls, same preprocessor). The differential test below checks it.

### Materials

- `Material` (base, 59 KB): render state stays in `BlendState`/`DepthState` (graphics lane). Bool and
  int fields are typed; `parameters` stays a public object (users read/write it). `meshInstances` stays a
  `Set` (public); the variant cache `variants` stays a public `Map`.
- `StandardMaterial` (110 KB): its ~250 dynamic `Object.defineProperty` accessors (`_defineTex2D`,
  `_defineColor`, `_defineFloat`, `_defineFlag`, `_defineObject`) become a struct-of-arrays per material:
  `maps: Texture?[27]`, `mapUv: Int8Array(27)`, `mapChannel: Int8Array(27)`, `mapTransform:
  Float32Array(27*6)` (tiling, offset, rotation), `vertexColor: Uint8Array(27)`, plus typed fields for
  colors and floats. The public accessors are explicit class getters/setters over those slots (one line
  each, written by a generator into one module so they stay uniform). Setters do the same dirty
  bookkeeping as upstream (`_dirtyShader` when a map toggles presence, uniform-only when a value changes)
  so recompiles happen at the same moments.
- Uniform upload (`_updateProperties`, `material-uniform-buffer-layout.js`): properties are a const
  table (`MaterialProperty` rows) and conversions a `match` over a `Convert` enum writing into a shared
  `Float32Array`, instead of closures (`convertColorToLinear` etc.). Compare-and-copy into the uniform
  buffer; no allocation per frame.
- `ShaderMaterial`, `LitMaterial`, options builders, validator, debug: ported after `StandardMaterial`
  shares their helpers.

### `ShaderPass` and `CameraShaderParams` (done)

Constants the leaves need live in `src/shaderlib/scene-constants.lil` (`ShaderPassIndex`, `LightType`,
`Gamma`, `Tonemap`, `FogType`, the name tables) until the shared constant modules land (R2). Upstream
modules owned by other lanes come through `src/shaderlib/upstream.lil` (`DeviceCache`, external import).

- `ShaderPassInfo` fields (`isShadow`, `isForward`, `lightType`, `shadowType`, user options via
  `Object.assign`) stay public; flags are `bool`s, `lightType`/`shadowType` ints. `passesIndexed` is the
  hot lookup (int index), unchanged.
- `CameraShaderParams.hash` becomes a hash of packed ints (gamma, tonemap, fog enum, flag bits, scene
  texture ids) instead of hashing a template string; the `defines` Map and its insertion order stay
  as upstream. `sceneTextures` is public as a string array, stored internally as `SceneTexture` ids.

## Internal API (what other lanes may call natively)

Stable now:
- `src/shaderlib/chunks/{glsl,wgsl}/<dir>.lil`: every chunk as `const string` under upstream's name.
- `src/shaderlib/chunks/{glsl,wgsl}/collections.lil`: `shaderChunkNames{GLSL,WGSL}` /
  `shaderChunkCode{GLSL,WGSL}`, and the same pairs for `compose`, `particle`, `gsplat`. The framework
  lane's `AppBase` registers defaults by iterating these (replaces `ShaderChunks.get(...).add(obj)`).
- `shader-chunks.lil`: `chunksOf(device, language?)` (= `ShaderChunks.get`), `registerValidation`.
- `get-program-library.lil`: `getProgramLibrary(device)`, `setProgramLibrary(device, library)`.
- `shader-generator.lil`: `definesHash(Map<string, JsValue>) -> int`, upstream's value exactly.
- `lit-options-utils.lil`: `generateKey(options)`, `generateLightsKey(options)` (string keys; the int
  key path replaces them on the common path later).
- `hash.lil`: `hashCode(string?)`, `hashText(hash, text)`, `hashStep(hash, word)` (core's `hashCode`
  until the integrator converts `core/hash.js`).

Planned (signatures fixed when converted; other lanes import from `src/shaderlib/index.lil`):
- `Material`: `getShaderVariant(params)`, `prepareForRender(device, scene)`, `setParameters(device,
  restore?)`, `updateUniforms(device, scene)`, `clearVariants()`, `meshInstances`, `blendType`,
  `blendState`, `depthState`, `cull`, `frontFace`, `stencilFront/Back`, `transparent`, `id`.
- `ShaderPass.get(device)`, `ShaderPassInfo.{index,isShadow,isForward,defines}`.
- `CameraShaderParams`: setters + `hash: int`, `defines`.
- `ShaderUtils.createShader`, `createShaderFromCode`, `getCoreDefines`, `processShader`;
  `getProgramLibrary(device)`, `setProgramLibrary`.

## Dependencies on other lanes (imported from upstream until converted)

`platform/graphics/*` (graphics: `Shader`, `BlendState`, `DepthState`, `DeviceCache`,
`ShaderDefinitionUtils`, `ShaderProcessorOptions`, `UniformBufferFormat`, `BindGroupFormat`,
preprocessor), `core/*` (integrator: `hashCode`, `MapUtils`, `Debug`, math `Color`/`Vec2`/`Vec4`),
`scene/constants.js` (integrator), `scene/light-mask.js`, `scene/renderer/*` (scene), `framework`
asset handlers (`_assetReferences`, framework). All as external imports of the upstream module, never
copies.

## Conversion order (leaves first)

1. Chunks + collections (done, generated).
2. Done (rounds 2–3): `chunk-utils`, `shader-pass`, `camera-shader-params`, `shader-chunks`,
   `get-program-library`, `lit-shader-options`, `lit-options-utils`, `shader-generator`.
3. Converted (rounds 4–5): `shader-chunk-map` (native, extends the host `Map`; C6 resolved), `chunk-validation`,
   `program-library`, `shader-utils`, `material-property`, `material-uniform-buffer-layout`,
   `standard-material-options`, `lit-material-options`, `shader-generator-shader`, `lit-shader`, `lit`,
   `particle`, `standard`, `material` (sealed, virtual `copy`/`update`/`updateUniforms`/`getShaderVariant`/
   `getUniformBufferProperty`/`destroy`), `shader-material`, `lit-material`, `lit-material-options-builder`,
   `default-material`, `material-debug`, `standard-material-{parameters,textures,map-transforms,validator,
   options-builder}`.
4. Converted (round 5): `standard-material` (109,680 B). Typed backing fields for all 272 slots (generated by
   `scripts/lanes/shaderlib/gen-standard-material.mjs` between markers in the `.lil`, with `resetBacking`), explicit
   typed accessors for the colors and uniform floats (`defineColor`/`defineFloat`, `Dirty` int rule), and one
   table-driven setter (`PropSpec` with `ShaderRule`/`SetHook` int enums) for maps, flags and objects. That leaves
   every non-chunk file in the lane converted.
5. Next: the program-source differential (StandardMaterial/LitMaterial option matrix, vshader/fshader bytes equal),
   which moves the 26 converted files to `verified`; then the chunk redirect (532 generated files, R7b); then drive
   JsValue down in `standard-material` (171), `material` (150) and the options builder (78) by giving
   `MaterialProperty` a `Convert` enum and typed `Material._updateProperties`.

## Tests, differential and benchmarks

- Upstream tests touching this lane (61 test files reference it, among them `test/scene/shader-lib/*` (16),
  `test/scene/materials/*` (5), `camera-shader-params`, particle material, render passes) run with the
  lane redirected once `scripts/test-upstream.mjs` supports per-lane redirect.
- Chunks: `chunks.differential.mjs` (above).
- Programs: `programs.differential.mjs` (round 6, runs on the leaves build). Seeded `StandardMaterial` /
  `LitMaterial` settings (maps with uv set, channel, rotation, tiling; vertex colors; flags; blend, dither,
  parallax, detail, specular-occlusion, fresnel; cube/sphere/env maps; nine-slice), × shader pass (forward,
  prepass, shadow, pick, depth pick) × object defines × 9 vertex formats × 14 light lists (shadow types,
  cascades, falloff, shapes, cookies, masks) × camera shader params. A quarter of the settings replay an
  earlier one on fresh materials. Both sides' processed `vshader`/`fshader`/`attributes`/`defines` must be
  byte-identical, and two settings share one shader upstream ⇔ they share one here. Modes: GLSL
  non-clustered (default), `--clustered`, `--webgpu` (null device flagged WebGPU, WGSL path, clustered).
  Round 6: 22,000 settings over seeds 1, 99, 20261129 in the three modes, 0 differ. It found one bug:
  `LIT_FRESNEL_MODEL` came out empty for SCHLICK (R8). The harness mirrors chunks that scene-lane code
  (`lights-buffer.js`) adds to upstream's `ShaderChunks` at runtime into ours; in the package that code
  calls ours directly.
  Not covered yet: user chunk overrides (`material.shaderChunks`, so `chunk-validation`), particle,
  `ShaderMaterial`/`shader-generator-shader`, uniform upload.
- Benchmarks (`benchmarks/lanes/shaderlib/`): `getShaderVariant` cache-hit and key-miss rate on 10k
  materials, `generateKey` for the shared options, cold program generation for 200 variants,
  `StandardMaterial.update()` + uniform upload for 10k materials.

## Compiler issues

Workarounds for C3–C5 are in the converted leaves; each goes away when the language gains the form.

- **C1. Required const evaluation of string concatenation costs ~25 steps per character.**
  `export const string b = "\n" + a + "...";` with `a` ~770 chars and a 4,372-char result needs
  `[language.const_evaluation] steps` ≥ 114,688 (default 65,536 fails with "const exact scalar
  evaluation exceeded its bound"). Repro: `src/shaderlib/chunks/wgsl/gsplat.lil` with `const`. Workaround:
  the 3 concatenated chunks are plain module `string`s.
- **C2. A private `const string` used by a function and inside a public const array is emitted twice.**
  ```
  const string longA = "0123…xyz" /* 108 chars */;
  export const string[] codes = [longA, ""];
  export string first() { return longA; }
  ```
  `--effort 12` emits the literal once for `first` and again inside the frozen `codes` array. With an
  exported `longA` (no function use) it is shared. Cost here: the all-chunks differential bundle is
  1,657,205 bytes for 876,816 bytes of unique escaped strings; 369 chunks (740,604 bytes raw) appear twice.
  In the engine this hits every chunk that is both in a collection and imported directly by a
  generator. Brotli hides most of it (repeats within the window); raw and gzip pay.

- **C3. Classes have no static members.** Upstream's public statics (`ChunkUtils.decodeFunc`,
  `ShaderPass.get`, later `ShaderChunks.get/registerValidation`, `ProgramLibrary` statics) are installed
  at module init as `(Class as JsValue).name = (...) => fn(...)`. That keeps a dynamic property write and
  a closure per static, and in closed world the compiler cannot drop an unused static. Repro:
  `export class A { init() {} } export constructor A; void install() { (A as JsValue).f = () => 1; } install();`
  wants `static int f() { return 1; }`.
- **C4. Classes have no getter/setter members.** Public accessors (`CameraShaderParams.hash`, `.defines`,
  `.fog`, `.clipPlanes`, ... 13 of them; `StandardMaterial` will need ~250) are defined with
  `Object.defineProperty` on `(Class as JsValue).prototype` with `this`-typed closures. Internals call the
  typed methods directly, so the hot path is static, but each accessor costs a descriptor literal and two
  closures in the bundle, and property access from LilScript callers goes through `JsValue`.
- **C5. No spelling for the empty value of a `flags enum`.** `const CameraFlags none =
  CameraFlags.SrgbRenderTarget ^ CameraFlags.SrgbRenderTarget;` is the workaround (language docs say zero
  is valid, but there is no `CameraFlags.none`/`CameraFlags()` literal, and `.from(0)` is optional-typed).

- **C6. A class cannot extend the host `Map`.** `ShaderChunkMap extends Map` is public (users call
  `set`/`get`, iterate, test `instanceof Map`). `extern class Map { init(); ... }` is shadowed by the
  builtin generic (`type Map expects 2 type arguments`), `extern class Map<K, V>` and
  `extends Map<string, string>` give "`extends` requires a class type", and an extern class cannot take
  another host name. Overriding `set`/`delete`/`clear` also needs `super.set(...)`, which does not parse
  ("expected `(` after `super`"). Repro:
  ```
  export class M extends Map<string, string> {
    init() { super(); }
    M set(string k, string v) { super.set(k, v); return this; }
  }
  ```
  Workaround: `shader-chunk-map.js` stays upstream (external import in `src/shaderlib/upstream.lil`);
  `ShaderChunks` constructs it as a `JsValue`.
- **C7. `T[]` has no `sort`.** `string[] names; names.sort(cmp)` gives "array has no member `sort`".
  Workaround: `src/shaderlib/sort.lil` (insertion sort; only short name lists on cache misses).
- **C8. A `string?` class field initialized to `null` is not an own property.** `export class O {
  string? e = null; }` emits no `e` property, so `Object.keys(new O())` lacks it, while upstream's
  `reflectionEncoding = null` is an own property that the lit variant key walks. Workaround: those
  three `LitShaderOptions` fields are `JsValue = null`. (Possibly intended by the unified-absence
  rule; then the contract needs a spelling for "own property holding null".)
- **C10. A virtual override cannot narrow its result type.** `virtual A copy(A o)` in a sealed base and
  `override B copy(A o)` in `B extends A` gives "a virtual override must preserve its parameter, result ...
  contract". Upstream's `ShaderMaterial#copy` returns the subclass; the port returns `Material` (same object at
  runtime, so JS callers see no difference; LilScript callers need a cast).
- **C11. A statement `match` arm cannot be a block.** `match (hook) { SetHook.A => { f(); g(); }, SetHook.B => h() };`
  gives "expected `:` after record key" (the block parses as a record literal). Workaround: an `if` chain
  (`runHook` in `standard-material.lil`).
- **C12. `new Map<K, V>(iterable)` is refused** ("`Map` constructor expects 0 arguments, found 1"); upstream's
  `new Map(source.userAttributes)` copies by `forEach` instead.
- **C13. `Map` has no `keys()`/`values()`/`entries()` and `for ... of` over a `Map`/`Set` does not check** ("map has
  no member `keys`"). Workaround: `(m as JsValue).forEach(...)`, which also costs a closure per call on
  `StandardMaterial.updateUniforms` (27 maps per material per frame-prepare).
- **C9. R12 forms that do not parse or check yet:** `int(v)` on a `JsValue` ("expected expression";
  R12 lists `T(v)` as the explicit conversion), `v.a?.b` on a `JsValue` ("optional access requires a
  nullable receiver"), and `v.length as int` ("view it as `JsValue` first"; `length` is still typed
  `float`). Workarounds: `as int` views, explicit `!= null` tests, a `float` loop bound.

## Requests to the integrator

- **R0 (scaffolding)**: per-lane redirect in `scripts/test-upstream.mjs` that reads
  `docs/lanes/shaderlib.status.json` (format: `{ lane, upstream, files: { "<path under src/>": { bytes,
  status, evidence? } } }`), `src/shaderlib/index.lil`, and `config/lanes/shaderlib.toml`.
- **R1**: fold C1 and C2 into `docs/compiler-issues.md`.
- **R1b**: fold C3–C5 into `docs/compiler-issues.md` (C3/C4 are the same need as the extras lane's
  extern-class bridge: public class surface the compiler can see).
- **R2**: when `scene/constants.js` is converted, include `ReflectionSource`, `AmbientSource`, `FogType`,
  `DitherMode`, `ParallaxMode`, `DetailMode` as `enum X: int` with `fromAbi`/`abi` string conversion
  (their public values are strings); this lane will then drop its private copies. The ones the leaves
  already need are in `src/shaderlib/scene-constants.lil` (`SHADER_*`, `LIGHTTYPE_*`, `GAMMA_*`,
  `TONEMAP_*`, `FOG_*`, `lightTypeNames`, `gammaNames`, `tonemapNames`, `shadowTypeInfo` names/vsm).
- **R3**: the round prompt asks lanes to start with `node scripts/agent/whereami.mjs` per `AGENTS.md`;
  neither exists on `main` yet.
- **R1c**: fold C6–C9 into `docs/compiler-issues.md`.
- **R4**: when wiring `src/shaderlib/index.lil`, export `ChunkUtils`, `ShaderPass`, `ShaderPassInfo`,
  `CameraShaderParams`, `ShaderChunks`, `ShaderGenerator`, `LitOptionsUtils`, `LitShaderOptions`
  (with `export constructor`) and `getProgramLibrary`/`setProgramLibrary`, and add their upstream files
  (the list `REDIRECTED` in `test/lanes/shaderlib/leaves.test.mjs`) to the package redirect. Until then
  `test/lanes/shaderlib/leaves.entry.lil` is the lane's entry.

- **R5 (package lane build broken)**: `node scripts/build.mjs --lane shaderlib` fails with "a foreign module
  must evaluate after a source initializer; single-file static imports cannot preserve that order" with
  `main`'s own `src/shaderlib/index.lil` (round 5 checked: an empty barrel builds, `main`'s 4-class barrel
  fails). The cause is the lane's `import extern` of upstream graphics modules (`DeviceCache`, `Shader`, ...)
  in `src/shaderlib/upstream.lil`, reached after core's module initializers. Fix either by merging
  `lane/graphics` (it has `device-cache`, `blend-state`, `depth-state`, `debug-graphics`,
  `shader-definition-utils`, null/webgl bind groups and uniform buffers converted) and switching those imports
  to native, or by building the package with split/preserve-modules. Until then the lane's evidence comes from
  `test/lanes/shaderlib/leaves.test.mjs`, which builds `leaves.entry.lil` (externs first) and redirects the 32
  lane files plus `core/debug.js` and `core/tracing.js`.
- **R6**: the barrel now exports `ProgramLibrary`, `ShaderUtils`, `createShader`, `createShaderFromCode`,
  `StandardMaterialOptions`, `Material`, `ShaderMaterial`, `LitMaterial`. `StandardMaterial` stays upstream
  (it extends the redirected `Material`).

- **R7 (23 suite tests fail after merging `main` 0e1b649, same with or without this lane's round-5 change)**: the
  tests stub `Debug.assert` / use `DeviceCache` from the redirected core, while the upstream graphics modules the
  bundle reaches through `import extern` (buffers, render passes, frame graph, DynamicSky's cache) most likely resolve
  their own imports to upstream's originals (the loader's "externals import upstream originals" rule), so the
  stubs and caches split: `buffer-upload` (6), `render-pass` (9), `frame-graph` (1), `dynamic-sky-effect` (7, "onCreate
  is not a function"). Either redirect `core/debug.js` for those originals too, or merge
  `lane/graphics` so the externs go away. Until then the lane's gate is "no failure beyond these 23"
  (`.tmp/shaderlib-leaves/suite-nosm.json` vs the redirected run).
- **R7b (chunk redirect)**: the 532 chunk files are `export default` modules; the redirect config needs a
  `defaults: { "<file>": "<build export name>" }` map (or per-file names) so `export { x as default }` can be
  served. The generated collections already export every chunk under upstream's name.
- **R6 update**: the barrel now also exports `StandardMaterial` (native).

- **R8 (bug in `src/constants/scene.lil`)**: `fresnelNames = idxObj(["NONE", "SCHLICK"])` maps 1 → SCHLICK, but
  upstream keys it by value: `{ [FRESNEL_NONE = 0]: 'NONE', [FRESNEL_SCHLICK = 2]: 'SCHLICK' }`, so any reader
  gets `undefined` for SCHLICK. The lane no longer reads it (`lit-shader.lil` has a `fresnelName(int)`); fix the
  table or drop it (it is not a public export). The other `*Names` tables the lane reads match upstream.

## Requests to other lanes

- **graphics (R1)**: let the preprocessor take an include resolver (or two maps, user then engine)
  instead of one `Map`, so `LitShader` stops copying ~330 engine chunks into a fresh `Map` per generated
  shader.

## Integrator notes

- **29 Nov, round 3: merged `8eedfac`.** Two integration fixes on `main`: `lilscript.toml` now has
  `[host.javascript] HostMap = "Map"` (C6 workaround), and the entry imports `./shaderlib/upstream.lil` first,
  because single-file delivery hoists foreign imports and refused them after source initializers. The test loader
  now resolves what the bundle's upstream externals import to the upstream originals (they otherwise cycle back
  into the half-evaluated bundle: TDZ on `SEMANTIC_POSITION`). Full suite green with 93 files redirected.
