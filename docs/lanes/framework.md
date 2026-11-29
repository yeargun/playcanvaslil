# Lane `framework`

Upstream scope: `src/framework/**` minus `components/`, `xr/`, `gsplat/` at `v2.24.2`: **171 files, 1,238,407
bytes**. LilScript dir: `src/framework/`. Ledger: `docs/lanes/framework.status.json` (round 5: 49 / 171 files `converted`, 287,209 B).
Upstream tests in scope: 64 files, **905 passing, 2 pending (i18n), 0 failing** in `test/upstream-baseline.json`.

| Area | Files | Bytes | Baseline tests |
| --- | ---: | ---: | ---: |
| root (app-base, application, entity, app-options, app-stats, scene-registry, template, globals, constants) | 11 | 168,844 | 131 |
| asset | 7 | 90,860 | 76 |
| handlers | 34 | 188,408 | 213 |
| parsers (glb, texture, material, json-model, sprite-sheet, scene, draco, meshopt, ply/sog/lcc2) | 57 | 313,623 | 78 |
| anim (binder, controller, evaluator, state-graph) | 25 | 124,501 | 172 |
| script | 7 | 55,341 | 18 |
| bundle, i18n, font | 9 | 55,729 | 67 |
| lightmapper | 7 | 56,966 | 0 |
| physics (+ammo, null) | 9 | 87,823 | 135 |
| input (element-input) | 1 | 42,460 | 3 |
| graphics (picker, primitive-cache, scene-depth-reader, render-pass-picker) | 4 | 53,852 | 12 |

The gsplat parsers (`parsers/ply.js`, `sog.js`, `sog-bundle.js`, `gsplat-lcc2.js`, `gsplat-octree.js`,
`handlers/gsplat.js`, `glb/extensions/khr-gaussian-splatting.js`, 7 files, ~69 KB) are in this lane by path and
are phase 3. They are converted last and coordinated with lane `next`, which owns the gsplat resources they build.

## Design principles for this lane

The rules come from the owner's brief. In this lane they mean:

- **The public surface stays exact; internals are native.** `AppBase`, `Application`, `Entity`, `Asset`,
  `AssetRegistry`, `ResourceLoader`, every `*Handler`, `Script`, `ScriptType`, `ScriptRegistry`, `AnimEvaluator`
  and its relatives, `I18n`, `Lightmapper`, `Picker`, `ElementInput` and the physics worlds remain exported classes,
  with the same names, events (same names and the same order) and callable members. Private fields (`_foo`) are not
  ABI, except where upstream tests or the editor read them; those are listed under "Observed privates" below.
- **Strings are converted once, at the edge.** `asset.type`, handler type, script attribute type, anim parameter
  type, predicates, interrupt sources, physics body, shape and joint types, and `fillMode`/`resolutionMode` arrive as
  public strings. Each one is converted with `X.from(abi)` when it is set, and internals switch on the int.
- **Override points are real dynamic calls; everything else is static.** See "Dispatch" below. This is the one place
  in the lane where `JsValue` is justified.

## Enums (all `enum X: int` or `flags enum`, in `src/framework/enums.lil` unless integrator constants exist)

Where upstream's public value is a string, the enum has a string ABI (`enum X: string`) for the public
getter/setter, and the internal field stores the enum. The compiler picks the representation of unreflected
positions (language R8).

| Enum | Values (upstream ABI) | Replaces |
| --- | --- | --- |
| `AssetType` | animation, animclip, animstategraph, audio, binary, bundle, container, css, cubemap, folder, font, gsplat, hierarchy, html, json, material, model, render, scene, scenesettings, script, shader, sprite, template, text, texture, textureatlas | `asset.type` string compares, `loader._handlers[type]` |
| `FillMode` / `ResolutionMode` | NONE, FILL_WINDOW, KEEP_ASPECT / AUTO, FIXED | `app-base.js` string compares |
| `ScriptAttrType` | boolean, number, string, json, asset, entity, rgb, rgba, vec2, vec3, vec4, curve | `script-attributes.js` switch; vec length comes from the enum, not `type.slice(3)` |
| `ScriptMethod` | initialize, postInitialize, update, postUpdate, swap | name-keyed `script[method]` dispatch |
| `TextureVariant` | pvr, dxt, etc2, etc1, basis | `asset.js` variant table |
| `AssetChange` | file, data, resource, resources | `'change'` attribute strings in handlers (public event arg stays a string) |
| `FontKind` | msdf, bitmap | `FONT_MSDF` / `FONT_BITMAP` |
| `AnimValueKind` | number, vector, quaternion | the three disagreeing strings (`AnimTarget`, `AnimTargetValue`, `AnimBlend`). `AnimTargetValue` keeps upstream's vec3-for-weights quirk (NaN in lanes 1..2, never read) |
| `AnimInterpolation` | STEP=0, LINEAR=1, CUBIC=2 | already int upstream |
| `AnimParamType` | INTEGER, FLOAT, BOOLEAN, TRIGGER | `{type: string, value}` parameters |
| `AnimPredicate` | GREATER_THAN, LESS_THAN, GREATER_THAN_EQUAL_TO, LESS_THAN_EQUAL_TO, EQUAL_TO, NOT_EQUAL_TO | condition `switch` |
| `AnimInterrupt` | NONE, PREV_STATE, NEXT_STATE, PREV_STATE_NEXT_STATE, NEXT_STATE_PREV_STATE | string field |
| `AnimBlendTreeKind` | 1D, 2D_DIRECTIONAL, 2D_CARTESIAN, DIRECT | `anim-state.js` string switch |
| `AnimControlState` | START, END, ANY | name compares |
| `AnimLayerBlend` | OVERWRITE, ADDITIVE | string |
| `AnimBindTarget` | graph, entity, material | binder handler keys |
| `GltfAccessorType` | SCALAR, VEC2, VEC3, VEC4, MAT2, MAT3, MAT4 | `gltf-accessor.js` switch |
| `GltfAlphaMode`, `GltfInterp`, `GltfTransformPath` | OPAQUE/MASK/BLEND; STEP/LINEAR/CUBICSPLINE; translation/rotation/scale/weights | glb-parser switches |
| `GltfExtension` | the ~25 `KHR_*`/`EXT_*` names | extension lookups (JSON keys stay strings; dispatch is by enum) |
| `PhysicsBodyType`, `PhysicsShapeType`, `JointType`, `JointMotion` | static/dynamic/kinematic; box…compound, mesh; fixed…6dof; free/limited/locked | `shapeFactories[type]`, `jointImpls[type]` |
| `ElementInputEvent` | mouseup … selectleave | event-name strings (public `fire` names stay strings) |
| `PrimitiveShape` | box, capsule, cone, cylinder, plane, sphere, torus | `primitive-cache.js` switch |

