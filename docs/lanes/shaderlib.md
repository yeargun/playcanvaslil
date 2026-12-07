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
- Release chunk text (round 10): upstream's release builds rewrite every `/* glsl */`/`/* wgsl */` template with
  `processShaders` (utils/plugins/esbuild-transform-pipeline.mjs: comments, blank lines and 4-space indents
  removed), so `playcanvas.min.mjs` ships 588,032 chars of chunk text where the sources have 855,770 (−31 %).
  `gen-chunks.mjs` now emits both texts, `SHADER_CHUNKS_RELEASE ? <release> : <source>`, under
  `define bool SHADER_CHUNKS_RELEASE = false;` in each chunk module. The release text is read from a copy of
  the release tree transformed by upstream's own `applyTransforms` (`upstreamReleaseShaderLib()` in
  `upstream.mjs`), never re-implemented. The define folds at compile time and the dead text is dropped
  (checked: no source-only comment survives in a release build). `chunks.differential.mjs --release` builds
  with the define set and compares with the transformed upstream: 538 bindings + 511 entries identical, same
  as the source mode. Tests keep the source text (the upstream suite and snapshots read it); published builds
  need the define (request R11).
- `node scripts/lanes/shaderlib/literals.mjs <ours.mjs> <original.mjs> [--min N] [--top N]`: string and
  template literals only one bundle has, largest first. Used for the size-row attribution below.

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
  Registering defaults is one indexed loop, no object bag (`ShaderChunkMap#addChunks(names, code, override)`).
  The public objects (`shaderChunksGLSL`, ... 8 in all) are built once at load from those tables by
  `chunk-collection.lil` (`Object.create(Object.prototype)` + indexed stores, upstream key order), because apps,
  `test/device.mjs` and still-upstream callers (`AppBase`, particle/gsplat systems, `RenderPassCompose`) hand them
  to `ShaderChunkMap#add`. Round 9: the 8 collection files are redirected in the lane gate.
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
  lane's `AppBase` registers defaults with `chunksOf(device, lang).addChunks(shaderChunkNamesGLSL,
  shaderChunkCodeGLSL)` (replaces `ShaderChunks.get(...).add(shaderChunksGLSL)`; same for particle/gsplat
  systems and `RenderPassCompose` with `override = false`). The objects `shaderChunksGLSL`, ... stay for JS callers.
- `shader-chunks.lil`: `chunksOf(device, language?)` (= `ShaderChunks.get`), `registerValidation`.
- `get-program-library.lil`: `getProgramLibrary(device)`, `setProgramLibrary(device, library)`.
- `shader-generator.lil`: `definesHash(Map<string, JsValue>) -> int`, upstream's value exactly.
- `lit-options-utils.lil`: `generateKey(options)`, `generateLightsKey(options)` (string keys; the int
  key path replaces them on the common path later).
- `standard-material.lil`: `setEnvLighting(JsValue envLightingClass)`. The scene lane (owner of
  `scene/graphics/env-lighting.js`) calls it once from its barrel; `StandardMaterial#prefilteredCubemaps`
  uses it to build the atlas. Not imported from upstream because that module's closure holds `ShaderPass`
  and the program library (two registries, integrator round-4 rule).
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
5. Round 6–8: the program-source and material differentials moved every non-chunk file (33, 395,530 B) to
   `verified`. Round 8 also typed the uniform path: `enum Convert: int` in MaterialProperty, matched by a module
   `writeUniform` (StandardMaterial's `writeStandardUniform` reads through typed reader slots),
   `Set<MaterialProperty>`/`Map<MaterialProperty, JsValue>` walked with typed for-of (no per-prepare closures),
   native `DepthState`. JsValue (native-audit) shaderlib 1,000 → 958: material 150 → 126, standard-material
   173 → 143.
6. Round 9: the 8 collection files export their objects natively (`chunk-collection.lil`, test entry only: in the
   barrel they would keep 855K chars of chunk text in every build) and are redirected in the gate; the
   differentials register our own collections, so program generation runs on our chunk data.
   `ShaderChunkMap#addChunks(names, code, override)` is the native registration path. Ledger: 497 / 565 files
   verified (1,177,544 B); the 68 todo are chunk files other upstream code (gsplat, radix sort, lightmapper,
   scene-depth-reader) or upstream tests import by path, so tests there still load upstream's module (R7b).
7. (was 5) Next: the program-source differential (StandardMaterial/LitMaterial option matrix, vshader/fshader bytes equal),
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
- Materials (round 8): `materials.differential.mjs` (GLSL and `--webgpu`: ShaderMaterial programs, LitMaterial
  option fields and user chunks, StandardMaterial user chunks through `chunk-validation` and the lit shader,
  particle generator, Material state, material-debug) and `materials-api.differential.mjs` (MaterialProperty and
  converters, uniform-buffer layouts, StandardMaterialValidator, parameter/texture tables, map transforms,
  default material), sharing `diff-harness.mjs`. `SHADERLIB_BUILD` picks the build (default the leaves build).
  Round 8: 43,059 + 43,072 + 27,979 checks, 0 differ. They found 9 bugs, all fixed: chunk-validation version
  parsing, 4 missing `Debug.assert`s in shader-utils, validator enum/halfExtents checks, default-material
  DeviceCache asserts, unknown `blendType` assert + TypeError, the duplicate-uniform assert and null-texture
  throw in the layout, and three generation-key fields that must keep JavaScript `||`/`undefined` values
  (`useDualSourceBlending`, `lightMapEnabled`, `useAo`). The harness calls `Preprocessor.run('')` before each
  side: upstream's global `KEYWORD` regex keeps `lastIndex` after a failed run (an upstream bug).
  `MaterialProperty` is internal, so its check compares upstream's own fields (ours adds `kind`/`slot`).
- Collections (round 9): `collections.differential.mjs`: the 8 exported objects against upstream's modules (keys in
  order, values, plain prototype, `ShaderChunkMap#add` with and without override, map key): 559 checks, 0 differ.
