# Lane `scene`

Upstream scope: `src/scene/**` (playcanvas v2.24.2) except `shader-lib/`, `materials/`, `gsplat*/`, `shader-pass.js`,
`camera-shader-params.js`. **104 files, 1,264,725 B.** LilScript dir `src/scene/`, branch `lane/scene`.

Upstream test baseline for the lane (`test/upstream-baseline.json`, files under `test/scene/` in scope): **51 files,
648 passed, 12 pending, 0 failed**. Almost every `test/framework/**` file also builds scenes (Application, entities,
components), so "every test touching a file" means the **full suite** (311 files, 4,771 passed, 44 pending) with the lane
redirected; the 51 scene files are the fast loop.

Status (2026-11-29, round 6): converted **49 / 103 files, 400,879 / 1,229,493 B**: `geometry/*` (13), `graph-node`,
`animation/animation`, `animation/skeleton`, `morph-target`, `morph`, `morph-instance`, `skin`, `skin-instance`,
`skin-instance-cache`, `camera`, `light`, `lighting/light-list`, `renderer/light-camera`, `mesh`, `render`,
`sprite`, `fog-params`, `render-view`, `lighting/lighting-params`, `texture-atlas`, `picker-id`, `light-mask`,
`clip-planes`, `area-light-luts`, `batching/{batch,batch-group,skin-batch-instance}`, `composition/render-action`,
`skybox/sky-geometry`, `renderer/mesh-instance-sorter`, `graphics/{noise-textures,fisheye-projection,lightmap-cache}`,
`compress/{compress-utils,decompress}`, `immediate/line-writer`.
`npm run native-audit` (scene): 52 files, 6,478 lines, 517 `JsValue`, 7 string comparisons, 8 string matches,
0 unions, 148 optionals.

Round 7 slice C (2026-11-30): converted **61 / 103 files, 622,554 / 1,229,493 B** (+12 files, 221,675 B):
`mesh-instance`, `renderer/view-textures`, `layer`, `composition/layer-composition`, `graphics/light-cube`,
`renderer/{shadow-map,shadow-map-cache,world-clusters-allocator}`, `lighting/{lights-buffer,world-clusters,
light-slot-uniforms,light-texture-atlas}`, on main's native `BindGroup`/`UniformBuffer`/`UniformFormat`,
`DepthState`, `BlendState`, `debug-graphics` and `getDefaultMaterial`. Gate: `node scripts/lanes/scene/test-entry.mjs`
(internal entry + lane internals, development, debug kept, `--retained-bytes 4G`, ~14 s) then the whole ledger
`node scripts/test-upstream.mjs --build .tmp/lanes/scene-test.mjs --also <wip>`: 4,774 passed / 44 pending / 0 failed,
373 files redirected, same list as upstream (request 12). Differentials bit-exact: clusters 52,765,668 values
(200 programs, 56,331 lights), light 2,778,517, graph-node 8,216,285, skeleton 1,313,400, leaves 865,542, geometry
213,464. Follow-ups: MeshInstance carries 157 `JsValue`; mesh-instance debug checks can become `debug` blocks;
lighting copies of Light getters go once request 14 lands.

Round 9 slice D (2026-11-30): converted **92 / 103 files, 939,968 / 1,229,493 B** (+31 files, 317,414 B): `model`, `frame-graph`, `batching/batch-manager`,
`immediate/{immediate,immediate-batch,immediate-batches}`, `skybox/{sky,sky-mesh}`, `lighting/world-clusters-debug`,
`renderer/{culler,layer-render-step,frame-pass-multi-view,frame-pass-postprocessing,render-pass-shadow-directional,
render-pass-shadow-local-clustered,render-pass-shadow-local-non-clustered,shadow-renderer-directional,
shadow-renderer-local}`, `graphics/{quad-render,quad-render-utils,render-pass-shader-quad,post-effect,
frame-pass-color-grab,frame-pass-depth-grab,reproject-texture,env-lighting,prefix-sum-kernel}`,
`graphics/radix-sort/*` (4). Public now from the lane: `Model`, `BatchManager`, `Sky`, `QuadRender`,
`drawQuadWithShader`, `RenderPassShaderQuad`, `PostEffect`, `FramePassColorGrab`, `reprojectTexture`, `EnvLighting`,
`ComputeRadixSort`. Gate: 4,774 passed / 44 pending / 0 failed, 438 files redirected; differentials unchanged. The grab passes and the shader quad are no longer upstream externals: `Camera`'s
`_enableRenderPassColorGrab`/`_enableRenderPassDepthGrab` moved to the grab modules (`enableColorGrab`,
`enableDepthGrab`, installed on `Camera.prototype`), since static imports are acyclic and the grab passes import
`Camera`. Left (11): `renderer/{renderer,forward-renderer,shadow-renderer,render-pass-forward,
frame-pass-update-clustered,render-pass-cookie-renderer}`, `scene`, `particle-system/*` (4). The culler, shadow
renderers and render passes still reach the renderer as a host value until `renderer.js` is native.

Round 7 (2026-11-29), the size row (integrator note of round 4: 1.409 / 1.489 / 1.446 for 24 names):
- `node scripts/size-groups.mjs lane-scene` no longer builds (request 9), so `scripts/lanes/scene/size-row.mjs`
  builds the row lane-side, same method ((core-math + scene) − core-math, effort 16, 34 names now that
  `lane-entry.mjs` publishes Camera/Light/Mesh/...). Against `build-original.mjs` it reads 0.608 / 0.661 / 0.639,
  but that original bundles the 20 upstream modules we import external (request 10).
  `scripts/lanes/scene/size-fair.mjs` links the original with exactly our externals (esbuild/terser/oxc lanes):
  **before 0.997 / 1.059 / 1.026, after this round 0.988 / 1.058 / 1.023** (ours +115,864 / 35,134 / 29,328 vs
  best +117,255 / 33,210 / 28,670). The row still loses on gzip and brotli.
- `scripts/lanes/scene/attribute.mjs <module> [filter] [--dump <source>]` charges output bytes to `.lil` sources
  via the external source map. Mapped scene code is 0.877 of upstream's per-file esbuild minification; the loss is
  glue: duplicate field stores (compiler issue 13), enum ladders (14), argument temporaries (15); together about
  2.7 KB raw / 0.5 KB gzip. The rest of the gzip gap (~1.4 KB) is not attributed yet.
- GraphNode declares its constant initial values on the fields (−1,030 B raw at effort 16).
- Gate: full suite with 95 files redirected, 4,774 passed / 44 pending / 0 failed, same list as upstream; GraphNode
  differential bit-exact (300 programs, 8.2M floats, events and find equal).

Round 6 (2026-11-29), finishing the interrupted round's WIP (13 files: light, light-list, light-camera, mesh,
morph-instance, skin-instance, skin-instance-cache, render, sprite, batch, skin-batch-instance, render-action,
sky-geometry; Skeleton/Animation without string dictionaries; GraphNode recursion as upstream):
- Compile fixes: `Uint16Array` alias of `clusteredData` over one explicit `ArrayBuffer`; `float(int)` instead of
  `as float`; R3 initialization order in `MorphInstance`/`Light`; `int` has no `min`; `undefined` needs its type.
  Iterate with `lilc --config <entry toml> --target js-module --check` (0.2 s) before the 2-3 min test build.