Flags: `AssetFlags` (`loaded`, `loading`, `preload`, `loadFromUrlError`), `ScriptFlags` (`enabled`,
`initialized`, `postInitialized`, `destroyed`, `hasUpdate`, `hasPostUpdate`, `hasSwap`). The `has*` bits are computed
once per class at registration and replace per-frame `typeof script.update === 'function'` checks.

## Data layout

### App and lifecycle

The order is fixed. `start` fires `start`, then `systems.initialize`, `initialize`, `systems.postInitialize`,
`systems.postPostInitialize`, `postinitialize`. `tick` fires `frameupdate`, then `update(dt)`, `framerender`,
`render()`, `frameend`. `update` runs `systems.update | toolsUpdate`, then `animationUpdate`, `postUpdate`, app
`update`, mouse, keyboard, gamepads. `render` runs `prerender`, then `syncHierarchy`, batcher, `renderComposition`,
`postrender`. The `ComponentSystemRegistry` subscription order is lane `components`' business: this lane fires the
same events in the same order, through the same `EventHandler`.

- `tick` stays a replaceable instance field (an arrow function, as upstream). `_processTimestamp` and
  `_preloadScripts` stay overridable (see Dispatch).
- Frame stats: `AppStats` fields stay public objects (`stats.frame.*`), written by scalar stores. Nothing is
  allocated per frame.
- `_entityIndex` (guid → Entity) stays a `Map<string, Entity>`. Guids are user-facing strings; this map is an edge
  index, not hot.

### Assets

- **Asset ids are ints.** `AssetRegistry` keeps a dense id-indexed column store for its internal indices:
  `assetById: Asset?[]` (or a `Map<int, Asset>` when ids are sparse; to be decided by measurement, since editor ids
  are large).
  - Name → ids and url → id stay `Map<string, …>`, because names and urls are user data, so the maps live at the
    edge. Tags use core `TagsCache`.
  - Upstream's `Number(id)` coercion in `get` happens once at the API.
- **Asset state**: the `AssetFlags` int plus the `AssetType` enum. Public getters `loaded`, `loading` and `type`
  read the flags and enum.
- **Events**: the string names (`load:${id}`, `add:url:${url}`, and the rest) are public, so they are built only
  when the registry `hasEvent`s that prefix. Upstream builds them unconditionally. Removing the allocation is safe
  only if the observable fire sequence is unchanged; a differential test asserts that. Both spellings
  `load:${id}:start` and `load:start:${id}` are kept (a quirk; `BundleRegistry` listens to the second).
- **Loader**:
  - Handlers live in `handlers: ResourceHandler?[]` indexed by `AssetType`. Custom (non-enum) types fall back to a
    `Map<string, ResourceHandler>` for `addHandler('mytype', h)`.
  - The cache and in-flight requests stay keyed by `` `${url}-${type}` ``, which is an edge key. In-flight
    callbacks are a flat array of `(callback, asset)` pairs.
  - The parser is picked by an extension enum computed once per load. Upstream builds the context twice per load;
    the port builds it once.

### Scripts

- `ScriptRegistry`: `Map<string, ScriptClass>` (names are user data) plus the public `_list` array. Each class gets
  an int `scriptId` and a `ScriptFlags` mask of the methods it defines, computed at `add`.
- Per component, the script order uses the components lane's sorted loop. The dispatch call per method is a direct
  `JsValue` call guarded by the class's `has*` bit (see Dispatch).
- `ScriptAttributes`: attribute definitions are kept per class as parallel arrays (`name`, `ScriptAttrType`, flags,
  default). Accessors are still installed with `Object.defineProperty` on the prototype, because they are public and
  observed. The setter builds `attr:${name}` only when listeners exist. Upstream always builds it; the setter keeps
  its clone semantics.

### Animation (benchmark: 1k characters)

- **Curves**: `AnimData` keeps its public `data`, but the evaluator works on a per-track packed `Float32Array`
  (inputs) plus `Float64Array` (outputs). Upstream evaluates in float64 from f32 or `number[]` sources. Outputs are
  stored as f64 so the values match upstream's JS-number arithmetic exactly.
  - Every curve is a row in struct-of-arrays columns: `inputIndex`, `outputIndex`, `components`, `interp`.
  - The per-input key cache (`left`, `right`, `len`, `recip`, `p0`, `p1`, `t` and the 4 Hermite weights) is a
    `Float64Array` row per input. Upstream allocates no objects here either, but uses polymorphic object fields.