- Gate alignment (round 9): after the merge, graphics' native `UniformBufferFormat` resolves uniforms through the
  device scope cast to its native `ScopeSpace`, planting native `ScopeId`s in the upstream device's scope; in a build
  that does not export `ScopeId` they are dissolved (no `setValue`), and `lit-ambient.test.mjs` failed in
  `Material#_setScopeParameter`. The leaves entry now exports and redirects `ScopeId`, `ScopeSpace` and `Texture`
  (the validator tests `instanceof` the native `Texture`) as the package does.
- Benchmarks: `benchmarks/lanes/shaderlib/materials.bench.mjs` (upstream = shipped `playcanvas` 2.24.3
  `build/playcanvas.mjs`, debug stripped; ours = the leaves build on the upstream src device, which runs the
  device-side work in its debug flavour, so the comparison is conservative). Cases: `update` (property writes +
  `update()` on 2,000 materials), `setParameters` (uniform upload of those), `variantHit` (1,000 cached
  `getShaderVariant`), `variantMiss` (20 new settings: options, generation, processing).
  Round 9 (node v26.13.0, 5 procs per side × 15 rounds, leaves build r9), lane/upstream, median and min ratio:
  `update` 0.377 / 0.488, `setParameters` 0.35 / 0.339, `variantHit` 1.096 / 0.948, `variantMiss` 0.39 / 0.394.
  `variantHit` is the borderline row (median loses, min wins): options build + key + library lookup per call;
  next round profiles it (standard-material-options-builder still goes through JsValue).
  Round 11 (same setup, Mac loaded by a parallel compile), after typing the graphics natives: `update` 0.501 / 0.614,
  `setParameters` 0.33 / 0.313, `variantHit` 0.928 / 0.937, `variantMiss` 0.369 / 0.349. Every row wins.