- **Bug found by the gate: an extern of a non-leaf upstream module duplicates the world.** `light.lil` imported
  upstream `ShadowRenderer` for `createShadowCamera`; the loader resolves an extern's closure to the upstream
  originals, so the shadow cameras were upstream `GraphNode`/`Camera` objects and `setRotation(ourQuat)` failed
  its `instanceof` (11 shadow tests, NaN shadow matrices). Fixed with a native `createShadowCamera` on the native
  `LightCamera`. Rule: every extern in `src/scene/upstream.lil` must have no lane-converted file in its import
  closure (checked with a closure walk; all remaining externs are clean).
- Gate: full suite, 105 files redirected (13 via `--also` until the status file lists them): 4,774 passed / 44
  pending / 0 mismatches.
- Differentials (all bit-exact): geometry 227 configs / 213,464 elements; GraphNode 300 programs / 8,216,285 floats;
  leaves (light-mask, clip-planes, mesh-instance-sorter, line-writer) 865,542 values; Light 300×80 / 2,778,517
  values; Skeleton+Animation 300×60 / 1,313,400 values.
- GraphNode bench (`benchmarks/lanes/scene/graph-node.bench.mjs`, 7 alternating processes, load ~7), ratio
  lane/upstream as median / min:
  - dev build (unoptimized, the test build): loses every row (min 1.06–1.83). Not a published shape.
  - production build, effort 4 (`--mode production`, `logical_work` raised to 4e10, 8 s): sync 10k all dirty
    0.83 / 0.94, **100k all dirty 0.99 / 1.10**, 100k 1% dirty 0.89 / 0.92, rotateLocal+getPosition 1.00 / 0.66,
    chain 0.85 / 0.78, setPosition+Euler 0.95 / 0.77. The 100k all-dirty minimum is the one losing number: next.
  - the effort-16 production build of the lane test entry stops with `Candidate(Budget(WorkExhausted(Baseline)))`
    under the package's `logical_work = 2000000000` (request 8).

Round 5 (2026-11-29), finishing the interrupted round's WIP (camera, morph, batch-group, mesh-instance-sorter,
noise-textures, fisheye-projection, lightmap-cache, area-light-luts) after merging `main` (upstream v2.24.3):
- `Camera`, `Morph`, `BatchGroup` are public through the barrel; the internals go to the test barrel.
- Upstream graphics classes (`Texture`, `DeviceCache`, `VertexBuffer`, `IndexBuffer`, `VertexFormat`,
  `VertexIterator`, `SceneColorMapHandle`/`SceneDepthMapHandle`) and the two grab passes are extern imports in
  `src/scene/upstream.lil`. The test entry imports `upstream.lil` before the package entry so the externals
  evaluate first (compiler issue 18, as shaderlib does); that unblocked `area-light-luts`.
- `Camera` reads `CameraShaderParams.clipPlanes` through its public accessor (`CameraFlags` is private to
  shaderlib; request 5). `clippingPlanes` calls upstream `Debug.assert` (test `CameraComponent uses up to 8
  planes` stubs it with sinon; our `debugAssert` is invisible to the stub; request 6).
- Fixes found by the build: R3 field initialization in `BatchGroup` (lists built before `_obj`), `int.max` does
  not exist (sorter grows with explicit compares, same as `Math.max(count, 2·len, 64)`), `GraphNode?` → node via
  one trusted view `cameraNode()` (upstream reads `_node` unguarded).
- Gate: full suite (v2.24.3, 312 files, 4,818 tests), 92 files redirected: 4,774 passed / 44 pending / 0
  mismatches.

Round 4 (2026-11-29), reviewing the interrupted Antigravity WIP:
- **The package build hides internal modules from the tests.** `test/redirect-loader.mjs` serves a redirected
  file's names that the build does not export from upstream, so `picker-id`, `light-mask`, `line-writer`,
  `clip-planes` and `compress/*` (not public) were "green" while upstream code ran. The gate is now the lane test
  build `scripts/lanes/scene/test-entry.mjs`: the package entry plus `test/lanes/scene/all-entry.lil` (internal
  exports) in one build. With it, two real bugs showed up and were fixed:
  - `PickerId.get is not a function` (597 failures): `PickerId` is an instance of core `NumericIds`, which is not
    public, so its methods were not emitted. The test entry exports `NumericIds`; the native MeshInstance will
    call it statically.
  - `FogParams.type` dropped values that are no `FOG_*` constant (`DynamicSkyEffect` sets a `'haze'` fog). The
    enum stays internal and any other value is kept as given (`_customType`).
- Gate: full suite, 85 files redirected: 4,774 passed / 44 pending / 0 mismatches.
- Known waste, next: `Skeleton.addTime` still writes the `_currKeyIndices` string dictionary next to the typed
  `_currKeys`; `Animation._nodeDict` and `LightingParams.applySettings` go through `JsValue`. No upstream test
  covers `Skeleton`/`Animation`/`ClipPlanes`/`light-mask`: they need differential tests before `verified`.

GraphNode (round 3, 2026-11-28):
- native on the integrator's `Vec3`/`Quat`/`Mat3`/`Mat4`/`EventHandler`/`Tags`; every pinned field keeps its
  upstream name; accessors (`right`, `up`, `forward`, `normalMatrix`, `enabled`, `parent`, `path`, `root`,
  `children`, `graphDepth`, `worldScaleSign`) are `Object.defineProperty` on the prototype (compiler issue 1).
- dynamic calls only at upstream override points: `_sync` (ElementComponent replaces it per instance, called from
  `getWorldTransform`/`syncHierarchy`), `setPosition` (replaced per instance; called by `translate`,
  `addChildAndSaveTransform`), `_notifyHierarchyStateChanged`/`_onHierarchyStateChanged` (Entity), child
  `destroy`, `_cloneInternal`. Everything else compiles to static module functions (checked in the output).
- `find`/`findOne`/`findByTag`/`findByName`/`findByPath` walk the tree with module functions (no closure, no
  `forEach` per node); a function-valued attribute is still called unbound, as upstream (so `find('getName', x)`
  throws the same TypeError).
- upstream tests: full suite, 31 files redirected (17 core, 13 geometry, graph-node), 4,771 passed / 44 pending /
  0 mismatches.
- differential: `test/lanes/scene/graph-node.differential.mjs`, 300 seeded programs × 120 steps over all 24
  mutating operations (hierarchy edits, local/world setters, translate/rotate/lookAt, scale compensation, enable
  toggles, clone/copy, destroy), each step reading every getter: 8,216,285 floats `Object.is`-equal, event logs
  equal, 2,233 exceptions equal by message (upstream's scale-compensation chain without a scaled ancestor throws
  in `mul2`; the port keeps that). `find` family equal.