- **Float op order is upstream's, exactly**:
  - lerp `a + (b - a) * clamp(t, 0, 1)`
  - Hermite weights `p0w = (1+twot)*omt2`, `m0w = t*omt2`, `p1w = t2*(3-twot)`, `m1w = t2*(t-1)`
  - sum `p0w*d[P0] + m0w*d[M0]*len + p1w*d[P1] + m1w*d[M1]*len`, left to right
  - blendQuat: `it` first, then the sign flip, then `a*it + b*t`, then `normalize`
  - additive quaternion: conjugate, normalize, mul, slerp(IDENTITY), mul, normalize
- **Evaluator**:
  - Targets are int slots in a `Float64Array` value pool (`valueOffset`, `components`, `AnimValueKind`,
    `blendCounter`).
  - Clip order is an `Int32Array` of clip indices, sorted with the same stable O(n²) swap sort as upstream, so ties
    resolve identically.
  - No `clips.map`, closures or `for…in` per frame.
  - Setters are called once per target with scalar arguments (`setLocalPosition(x, y, z)`), instead of
    `set(...value)`. The binder lane boundary is the `AnimBinder` override (below).
- **Controller**:
  - States and transitions are int ids, with names kept only for the public API (`findState`, `activeStateName`).
  - Transition candidates are a precomputed `Int32Array` per state, sorted by priority. That replaces the per-frame
    `[]` + 3×`concat` + `filter`.
  - Conditions are flat rows (`paramId`, `AnimPredicate`, `value`). Parameters are a typed column (`AnimParamType`,
    `Float64Array` value).
  - `.previous.${i}` clip names are created once per transition, not per frame.
  - `normalizedWeight` is computed once per update, removing upstream's O(n²) getter chain. Results are identical,
    since it is the same arithmetic in the same order.
- The 2D blend tree point cache uses int keys `i * n + j`. Upstream's `` `${i}${j}` `` keys collide (i=1, j=11 vs
  i=11, j=1). This is a behaviour difference only in the collision case. **Decision**: reproduce the collision until
  an upstream issue is filed and answered. Observable output wins.

### glTF / GLB

- **Pipeline**: the same stages and the same promise structure. Hook order (`options.*.preprocess/process/
  postprocess`) is public behaviour, and the same awaits keep the same microtask ordering.
- **Hot kernels as typed loops**: accessor flatten and sparse patch, dequantize (a `match` on component type instead
  of a closure per element), the vertex buffer interleave copy, `generateNormals`, the quaternion neighbour flip,
  instancing TRS → mat4.
- Extensions dispatch by `GltfExtension` enum over a `const` table. `GlbResourceExtension` stays an internal
  registry, with lane `next` as its client.
- Draco and basis workers stay JS strings handed to `Blob` workers (they are worker source, not engine code). The
  meshopt decoder stays a delivered host module.

### Physics, input, graphics, lightmapper

- Ammo stays a host global (`extern JsValue Ammo` in one file, typed wrapper functions). Scratch `bt*` objects
  are reused exactly as upstream does. Mesh-shape vertex dedup uses a numeric hash of the float bits instead of
  `` `${x}:${y}:${z}` `` strings. The dedup result is the same; the differential test compares the index buffers.
- `ElementInput`:
  - Per-camera hit-test arrays are sorted in place. The sort is stable and uses the same comparator, so the order is
    the same.
  - Hit corners go into scratch `Vec3`s, and the `touchedElements` bag becomes int-id arrays.
  - Event objects stay `new Element*Event` (they are public and handed to user code).
  - Upstream quirks kept: `wheel` returns NaN, and `buildHitCorners` mutates the corner arrays.
- `Picker`: the readback `Uint8Array` is pooled. The decode is the same (`(a<<24|r<<16|g<<8|b)>>>0`,
  `0xFFFFFFFF` = none). Upstream's id → mesh-instance `mapping` Map stays (ids are ints, so it is an int map).
- `Lightmapper`: bake-time only. Port it faithfully, typed but without restructuring. Rendering parity is checked by
  the lightmapper examples' screenshots.

## Dispatch: where the lane needs real dynamic calls

Probe (round 1, compiler `2a3ed25d`):
- A `sealed class` with a `virtual` method that is exported via `export constructor` is dispatched statically, as a
  closed tag switch over the LilScript subclasses. A **plain-JS subclass's override is never called**.
- In the `--profile dev` probe, the whole call was even dropped, because the base body was empty (`hits 0`).
- Calling through `(s as JsValue).update(dt)` dispatches correctly (`hits 0.5`), and `instanceof` and prototype
  patches work on the exported constructor.

So the lane uses `JsValue` calls exactly at the public override points, and nowhere else:

| Override point | Why it must be dynamic |
| --- | --- |
| `Script` / `ScriptType` lifecycle (`initialize`, `postInitialize`, `update`, `postUpdate`, `swap`), guarded by the class's `ScriptFlags` | user subclasses in JS, `createScript` prototypes |
| `ResourceHandler.load/open/patch/openBinary`, parser `canParse/load/open` | `app.loader.addHandler`, user handlers and parsers |
| `AnimBinder.resolve/unresolve/update` | users may pass their own binder |
| `AppBase._processTimestamp`, `_preloadScripts`, `Application.createDevice/addComponentSystems/addResourceHandles` | subclassing apps (editor, tests) |
| `PhysicsWorld` backend methods | `AppOptions.physicsWorld` takes a user implementation |

Everything else (handlers calling their own helpers, the evaluator, controller, registry indices) is module
functions or non-overridden methods, so the compiler can inline and dissolve them in closed world. In closed world
the compiler sees every `Script` subclass, so the request below matters for size and speed there.

## Internal API (what other lanes may call natively)

Stable from the first converted slice. All of it is in `src/framework/index.lil`.
- `assetTypeFrom(string) -> AssetType?`, `AssetType.abi`; `Asset.typeId` (int), `Asset.id` (int), `assetFlags(a)`.
- `AssetRegistry.getById(int) -> Asset?` (no `Number()` coercion), `registry.onLoad(int id, func(Asset)->void)`
  (typed, no event-name string).