- Size attribution (round 10, round 9's row bundles, `literals.mjs`, literals ≥ 40 chars): ours has 85 literals
  (15,610 B) the original lacks, the original 14 (11,124 B). (1) Shader text: graphics'
  `src/graphics/shader-chunks.lil` (gles3/webgpu/shared/half-types) is the source text, upstream ships it
  release-compacted: ~8.8 K vs ~7.4 K (graphics, same define approach: request G-ReleaseChunks). (2) Debug
  text upstream strips: 50+ messages. This lane's own (`Material.chunks has been removed`, `Material#shader
  was removed`, emissive-map warning, anisotropy deprecation, `ShaderUtils.createShader` asserts, ...) went
  through `publicDebug.*` / `(Debug as JsValue).*` or core's `debugWarnOnce`/`debugDeprecated`, none of them
  `debug` declarations, so `strip_debug` kept them. Round 10 routes every Debug call in `src/shaderlib`
  through `debug` declarations in `src/shaderlib/debug.lil` (`deprecated`, `removed`, `warn`, `warnOnce`,
  `error`, `errorOnce`, `assert`, forwarding to the public `Debug`, so development builds and the upstream
  suite still observe upstream's calls). The rest (~4 K: `Texture#...`, `BlendState#setAttachment`,
  `uSceneDepthMap`, `UniformBuffer#upload`) is graphics' code calling core's helpers, which are plain
  functions: request R12 makes them `debug` declarations for every lane.
- Size (round 11): 1.194 / 1.250 / 1.191, ours +194,368 / 55,859 / 46,299 B vs terser +162,742 / 44,701 / 38,871
  (round 10: +198,020 / 56,270 / 46,936). The lane now builds graphics' natives directly (`DeviceCache`, `Shader`,
  `ShaderProcessorOptions` through `processing-options.lil`, the uniform-buffer and bind-group formats in
  `material-uniform-buffer-layout.lil`, `UniformBuffer`/`BindGroup`/`BlendState` fields typed in `Material`), so
  `upstream.lil` keeps only `ShaderDefinitionUtils` and `Texture` as dynamic values for this lane (G-NativeAPI), plus
  `Shader`/`BindGroupFormat`/`BindUniformBufferFormat` for four graphics files that import them from here (672 B raw of
  the row). −3,652 / −411 / −637 B. The remaining ~31 K raw is code; splitting it by lane is still open.
- Size attribution by file (round 12, `node scripts/lanes/shaderlib/attribute.mjs [group] [--reuse] [--top N]`): builds
  the size-group entry at release effort with source maps (773 s on the loaded Mac) and credits every generated
  byte to the source of its mapping segment; the original side is esbuild's metafile of the same 29 names on the
  release tree (`.tmp/original-src`, minified, `bytesInOutput` per upstream file). Round 11 code: ours 219,124 B,
  esbuild 196,097 B. By area (ours / esbuild): shaderlib 91,388 / 83,150 (+8,238), graphics 41,105 / 60,627
  (upstream also pulls render-target, render-pass, reproject-texture, env-lighting), core 34,013 / 33,700,
  constants 6,238 / 9,358, and 45,970 B unmapped on our side (class field initializers and module glue, which
  esbuild credits to each file). By file the one large excess is `standard-material.lil`, 31,129 B vs
  `standard-material.js` 22,094 (+9,035): every map's eight backing fields (27 maps, generated) are written twice,
  as class field initializers and again in `resetBacking`, ~7 K each, where upstream builds both from one
  `_props` loop. The per-map fields are only ever read through string keys (`material[`_${p}MapTiling`]`,
  `me[spec.backing]`), so they buy no speed either. Other per-file deltas are small (material 9,653 / 9,486,
  lit-shader 9,041 / 10,777, options builder 6,756 / 8,330, standard 6,456 / 6,753). Graphics' own: texture
  11,210 / 9,257, preprocessor 8,672 / 6,505. Enum validators from `X.from(int)` are 12 functions, 1,062 B (C17).
  Next fix (planned): one typed `TexSlot` per map (texture, tiling, offset, rotation, uv, channel, vertex color,
  vertex color channel) in an array indexed by the map number of `standard-material-tex-options.lil`, created and
  reset by one loop; accessors close over the map number; `StandardMaterialMapTransforms` keeps its state in flat
  typed arrays by map number instead of string-keyed `Map`s. Nothing outside the materials reads the private
  `_<name>Map*` fields (upstream `src/` and `test/` checked).
- Round 12 bench (min ratio lane/upstream), after typing `StandardMaterialOptionsBuilder` (options, material and
  camera params typed, per-map loop over a precomputed table, `TexKind` enum instead of name compares; JsValue
  78 → 56 in the file): `variantHit` 0.935 → 0.825, `update` 0.489, `setParameters` 0.352, `variantMiss` 0.353.