- size and speed: see "Round 3 measurements" below.

Geometry slice measurements (round 2, 2026-11-28, compiler via `lilc`; machine load average ~28, so timings are
indicative only):
- upstream tests: full suite with the 13 files redirected, 4,771 passed / 44 pending / 0 mismatches vs baseline.
- differential: 227 option configs, 213,464 array elements, all bit-identical (`Object.is` per element).
- size vs upstream esbuild-minified slice (core imports external): effort 4: raw 12,921 vs 11,490 (1.125), gzip
  4,787 vs 4,112 (1.164), brotli 4,095 vs 3,540 (1.157); effort 16 (before the cone refactor): brotli 4,011 (1.133).
  **Loss.** Causes, measured by hand-patching the effort-16 output: `|0` guards −61 B brotli, spelled-out
  `a[k]+=x` −136 B, one-argument `push` −28 B, `??void 0` −35 B (compiler issues 4, 5, 7, 8 below); with all of
  them fixed the slice would be 3,764 B (1.063). The rest is structural: upstream calls core `Vec3`/`Vec2`
  methods (external in the slice measurement, paid once in the full engine) where ours writes the math out on
  scalars for bit-exact speed. Re-measure when the integrator's core math is importable natively.
- speed (median of 15 rounds, three runs, ratio lane/upstream, lower wins): calculateNormals 0.71–1.02,
  calculateTangents 0.71–0.99, Box 0.91–1.09, Sphere 1.09–1.17 (**loss**: three one-argument pushes per
  attribute where upstream does one `push(x, y, z)`), Capsule 0.58–1.35, RoundedBox 0.91–1.10. Re-run on a quiet
  machine before publishing.
- Cone/Cylinder/Capsule: `ConeBaseGeometry` (not exported from `playcanvas`) has an empty constructor and the
  shape is built by `buildCone(...)`, so each subclass reads its option bag once into locals instead of once per
  `super` argument.

Lane tooling:
- **gate**: `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/lanes/scene/test-entry.mjs`, then
  `node scripts/test-upstream.mjs --lane scene --build .tmp/lanes/scene-test.mjs` (exit 0 = baseline pass list);
  the plain `npm run build:lane -- scene` build leaves internal modules upstream in the tests;
Older (round 2–3) tooling:
- build: `~/eddocu-work/playcanvaslil/lilc --config scripts/lanes/scene/lane.toml --target js-module
  src/scene/lane.lil -o .tmp/lane-scene/lane.mjs` (effort 4, iteration only); measured builds use the integrator's
  `lilscript.toml` settings without `[delivery]` (effort 16, mangling, pooled strings);
- upstream tests with core redirected too: `node scripts/lanes/scene/test.mjs --build .tmp/lane-scene/lane.mjs
  --files <17 converted core files from PORT_STATUS.md>,<lane files>`;
- size: `node scripts/lanes/scene/size.mjs test/lanes/scene/upstream-lane.mjs <lane build> --bundle-core`
  (upstream modules with the same public names, core bundled);
- GraphNode: `node test/lanes/scene/graph-node.differential.mjs <build> [programs] [steps]`,
  `node benchmarks/lanes/scene/graph-node.bench.mjs <build> [--procs N] [--rounds N]` (alternating processes);
- upstream tests: `node scripts/lanes/scene/test.mjs --build <module> [--files a.js,b.js] [filters]` redirects the
  status file's converted files (or `--files`) through `test/redirect-loader.mjs` and exits 0 only when every
  selected test has its `test/upstream-baseline.json` outcome;
- differential: `node test/lanes/scene/geometry.differential.mjs <module>`;
- benchmark: `node benchmarks/lanes/scene/geometry.bench.mjs <module>`.

## 1. Constraints found while reading upstream and its tests

Public behaviour is fixed; the tests also pin a set of **private** members. They are ABI for this lane.

