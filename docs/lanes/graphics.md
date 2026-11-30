# Lane `graphics`

Scope (upstream v2.24.3 `src/`; v2.24.2 → v2.24.3 changes none of these files): `platform/graphics/**`
except `webgpu/`, plus `core/preprocessor.js`: **97 files, 1,012,509 bytes**. It also owns the native
rewrite of the old `src/shader-processing` port (GLSL processor, shader definition utils; the WGSL
processor goes to `next`). LilScript lives in `src/graphics/`.

The lane imports nothing from `scene/`, `framework/` or `extras/`: it sits directly on `core/` (and two
WebGPU files reached only by `graphics-device-create.js`). So every slice below is import-closed against
upstream `core/`, which stays an external import until the integrator converts it.

## Status

| Slice | Files | Bytes | State |
| --- | ---: | ---: | --- |
| `core/preprocessor.js` | 1 | 30,000 | converted: `src/graphics/preprocessor.lil`; differential 370k cases, 0 failures; benchmark 1.2–1.7× faster |
| L0+L1 leaves (round 2): blend/depth/stencil state, blend-state-utils, device-cache, draw-commands, primitive-utils, debug-graphics, gpu-profiler, mesh-instance-storage, multi-sampled-texture-cache, render-target, scope-id, shader-definition-utils, storage-buffer, texture-utils, texture-view, version, versioned-object, vertex-format, 9 null impls, 7 webgl leaves | 36 | ~180,000 | converted: full upstream suite with the lane redirected matches the baseline |
| shader chunks (16 default-export modules) | 16 | ~30,000 | converted: `src/graphics/shader-chunks.lil`, byte-identical (`test/lanes/graphics/shader-chunks.check.mjs`) |
| L2 resources (round 3): texture, webgl-texture, built-in-textures, scene color/depth map handles, vertex/index buffers, vertex-iterator, webgl-vertex-buffer, uniform-buffer(-format), scope-space, bind-group, dynamic-buffer(s), webgl/null dynamic buffers, compute, webgl-xr-msaa-copy | 20 | 259,233 | converted: graphics tests with the lane barrel redirected match the baseline |
| L9–L17 device core (round 4): graphics-device, null-graphics-device, shader, bind-group-format, view-bind-group-format, shader-processor-options, shader-processor-glsl, webgl-shader-processor-glsl, webgl-shader-input, render-pass, frame-pass, compute-pass, transform-feedback, upload-stream, buffer-utils, xr-bridge | 16 | 230,773 | converted: full upstream suite with the lane redirected; GLSL processor differential 60k cases, 0 failures |
| remaining: webgl-graphics-device, webgl-shader, webgl-render-target, webgl-mipmap-renderer, webgl-upload-stream, webgl-xr-bridge, graphics-device-create, constants (integrator's shared module) | 8 | 282,390 | todo |

Total converted: **89 / 97 files, 730,119 / 1,012,509 B**.

Per-file state: `docs/lanes/graphics.status.json`.

## Data layout

### Enums (shared module; the integrator owns it)

`platform/graphics/constants.js` (66.5 KB, 160 exported values plus tables) becomes the shared
`enum X: int` / `flags enum` module that every lane imports; the exported upper-case names and numbers stay
as the public ABI. The families the device layer switches on:

- `BlendEquation`, `BlendFactor`, `CullFace`, `FrontFace`, `CompareFunc` (depth and stencil), `StencilOp`,
  `PrimitiveType`, `IndexFormat`, `BufferUsage` (static/dynamic/stream/gpudynamic), `ClearFlags`
  (`flags enum`: color/depth/stencil), `ColorWrite` (`flags enum`: r/g/b/a, as `BlendState` packs it).
- `PixelFormat` (0..90+), `AddressMode`, `FilterMode`, `TextureProjection`, `TextureLock`, `TextureType`
  (default/rgbm/rgbe/rgbp/swizzleGGGR), `SampleType`, `TextureDimension`.
- `UniformType` (bool..mat4, arrays, samplers: the index of the commit table), `SemanticAttribute`
  (`SEMANTIC_*` are strings upstream: they are API-edge strings; internally an `int` attribute slot,
  converted once in `VertexFormat`), `VertexType` (`TYPE_INT8`..`TYPE_FLOAT16`), `ShaderStage`
  (`flags enum`), `BindGroupIndex`, `ShaderLanguage` (GLSL/WGSL: a string upstream, an int inside).
- Tables (`pixelFormatInfo` Map, `uniformTypeToName`, `typedArrayTypes`, `semanticToLocation`...) stay
  public as upstream builds them; internals read flat `Int8Array`/`Int32Array` tables indexed by the enum
  (`pixelFormatBlockSize[format]`, `pixelFormatFlags[format]`) instead of `Map` lookups of info objects.

Until the integrator lands the shared module the lane defines no copies; a converted file that needs
constants before then declares only the private enum it switches on and notes it for replacement.

### Render state

- `BlendState`, `DepthState`, `StencilParameters` keep their public classes and getters/setters; their
  state is already bit-packed upstream (`target0`, `data`). Internally each is one or two `int` fields,
  compared and copied as ints by the device; `key` stays the same packed number.
- WebGL state cache: one `Int32Array glState` indexed by `enum GlSlot: int` (blend enable, color/alpha
  equation, four factors, color mask, depth test, depth write, depth func, cull enable, cull face, front
  face, stencil enable, front/back func/ref/mask, front/back fail/zfail/zpass/writemask, alpha to coverage,
  raster discard, unpack flipY/premultiply/alignment, active texture unit, viewport x/y/w/h, scissor
  x/y/w/h) plus a `Float32Array` for clear color/depth and blend color. Every setter is
  compare-then-`gl.*`; the comparison order and the calls issued are upstream's, so the GL call stream is
  identical (redundant-call elimination is part of the observable stream).
- Texture units: `Int32Array unitTexture[unit]` (texture id, -1 empty) and `Int32Array unitTarget[unit]`
  (TEXTURE_2D/CUBE/3D/2D_ARRAY), replacing `textureUnits[unit][target]` arrays of objects.

### Uniforms and draw submission

- `ScopeSpace` / `ScopeId` stay public (`scope.resolve(name)`, `.setValue`, `.value`, `.versionObject`).
  `ScopeId` gets an int `id` and a `version: int`; `VersionedObject`/`Version` become two ints.
- A linked program's uniforms are struct-of-arrays on the `WebglShader`: `Int32Array uniformType`,
  `uniformScope` (ScopeId id), `uniformVersion`, `uniformArrayLength`, the `WebGLUniformLocation[]`, and a
  `Float32Array uniformCache` with a per-uniform offset for compare-and-copy of vec/mat values (upstream
  keeps `uniform.value` arrays per type; the same skip rule).
- Commit: `match (UniformType)` over the typed columns, no per-type closure table (`commitFunction` is an
  internal of upstream's device; the native device keeps none). Samplers: the same loop, bound through
  the unit cache.
- `draw()`: one loop over the shader's samplers then uniforms; no allocation per draw. The VAO cache is
  keyed by int: a single vertex buffer uses its `id`; several combine ids into one key in a
  `Map<int, WebGLVertexArrayObject>` (upstream builds a string of ids per draw-key).
- `DrawCommands` (multi-draw): its typed arrays are already flat upstream; kept.

### Resources

- `Texture`: public properties as upstream; the internal upload state (`_needsUpload`, `_levelsUpdated`,
  dirty flags) is one `flags enum TextureDirty` int; mip levels stay arrays (they hold user data).
  `pixelFormat` numeric throughout.
- `VertexFormat`: elements stay public objects (users read `vertexFormat.elements[i].name/offset`), plus
  flat `Int32Array` columns (slot, type, components, offset, stride, normalize) the device and
  `VertexIterator` use. The batching hash (`renderingHashString` → `renderingHash`) is built once.
- `VertexBuffer` / `IndexBuffer` / `StorageBuffer` / `UniformBuffer`: int `id`, `usage` enum, `ArrayBuffer`
  storage as upstream (users `lock()` it).
- `RenderTarget`: public API as upstream; flags (`depth`, `stencil`, `mipmaps`, `flipY`) packed in one int.
- Resource lists (`device.buffers`, `textures`, `targets`) are public arrays upstream and stay arrays;
  removal stays upstream's `indexOf`/`splice` order (observable through `device.textures`).

### Shader processing

- Preprocessor: converted (this round). A scanner per upstream regex, the splice model kept because the
  text rescanned after a cut depends on it. Two global regex `lastIndex` states (KEYWORD, INVALID) are
  observable across calls and are module ints.
- `ShaderProcessorGLSL` and `ShaderDefinitionUtils`: rewritten natively from the old
  `src/shader-processing` port (legacy LilScript) in current LilScript; variant keys as int bitsets
  where they are ours; the GLSL handed to `gl.shaderSource` byte-identical (tests compare sources).
- Shader chunks under `platform/graphics/shader-chunks/**` are `const string` data.

## Internal API (what other lanes may call natively)

Published from `src/graphics/index.lil` once the classes are converted. Until then other lanes import the
upstream modules.

- `GraphicsDevice` (and `WebglGraphicsDevice`, `NullGraphicsDevice`): the public API, plus native
  `final` methods: `setBlendState(BlendState)`, `setDepthState(DepthState)`, `setStencilState(front,
  back)`, `setCullMode(CullMode)`, `setFrontFace`, `setVertexBuffer`, `setIndexBuffer`, `setShader(Shader)
  -> bool`, `draw(primitive, indexBuffer, numInstances, drawCommands, first, last)`, `setRenderTarget`,
  `startRenderPass`/`endRenderPass`, `setViewport`, `setScissor`, `clear(ClearOptions)` where
  `ClearOptions` is a struct `{color: float×4, depth: float, stencil: int, flags: ClearFlags}`.
- `ScopeSpace.resolve(string) -> ScopeId` (at setup), then `ScopeId.setValue(...)` per frame.
- `Shader`, `ShaderDefinitionUtils.createDefinition`, `ShaderProcessorOptions`, `Preprocessor.run`.
  Shaderlib request R1 (include resolver instead of a `Map`): `run` keeps upstream's public signature;
  a native `runWith(source, resolver, options)` taking a user map and an engine map is planned with the
  GLSL processor slice.
- Resources: `VertexBuffer`, `IndexBuffer`, `VertexFormat` (+ its flat columns), `VertexIterator`,
  `Texture`, `TextureUtils`, `RenderTarget`, `UniformBuffer`, `UniformBufferFormat`, `BindGroup`,
  `BindGroupFormat`, `StorageBuffer`, `DrawCommands`, `RenderPass`, `FramePass`, `DeviceCache`,
  `getPrimitiveCount`, `BlendState`/`DepthState`/`StencilParameters` (int-packed fields readable natively).

## Conversion order (import levels, measured; bytes)

Computed from the upstream import graph of the 97 files (relative imports inside the scope):

- L0 (30 files, 133 KB): preprocessor, constants (integrator), gpu-profiler, `null/*` leaf impls,
  `shader-chunks/**`, version, webgl-bind-group(-format).
- L1 (14, 92 KB): blend-state, depth-state, stencil-parameters, device-cache, draw-commands,
  primitive-utils, shader-definition-utils, storage-buffer, texture-utils, texture-view, versioned-object,
  webgl-buffer, webgl-gpu-profiler, webgpu-clear chunk.
- L2 (9, 83 KB): blend-state-utils, mesh-instance-storage, multi-sampled-texture-cache, render-target,
  scope-id, vertex-format, webgl-draw-commands, webgl-index-buffer, webgl-uniform-buffer.
- L3–L4 (12, 182 KB): scope-space, texture, uniform-buffer-format, vertex-buffer, buffer-utils,
  built-in-textures, scene-color/depth-map-handle, shader, vertex-iterator, webgl-texture,
  webgl-vertex-buffer.
- L5–L8 (8, 88 KB): bind-group, index-buffer, webgl-xr-msaa-copy, compute, dynamic-buffer(s),
  webgl-dynamic-buffer(s), uniform-buffer.
- L9 (1, 71 KB): graphics-device.
- L10–L17 (23, 363 KB): frame-pass, render-pass, compute-pass, bind-group-format, debug-graphics,
  upload-stream, xr-bridge, transform-feedback, null-graphics-device, webgl-render-target,
  webgl-mipmap-renderer, webgl-upload-stream, webgl-xr-bridge, webgl-shader-input,
  shader-processor-options, view-bind-group-format, shader-processor-glsl, webgl-shader-processor-glsl,
  webgl-shader, webgl-graphics-device, graphics-device-create.

The redirect rule (design.md, round 1) needs import-closed sets, so slices follow the levels: round 2
L0+L1 minus constants (once the integrator's shared constants exist), round 3 L2–L4, round 4 L5–L9 with
the null device, round 5 the WebGL device and the rest.

External (unconverted, not ours) imports, by use count: `core/debug` 35 (release build strips it),
`core/constants` 13, `core/math/vec2` 5, `core/string-ids` 5, `core/math/math` 6, `core/platform` 4,
`core/tracing` 4, `core/math/bit-packing` 3, `core/math/color` 3, `core/event-handler` 2,
`core/event-handle` 2, `core/time` 2, `core/core`, `core/hash`, `core/math/mat4`,
`core/ref-counted-key-cache`, and `webgpu/navigator-gpu`, `webgpu/webgpu-graphics-device` (lane `next`).

## Test, differential and benchmark plan

- **Upstream tests**: `node scripts/lanes/graphics/test-lane.mjs [--files a.js,b.js] [filters]` builds
  nothing (it waits for upstream's fixed fixture port 3210, which all lanes share, and retries on
  `EADDRINUSE`); it redirects the listed (default: `converted`/`verified` in the status file) upstream files to
  `.tmp/lane-graphics/graphics.mjs` and compares every test with `test/upstream-baseline.json`. 37
  `test/platform/graphics/*.test.mjs` files plus `test/core/preprocessor.test.mjs` touch this scope
  directly; the full suite runs because scene/framework tests draw through the device.
- **Lane build**: `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc npm run build:lane -- graphics` (main's test
  entry: package plus internals, ~280 s) then `node scripts/test-upstream.mjs --lane graphics`; this is what the
  integrator merges on. For fast iteration `scripts/lanes/graphics/build-lane.sh` compiles the barrel alone
  (`scripts/lanes/graphics/lane-build.toml`, ~3 s) into `.tmp/lane-graphics/graphics.mjs`; test it with
  `--build .tmp/lane-graphics/graphics.mjs`. It lacks core internals, so tests that stub `Debug` differ there.
- **Differential**: `test/lanes/graphics/<file>.differential.mjs`, upstream module vs lane build on the
  same call sequence, results compared exactly (strings, thrown error type+message, console calls).
  Preprocessor: random directive soup, well-formed nested blocks, and every GLSL/WGSL engine chunk with
  random defines (`--cases N --seed S`).
- **GL call streams** (device slices): a recording WebGL2 stub (every `gl.*` call with arguments) under
  the null canvas; the same scripted frames through upstream and lane devices must produce identical
  streams. Then the browser suite (integrator) for pixels.
- **Benchmarks** (`benchmarks/lanes/graphics/`): preprocessor over the full chunk set; uniform commit of
  1k draws; state setters with redundant calls; `VertexIterator` writes; texture upload bookkeeping.

## Measurements

- Preprocessor lane build (effort 4, brotli objective, policy v3): 11,333 B raw, no warnings.
- Upstream suite, `src/core/preprocessor.js` redirected: 311 files, 4,815 tests: 4,771 passed, 0 failed,
  44 pending, **0 differences** from the baseline (94 s on the loaded machine).
- Differential: seed 1 × 20,000, seed 3 × 50,000 and seed 7 × 200,000 cases (each: 3/4 generated
  directive soup and nested blocks, 1/4 engine chunks with random defines; plus as many `stripComments`
  soup strings against upstream's expression): **0 failures**. Seed 7: 100,773 null results, 6,673
  thrown errors compared, 8 non-terminating upstream inputs screened.
- Benchmark `benchmarks/lanes/graphics/preprocessor.bench.mjs` (354 runs over every GLSL+WGSL chunk,
  `stripDefines`, median of 30 rounds, 5 alternating process pairs): upstream 9.8–10.5 ms, lane
  6.1–8.2 ms, **1.20–1.73× faster** (loaded machine). The first port lost (0.80–0.92×): its
  `stripComments` looked at every code unit (38% of the profile) where upstream runs one native regex.
  It now jumps from `/` to `/` with `indexOf`, trying the positions the expression would.
- Upstream behaviour kept, recorded: `processParentheses` never terminates on unbalanced input such as
  `#if ()((`: the deepest `(` moves past the `)` recorded for the previous depth, `substring` swaps its
  reversed arguments, and every iteration re-inserts text, doubling the string until V8 throws
  `RangeError: Invalid string length` (or memory runs out). The port follows the same steps and ends in
  the same error. The differential screens such cases with a guarded copy of upstream (iteration cap)
  because the real one would stall the run.

- Round 2 (L0+L1 slice): lane build `.tmp/lanes/graphics.mjs` (whole package entry, development) 325,099 B,
  no warnings. Upstream suite with the lane redirected: 312 files, 4,818 tests, 4,774 passed, 0 failed, 44
  pending, **0 differences**; 94 files redirected. Shader chunks 16/16 byte-identical. Preprocessor
  differential seeds 1 and 3 × 50,000: 0 failures. `JsValue` mentions in `src/graphics/`: 320.

- Round 3 (L2 resources, 20 files, 259,233 B; 19 recovered from the interrupted round plus a new native
  `bind-group.lil`): lane barrel build 328,952 B (development, effort 4) in ~3 s; package `--check` with no errors
  or warnings. Upstream suite with the lane redirected: 312 files, 4,818 tests, 4,774 passed, 0 failed, 44
  pending, **0 differences**. Fixes on the way: `else if` inside expression `if`, a `func` local (keyword),
  template-literal consts, R3 field initialization (fields read after `this` escapes to `create*Impl`), the
  `BindGroup` external (could not be ordered in the single-file build, so converted), `Texture.createDataTexture2D`
  as a module function, `VertexIteratorAccessor` get/set/getToArray/setFromArray published on the prototype
  over native `read/write/readTo/writeFrom` (the accessor is reached only from JS), and
  `UniformBufferFormat.get` returning `undefined` for an unknown name. `JsValue` mentions in `src/graphics/`:
  705 (texture 60, compute 50, bind-group 49, webgl-texture 35); most are device and bind-group-format handles
  that become typed when `GraphicsDevice`/`BindGroupFormat` are native.

- Round 4 (device core, 16 files, 230,773 B; three parallel engineers on disjoint slices, each on a private barrel):
  lane barrel build 438,814 B (development, effort 4). `build-lane.sh` now builds a generated copy of the barrel
  (`.tmp/lane-graphics-entry/index.lil`) that also exports core `Debug`, and `test-lane.mjs` always shares
  `src/core/debug.js` from the build: without it 17 tests that stub `Debug.assert`/reset `Debug._loggedMessages`
  differed (buffer-upload ×6, mesh-instance-storage, render-pass ×9, frame-graph, screen-size warning), all from
  two `Debug` copies, none from the ports. GLSL processor differential
  (`test/lanes/graphics/shader-processor-glsl.differential.mjs`: random declarations, truncated sources, engine
  chunks; sources, attributes, uniform/bind-group formats, options key, thrown errors) seeds 1–3 × 20,000:
  0 failures. It reproduces upstream's shared global-regex `lastIndex` carried across calls after a throw.
  `JsValue` mentions in `src/graphics/`: 1,089 (graphics-device 120, render-pass 49, transform-feedback 34, shader
  29, null-graphics-device 29, xr-bridge 29): the device's overridable state setters are called through the
  instance (compiler issue 9: a sealed virtual call skips the still-JS WebGL device's overrides), and canvas,
  option bags, GL objects and the still-upstream WebGL device's impls cross as `JsValue`.
  Behaviour notes: `GraphicsDevice` fields upstream leaves `undefined` until the backend sets them start typed
  (`backBufferFormat` -1, `max*`/`samples` 0, float-renderable flags false); `RenderPass.log` runs only while a
  render-pass trace channel is on; `TransformFeedback.process` reuses one draw object; an attribute with an
  unknown semantic is skipped by the GLSL processor (upstream emits `location = undefined`).

### Round 2 review of the slice (finished from the interrupted Antigravity round)

The slice compiled only after fixes (nullable narrowing after reassignment, `float`→`int` via `.toInt()`,
`sealed` base for `GpuProfiler`, `JsValue.isArray()`, missing imports). Three tests then differed and were
fixed: the multisampled texture cache and the profiler's `previousFrameQueries` entries are read by name by
still-upstream code and by tests, so they cross as host objects with upstream's method/field names (a
dissolved LilScript class has no prototype); `MeshInstanceStorage` warns through `Debug.warnOnce` so a
patched `Debug` sees it.

Open quality debt in this slice (next rounds, before `verified`): `render-target.lil` (51 `JsValue`),
`webgl-gpu-profiler.lil` (27), `shader-definition-utils.lil` (24), `null-leaves.lil` (18), `blend-state.lil`
(17: `undefined`-defaulted constructor args), `vertex-format.lil` and `storage-buffer.lil` (15 each). Most are
device/texture handles that become typed once `GraphicsDevice`/`Texture` are native; the rest
(option bags, `undefined` defaults) get typed parameters. Upstream string state still in
`shader-definition-utils` (`shaderKindFrom`, `precisionFrom`) is converted once at the edge into int enums.

## Requests to the integrator

1. Shared constants module for `platform/graphics/constants.js` (see "Enums"); the lane converts nothing
   that switches on these constants before it exists.
2. `src/graphics/index.lil` re-exported from the package entry, `docs/lanes/*.status.json` folded by
   `npm run status`, `scripts/test-upstream.mjs --lane graphics`, `config/lanes/graphics.toml`. Meanwhile
   the lane uses `scripts/lanes/graphics/{entry.lil,lilscript.toml,test-lane.mjs}`.
3. Upstream's `test/fixtures.mjs` listens on fixed port 3210, so concurrent lane test runs collide
   (`EADDRINUSE`, first run of this round). The lane runner waits and retries; a shared test lock (like
   the compiler lock) or a port override in `scripts/test-upstream.mjs` would help every lane.
4. `test-upstream`/redirect: a converted export that is a plain object rather than a class (the
   preprocessor's static-only `Preprocessor` is `{ run }` natively) works with the loader as is; keep it so.

5. **(G4) Export core internals for redirection.** Core's converted internals (`Debug`, `StringIds`,
   `RefCountedKeyCache`, ... 19 files listed as "not in the package") are not exported by the build, so
   upstream tests and still-upstream modules use upstream copies (two `Debug`s: a stub of `Debug.warnOnce`
   misses the build's call). The graphics barrel re-exports `Debug` meanwhile; please export core
   internals from a core barrel (or an internal channel) and the lane drops that line.
6. The lane barrel exports internal names (`DeviceCache`, `GpuProfiler`, `Null*`, `Webgl*`,
   `getPrimitiveCount`, ...) because the redirect needs them in the build. They are not upstream public
   names; the package's public export list should filter them (an internal export channel would do both).
   Done in round 4 together with G4 (the test entry `src/playcanvaslil-internal.lil` exports internals); the
   barrel's `Debug` re-export is gone.
7. **(G7, round 3) Switch the externs to the native graphics modules** converted this round: `Texture`,
   `IndexBuffer`, `VertexBuffer`, `VertexIterator`, `UniformBufferFormat`/`UniformFormat`, `SceneColorMapHandle`,
   `SceneDepthMapHandle` (in `src/shaderlib/upstream.lil` and the other lanes' bridges that feed
   `src/externs.lil`). Until then the package holds two copies of each. Still upstream in this lane: `Shader`,
   `BindGroupFormat`/`BindTextureFormat`/`BindUniformBufferFormat` (next slice), imported through the shaderlib
   bridge.
8. **(G8) `npm run build:lane` and external paths** (G-C1 below): the externals are written relative to the
   entry's directory, not the output file's. Check that `.tmp/lanes/<lane>.mjs` resolves them after round 4.
9. **(G9, round 3) One suite difference after the merge of round-4 `main`:** `Tracked resource counts reflects
   allocation and destruction in the existing registries` (`test/platform/graphics/resource-counts.test.mjs`).
   Cause: scene's externs `FramePassColorGrab`/`FramePassDepthGrab` reach upstream `render-target.js` →
   `graphics-device.js` inside the redirect loader's external closure, so the one `graphics-device.js` instance
   imports the `?upstream` copies of `vertex-buffer.js`, `index-buffer.js` and `uniform-buffer.js` (converted this
   round), and its `instanceof` in `getResourceCounts` misses the test's (build) buffers. `graphics-device.js`
   uses those classes only at call time, so adding `src/platform/graphics/{vertex-buffer,index-buffer,
   uniform-buffer,storage-buffer,texture}.js` to `SHARED_FROM_BUILD` in `test/redirect-loader.mjs` fixes it
   (measured with that edit applied locally and reverted: `test-upstream --lane graphics` 4,818 tests, 4,774 passed,
   0 failed, 44 pending, 129 files redirected);
   it goes away by itself when graphics converts `graphics-device.js` (next slice) or scene converts the grab
   passes. Measured: with the lane's barrel build (`build-lane.sh`, no scene externs) the full suite has 0
   differences.

10. **(G10, round 4) Switch the remaining graphics externs to the native modules:** `Shader`, `BindGroupFormat`,
    `BindTextureFormat`, `BindUniformBufferFormat` (+ `BindStorageTextureFormat`, `BindStorageBufferFormat`),
    `UniformBufferFormat`/`UniformFormat`, `RenderPass`, `FramePass`, `GraphicsDevice` in `src/shaderlib/upstream.lil`,
    `src/scene/upstream.lil` and `src/externs.lil`. Native texture declarations read the native `dimension` field.
    Import-closed caveat: until the WebGL device is native (next round), the official build's external
    `WebglGraphicsDevice` resolves `../graphics-device.js` inside the external closure to the `?upstream` copy, so
    the package would hold two `GraphicsDevice` classes; keep `GraphicsDevice` external there until
    `webgl-graphics-device` lands, or add `src/platform/graphics/graphics-device.js` to `SHARED_FROM_BUILD`.

## Compiler issues

- **G-C1 External import paths follow the entry, not the output.** `import extern { X } from
  "../../upstream/engine/src/x.js"` in `src/shaderlib/upstream.lil` is emitted as `from"../upstream/engine/..."`
  when the entry is `src/playcanvaslil.lil` and `from"../../upstream/..."` when it is `src/graphics/index.lil`:
  the path is made relative to the entry's directory, whatever `--out-dir` is. `npm run build:lane` writes
  `.tmp/lanes/<lane>.mjs` (two levels down) from the one-level entry, so its externals do not resolve
  (`ERR_MODULE_NOT_FOUND .tmp/upstream/engine/...`). Workaround: copy the build one level down
  (`.tmp/x.mjs`), or build the barrel and place it two levels down (`build-lane.sh`). Expected: paths relative
  to the written file.
- **G-C2 A `const string` initialized by a template literal without substitutions** (`const string vs = \`...\`;`)
  fails with "const evaluation encountered a host, effectful or unsupported operation"; a plain string literal of
  the same text works. Workaround: double-quoted literals (`webgl-xr-msaa-copy.lil`).
- **G-C3 Expression `if` takes no `else if` chain** ("expected `{` before expression-if else value") and its
  branches take a single expression, not statements. Workaround: statement `if`/`else if` or a helper
  (`layerCount` in `texture.lil`). Language-doc question rather than a bug, recorded so the lanes stop
  rediscovering it.

- **G-C4 Typed `string.replace` takes only a `Regex`.** `src.replace("@@@", code)` on a `string` is rejected; the
  port has `replaceMarker` (first occurrence, with JS's `$$`/`$&`/`` $` ``/`$'` expansion) in
  `shader-processor-glsl.lil`. Expected: a string pattern overload with JS semantics.
- **G-C5 A `T?` field of a host-shaped result crosses as `undefined` when absent**, where upstream returns `null`
  (`ShaderProcessorGLSL.run(...).viewBindGroupFormat`). Workaround: declare `T | null`.
- **G-C6 `match` rejects an optional enum, and a null check plus `continue` does not narrow** (issue 5).
  Workaround: a `None` member (`Keyword.None` in `shader-processor-glsl.lil`).
- Issue 9 (sealed virtual calls skip JS overrides) has a new repro from `GraphicsDevice` (a JS subclass overriding
  a sealed virtual printed 1, 2 instead of 100); the device calls its overridable setters through the instance
  until the WebGL device is native (next slice), which removes the JS subclass.

- **G-C7 An internal class instance handed out as `JsValue` loses its methods.** A class whose methods only host code
  calls (here a `DeviceCache` entry whose `loseContext(device)` the cache calls) is dissolved and the methods are
  dropped as unused: `class C { void loseContext(JsValue d) {} }  JsValue make() { return new C() as JsValue; }`, then
  JS calls `make().loseContext(x)` → `TypeError: not a function`. In `webgl-mipmap-renderer.lil`/`webgl-shader.lil`
  this broke shader recompilation after a context restore (GL stream call 1,355). Workaround: an `object { ... }`
  literal with closures. Expected: a class value escaping to `JsValue` keeps its methods (or the cast is rejected).
- **G-C8 A block arm in `match` parses as a record literal.** `match (e) { A => { stmt; }, _ => {} }` fails with
  "expected `:` after record key" at the first statement. Workaround: a helper function per arm
  (`syncCameraDepthTexture` in `webgl-xr-bridge.lil`).

## Integrator notes

- **29 Nov, round 4: merged `0c5027c`.** Core internals (`Debug`, `DebugHelper`, `StringIds`,
  `RefCountedKeyCache`, `TagsCache`, ...) are exported by the test entry now (your G4/request 5), and the published
  package drops barrel internals (request 6). Drop the `Debug` re-export from your barrel and import it from
  `src/core/debug.lil`. Your native `DeviceCache`, `ShaderDefinitionUtils` and `VertexFormat` replaced the upstream
  externs in `src/shaderlib/upstream.lil` and `src/scene/upstream.lil`. Still external (convert these first, other
  lanes wait on them): `Shader`, `UniformBufferFormat`/`UniformFormat`, `BindGroupFormat`/`BindTextureFormat`/
  `BindUniformBufferFormat`, `Texture`, `IndexBuffer`, `VertexBuffer`, `VertexIterator`, `SceneColorMapHandle`,
  `SceneDepthMapHandle` (see `src/externs.lil`).
- **30 Nov, round 8.** 7 calls go through `(Debug as JsValue).assert/warnOnce(...)`, which `strip_debug` cannot drop; `core/debug.lil`'s helpers are now `debug void`, so `debugAssert`/`debugWarnOnce` vanish from release builds. Please switch.