- Materials API differential (round 11): `[material layout]` shows 901 of 4,019 checks differing, not 12: the same
  graphics difference (native `BindTextureFormat` own fields, G-Include), present unchanged on the round 10 commit
  rebuilt against this `main`, so round 10's count was taken before main's natives reached every layout.
- Size (round 10, after merging `main` round 7 and this round's changes): 1.217 / 1.259 / 1.207, ours
  +198,020 / 56,270 / 46,936 B vs terser +162,742 / 44,701 / 38,871. Worse than round 9 (+172,670) because main
  switched `Shader`, `ShaderProcessorOptions` and `BindGroupFormat`/`BindTextureFormat`/`BindUniformBufferFormat`
  in `upstream.lil` from upstream externals (which the row did not count on our side) to graphics' natives,
  now in the bundle; the only externals left are `view-textures`, `render-pass-shader-quad`,
  `frame-pass-color-grab`, `frame-pass-depth-grab`. This lane's own debug messages are gone from the bundle
  (none of round 9's `Material.*`/`StandardMaterial#anisotropy`/`ShaderUtils.createShader` strings remain).
  Literals only ours: 81 (20,069 B), only the original: 12 (10,920 B), net +9.1 K, all graphics: shader-chunk
  source text (G-ReleaseChunks, ~7 K) and messages through core's non-`debug` helpers (R12, ~4 K). The other
  ~26 K is code; next round splits it by lane (graphics natives vs src/shaderlib) with a graphics-only row.
- Size (round 9, the lane's size-group row): 1.061 / 1.08 / 1.03 (raw / gzip / brotli) vs the best original
  (terser): ours +172,670 / 48,298 / 40,037 B over the externals, terser +162,742 / 44,701 / 38,871. Was 1.88 /
  1.68 / 1.63 with the collections in the barrel (they keep all 855K chars of chunk text alive in a closed
  world), so the barrel does not export them. Still a loss. The bundle's 105 long literals (185,788 chars) are
  mostly code blocks and graphics' error/warning strings pulled in through native Texture/UniformBufferFormat;
  attributing them (ours vs the externals upstream counts) is next round's first task.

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
- **C13 (retired round 8): typed `for (K k, V v of map)` and `for (T x of set)` now compile.** Old note:
  `Map` has no `keys()`/`values()`/`entries()` and `for ... of` over a `Map`/`Set` does not check** ("map has
  no member `keys`"). Workaround: `(m as JsValue).forEach(...)`, which also costs a closure per call on
  `StandardMaterial.updateUniforms` (27 maps per material per frame-prepare).
- **C14. A sealed-class virtual overridden in a subclass crashes the bundle at load** ("Cannot access 'a'
  before initialization"; the integrator's issue 20). Hit by an overridden `Material._writeUniform`;
  workaround: a module function `writeUniform(Material, MaterialProperty, Float32Array, int)` that StandardMaterial
  replaces through a typed writer.
- **C15. A `JsValue?` cannot be interpolated in a template string**; workaround: test for null first, or view
  it as `JsValue`.
- **C16. An instance of an unpublished class that escapes through `as JsValue` is dissolved, so a dynamic
  method call on it throws** (silent miscompile; lilscript `62a4d082`, `--profile dev`). Repro:
  ```
  // a.lil
  export class Opts { int n = 0; init(int n) { this.n = n; } string key() { return "k" + this.n; } }
  export constructor Opts;
  export class Lib { init() {} string use(JsValue opts) { return opts.key() as string; } }
  export constructor Lib;
  // entry.lil
  import { Lib, Opts } from "./a";
  export string run() { Opts o = new Opts(3); return new Lib().use(o as JsValue); }
  export { Lib }; export constructor Lib;
  ```
  Output: `a={n:0};init(a);...use(a)` and `run()` throws `opts.key is not a function`. Expected: the `as JsValue`
  escape keeps `Opts` a class with its methods (or the checker refuses the escape). Hit when this lane built
  graphics' `ShaderProcessorOptions` natively and `ProgramLibrary#getProgram` (public, so its options stay a host
  value) called `processingOptions.generateKey()`. Workaround: the leaves entry publishes the graphics natives the
  lane hands to host code, as the package barrel does.
- **C17. `Enum.from(int)` on a contiguous `enum X: int` emits one `===` per member.** Repro (lilscript
  `62a4d082`, `--effort 16`):
  ```
  enum Kind: int { A, B, C, D, E, F, G, H, I, J, K, L }
  int width(Kind k) { return match (k) { Kind.A => 1, Kind.B => 2, /* ... */ Kind.L => 12 }; }
  export int widthOf(int raw) { Kind? k = Kind.from(raw); return if (k != null) { width(k) } else { 0 }; }
  ```
  gives `function c(d){return d===0||d===1||...||d===11?d:null}` (113 chars); `d>>>0===d&&d<12?d:null` is the same
  test for every JS number (NaN, fractions, negatives and ≥ 2³² fail; −0 passes and is returned as before), 23 chars.
  The shaderlib size row has 12 such validators, 1,062 B (graphics' `UniformType.from`, `UniformBufferFormat`,
  `BindTextureFormat`...); a range test would save ~800 B raw there, more across the package.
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
  **Resolved round 7**: after merging `main` (graphics natives), `upstream.lil` takes `DeviceCache`,
  `ShaderDefinitionUtils`, `BlendState`, `DepthState` from `src/graphics/*` and `debugGraphicsToString` replaces
  upstream `DebugGraphics`; `env-lighting.js` is no longer an external. `npm run build:lane shaderlib` builds the
  whole package (64 s, 0 warnings). External closures of the lane build: 8 externals (`shader`,
  `shader-processor-options`, `uniform-buffer-format`, `bind-group-format`, `bind-group`, `uniform-buffer`,
  `texture`, `scene/renderer/view-textures`), 69 converted copies, all identity-free leaves (constants, Debug,
  math, chunks, platform, string-ids, texture-utils/texture-view) — no registry or cache.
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
- **R7b (chunk redirect)**: round 9 narrowed it. The 8 collection files have named exports and are redirected now,
  so the only upstream tests that still load upstream chunk modules are the 8 that import a chunk file by path
  (`normalCore`, `gsplatHelpers`, `iridescenceDiffraction` in both languages, WGSL `litShaderCore`), plus
  still-upstream code of other lanes (gsplat, radix sort, lightmapper filters, scene-depth-reader) that imports
  chunks directly. Original text: the 532 chunk files are `export default` modules; the redirect config needs a
  `defaults: { "<file>": "<build export name>" }` map (or per-file names) so `export { x as default }` can be
  served. The generated collections already export every chunk under upstream's name.
- **R6 update**: the barrel now also exports `StandardMaterial` (native).

- **R8 (bug in `src/constants/scene.lil`)**: `fresnelNames = idxObj(["NONE", "SCHLICK"])` maps 1 → SCHLICK, but
  upstream keys it by value: `{ [FRESNEL_NONE = 0]: 'NONE', [FRESNEL_SCHLICK = 2]: 'SCHLICK' }`, so any reader
  gets `undefined` for SCHLICK. The lane no longer reads it (`lit-shader.lil` has a `fresnelName(int)`); fix the
  table or drop it (it is not a public export). The other `*Names` tables the lane reads match upstream.

- **R9 (blocks the merge; package harness splits the lane's internal registries)**: round 7 ran
  `npm run build:lane shaderlib` + `node scripts/test-upstream.mjs --lane shaderlib --build <it>` (see R10 for the
  path): 4,712 tests, 4,217 passed, 452 failed, 568 differ from upstream. Cause, from the stack: `lane-entry.mjs`
  keeps lane internals out of the package, so `get-program-library.js`, `default-material.js`,
  `material-uniform-buffer-layout.js`, `chunk-validation.js`, `camera-shader-params.js` and 41 more stay
  upstream ("not in the package yet: 46"). Upstream `AppBase` / `test/device.mjs` then store the
  `ProgramLibrary` in **upstream's** `get-program-library.js` registry, and the native `ShaderUtils.createShader`
  reads the native one: `DeviceCache.get` → `TypeError: f is not a function` (worst files:
  frame-pass-camera-frame 58, compose-shader-snapshot 46, clipping-planes 40, material-handler 35, shadow
  cull-requests 64). Same split as round 4, now from the other side. The lane's own harness
  (`test/lanes/shaderlib/leaves.test.mjs`, which exports the internals) is green: 4,818 tests, 4,782 passed,
  0 failed, 44 pending, baseline matched. Proposed fix (integrator files): let lane and test builds export a
  barrel's internals too (only the published package drops them), e.g. `lane-entry.mjs` writes the internals
  into the entry when `build.mjs` runs with `--lane`/`--test`, and `test-upstream.mjs` stops treating files as
  "not in the package" when the build exports their names. Until then, merging this lane needs option 2 of the
  round-4 note (drop `ProgramLibrary`/`ShaderUtils`/the materials from the barrel), which loses the native
  materials on `main`; please prefer the fix.
- **R10 (lane build path)**: `build.mjs --lane` writes `.tmp/lanes/<lane>.mjs`, two directories deep, but the
  compiler emits externals as `../upstream/engine/...` (relative to depth 1), so `npm run test:lane` dies with
  `ERR_MODULE_NOT_FOUND .tmp/upstream/engine/src/platform/graphics/shader.js`. Workaround used:
  `cp .tmp/lanes/shaderlib.mjs .tmp/shaderlib-lane.mjs` and pass `--build`. Fix: write lane builds at depth 1
  (`.tmp/lane-<lane>.mjs`) or rebase the externals.
- **R5/R7 closed**: the lane build compiles (R5) and the 23 R7 failures are gone after `main`'s graphics merge.
- **R11 (release chunk text)**: published builds set `[defines] SHADER_CHUNKS_RELEASE = true` (in
  `lilscript.toml` or the per-codec configs `build.mjs` writes), and the internal test entry keeps it `false`
  (same place `build.mjs` turns `strip_debug` off for `INTERNAL_ENTRY`). Upstream's release build ships the
  compacted text (above); with the define the package's chunk text drops 855,770 → 588,032 chars once the
  collections are in the package (R7b). Until R11, nothing changes: the default is the source text.
- **R12 (core debug helpers)**: `src/core/debug.lil` exports `debugDeprecated`, `debugRemoved`, `debugAssert`,
  `debugWarn`, `debugWarnOnce`, `debugError`, `debugErrorOnce`, `debugLog`, ... as plain functions, so
  `strip_debug` keeps every call and its message in release; upstream's release strips them
  (`STRIP_FUNCTIONS`). Mark them `debug` (`export debug void debugWarnOnce(...)`; `src/shaderlib/debug.lil`
  shows the shape compiles). In the shaderlib size row ~4 K of graphics' messages (`Texture#...`) remain
  because of it; every lane's rows pay the same.
- **R13 (lane build fails, round 11)**: `npm run build:lane shaderlib` now stops after ~11 s with
  `compiler (javascript): Candidate(Budget(MemoryExhausted(Baseline)))` (lilscript `62a4d082` through `lilc`, 31 %
  memory free). The round 10 commit rebuilt against today's `main` fails the same way, so it is the compiler or
  `config/lanes/shaderlib.toml`'s budget, not this lane's sources; `size-groups.mjs lane-shaderlib` (engine entry,
  same sources) still builds. Raise the baseline memory budget in the lane config, or fold it into
  `docs/compiler-issues.md` if the budget is already the default.
- **Size row**: not remeasured this round. `size-groups.mjs` builds at release effort, and the row now covers
  13 public names, not 4. Remeasure once R9 lands, so the row matches what `main` ships.

## Requests to other lanes

- **graphics (G-ScopeSpace)**: `uniform-buffer-format.lil` does `graphicsDevice.scope as ScopeSpace` and calls the
  native `resolve`, which stores native `ScopeId`s in whatever scope object the device has. With an upstream device
  (any build where `scope-space.js` is not redirected, or `ScopeId` is not exported) those ids lack methods and
  upstream code calling `scope.resolve(name).setValue(...)` throws. Either type the device edge (`JsValue scope`,
  dynamic `resolve`) or document that the native ScopeSpace must be the only one.
- **graphics (G-UniformFormat)**: `new UniformFormat(name, UNIFORMTYPE_FLOATARRAY)` (a raw array type, count 0)
  gives `byteSize` 0 natively, `NaN` upstream (`uniformTypeToNumComponents` has no entry). Invalid input only; no
  material declares such a property, so the materials differential no longer generates it.

- **graphics (G-ReleaseChunks)**: `src/graphics/shader-chunks.lil` holds the source text of
  `platform/graphics/shader-chunks/**`; upstream's release ships it through `processShaders` (comments, blank
  lines, 4-space indents removed). Same fix as this lane's chunks: emit both texts under
  `define bool SHADER_CHUNKS_RELEASE` (see `scripts/lanes/shaderlib/gen-chunks.mjs` and
  `upstreamReleaseShaderLib()` in `scripts/lanes/shaderlib/upstream.mjs`, reusable as is).
- **graphics (G-Include, found by this lane's differential after merging main's native `Shader`)**:
  `materials.differential.mjs` now differs on 604 of 42,567 checks, all from graphics natives: ShaderMaterial
  definitions whose vertex code includes a chunk that does not exist (`#include "myChunkVS"`) fail upstream
  (`Include "myChunkVS" not resolved ...` logged, `definition.vshader` null) but the native `Shader` processes
  them without the error (ShaderMaterial programs 256, ShaderUtils 348). `materials-api.differential.mjs`: 12
  `[material layout]` checks, native `BindTextureFormat` own fields differ (`dimension`, `sampleType` present,
  `substituteTexture` missing, different order). Repro: `node test/lanes/shaderlib/materials.differential.mjs`
  and `materials-api.differential.mjs` on the leaves build.
- **scene (S1)**: when `scene/graphics/env-lighting.js` is native, call
  `setEnvLighting(EnvLighting as JsValue)` (from `src/shaderlib/standard-material.lil`) in the scene barrel.
  Until then `StandardMaterial#prefilteredCubemaps` with six cubemaps throws (no upstream test reaches it).

- **graphics (G-NativeAPI, round 11)**: this lane now calls `DeviceCache`, `Shader`, `ShaderProcessorOptions`,
  `UniformBufferFormat`/`UniformFormat`, `BindGroupFormat`/`BindUniformBufferFormat`/`BindTextureFormat`,
  `UniformBuffer`, `BindGroup` and `BlendState` natively. Two things still go through `JsValue`:
  (1) `createDefinition` in `shader-definition-utils.lil` is not exported, so `ShaderDefinitionUtils.createDefinition`
  stays a dynamic call (5 call sites: lit, standard, particle, shader-generator-shader, shader-utils); export it
  (typed options struct would be better still). (2) `BlendState`'s `blend`, `redWrite`..`alphaWrite`, `colorOp`,
  `colorSrcFactor`.. are `defAccessor`s only; add final native getters/setters (`getBlend()`, `setBlend(bool)`,
  `getColorOp()`, ...) so `Material#blendType`/`transparent` read the packed int directly.
  (3) `dynamic-buffer.lil`, `transform-feedback.lil`, `compute.lil` and `webgl/webgl-xr-msaa-copy.lil` import
  `Shader`, `ShaderDefinitionUtils`, `BindGroupFormat`, `BindUniformBufferFormat` from `src/shaderlib/upstream.lil` as
  dynamic values; import the natives from `src/graphics` instead, then this lane drops those exports.
- **graphics (R1)**: let the preprocessor take an include resolver (or two maps, user then engine)
  instead of one `Map`, so `LitShader` stops copying ~330 engine chunks into a fresh `Map` per generated
  shader.

## Integrator notes

- **Round 9 (integrator), merged `3058cea`.** Dropping `BindTextureFormat` from `upstream.lil` broke the next lane's
  `gsplat-format.lil` on main (fixed there). Before removing a bridge export, grep `src/` for importers in other
  lanes and tell them; graphics (`compute`, `dynamic-buffer`, `transform-feedback`, `webgl-xr-msaa-copy`) and next
  (`clear-renderer`, `resolver`) still import from it.

- **Round 5 (integrator), merged `7d5bb78`.** (1) `src/shaderlib/index.lil` now also exports the lane's internals
  (the names `test/lanes/shaderlib/leaves.entry.lil` exported): the test entry `src/playcanvaslil-internal.lil` publishes
  them and `scripts/lane-entry.mjs` keeps them out of the package. Without them `get-program-library.js`,
  `camera-shader-params.js`, `ShaderPassInfo`... stayed upstream in the redirect, a second program-library and
  shader-pass registry: 451 failures (`b is not a function` in `DeviceCache.get`). Keep new internals in that block.
  (2) The test build now keeps `debug` declarations (`strip_debug = false` for the internal entry only): upstream's
  tests read the `Material#setParameter` / unapplied-property warnings your `debug void` helpers emit.
  (3) `src/scene/upstream.lil` takes your native `ShaderUtils`; `test/redirect-loader.mjs` shares
  `shader-lib/shader-utils.js` with upstream externals' closures (one shader-pass registry).
- **29 Nov, round 3: merged `8eedfac`.** Two integration fixes on `main`: `lilscript.toml` now has
  `[host.javascript] HostMap = "Map"` (C6 workaround), and the entry imports `./shaderlib/upstream.lil` first,
  because single-file delivery hoists foreign imports and refused them after source initializers. The test loader
  now resolves what the bundle's upstream externals import to the upstream originals (they otherwise cycle back
  into the half-evaluated bundle: TDZ on `SEMANTIC_POSITION`). Full suite green with 93 files redirected.
- **29 Nov, round 4: not merged.** `lane/shaderlib` `9978fdc` on top of `main` (with `lane/graphics` merged)
  builds and loads, but the full upstream suite loses 91 tests and 3 go missing (`directional-shadow-cull-requests`
  23, `directional-shadow-bounds` 8, `clipping-planes` 4, `camera-after-passes` 3, `mesh-instance-scope-parameters`,
  `frame-pass-camera-frame`). All fail as `ShaderPass.get(device).getByIndex(pass)` → `undefined` inside upstream
  `ShaderUtils.getCoreDefines` (from `StandardMaterial`/`ShaderMaterial.getShaderVariant`). Cause: two copies of
  converted modules. `src/shaderlib/upstream.lil` now imports `scene/graphics/env-lighting.js` and
  `scene/renderer/view-textures.js` as externals; everything they import transitively loads as upstream originals
  (in the published package too, not only in tests), and that closure holds 27 modules already converted on `main`
  (`scene/shader-pass.js`, `shader-lib/get-program-library.js`, `chunk-utils.js`, `core/math/*`, ...), so there
  are two `ShaderPass` registries. Rule from now on: **an external upstream import must not reach a converted
  module that has identity** (registries, caches, classes users `instanceof`). Measure with the closure script in
  round 4's notes (`git show main:docs/design.md`, "External closures"). Fix one of:
  1. Drop the `EnvLighting` / `isViewTexture` / `getViewTextures` externals: take them through a callback the
     scene lane's code installs, or ask scene (owner of both files) to convert them first.
  2. Until then keep the code that needs them out of the barrel.
  Then run the full suite on the whole package (`npm run build:lane shaderlib && npm run test:lane shaderlib`), not
  only the leaves entry, and commit a green tip. Graphics' native `device-cache`, `blend-state`, `depth-state`,
  `debug-graphics`, `shader-definition-utils` are on `main` now: switch those imports in `upstream.lil` to them.
  **Size is also the worst row of the package**: ours +12,628 / 4,213 / 3,598 vs best original +6,720 / 2,504 / 2,206 (ratio 1.879 / 1.683 / 1.631) (measured on round 3's
  barrel, 4 public names over core/math). Per the never-worse rule this lane fixes the loss before converting
  more: rebuild the row with `node scripts/size-groups.mjs lane-shaderlib` and attribute the bytes (externals
  pulled in, accessor installs, chunk tables).
- Round 6 (30 Nov): `src/shaderlib/upstream.lil` now binds `UniformBufferFormat`, `UniformFormat`, `BindGroup`,
  `UniformBuffer`, `Texture` to the native graphics classes. Still upstream: `Shader`, `ShaderProcessorOptions`,
  `BindGroupFormat` (+ texture/uniform-buffer formats), `view-textures.js`. Merge `main`.
- Round 7 (merged `9729179`): `src/shaderlib/upstream.lil` now takes `Shader`, `ShaderProcessorOptions` and the
  bind-group formats from the native graphics modules (no more `import extern` of those three upstream files).
- **30 Nov, round 8: merged `f27906e`** cleanly; suite on the merged package 4,818 / 4,774 / 0 / 44, same list. 29 calls go through `(Debug as JsValue).x(...)`, which `strip_debug` cannot drop; use the `debug void` helpers in `core/debug.lil` (`debugAssert`, `debugWarnOnce`...) so release builds lose them.