| Pinned by tests | Members |
| --- | --- |
| `GraphNode` (entity, mesh-instance-node, renderer tests) | `_enabled`, `_enabledInHierarchy` (written), `_aabbVer` (written: -1, `1-v`, 0), `_dirtyWorld`, `_dirtyLocal`, `_dirtyNormal`, `_children`, `_parent`; `_sync` and `setPosition`/`setLocalPosition` are **replaced as own properties** by `ElementComponent`, so `syncHierarchy`/`getWorldTransform` call `this._sync()` dynamically; `Entity` overrides `_onHierarchyStateChanged`, `_notifyHierarchyStateChanged`, `_cloneInternal` |
| `MeshInstance` | `_shaderDefs` (int bits), `_updateShaderDefs`, `_shaderCache` (a `Map`; `.values()` items have `.shader`), `_scopeParameters`/`_materialOverrides` (arrays of `{name,...}`; `.length = 0` written), `_materialLayoutVersion`, `_materialUniformBuffer`, `_materialBindGroup`, `_syncedMaterialDataVersion`, `_debugOverrideSnapshots`, `_materialTextureOverrides`, `_aabb.halfExtents`, `_aabbVer`, `_sortKeyForward` (bucket<<23 \| alphaTest bit \| matId), `storageSlot`, `storageSlotVersion`; `_customAabb`, `_updateAabb`, `_updateAabbFunc`, `_layer`, `_sortKeyDynamic` are written by sprite/element/particle/batch code |
| `Layer` | `meshInstancesSet` and `shadowCastersSet` **stay real `Set`s** (sinon spies on `Symbol.iterator`: adding never iterates, the first read after a removal iterates once); `meshInstances`/`shadowCasters` keep array identity; `_shaderVersion`; `_visibleInstances`; `getCulledInstances(cam).opaque` is a `MeshInstance[]` |
| `LayerComposition`, `Camera`, `Light` | public members, `camera._clipPlanes.planesData/paramsData`, `camera._xrViews`; light `_colorLinear` (identity with the slot uniform's `.color.value`), `_shadowCascadeDistances`, `_shadowCascadeParams`, `_isVsm`, `_shadowMap.renderTargets`, `getRenderData`, `releaseRenderData`, `atlasSlotUpdated`, `atlasViewportAllocated`, `_type`, `key` |
| `Renderer` / `ForwardRenderer` | `_shadowRendererDirectional.{cull, cullBounds, getLightRenderPass, prepareShadowMap}`, `_shadowRendererLocal.cull`, `shadowRenderer.{submitCasters, renderFace, viewUniformFormat}` (replaced by wrappers), `_shadowMapUpdates`, `culler.requestDirectionalShadowCull`, `_isMultiview`, `renderForward(camera, rt, drawCalls, ...)` argument order, `debugDrawLimit*`, `getViewUniformFormat(isClustered, lightList)`, `getLightSlotUniforms(i)`, `_lightSlotUniforms`, `dispatchLights`, `setCameraUniforms`, `setupViewUniformBuffers`, `setupViewBindGroup`, `setupMeshUniformBuffers`, `_viewBindGroups`, `_viewBindGroupOffsets`, `restoreMaterialOverrides`, `setupMaterialOverrideBindGroup`, `_boundMaterialBindGroup`, `setMeshInstanceMatrices`, `alphaTestId`, `worldClustersAllocator`, `_renderPassUpdateClustered.beforePasses`; `app-stats` reads `_forwardTime`, `_cullTime`, ... |
| Lighting internals | `WorldClustersAllocator.{reset, request, upload, count, empty, _empty, _allocated, _clusters.size}` on a duck-typed layer; `MeshInstanceSorter.{sortMaterialMesh, _prepare, _sort, _sorted}` on plain `{mesh:{id}, _sortKeyForward}` items (stable LSD radix); `LightList.{update, slots, directional, key, hash}` on plain lights (array identity kept); `LightSlotUniforms.prototype._dispatchDirectional` (stubbed); `WorldClustersDebug.render` on a fake clusters object (`cells`, `_cells`, `_maxCellLightCount`, `counts`, `lightsBuffer.boundsMin/boundsDelta`); `LightingParams.areaLightShapes` and the dirty-callback count |
| FrameGraph / passes | `addPass` (stubbed on the prototype), `passes`, `compile`, `render`, `beginMultiView`/`endMultiView`, `_skipStart`/`_skipEnd`, `executeEnabled`, `perView`, `layerRenderSteps`, `internalBeforePasses`, `firstCameraUse`/`lastCameraUse`; `RenderPassShadowLocal*` prototypes stubbed |
| Other | `ParticleEmitter.calculateLocalBounds` replaced per instance before `addTime`; `ImmediateBatch`/`LineWriter` `_positions`, `_colors` (`Float32Array`, capacity×3/×4, start 256, doubling), `_vertexCount`, `_capacity`; `RenderPassShaderQuad.quadRender/shader/numInstances` (default `undefined`); `BatchManager._batchList[i].meshInstance`, `_dirtyGroups` (plain array), `batch.origMeshInstances`; `calculateNormals/Tangents` return plain `Array`s; `Debug.assert(false, ...)` with a literal `false` (mask setter, >8 clip planes); `Debug.warnOnce` text containing `'meshInstance.mesh = mesh'`; ~20 `Debug.deprecated` messages verbatim |

Consequences for the design:
1. **Members that tests or other upstream code read stay as real fields with their upstream names** (no accessor
   shims on hot fields: a `defineProperty` accessor costs more than the int packing saves). Internal-only state is
   free to be redesigned.
2. **Dynamic dispatch is kept exactly where upstream code or tests replace a method**: `GraphNode._sync`,
   `_onHierarchyStateChanged`, `_notifyHierarchyStateChanged`, `_cloneInternal`, `ParticleEmitter.calculateLocalBounds`,
   `ShadowRenderer.submitCasters/renderFace`, `Renderer.renderForward`, `setMeshInstanceMatrices`,
   `FrameGraph.addPass`, the shadow-pass prototypes, `MeshInstance.isVisibleFunc`, `Layer.customSortCallback`/
   `customCalculateSortValues`, `onPreRender`/`onPostRender` hooks. These go through `(x as JsValue).name(...)`
   (R12). Everything else is a static call.
3. Object-keyed `Map`/`Set`s that tests observe (`_shaderCache`, layer sets) stay; the hot path uses an int-indexed
   side structure next to them (see section 3).

## 2. Data layout, enums, flags, structs

### Enums (internal; public constants stay the shared `const` ABI from the integrator's constants module)
Integer families already ints upstream become `enum X: int` with upstream values as ABI: `BlendType`, `SortMode`,
`Projection`, `LightType`, `LightShape`, `LightFalloff`, `ShadowType`, `ShadowUpdate`, `Tonemap`, `Gamma`,
`RenderStyle`, `Aspect`, `ParticleSort`, `EmitterShape`, `ParticleOrientation`, `ParticleMode`, `SpriteRenderMode`,
`BatchGroupType`, `FrameGraphStore`, `CullMode` (from graphics), `PrimitiveType` (from graphics).

Flags: `flags enum ShaderDef: int` (SHADERDEF_* bits; `_shaderDefs` keeps holding the raw int), `flags enum Mask: int`
(MASK_AFFECT_DYNAMIC/LIGHTMAPPED/BAKE), `flags enum ShadowCascadeMask`, `flags enum NodeDirty: int { Local, World,
Normal, ScaleSign }` (internal only), `flags enum ActionFlags: int` (RenderAction's seven booleans:
clearColor/Depth/Stencil, triggerPostprocess, firstCameraUse, lastCameraUse, useCameraPasses), `flags enum
AreaLightShape: int`.

String-valued public constants (14 families: FOG_*, SKYTYPE_*, DITHER_*, DETAILMODE_*, REFLECTIONSRC_*,
AMBIENTSRC_*, PARALLAX_*, SHADERPASS_*, EVENT_*, SHADOWCAMERA_NAME, SCENETEXTURE_DEPTH, BatchGroup MODEL/ELEMENT/
SPRITE/RENDER, `reprojectTexture` distribution, `Light.cookieChannel`) get internal `enum FogType: int`,
`SkyType: int`, `DitherMode: int`, `DetailMode: int`, `ReflectionSource: int`, `AmbientSource: int`,
`ParallaxMode: int`, `BatchGroupType: int`, `ReprojectDistribution: int`, plus a 3-bit-per-channel `CookieChannel`
int. Conversion happens once in the setter (`fromName`), the getter returns the stored public string. Where upstream
feeds the string into GLSL or a cache key (`FOG` define, `cookieChannel` in `light.key`), the string is produced
from the int by a `const string[]` table, so the program sources stay byte-identical. Event names stay strings
(they are `on()` keys).

### GraphNode (the hottest structure)
- Public class `GraphNode extends EventHandler` (EventHandler from core: external until the integrator converts it).
- Keeps public `Vec3`/`Quat`/`Mat4` fields as upstream (`localPosition`, `localRotation`, `localScale`,
  `localTransform`, `worldTransform`, ...), because users hold these objects.
- Pinned bools (`_dirtyLocal`, `_dirtyWorld`, `_dirtyNormal`, `_enabled`, `_enabledInHierarchy`, `_frozen`) stay
  `bool` fields; `_aabbVer`, `_graphDepth`, `_worldScaleSign` are `int` fields.
- `_sync` keeps upstream's order of float operations (TRS compose from `localPosition/Rotation/Scale`, then
  `mul2(parent.worldTransform, localTransform)` with scale compensation) but is written as scalar code on the
  `Mat4.data` `Float32Array`s, with no temporaries.
- `syncHierarchy` becomes an iterative depth-first walk with a module-level reusable `GraphNode[]` stack (no
  recursion, no closure); each node is visited with the dynamic `_sync()` call only when the instance or its class
  overrides it (one prototype-identity check per node, `hasDefaultSync`), otherwise the static scalar body.
- `_dirtifyWorldInternal` is iterative with the same stack; it still bumps `_aabbVer` and sets `_dirtyNormal`
  per node in upstream order.
- `find*`/`forEach` take callbacks: they stay closures at the API edge only.