- `ResourceLoader.handlerFor(AssetType) -> ResourceHandler?`.
- `AnimEvaluator` slots: `addTargetSlot(AnimValueKind, int components) -> int`, `slotValues() -> Float64Array`
  (lane `components`' `AnimComponentBinder` reads blended values without arrays).
- `AnimTargetValue.updateLayer(int layer, Float64Array values, int offset)`.
- `scriptFlagsOf(ScriptClass) -> ScriptFlags` and `callScriptMethod(Script, ScriptMethod, float dt)`, for
  lane `components`' `ScriptComponent` loop. The try/catch and error events stay debug-only, as upstream.
- `Entity` (lane `scene` owns `GraphNode`): `Entity` extends the converted `GraphNode` once it exists, until then the
  upstream module.
- `PrimitiveCache.get(PrimitiveShape, device)`.

Dependencies on other lanes (imported from upstream modules until converted): `scene` (GraphNode, Mesh,
MeshInstance, Model, Morph*, Skin*, Layer, LayerComposition, Scene, ForwardRenderer, FrameGraph, BatchManager,
lighting), `shaderlib` (StandardMaterial and its parameter lists, ShaderChunks, ProgramLibrary), `graphics`
(Texture, VertexBuffer/Format/Iterator, IndexBuffer, RenderTarget, RenderPass, device constants,
WebglGraphicsDevice), `components` (ComponentSystemRegistry, every system, rigid-body/joint constants),
`extras` (http, Mouse/Keyboard/Touch, SoundManager), integrator `core` (EventHandler, math, shape, path, Tags,
Debug, now).

## Conversion order (import levels within the lane, leaves first)

Levels are from the in-lane import graph (`L0` imports nothing else in the lane).
1. **Round A (leaves + anim evaluator, ~150 KB)**:
   - constants (`constants.js`, `asset/constants.js`, `anim/**/constants.js`, `script/constants.js`,
     `i18n/constants.js`, `font/constants.js`, `physics/ammo/constants.js`), `globals.js`
   - `anim/evaluator/*`, `anim/binder/anim-binder.js`, `anim/state-graph`
   - `i18n/*`, `bundle/bundle.js`, `asset/asset-file.js`, `scene-registry-item.js`, `script/script-types.js`
   - parsers L0/L1 (json, text, binary, audio, sprite-sheet, i18n-parser, gltf-accessor, the small KHR material
     extensions)
2. **Round B (assets + handlers, ~300 KB)**: `handler.js`, `loader.js`, `asset.js`, `asset-registry.js`,
   `asset-reference`, `asset-list-loader`, `asset-localized`, `bundle-registry`, all non-gsplat handlers, texture
   parsers, `json-model`, `json-standard-material`, `scene.js`/`template` parsers, `font/*`.
3. **Round C (scripts + app, ~200 KB)**: `script/*` (`script.js`, `script-type`, `script-attributes`,
   `script-registry`, `script-create`), `template.js`, `scene-registry.js`, `app-options`, `app-stats`, `app-base`,
   `application`, `entity` (needs `GraphNode` from lane `scene`, or upstream's).
4. **Round D (anim controller + glTF, ~230 KB)**: `anim/controller/*`, `default-anim-binder`, `glb-parser`,
   `glb-container-*`, `glb-model`, `glb-animation`, all `glb/extensions`, draco, meshopt.
5. **Round E (rest, ~240 KB)**: physics (ammo, null), `input/element-input`, `graphics/*`, `lightmapper/*`.
6. **Phase 3**: the gsplat parsers and handler, with lane `next`.

## Test, differential and benchmark plan

- **Upstream tests**: `node scripts/test-upstream.mjs --lane framework` (requested below) with every
  converted file redirected. Pass list = baseline (905 passed, 2 pending).
- **Differential tests** (`test/lanes/framework/*.differential.mjs`): upstream module vs port on seeded random
  input, compared bit-exactly (`Object.is` per element, `Float64Array` byte compare).
  - anim: curve eval over all interpolations and random times including out-of-range, clip blend, layer blend
    including additive quaternions, 1k-character evaluator frames.
  - controller: random parameter traces through state graphs, comparing the active state, weights and fired events
    per frame.
  - glTF: parse every upstream example `.glb`/`.gltf` and compare vertex and index buffers, material params, node
    TRS, animation curves and hook call order.
  - assets: scripted load/unload/remove sequences, comparing the full event-fire log (name + args).
  - scripts: lifecycle logs (`initialize`/`postInitialize`/`update`/`postUpdate`/`enable`/`disable`/`state`/`attr`
    order) for generated script sets.
  - i18n: plural rules for every locale × n in [0, 200].
  - element input: random pointer traces over a fixed UI, comparing the event log.
- **Benchmarks** (`benchmarks/lanes/framework/`, median of ≥ 15 runs, both warmed, Node 26):
  - `anim-1k`: 1k characters × 60 bones × 3 clips with blending, ms/frame
  - `anim-controller`: transitions under parameter noise
  - `gltf-parse`: the upstream example models, parse to resources, headless null device
  - `asset-registry`: add/find/remove of 10k assets, plus the event-heavy load path
  - `script-dispatch`: 10k scripts update/postUpdate
  - `i18n-getText`
- **Rendering/UX**: the integrator's example suite covers glTF, anim, picker, lightmapper, UI input. This lane adds
  scripted input traces for `ElementInput` and a picker readback check.

## Progress

### Round 2 (28 Nov): anim evaluator, slice A1, 12 files / 43,032 B `converted`

`main` still had no lane scaffolding, so the slice is built from the lane's own entry `src/framework/lane.lil`
(not wired into the package) with `scripts/lanes/framework/lane.dev.toml`:
`lilc src/framework/lane.lil --config scripts/lanes/framework/lane.dev.toml --target js-module [--effort 16]`.

- Files: `anim/constants.js` and all 11 `anim/evaluator/*.js` (`src/framework/anim/**`).
- Design: `AnimCache` holds plain float/int fields; key search, interpolation and hermite weights run as scalar
  loops. `AnimBlend`'s string `type` became `bool quat`, decided once at bind time (`TargetSlot.quat`).
  `AnimEvaluator` keeps per-clip input rows and output slots in parallel arrays. Frame writes walk a
  `TargetSlot[]` in insertion order; the `Map<string, TargetSlot>` is for bind-time lookup only. Clip order uses
  upstream's stable exchange sort on a reused `int[]`. Quaternion additive blending is the inlined float
  sequence of upstream `Quat.invert/mul/slerp`, in the same operation order.
- Remaining API-edge strings: `AnimTarget.type` (public value, read by binders) and the anim component's
  `layer.blendType` (`'OVERWRITE'`/`'ADDITIVE'`), read from the component lane's object. Both turn into int
  enums when the components lane exposes `AnimComponentLayer` natively.
- Dynamic calls: `AnimTargetValue.getWeight` calls `updateWeights` through the instance because upstream's
  tests replace it per instance. The binder is a host value (users supply their own).
- Tests: the full upstream `test/framework` run (109 files, 1,742 tests: 1,740 passed, 2 pending) matches the
  baseline with the 12 files redirected (dev and effort-16 builds).
  `test/lanes/framework/anim-evaluator.differential.mjs` is bit-exact over 300 seeds (532,794 checks: floats
  by `Object.is`, event order and payloads).
- Benchmark `benchmarks/lanes/framework/anim-1k.mjs` (1k characters × 60 bones × 3 clips, ms per frame):
  - lane/upstream ratio 0.52–0.73 over 4 paired runs at effort 16; the machine was heavily loaded (upstream's
    own time ranged 23–69 ms).
  - Map vs slot-array frame loop: no difference beyond noise; the slot array costs +226 B raw.
- Size: the 10 classes come to 13,621 B raw (effort 16). esbuild `--bundle --minify` of the same upstream
  classes is 22,541 B raw / 7,148 gz / 6,413 br, against the lane's 13,395 / 4,639 / 4,210 (Map variant).
  esbuild's bundle also pulls in Debug and math, so this is indicative only.

### Round 3 (29 Nov): into the package; i18n utils; Asset/I18n drafted

`main` now has the scaffolding, so the lane builds the package entry (`npm run build:lane -- framework` →
`.tmp/lanes/framework.mjs`) and tests with `node scripts/test-upstream.mjs --lane framework`. The lane-local entry
(`lane.lil`, `scripts/lanes/framework/*`) is gone; every name is exported from `src/framework/index.lil`.

- Shared constants: the evaluator uses `Interpolation` from `src/constants/anim.lil`; i18n uses
  `DEFAULT_LOCALE` from `src/constants/i18n.lil`. Lane copies deleted. `defaultLocaleFallback` (the fallback table
  as a `match`) lives in `i18n/utils.lil`.
- `field_initialization = "explicit"` (package config) required two `init` reorders (AnimTargetValue,
  AnimEvaluator's TargetSlot).
- Converted: `i18n/utils.js` (plural rules as `enum PluralRule: int` + `match`; `getPluralFn` returns one
  prebuilt function per rule).
- Drafted, not wired: `asset/asset.lil`, `asset/asset-file.lil`, `globals.lil`, `i18n/i18n.lil`,
  `i18n/i18n-parser.lil`. Blocked:
  - `import extern` of upstream `asset.js` from a lane module fails in the single-file package ("a foreign
    module must evaluate after a source initializer"), so I18n cannot reach the upstream `Asset` for its
    `instanceof` check. I18n waits for the native Asset.
  - Native `Asset.fetchArrayBuffer` must call the same `http` object the upstream handler tests stub
    (`stub(http, 'get')`). Extras' `src/extras/net/http.lil` is not in the extras barrel and does not compile
    with the current compiler (`encodeURIComponent(postdata[key])`: expected `string`, found `JsValue`, line 176).
    Asset waits for extras to publish `http`/`Http` (request 7).
- Tests: full suite with the lane redirected (67 files): 4,670 passed, 44 pending, 1 failed. The failure was a
  5 s `beforeEach` timeout in `components/script/component.test.mjs` under machine load; that file alone gives
  104/104, same list as upstream.

### Round 4 (29 Nov): AnimController; scene registry, bundles, font, script namespace; Asset/I18n compile

- Converted `anim/controller/anim-controller.js` (interrupted round's draft finished: three R3/`as` compile fixes).
  Interruption sources are `AnimInterruption`; the `.previous.${i}` clip names are cached per previous state.
- Converted (full suite 4,774 passed / 44 pending / 0 failed, same list, 87 files redirected): `scene/scene-registry-item.lil`,
  `scene/scene-registry.lil` (name/url → int position maps), `bundle/bundle.lil`, `bundle/bundle-registry.lil`
  (asset ids as ints, one shared `BundleSet` per asset), `font/font.lil` (`type` kept as `FontType`, converted at
  the accessor), `script/script-types.lil`, `script/script-namespace.lil` (the public `script` object),
  `globals.lil` and `asset/asset-file.lil` wired into the barrel.
- Native maps have only get/set/has/delete/clear (no iteration, no size), so `BundleRegistry` keeps each iterated
  map's keys in an insertion-ordered array beside it. Upstream iterates live and visits entries added during
  the loop; the port iterates a snapshot. No test depends on it.
- `Asset` (`type` setter classifies once into `AssetFileKind`, no string `match`) and `I18n` compile against
  extras' `lane/extras` `net/http.lil` + `host/dom.lil`, but stay out of the barrel: with them in, 9 handler and
  registry tests fail (binary, audio and container handlers) because the tests `stub(http, 'get')` on upstream's
  `src/platform/net/http.js`. That file stays upstream until `main`'s extras barrel exports `http`, while native
  `Asset.fetchArrayBuffer` calls the native `http`. On `main`, extras' `http.lil` does not compile with the
  current compiler (line 176), which `lane/extras` has fixed.
- `Number` is now declared once by extras' `dom.lil` as `JsValue`; the lane's `host.lil` replaced its own
  `extern NumberHost Number` with native `isInteger(float)` / `isIntegerValue(JsValue)`.

### Round 5 (29 Nov): the framework size row (a loss) before converting more

The integrator measured the row at ratio 1.117 / 1.239 / 1.181 (round 4). Remeasured on `main` `41965f9` with the
17-name entry (`node scripts/size-groups.mjs lane-framework`, increment over core/math, vs the best original lane
per codec): ours +54,466 / 16,127 / 13,932 vs +43,706 / 11,847 / 10,588 (1.246 / 1.361 / 1.316).
Class bodies are even with oxc or smaller (blend trees −2.5 KB, BundleRegistry, SceneRegistry, Font); the
excess is in what surrounds them:
- **The core `Debug` class (2.4 KB raw)**: the lane called `src/core/debug.lil`'s `debugWarn`/`debugError`, which are
  plain `export void`, not `debug void`, so `strip_debug` kept the calls and the class. Now
  `src/framework/debug.lil` holds `debug void warn/warnOnce/error` that log through `console` without importing
  core's `Debug` (CI-framework-3: importing it keeps the class even when every call is stripped).
  AnimController's exit-time validation loop moved into a `debug` function (it was left as an empty loop).
- **`truthy(x)` / `isNullish(x)` helpers (100 calls)**: emitted as calls (`ra(x)` → `Boolean(x)`). They are now
  JsValue's native `x.truthy()` / `x == null`, which lower to plain truthiness; the helpers are gone from `host.lil`.
- **Double field writes (1.4 KB, CI-framework-2)**: compiler prefill for classes with a Map or typed-array field or
  a conditionally assigned field. AnimTarget, AnimNode and Font now compute conditional values first.
- Remaining, filed: accessor installs vs class `get` syntax (~1.7 KB, CI-framework-3), Map/typed-array prefill
  (~1.1 KB left, CI-framework-2), `Kind.from` validators (CI-framework-4), `Map.get(k) ?? null` normalizations
  (33 × 7 B).
- **Result**: +51,843 / 15,250 / 13,224 vs +43,706 / 11,847 / 10,588, ratio **1.186 / 1.287 / 1.249** (from 1.246 /
  1.361 / 1.316; −2,623 / 877 / 708 B). Still a loss. Next: the ~4 KB the filed items don't explain (AnimController
  with its helpers is the largest suspect), measured per class against oxc.
- Tests: full upstream suite with the lane redirected, 4,774 passed / 44 pending / 0 failed, same list (87 files).
- `test/lanes/framework/check-entry.lil` type-checks the whole lane, Asset and I18n included, in ~20 s:
  `lilc test/lanes/framework/check-entry.lil --config lilscript.toml --target js-module --check --diagnostics json`.

### Round 6 (30 Nov): loader, handlers, simple and texture parsers, 21 files (69 / 171, 351,249 B)

- Native and in the barrel: `ResourceHandler`, `ResourceLoader`, the `Binary`/`Json`/`Text`/`Css`/`Html`/`Shader`/
  `Folder` handlers, `JsonParser`/`TextParser`/`BinaryParser`, `TextureParser`/`DdsParser`/`KtxParser`/`HdrParser`,
  `AnimClipParser`, `AnimStateGraphParser`, `AudioParser`, `SceneUtils`.
- Dispatch: `ResourceHandler` is `sealed` with `virtual load/open/patch` and `export constructor`; the loader keeps
  handlers and parsers as host values and calls them dynamically (probe: JS subclass overrides, plain-object handlers
  and the native `FolderHandler.load` override all run). `_requests`/`_cache` are native `Map`s (no upstream code
  indexes them). Text handlers share one lazy `TextDecoder`; `fetch` builds no `{load, original}` bag for a string url.
- Tests: `node scripts/test-upstream.mjs --lane framework --also src/platform/net/http.js,src/platform/sound/sound.js`
  gives 4,774 passed / 44 pending / 0 failed, same list as upstream, 135 files redirected (the 4 `withCredentials`
  diffs are gone with native handlers). Without the `--also`, 28 handler tests fail on upstream's stubbed `http`
  (request 16). `test/lanes/framework/texture-parsers.differential.mjs`: 458 checks equal.
- Known behaviour notes: `AnimClipParser` maps an out-of-range interpolation to Linear (upstream passes it through);
  malformed KTX key/value blocks whose length is not a multiple of 4 are read with `>> 2`.
- Build note: `test-build.mjs --extra` strips `debug` (only the internal entry keeps it); use
  `node scripts/build.mjs --lane framework` for runs that check debug messages.

## Observed privates (tests or editor read them; keep the names)

To be filled per slice from the upstream tests. Known so far: `ElementInput.buildHitCorners`,
`calculateScaleToScreen`, `calculateScaleToWorld` (statics used by the editor), `AssetRegistry._loader`,
`ResourceLoader._handlers`, `ScriptRegistry._list`, `Asset._i18n`, `AppBase._entityIndex`, `AppBase.tick`.

## Requests to the integrator

Done and dropped (30 Nov, round 5): 1 scaffolding, 2 `--lane`, 3 shared enums (answered with int enums + `xxxFrom`),
6 barrel, 7/10 extras `http` on `main`, 8 internal test entry. Still open:

5. Upstream's `test/fixtures.mjs` port 3210: the test lock now serializes runs; keep it.
9. `import extern` from a lane module reached after source initializers fails in the single-file package (round 3).
11. Declare `Number`, `isFinite`, `setTimeout`, `JSON` once in `src/host.lil` (this lane still declares
   `isFinite` in `src/framework/host.lil`).
12. `src/core/debug.lil`: make `debugWarn`, `debugError`, `debugWarnOnce`... `debug void` so release builds drop the
   calls and the `Debug` class (2.4 KB in every lane row that imports them).
13. `scripts/size-groups.mjs`: run `scripts/lane-entry.mjs` before reading `src/playcanvaslil.lil` (stale entry).
14. `src/externs.lil` adds ~580 B of dead upstream imports to each lane row.
15. Fold CI-framework-2, -3 and -4 into `docs/compiler-issues.md`.
16. (Round 6: the lane now needs `--also src/platform/net/http.js,src/platform/sound/sound.js`; 28 handler tests fail
   without it.) `scripts/test-upstream.mjs --lane framework` keeps extras' `net/http.js` upstream, so the handler tests that
   stub upstream `http` fail against the native `Asset.fetchArrayBuffer` (9 tests). With `--also
   src/platform/net/http.js` 4 remain (upstream handlers read upstream `getFetchCredentials`); the all-lanes run
   has none. Please redirect a lane's identity dependencies that other lanes already converted (or document
   that lanes check with the all-lanes run, which is what this lane now does).
17. The all-lanes run against a dev build of this checkout (`node scripts/test-upstream.mjs --build
   .tmp/framework-test.mjs`) shows 575 diffs, all in `test/extras/**` (render-passes, mini-stats), with or without
   this lane's files: is that the `redirect-hold.json` set, or a dev-build-only problem?

18. **Components bridge, switch `upstreamAsset()` to native `Asset`** (`src/components/upstream.lil`; components lane
   or the integrator at merge). It loads upstream `framework/asset/asset.js` through `createRequire`, which the test
   redirect does not reach, so `value instanceof upstreamAsset()` is false for native assets: in the all-lanes run
   3 SpriteComponent tests fail (`_spriteAsset` keeps the Asset object instead of its id). With
   `globalThis.__pcUpstream.Asset` set to the native class the sprite file passes 10/10. Use
   `import { Asset } from "../../framework/asset/asset.lil"` (also anim/component.lil, sound/slot.lil). Until then,
   hold `src/framework/asset/asset.js` in `test/redirect-hold.json` for the merged run if needed.
19. **Test loader, absolute `file:` URLs.** `test/redirect-loader.mjs` redirects only relative imports. The script
   handler and headless tests load user module scripts that import upstream `script.js` by absolute `file:` URL, so
   those user classes extend upstream `Script` while the registry would be native (9 tests). The native script
   system (`src/framework/script/*.lil`, 5 files, done) stays out of the barrel until the loader also redirects
   absolute `file:` URLs from outside upstream and the build; the 3-line change is
   `scripts/lanes/framework/redirect-loader-abs-file-urls.patch` and gives zero new diffs.

## Compiler issues

### Round 5 language gaps (worked around; minimal repros)

- `new Set<string>(["a"])`: "expects 0 arguments" (no iterable constructor). `src/constants/script.lil`'s
  `reservedScriptNames` cannot be written natively; the script system builds it with a helper.
- A block arm in `match` (`X.A => { stmt; }`) parses as a record literal.
- `Array.isArray(x)` through the host extern is refused; `x.isArray()` works.
- No `string.substring`; `int` has no `.max`/`.min`; `a?.m()` is unsupported; `splice` needs both arguments.
- A native `Map<string, JsValue>.get` miss yields `null`, not `undefined`: compare with `!= null`.
- `err.message` on a `JsValue` is typed `string?`, so `.truthy()` is refused; bind it to a `JsValue` local first.
- Narrowing does not apply to fields (copy to a local first); float to int needs `toInt()` plus a round-trip check.


### CI-framework-1: JS subclass overrides of an exported `sealed` class are never called

Compiler `2a3ed25d`, `--target js-module --profile dev`:

```lil
export sealed class Script {
    bool enabled;
    init() {this.enabled=true;}
    virtual void update(float dt) {}
}
export constructor Script;
Script[] scripts=[];
export void add(Script s) {scripts.push(s);}
export int tick(float dt) {
    int n=0;
    for (Script s of scripts) {if (s.enabled) {s.update(dt);n++;}}
    return n;
}
```

```js
import { Script, add, tick } from './lib.mjs';
class Mine extends Script { constructor(){ super(); this.hits=0; } update(dt){ this.hits+=dt; } }
const m = new Mine(); add(m); tick(0.5);
console.log(m.hits); // 0: expected 0.5
```

- With a LilScript subclass `Spin extends Script` added, the call becomes a tag switch over the closed set; a JS
  subclass still gets the base body.
- **Expected**: when the constructor is published (`export constructor`), virtual calls on instances that can come
  from the host dispatch through the prototype (`s.update(dt)`), as R8 says ("a prototype method where identity is
  observed").
- **Workaround in this lane**: `JsValue d = s as JsValue; d.update(dt);` at the override points listed under
  Dispatch.
- **Cost**: unmeasured until slice C. The closed world loses inlining of script methods that only LilScript
  defines.

### CI-framework-2: a class with a `Map` or typed-array field, or a field assigned in an `if`, writes every field twice

Compiler `62a4d082`, `[language] field_initialization = "explicit"`, effort 4 and 16 alike:

```lil
export class R {
    Map<string, int> m;
    float total;
    init(float t) { this.m = new Map<string, int>(); this.total = t; }
}
export constructor R;
export class V {
    JsValue s;
    float t;
    init(JsValue fn, float t) {
        if (fn.set.truthy()) { this.s = fn.set; } else { this.s = fn; }
        this.t = t;
    }
}
export constructor V;
```

gives `constructor(a){this.m=new Map;this.total=0;this.m=new Map;this.total=a}`: every field is first written
with a placeholder (`new Map`, `new Float32Array(0)`, `0`, `!1`, `""`), then with its value. The same happens with
`Map<K, V> m = new Map()` as a field initializer, with `Int8Array`/`Float32Array` fields assigned from a
parameter, and for `V` (one conditional field write prefills all fields). Classes with only scalar, array, class
or `JsValue` fields assigned straight-line get one write each.
- **Expected** (R3): "construction initializes each slot once in the nominal's fixed order".
- **Cost**: 1,389 B raw in the framework size row (round 5 measurement, 11 classes: AnimController 365,
  AnimTargetValue 194, AnimState 155, AnimTarget 154, AnimNode 152, AnimBlendTree 137, Font 106, ...), plus a second
  `new Map`/`new Float32Array(0)` allocation per construction.
- **Workaround in this lane**: conditional field values go through locals or if-expressions first (AnimTarget,
  AnimNode, Font). Map and typed-array fields have none.

### CI-framework-3: an unexported class stays in the bundle once a module-level statement touches it

```lil
extern class ObjectHost { void defineProperty(JsValue target, string key, JsValue desc); }
extern ObjectHost Object;
export class Used { float x; init(float x) { this.x = x; } }
export constructor Used;
export class Plain { float y; init(float y) { this.y = y; } }
export constructor Plain;
export class WithGetter { float z; init(float z) { this.z = z; } }
export constructor WithGetter;
Object.defineProperty((WithGetter as JsValue).prototype, "zz", object { get: ((this WithGetter self) => self.z), configurable: true });
export class WithStatic { float w; init(float w) { this.w = w; } }
export constructor WithStatic;
(WithStatic as JsValue).KIND = "s";
```

An entry that imports only `Used` keeps `WithGetter`, `WithStatic` and their installs (effort 4 and 16); `Plain` is
dropped. Every upstream class with a getter, setter or static is written this way (no native accessor syntax), so
no such class is tree-shaken. Importing a module also keeps its module-level effects when every binding it
exports is unused, e.g. after `strip_debug` removed every call (the core `Debug` class stayed in the framework
row through a stripped `debug void` helper: 2.4 KB).
- **Expected**: a store into, or a `defineProperty` on, a compiler-created class or prototype is dead when that class is
  unreachable.
- **Cost**: in the full package every public class is exported anyway. In subset rows and in closed-world apps every
  framework class with an accessor stays: with this row's 17 names, the internal-only classes cost several KB.
- **Related**: there is no class accessor syntax, so accessors are installed as `install(C, "name", function(){return
  this._x})`, about 15 B each over a class body `get name(){return this._x}`. The framework row has 113 of them:
  133 `function` keywords (1,064 B) against oxc's 1, and 1.6 KB more string literals (~1.7 KB raw in all).

### CI-framework-4: `Kind.from(abi)` emits a per-enum validator

`enum AnimInterruption: int` with `Kind.from(s)` over a string table gives
`function qd(a){return a===0||a===1||a===2||a===3||a===4?a:null}` and `lb=a=>qd(ob.indexOf(a))`, one validator per
enum (4 in the framework row, ~100 B each). `indexOf` already yields `-1` or a valid ordinal, so `a<0?null:a`
would do.

## Integrator notes

- **Round 5 (integrator), merged `72ffb3d`.** `anim-controller.lil` now imports `anim-state.lil` before
  `anim-node.lil` (same rule as your barrel): the components bridge reaches `AnimController` before the framework
  barrel, and the old order evaluated the blend-tree subclasses before `AnimBlendTree` (TDZ at load).
- **29 Nov, round 4.** Merge fix on `main` in `src/framework/i18n/utils.lil`: the `extern class NumberHost` /
  `extern NumberHost Number` pair conflicted with other lanes' `extern JsValue Number` (one contract per global).
  `Number.isInteger(n)` is now the native `isInteger(n)` (`n % 1.0 == 0.0`, false for NaN and ±Infinity, as
  upstream). Merge `main` before your next commit to that file.
  Size (round 4 attribution, `reports/size-groups.json`, increment over core/math): ours +13,814 / 4,500 / 3,941 vs best original +12,369 / 3,632 / 3,337 (ratio 1.117 / 1.239 / 1.181):
  a loss; find the bytes (`node scripts/size-groups.mjs lane-framework` rebuilds just that row) before converting more.
- **29 Nov, round 4: merged `8670d14`.** Conflict in `i18n/utils.lil` resolved to `main`'s native `isInteger`
  (no `Number` host import there). `framework/host.lil` still declares `extern NumberHost Number`; the extras lane
  declares `extern JsValue Number` (one contract per global), so when extras merges one of you renames. Prefer
  native code over `Number.*`. Internal names now reach the test build (request 8); lane builds are
  `.tmp/lane-framework.mjs`.
- **30 Nov, round 8: merged `d6e166f`.** Integrator switched `font/canvas-font.lil` from upstream `Texture` (`import extern`) to graphics' native `Texture` (the package held two copies of the class). Request 12 done: `src/core/debug.lil` helpers are `debug void`, so `strip_debug` drops their calls in published builds. Request 19 done: `test/redirect-loader.mjs` now redirects absolute `file:` URLs from user scripts, so the native script system can go into the barrel. Next priority for the gallery: `Application`, `AppBase`, `Entity`, `AssetListLoader` are not in the package, so none of the 8 examples (`examples/`, `site/examples.html`) start on playcanvaslil (`pc.Application is not a constructor`).