### MeshInstance
- Public class, pinned fields kept. Internal additions: `int _shaderKey0.._3` replace the `Uint32Array(4)` hash
  input; `getShaderInstance` first probes an int-keyed open-addressing table (`Int32Array` keys + `ShaderInstance[]`
  values) and only on a miss touches the pinned `_shaderCache` `Map` (which stays the source of truth tests read).
- `aabb` for non-skinned meshes: scalar transform of `mesh.aabb` center/half-extents by `node.worldTransform.data`
  straight into `_aabb`, gated on `_aabbVer` equality (no `BoundingBox` copy).
- Skinned: per-bone min/max as one `Float32Array(6·bones)` on the mesh (`_boneAabbData`), filled once.
- `setParameters`/`restoreReplacedParameters`: parallel arrays `ScopeId[]` + data, alongside the pinned
  `_scopeParameters` object list.

### Frame path (renderer, culler, layers, lights)
- **Dense ids.** Every `MeshInstance`, `Light`, `Camera`, `Layer` and `Material` gets an int id from a per-kind
  free-list allocator at construction (released in `destroy`). Per-frame membership uses **frame stamps**
  (`Int32Array stamp` indexed by id, compared with a frame counter) instead of `_tempLightSet`, `_tempLayerSet`,
  `processingMeshInstances`, `_tempMaterials`, `Camera._cullLayers` Sets.
- **Visible lists.** `Layer._visibleInstances` stays (pinned); its `opaque`/`transparent` arrays are reused per
  (layer, camera slot) instead of rebuilt, and a parallel `Int32Array` of mesh-instance ids plus a `Float32Array` of
  sort distances feed the sorter. `cullMeshInstances` is a typed loop over the frustum planes (6×4 floats) and each
  instance's cached world AABB.
- **Sorter.** `MeshInstanceSorter` already does an LSD radix sort on `_sortKeyForward`/`mesh.id`; keep the pinned
  `_prepare/_sort/_sorted` API, use `Uint32Array` key planes and an `Int32Array` permutation.
- **Draw calls.** `renderForwardPrepareMaterials` writes into preallocated parallel arrays (`MeshInstance[]`,
  `Int32Array shaderInstanceIndex`, `Uint8Array isNewMaterial`, `Int32Array lightMaskChanged`) grown by doubling;
  no `addCall` closure and no per-layer `options` object.
- **Passes.** `RenderPassForward`, `LayerRenderStep`, `FramePassPostprocessing`, `FramePassMultiView`,
  `RenderPassShadowDirectional`/`LocalNonClustered` come from pools indexed by (render-action index) and (light id,
  camera id, face), reset at `frameUpdate`; the pass objects stay real class instances because tests and extras
  inspect them.
- **Light list.** `LightList.update` computes `hash` as an int (FNV over light ids and keys); the `key` string
  (pinned) is rebuilt only when the hash changes.
- **Clusters.** `WorldClusters.collectLights`: SoA `Float32Array` bounds (6 per light), `Int32Array` cell counts
  (already pinned `counts`), no `ClusterLight` objects; `LightsBuffer.addLightData` writes straight into the
  texture's `Float32Array`/`Uint8Array`. `WorldClustersAllocator._clusters` stays a `Map` (pinned `.size`) keyed by
  the int light-id hash.
- **Shadow cascades and render data.** `Light._renderData` lookup by (camera id, face) in an `Int32Array` index into
  a pooled `LightRenderData[]`, instead of a linear search over objects.
- **Light texture atlas.** typed slot table (`Float32Array` 4 per slot) replacing `Slot`/`Vec4` objects; sorting with
  an in-place insertion sort on an `Int32Array` (light counts are small) instead of a comparator closure.

### Particles
- CPU updater state in the existing `Float32Array`s; `vbToSort` becomes `Int32Array` indices + `Float32Array`
  distances sorted by a typed in-place sort (no `[i, dist]` pairs, no comparator closure); the lock view is cached
  per vertex buffer instead of `new Float32Array(lock())` each frame; `_compParticleFaceParams` scratch hoisted.

### Batching, immediate, sky, misc
- `BatchGroup` keeps the public `MODEL/ELEMENT/SPRITE/RENDER` strings; internally `_obj` becomes
  `MeshInstance-owner[][]` indexed by `BatchGroupType`. `_batchList`/`_dirtyGroups` stay plain arrays (pinned).
- `Immediate`: two-level arrays indexed by layer id slot and depth-test flag instead of `Map<Layer>` → `Map<Material>`.
- `Mesh` vertex streams: fixed array indexed by semantic id; descriptor order kept by recording first-set order.
- `Skeleton`: target nodes and keys resolved to int indices once (`addTime` no string lookups).
- `MorphInstance._weights` as `Float32Array`.

### Structs
`struct Aabb6 { float minX, minY, minZ, maxX, maxY, maxZ }` (scratch only, scalar-replaced),
`struct Frustum4 { float nx, ny, nz, d }` used through `Float32Array(24)` storage, `struct ClusterRange
{ int minX, minY, minZ, maxX, maxY, maxZ }`, `struct ShadowViewport { float x, y, w, h }`.

## 3. Internal API (what other lanes may call natively)

Lanes call these through `import { ... } from "../scene/<module>"` once they exist; until then, through the upstream
module. Names are planned; this section is updated when a module lands.

- `graph-node`: `GraphNode` class; native helpers `syncNodeWorld(GraphNode)`, `worldMatrixData(GraphNode) ->
  Float32Array`, `markLocalDirty(GraphNode)`. Used by framework (Entity), components (element, anim targets),
  extras (gizmos).
- `mesh`, `mesh-instance`: `Mesh`, `MeshInstance`; native `meshInstanceWorldAabb(MeshInstance) -> BoundingBox`,
  `meshInstanceId(MeshInstance) -> int`, `setShaderDefs(MeshInstance, ShaderDef)`. Used by components (render,
  model, sprite, element, particlesystem), shaderlib (shader variant keys read `_shaderDefs`).
- `layer`, `composition`: `Layer`, `LayerComposition`; native `layerSlot(Layer) -> int`.
- `camera`, `light`: `Camera`, `Light`; native `lightSlot(Light) -> int`, `cameraSlot(Camera) -> int`;
  `FogType`/`SkyType`/... enums with `fromName`/`name` for shaderlib's `camera-shader-params` and materials.
- `renderer`: `ForwardRenderer` (constructed by framework's AppBase), `Renderer.renderForwardLayer` (lightmapper),
  `ShadowRenderer`, `LightCamera`, `WorldClusters`, `LightList`, `FrameGraph`, `RenderPassForward`.
- `constants`: the scene `enum`s above (beside the integrator's public constants).

This lane depends on: graphics lane (`GraphicsDevice`, `VertexBuffer`, `IndexBuffer`, `VertexFormat`, `RenderTarget`,
`RenderPass`, `FramePass`, `UniformBuffer(Format)`, `BindGroup`, `Texture`, `ScopeId`, `BlendState`, `DepthState`,
`DrawCommands`), shaderlib lane (`ShaderUtils`, `ShaderChunks`, `getProgramLibrary`, `ShaderPass`, `Material`,
`StandardMaterial`, `default-material`, `material-debug`, `CameraShaderParams`), core (integrator: `EventHandler`,
`Tags`, `Debug`, math `Vec2/3/4`, `Quat`, `Mat3/4`, `Color`, shapes `BoundingBox`/`BoundingSphere`/`Frustum`/`Plane`/
`Ray`, `hash`, `sort`, `RefCountedObject`, `RefCountedCache`, `now`, `NumericIds`), framework (`CameraComponent`
type, `Entity` for skinning roots) and next (`gsplat-unified` director hooks).

## 4. Conversion order (import-closed slices, leaves first)

Upstream runtime imports in scope have **no cycles** (DFS over all 104 files); coupling is through back-references
(`Culler.renderer`, `RenderPassForward.renderer`). Slices, each converted and tested as a unit:

| Slice | Files | Upstream B |
| --- | --- | ---: |
| A. leaves | picker-id, light-mask, compress/*, geometry/* (13 files), animation/*, morph-target, skin, area-light-luts, fog-params, clip-planes, render-view, lighting/lighting-params, immediate/line-writer, texture-atlas | ~125 KB, 30 files |
| B. graph | graph-node, mesh, mesh-instance, model, render, skin-instance, skin-instance-cache, morph, morph-instance, sprite | ~245 KB, 10 files |
| C. layers & views | layer, composition/*, renderer/mesh-instance-sorter, lighting/light-list, camera, light, renderer/light-camera, renderer/view-textures | ~170 KB, 9 files |
| D. renderer | renderer/* (rest), frame-graph, lighting/* (rest) | ~380 KB, 27 files |
| E. scene & effects | scene, skybox/*, immediate/*, graphics/* (non-compute), batching/*, particle-system/* | ~260 KB, 25 files |
| F. compute (WebGPU only, used by gsplat) | graphics/prefix-sum-kernel, graphics/radix-sort/* | ~93 KB, 5 files |

A and B together are the first round of conversion (40 files, ~370 KB), B is the GraphNode benchmark. Unconverted
dependencies (core math, EventHandler, graphics, shaderlib) are imported from the upstream module as external
imports (`config/external-hosts.toml` style), never embedded.

## 5. Test, differential and benchmark plan

- **Upstream tests.** Fast loop: `node scripts/test-upstream.mjs test/scene` with the lane redirected (option the
  integrator adds); gate: the full suite with the lane redirected must equal `test/upstream-baseline.json`.
- **Differential (bit-exact, `test/lanes/scene/`).** Seeded random programs run against upstream and the lane build,
  every float compared with `Object.is`:
  - GraphNode: random trees (depth ≤ 12), random set/translate/rotate/lookAt/reparent/enable sequences, then
    `getPosition/getRotation/getWorldTransform/normalMatrix/worldScaleSign/_aabbVer` per node; event logs
    (`insert`, `inserthierarchy`, `childinsert`, `remove*`, `destroy`) compared as sequences.
  - Geometry: every procedural geometry over a parameter grid (positions, normals, uvs, indices, tangents).
  - MeshInstance AABB (static, skinned, morphed), sort keys, culling results per camera, `LightList.key/hash`,
    sorter output order, cluster cell counts and light texture bytes, shadow cascade matrices.
  - Particles: CPU updater state after N steps with a fixed seed (upstream uses `Math.random`: both sides run with
    the same seeded replacement).
- **Rendering/UX.** The integrator's headless suite (shader sources, GL call stream, screenshots); this lane adds
  scenes isolating its features (cascaded shadows, clustered lights, skinning, morph, particles, batching, sky).
- **Benchmarks (`benchmarks/lanes/scene/`, median of 7 alternating processes, upstream vs lane, Node 26 prod build):**
  GraphNode sync 10k/100k nodes (wide and deep trees, all dirty and 1% dirty), `_dirtifyWorld` on deep chains,
  MeshInstance aabb 10k, `cullMeshInstances` 10k/50k, `MeshInstanceSorter` 10k/50k, `LightList.update`,
  `WorldClusters.update` with 64/256 lights, CPU particle `addTime` 10k particles, `Skeleton.addTime` 1k characters.
  Browser frame CPU time for 1k/10k/50k mesh instances uses the integrator's runner.

## 6. Compiler issues (lane-local; for the integrator to fold into `docs/compiler-issues.md`)

Probed with compiler `~/lilscript/target/release/lilscript` on 2026-11-28 (`--profile dev --target js-module`).

1. **No `get`/`set` accessors in classes.** `export class Node { float x; get float px() { return this.x; } }` →
   "expected `;` after statement". PlayCanvas's public classes carry hundreds of accessors (GraphNode, MeshInstance,
   Layer, Camera, Light, Scene, ParticleEmitter). Workaround that compiles and runs: `Object.defineProperty(
   (Node as JsValue).prototype, "px", object { get: (this Node self) => self.x, set: (this Node self, float v) =>
   {...}, configurable: true })` at module start. Cost: startup defineProperty calls and anonymous accessor names
   (upstream's are `get px`). Same as threelil issue 1.
2. **`virtual` dispatch ignores JS subclass overrides of a published class.** `export sealed class Node { virtual int
   sync() { return 1; } }`, JS `class Sub extends Node { sync() { return 7 } }`, LilScript `n.sync()` on a `Sub`
   returns 1. Upstream code replaces `_sync` per instance and tests stub prototypes, so those call sites use
   `(n as JsValue)._sync()`. Wanted: an `open` method modifier that dispatches through the prototype. Same as
   threelil issue 3.
3. Match arms over an enum need qualified names (`Projection.Perspective => ...`); bare variant names give "expected
   `.` in enum pattern". Not a bug; noted for agents.

Found in round 2 (geometry slice):

4. **Index arithmetic carries `|0` everywhere.** `positions[i1 * 3 + 1]` with `int i1` lowers to
   `a[(h*3|0)+1|0]`: every int `*`/`+` is wrapped even when the operands come from a loop bounded by an array length
   (so the product provably fits int32). `geometry-utils.lil` output has ~150 such guards. Wanted: range facts from
   `i < a.length` loops and from array-element reads used as indices. Workaround: none worth the readability.
5. **`a[k] += x`** lowers to `let u=k;a[u]=a[u]+x` instead of `a[k]+=x` when `k` is an expression.
6. **`float(i)` on an `int`** lowers to unary `+i` (`+b/+c`); an int is already a JS number.
7. **Storing a non-optional value into a `T | undefined` field** lowers to `this.f=x??void 0`.
8. **`push` takes one argument** (language), so `p.push(x, y, z)` becomes three calls: −28 B brotli on the
   geometry slice and the likely cause of SphereGeometry's ~10% slowdown.
9. Not bugs, noted for agents: no `?:` (use `if (c) { a } else { b }` as an expression); no postfix `!`;
   `push` takes one argument; `int / int` is integer division; `Error`/`TypeError` must be declared
   (`extern JsValue TypeError;`) before `new`/`throw`; a constructor is re-exported with `export constructor C;`
   in both the defining module and the entry (a plain `export { C }` publishes only the type).

Found in round 3 (GraphNode):

10. **A call on an `extern JsValue` global named like a builtin type fails.** `import { Array } from "../host.lil";
    ... Array.isArray(path)` → "function expects 0 to 0 arguments, found 1" (it resolves `Array` to the builtin array
    type, not the host value). Workaround: `path instanceof Array`, which differs from upstream's `Array.isArray`
    only for cross-realm arrays.
11. **Narrowing outlives reassignment.** `GraphNode? node = self._parent; if (node == null) return ""; ...
    while (node != null && node._parent != null) { ...; node = node._parent; }` → "operator `!=` cannot be applied
    to `GraphNode` and `null`": the early-return narrowing is kept for the whole function although the loop assigns
    a `GraphNode?`. Workaround: a second variable (`nodePath` in graph-node.lil).
12. Not a bug, noted for agents: `x as T` on a `T?` is refused (no non-null assertion); restructure so the
    narrowed variable is non-null, or keep the value as `JsValue` when upstream relies on reading through
    `undefined` (graph-node's `parentWorldScale`).

Found in round 7 (size row; `node scripts/lanes/scene/attribute.mjs` maps output bytes to sources):

13. **Fields are initialized twice under `field_initialization = "explicit"`.** language.md §5 says construction
    "initializes each slot once"; the JS output writes a type default first and then the `init` value whenever
    `init` is in a derived class (after `super()`) or the assignment follows any other statement. Repro (effort 4):
    `class Base { int z = 1; init() {} } class Derived extends Base { int a; init(int a) { super(); this.a = a; } }`
    → `constructor(a){super();this.a=0;this.a=a}`; `class Computed { int a; Float32Array buf; init(int n) { int m =
    n * 2; this.a = m; this.buf = new Float32Array(m); } }` → `this.buf=new Float32Array(0);let b=a*2|0;this.a=b;
    this.buf=new Float32Array(b)` (a throwaway allocation per construction). Measured with an acorn pass over the
    effort-16 scene row (`.tmp/lane-scene/dupinit.mjs`): **1,892 B raw** of duplicate stores in 14 classes (Light
    288, MorphInstance 293, Morph 142, Sprite 102, Mesh 76, ...; GraphNode's 595 removed in source this round by
    declaring the constant initial values on the fields). No source workaround for the parameter-dependent ones.
14. **Enum `.ordinal` and `Kind.from(abi)` emit value ladders.** `enum Mode: int { A = 0, ..., F = 5 }`:
    `names[m.ordinal]` → `function c(a){return a===0?0:a===1?1:...:5}` (identity, since ABI = ordinal) and
    `Mode.from(v)` → `function d(a){return a===0||a===1||...||a===5?a:null}` (a contiguous range: `a>>>0<6?a:null`).
    14 such helpers in the scene row, **1,250 B raw** (`Ah` alone lists 31 values for the vertex semantic enum).
    Measured together with 13 by deleting the duplicate stores and rewriting the ladders in a copy of the
    effort-16 scene row (`.tmp/lane-scene/whatif.mjs`, measurement only): **−2,024 raw / −411 gzip / −258 brotli**.
15. **Arguments of a method call on a nominal field are hoisted into temporaries.** With
    `assume_pure_property_reads = false`, `other.p.copy(this.p)` (`p` a field of a LilScript class, `copy` a final
    method) → `let c,b=a.p;(c=this.p,b).copy(c)` instead of `a.p.copy(this.p)`, and `other.q.set(this.q.x,
    this.q.y)` → `let d=a.q;(e=this.q.x,f=this.q.y,d).set(e,f)`. The receiver is a local and the reads are fields
    of program classes (data, not host getters), so the order cannot be observed. 81 sites / 100 temporaries in
    the effort-16 scene row, about 660 B raw (GraphNode `_cloneInternal`, `Light.setColor`, `getBoundingBox`, ...).

16. **Typed `T[].splice` takes only two arguments.** `int[] a = []; a.splice(0, 0, 1);` is refused (arity), so an
    insertion needs `splice` + manual shifting or a JsValue view. Met in `layer.lil` (instance insertion).
17. **Methods of a class reached only from JS are not emitted.** `class S { JsValue f() { return null; } }
    export constructor S;` — `new S().f` is undefined in the bundle when no LilScript code calls `f`. Worked around
    with `defMethod(...)` on the prototype (lighting helpers called by upstream renderer code).
18. Friction, not bugs: JsValue `.length` reads as `float`; expression-`if` has no `else if` chain; `Math.floor`
    is missing from `host.lil`.

19. **A devirtualized call reads a class alias that large builds declare after the class.** `Material? m; m.update()`
    (`update` virtual, overridden by `StandardMaterial`) compiles to `d=a!==void 0&&m instanceof a;...` with
    `Sea=a=class StandardMaterial ...` at the class. In a two-module repro the alias is declared in the first
    top-level `let`; in the lane test entry (development mode, ~1.1 MB) it lands in the entry's tail
    `let a,cxc,dxc,...` after the class, so module evaluation throws `ReferenceError: Cannot access 'a' before
    initialization`. Trigger: `sky.lil` calling `material.update()` on a `Material`. Worked around with a dynamic
    call `(material as JsValue).update()` (cold path). Repro attempt: `classes.lil` (sealed `Base` with virtual
    `update`, `Derived` overriding it), `use.lil` calling `b.update()` on a `Base`, an entry re-exporting both: that
    builds correctly, so the bug needs the large entry (top-level declarations split into several `let` chunks).

## 7. Requests to the integrator

1. (round 4) **Internal modules are untested by `--lane` runs.** `test/redirect-loader.mjs` silently serves a
   redirected file's non-public names from upstream, so a converted internal module (`picker-id`, `line-writer`,
   ...) passes while upstream code runs. Please let `scripts/build.mjs --lane <lane>` append an optional lane test
   barrel (scene uses `test/lanes/scene/all-entry.lil`; `scripts/lanes/scene/test-entry.mjs` does it lane-side
   now), and make `test-upstream.mjs` list redirected files whose names fell back to upstream.
2. (round 4) Export `NumericIds` (or give `PickerId` a native home) once MeshInstance is native; until then only
   the lane test entry exports it.
3. Shared upstream-class bridge (README "Unconverted dependencies"): scene needs graphics `Texture`,
   `DeviceCache`, `VertexBuffer`, `IndexBuffer`, `VertexFormat` for `area-light-luts`, `mesh`, `immediate/*`,
   `skybox`, and shaderlib `ShaderMaterial`/`StandardMaterial` for `mesh-instance`. An extern import of the upstream
   module does not build (evaluation order; see section 1 status).
5. (round 5, for lane `shaderlib`) Export `CameraFlags` from `src/shaderlib/camera-shader-params.lil` so
   `Camera._updateClipPlanes` calls `setFlag(CameraFlags.ClipPlanes, ...)` natively instead of the JS accessor.
6. (round 5) Make the native `debugAssert` go through the public `Debug.assert` (or put `core/debug.js` in the
   package) so upstream tests that stub `Debug.assert` see lane asserts. **Done (round 8)**: `UpstreamDebug` is
   the native `Debug`, and the lane test entry now starts from `src/playcanvaslil-internal.lil`, which exports it.
7. (round 6) `scripts/test-upstream.mjs` could refuse (or warn on) an extern whose upstream closure contains a
   redirected file: it silently creates a second `GraphNode`/`Camera`/... world (see round 6 above).
8. (round 6) The effort-16 package build exhausts `[policy.resources] logical_work = 2000000000` at the baseline
   once the scene lane's 49 files are in (`Candidate(Budget(WorkExhausted(Baseline)))` after 4.7 s; effort 4 with
   4e10 builds in 8 s). The published build needs a larger budget, or a compiler issue if the baseline itself
   should fit.
9. (round 7) **`scripts/size-groups.mjs lane-scene` cannot build the scene group**: its entry imports only
   `./shaderlib/upstream.lil` first, and the scene group needs `import "./scene/upstream.lil";` before it ("a foreign
   module must evaluate after a source initializer"). The package entry will need the same line once it exports
   Camera/Light/Mesh (`scripts/lane-entry.mjs` now generates those 34 names). `scripts/lanes/scene/size-row.mjs`
   builds the row lane-side with that import. **Done on main (round 4)**: the entry imports `src/externs.lil` first.
10. (round 7) **The original side of a lane row bundles what our side leaves external.** Our scene build imports
   20 upstream modules (graphics Texture, VertexBuffer, RenderTarget, ...) as externals; `build-original.mjs
   --subset-names` bundles them into the original, so the 34-name row reads 0.614 / 0.661 / 0.641 when it really is
   about even. `scripts/lanes/scene/size-fair.mjs` links the original with exactly our externals (esbuild, terser
   and oxc lanes, build-original's options). Please give `build-original.mjs` an `--external-from <our build>`
   option so the published lane rows are fair both ways.
11. (round 7) The core-math base grew from 34,422 to 54,379 B raw on `main` (best original 31,308): it now pulls
   `graphics/shader-definition-utils.lil` and an 8.9 KB GLSL output chunk through `shaderlib/upstream.lil`.
12. (round 7, slice C) **`--lane` mode no longer tests a lane in isolation.** `main` went native for shaderlib and
   graphics, so redirecting only integrator + lane files mixes native and upstream halves of one subsystem (e.g.
   `lights-buffer` writes the native `ShaderChunks`, upstream `ProgramLibrary` reads upstream's: "Include
   lightBufferDefinesPS not resolved"; native `SceneDepthMapHandle` fails upstream `instanceof`: 61 failures).
   The lane gate is now the whole ledger: `node scripts/lanes/scene/test-entry.mjs && node scripts/test-upstream.mjs
   --build .tmp/lanes/scene-test.mjs --also <wip files>`. Please make `--lane` redirect every lane's converted files
   (or document whole-ledger as the lane gate).
13. (round 7) The internal entry exceeds the compiler's default 256 MB retained-bytes budget
   (`Candidate(Budget(MemoryExhausted(Baseline)))`); `[policy.resources]` can only lower it, so the lane build passes
   `--retained-bytes 4294967296` on the CLI. `scripts/build.mjs --lane` needs the same.
14. (round 7) Export the Light/LightCamera helper getters (`castShadows`, `cascadeCount`, `atlasViewport`,
   `numShadowFaces`, camera far clip, `DEG_TO_RAD`) from `light.lil`/`light-camera.lil` as module functions — the
   lane will do it next round; noted so other lanes do not copy them too.
15. (round 9) `src/next/gsplat/upstream-octree.lil` (lane `next`) still imports upstream `quad-render.js` as an
   extern; `QuadRender` is native in `src/scene/graphics/quad-render.lil` now (public from the scene barrel), so
   the extern and its second copy of the class can go. `src/scene/upstream.lil` exports `RenderPassShaderQuad` as
   the native class (`gsplat-sog-data.lil` keeps working unchanged).
4. Done, thanks: scaffolding, shared constants, `--lane` test option with one exit code.

## Upstream moves

- v2.24.2 → v2.24.3: `git diff v2.24.2 v2.24.3 -- src/scene` touches only `gsplat*` (lane `next`) and
  `shader-lib` (lane `shaderlib`); nothing to port here.

## Integrator notes

- **Round 5 (integrator), merged `4428cd3`.** `src/scene/upstream.lil` conflict resolved: `DepthState`,
  `BlendState`, `RenderTarget`, `DebugGraphics`, `DeviceCache`, `VertexFormat` are native graphics classes and
  `ShaderUtils` is shaderlib's native one; `RenderPassShaderQuad` and the grab passes stay upstream externals.
  Your `src/playcanvaslil.lil` edit was dropped: that file is generated (`node scripts/lane-entry.mjs`); edit only
  `src/scene/index.lil`.
- **29 Nov, round 4.** Size attribution (`reports/size-groups.json`, increment over core/math, 24 public
  names): ours +54,170 / 16,683 / 14,001 vs best original +38,455 / 11,205 / 9,685 (ratio 1.409 / 1.489 / 1.446): the second worst row of the package. Fix it before converting more:
  `node scripts/size-groups.mjs lane-scene` rebuilds the row; look for accessor installs, statics kept alive and
  object bags.
- **29 Nov, round 4: merged `bf143c6`.** Integration fixes on `main`: `src/scene/upstream.lil` imported upstream
  `Debug`, `DeviceCache` and `VertexFormat`, which are native on `main` (core, graphics); they now come from
  `src/core/debug.lil` and `src/graphics/*.lil`. Two copies of `DeviceCache` would have kept two caches. The
  package no longer built: externs from two lane modules plus native imports between them hit compiler issue 18. The
  entry now imports `src/externs.lil` (generated by `scripts/lane-entry.mjs` from every lane's `import extern`
  lines) first, so keep your externs in `upstream.lil` and the order takes care of itself. Merge `main` before your
  next commit to `upstream.lil`. Lane builds are now `.tmp/lane-scene.mjs` and use the test entry (internals
  included).
- Round 6 (30 Nov): `src/scene/upstream.lil` now binds `Texture`, `IndexBuffer`, `VertexBuffer`, `VertexIterator`,
  `SceneColorMapHandle`, `SceneDepthMapHandle` to the native graphics classes (graphics G7); the merge of your
  `f1f5802` kept main's side of `upstream.lil` (native `ShaderUtils`). Merge `main` before your next commit.
- **30 Nov, round 8.** `UpstreamDebug.assert(...)` (2 calls) is not stripped in release; use `debugAssert` from `core/debug.lil` (now `debug void`). Still upstream in the package via your bridge: `FramePassColorGrab`, `FramePassDepthGrab`, `RenderPassShaderQuad`, `QuadRender`, `view-textures`.
