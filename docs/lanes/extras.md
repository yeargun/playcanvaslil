# Lane `extras`: design

Scope (upstream `playcanvas@2.24.2`, `src/`): `extras/**`, `platform/input/**`, `platform/sound/**`,
`platform/net/**`, `deprecated/**`. **225 files, 1,734,364 bytes**: 84 of those files (268,957 bytes) are GLSL/WGSL
chunk strings. LilScript directory: `src/extras/`. Ledger: `docs/lanes/extras.status.json`. Import graph:
`node scripts/lanes/extras/import-graph.mjs` (cross-lane edges grouped by owning lane, plus depth per file).

| Group | Files | Bytes | Max intra depth | Public surface |
| --- | ---: | ---: | ---: | --- |
| `extras/effects` | 120 | 609,562 | 6 | 16 effect classes (+ `LensFlare`) |
| `extras/gizmo` | 42 | 365,518 | 7 | `Gizmo` tree, `ViewCube`, `GIZMO*` |
| `extras/render-passes` | 12 | 152,493 | 5 | `CameraFrame`, `CameraFrameEffect`, compose/up/down/prepass, constants |
| `extras/renderers` | 6 | 138,446 | 2 | Outline/Texture/WideLine/Wire renderers, `LINE*` |
| `platform/input` | 9 | 100,952 | 3 | Keyboard, Mouse, TouchDevice, GamePads, Controller, events, `KEY_*`… |
| `extras/exporters` | 3 | 79,066 | 1 | `GltfExporter`, `UsdzExporter` |
| `extras/mini-stats` | 7 | 66,233 | 1 | `MiniStats` |
| `extras/input` | 14 | 64,126 | 2 | `Input*`, `Pose`, 5 sources, 3 controllers |
| `platform/sound` | 6 | 51,673 | 4 | SoundManager, Sound, SoundInstance(3d), `DISTANCE_*` |
| `extras/grid` | 2 | 31,982 | 1 | `Grid` |
| `platform/net` | 1 | 30,674 | 0 | `http`, `Http` |
| `extras/voxel` | 1 | 23,236 | 0 | `VoxelOccupancy` |
| `deprecated` | 1 | 14,970 | 0 | ~64 constant aliases, 9 helpers, 3 class aliases, `shaderChunks` proxy |
| `extras/index.js` | 1 | 5,433 | 8 | re-exports |

Groups are independent of each other except `effects ⇄ render-passes` (44 + 11 edges: `CameraFrame` builds the
11 built-in effects, and the effects extend `CameraFrameEffect` / use the passes).

## Upstream tests in scope (baseline: all pass on upstream)

29 files, **602 tests**, 0 failing and 0 pending upstream (`test/upstream-baseline.json`):
render-passes 315 (compose-shader-snapshot 76, camera-frame-effect 86, frame-pass-camera-frame 70, dynamic-sky 35,
auto-exposure 17, smaa 13, bloom 6, taa 5, downsample 3, compose 2, dof 2), renderers 96 (wire 51, texture 18,
outline 17, wide-line 10), exporters 38, mini-stats 33, platform/input 61, net 25, voxel 17, sound 12,
extras/input 3, gizmo 2. Files outside the scope also touch it (e.g. `framework/components/sound/slot`,
`handlers/audio-handler`, `element-drag-helper`, `bundles/treeshake`, `type-tests/*`): they run in the full redirect.

Nearly all gizmo, grid, view-cube, controller and effect behaviour is **not** covered upstream. The rendering/UX suite
below is the real verification for them.

## Data layout, enums, flags and structs

Rule: public strings stay strings at the API edge (setter/getter, event payloads, entity names, DOM ids). They are
parsed into int enums **once** in the setter. The internals see only ints. The `enum X: string` ABI form is not used
(its storage is the string itself today, R8 status). We use `enum X: int` plus one `parseX(string) -> X` /
`xName(X) -> string` pair per family, written as `match`.

### Public constants (ABI, unchanged values)
- String constants stay `export const` strings: `GIZMOSPACE_*`, `GIZMOAXIS_*`, `SSAOTYPE_*`, `CLOUDTYPE_*`,
  `COMPOSESLOT_*`, `FRAMERESOURCE_*`, `DISTANCE_*`, `ACTION_*`, `AXIS_*`, deprecated `CHUNKAPI_*` / `EVENT_*`.
- Int constants become `enum: int` members re-exported under the upstream names: `LINECAP_*`, `LINEJOIN_*`,
  `LINEWIDTH_*`, `KEY_*` (DOM keyCodes), `MOUSEBUTTON_*` (-1..2), `PAD_*`, `XRPAD_*`, and SoundInstance `STATE_*`.
  `platform/input/constants.js` alone has 146 exports. **Request:** these belong to the shared constants modules
  the integrator is writing; this lane imports them from there.

### Internal enums (all `enum: int` unless noted)
- `GizmoAxis { None, X, Y, Z, YZ, XZ, XY, XYZ, Face }`. Face is spelled `'f'` in entity names and `'face'` in the
  public `GIZMOAXIS_FACE`, which `setShapeEnabled` translates with a deprecation warning. Both spellings are kept
  at the edge. `axisIsPlane`, `axisIsSingle` and `axisNormal` become `match` arms, replacing `axis.length`,
  `includes` and `normal[axis] = 1`.
- `GizmoSpace { Local, World }`, `GizmoDragMode { Show, Hide, Selected }`, `RotationMode { Absolute, Orbit }`,
  `ArcShow { Sector, Ring, None }` (set every frame today, as strings), `GizmoShapeKind { Arc, Arrow, Box, BoxLine,
  Capsule, Cone, Glyph, Plane, Sphere }`, `OverlayCone { Cone, Disk, Cylinder, Triangle, Frustum }`,
  `OverlayIcon { Camera, Light, AudioListener, Sound, ParticleSystem, Anim, Animation, Script }`,
  `HandleKind { Size, Radius, Height, NearClip, FarClip, Fov, OrthoHeight, Range, InnerCone, OuterCone, Width,
  Depth }` (public `handle:*` events still pass the name string, from a const table), `GridPlane { XZ, XY, YZ }`.
- `SsaoType`, `CloudType`, `ComposeSlot { Scene, Hdr, Ldr, Output }`.
- `flags enum FrameResource { Depth, PrepassDepth, SceneColorHalf, SceneColorGrab, SceneTarget }`. It replaces
  `requires.includes(...)` in `updateOptions`, `effectsRequire` and the compose `effects` setter. The public
  `requires: string[]` getter is derived from it.
- `ComposeDebug` (`scene`, `depth`, `depthmissing`, plus per-effect views), `TexSlotMode { Filtered, Unfilterable,
  Depth, SceneDepth }`, `TexEncoding { Linear, Raw, RawSrgb, FromTexture }`.
- Light type and other scene enums come from the scene lane's shared constants, compared as ints.
- `HttpResponse { Text, ArrayBuffer, Json, Document, Blob }` internally. `_guessResponseType` maps an extension
  to it, and the XHR `responseType` string is produced at the edge.
- `GestureLayout`: 2 bits per side (joystick or touch). It replaces `startsWith`/`endsWith`.
- `PointerKind { Mouse, Touch, Pen }`, parsed once per DOM event.

### Structs and flat storage
- **Picking** (`Gizmo._getSelection`, which runs on every pointer move): one `Float32Array` of 9 floats per
  triangle for all of a gizmo's shapes, plus SoA `shapeTriStart`/`shapeTriCount`/`shapePriority`/`shapeAxis`
  (`Int32Array`) and a per-shape local-to-world `Mat4` slot. The hit result is a struct `{ shape: int, dist:
  float }`. No `best ?? []` and no `Tri` objects. The ray/triangle math keeps upstream's float operation order
  (differential test).
- **MeshLineBatch**: already 20 floats per line, SoA. It is kept, typed, and runs as int ranges.
- **Hover**: an int bitmask of hovered shapes per axis, replacing a `new Set` and a closure per move.
- **Input state**:
  - Keyboard: `Uint8Array(256)` now/last, keyed by keyCode, replacing the `_keymap` object of identifier strings.
    `toKeyIdentifier` is only called where the API returns one.
  - Mouse: `Uint8Array(5)` now/last. Upstream grows a JS array for `button` 3 and 4, but only indices 0..2 are
    observable.
  - KeyboardMouseSource: `Int8Array` key/button tables.
  - GamePad: `Float32Array` axes with capacity + count, and SoA buttons (value, pressed, touched, edges).
  - `InputDelta`: `Float64Array`, with `read()` still returning a plain `number[]` as upstream does.
- **Controller**: action/axis names are interned to int ids at `registerX`. Per-frame lookups index arrays.
- **SoundInstance**: the state is already int.
- **http**: the request is a class with typed fields. The option bag is read once at `request()`. Upstream
  mutates the caller's bag (`postdata`, `callback`, `retries`, `retrying`), and that is observable, so the same
  writes are kept.
- **MiniStats**: typed timers (`Float64Array`). The graph history stays in the RGBA8 texture, as upstream. Render2d
  keeps its `Float32Array`/`Uint32Array` alias and `Uint16Array` indices.
- **Effects and compose**:
  - The effect uniform `Map<string,{scopeId,value}>` becomes an array of slots, each resolved to a `ScopeId` once.
  - The defines stay a `Map<string,string>`, because they are shader-edge strings and insertion order is part of
    the variant hash.
  - The compose variant key is computed from ints (tonemap, gamma, debug, depth key, effect id bitset, plus the
    define-version counters). The upstream `uniqueName` string, which must match byte for byte, is built only on a
    cache miss.
  - The `CameraFrame` rebuild key becomes a struct compare (`uid`, `requires` mask, `buildKey` ints), replacing
    string concatenation every frame.
  - `sanitizeOptions` reuses one `CameraFrameOptions` instead of `Object.assign(new …)` every update.
- **Wire and wide-line renderers**: already flat `Float32Array`s, written in place. Only the scalar loops are
  tightened.
- **Voxel**: the `Uint32Array` octree is kept. The `_decodeBlocks` stack becomes an `Int32Array` with 5 ints per
  entry.

### Allocations to remove (upstream allocates, and nothing public observes it)
- Picking: `best ?? []` and the `[]` in `_onPointerUp`.
- Hover: the `Set` and the closure per pointer move.
- `MeshLine.draw` / `MeshSector.draw`: `color.toArray()`.
- `ViewCube.update`: the `order` object array and the sort closure. The ordering must stay stable for equal `z`.
- `IconGizmo._iconOf`: a loop over `ICON_GLYPHS` with string component lookups per node per frame. It becomes a
  per-node cached `OverlayIcon` int, refreshed on component add/remove.
- `CameraFrame.update`: `formats.slice()`, the template-string key, and the `arraysNotEqual` closure.
- `OutlineRenderer.onPostRender`: three `scope.resolve` calls per frame, cached once.
- `GamePad.getAxis`: goes through the allocating `axes` getter.
- Allocations upstream **exposes**, which are kept: a new `MouseEvent`/`TouchEvent`/`Touch` per DOM event, the
  `axes`/`buttons` array copies, the `rotation:update` Euler `Vec3`, and the `VirtualJoystick` 4-array (the event
  payload). The single reused `KeyboardEvent` stays single.

### Upstream quirks kept bit for bit (observable)
- `gamepad-source.js:85`: button deltas are written onto the `InputDelta` object, so `read()` never sees them.
- `OrbitController.zoomRange`: the getter reads the root pose and the setter writes the child pose.
- `RotateGizmo._shapesLookAtCamera`: mutates the camera's cached `getPosition()` Vec3.
- `TransformGizmo` fires a bare `pointer:up` (no arguments) on detach.
- `Grid.plane` silently ignores unknown values.
- `SoundInstance3d#velocity` warns on both get and set.

## Class hierarchy and override points

These stay real classes, because users subclass or patch them:
- `Gizmo` and every subclass, including the protected template methods `_drawShapes`, `_startHandle`,
  `_moveHandle`, `_screenToPoint`, `_createPlane`, `_drawGuideLines`, `_updatePosition`/`Rotation`/`Scale` and
  `_requiresNodes`.
- `CameraFrameEffect` and its overrides `createPasses`, `destroyPasses`, `buildKey`, `resolveScene`, `update`,
  `frameUpdate`, `active`, `requires`, `cameraJitter`, `rendersSky`, `cameraExposureScale`. Upstream detects pass
  ownership by prototype identity (`_ownsPasses`), so that check is kept.
- `CameraFrame.createRenderPass`.
- All `RenderPass*`/`FramePass*` subclasses (their bases belong to the graphics and scene lanes).
- `InputSource`/`InputController`.
- `CoreExporter`, which is not exported.

The gizmo `Shape` family becomes one internal `final class GizmoShape` with a `GizmoShapeKind` and `match` in
`update`/`hover`/`visible`, because nothing public subclasses shapes. Listener wiring keeps upstream's `this.on(...)`
order in constructors.

## Cross-lane dependencies (external upstream imports until the owner converts them)

- **integrator (core)**: `event-handler`, `event-handle`, `debug`, `math/*` (Vec2/3/4, Quat, Mat3/4, Color,
  math, float-packing, kernel, blue-noise), `shape/*` (BoundingBox/Sphere, OrientedBox, Plane, Ray, Tri), `hash`,
  `platform`, `time`, `core`, `path`, `uri`.
- **graphics**: `constants`, `texture`, `render-target`, `render-pass`, `frame-pass`, `vertex-buffer`,
  `vertex-format`, `index-buffer`, `blend-state`, `blend-state-utils`, `depth-state`, `device-cache`, `shader`,
  `scope-id`, `graphics-device`, `scene-color-map-handle`.
- **scene**: `constants`, `layer`, `mesh`, `mesh-instance`, `graph-node`, `camera`, `light`, `skin-instance`,
  `fog-params`, `geometry/*`, `graphics/{render-pass-shader-quad, frame-pass-color-grab, quad-render(-utils),
  env-lighting, noise-textures}`, `renderer/{render-pass-forward, light-camera}`, `immediate/line-writer`,
  `skybox/sky-geometry`, `animation/animation`.
- **shaderlib**: `materials/{material, shader-material, standard-material}`, `shader-lib/{shader-chunks,
  shader-utils, chunk-utils, programs/lit-shader-options, glsl|wgsl/collections/compose-chunks-*}`.
- **components**: `camera/component`, `light/component`, `rigid-body/constants`.
- **framework**: `app-base`, `app-stats`, `entity`, `globals`, `graphics/picker`, `physics/ammo/constants`.
- **3rd party**: `fflate` (USDZ).

`deprecated.js` imports constants and helpers from almost every lane (19 modules), so it is converted last.

## Internal API (what other lanes may call natively)

Nothing in this lane is consumed by other lanes' internals, except:
- `platform/input` → **framework** (`app-base`, `ElementInput`, `element-drag-helper`) and **components**
  (`ScrollViewComponent`, `ButtonComponent`): `Keyboard`, `Mouse`, `TouchDevice`, `GamePads`, the
  `KeyboardEvent`/`MouseEvent`/`TouchEvent`/`Touch` classes, `getTouchTargetCoords`, and the `KEY_*`/
  `MOUSEBUTTON_*` enums. Native API (planned): `keyboard.isPressedCode(int)`, `mouse.isPressedButton(int)`,
  `touchTargetCoords(touch, out Vec2)` (no allocation).
- `platform/sound` → **components** (`sound/slot`, `audiolistener`) and **framework** (`audio-handler`,
  `app-base`): `SoundManager`, `Sound`, `SoundInstance(3d)`, `DistanceModel` enum, `soundManager.context`,
  `listener`.
- `platform/net` → **framework** (handlers, asset loading, bundles): `http.get/post/request`, plus a native
  `httpRequest(method: HttpMethod, url, options: HttpOptions, callback)` taking a typed options struct (planned).

Until a native form lands, other lanes import the upstream module paths as they do for everything else.

## Conversion order (leaves first, import-closed slices)

1. **Input, sound and net**, 16 files / 183 KB, 98 tests. Cross-lane deps are core only.
   Order: `input/constants`, `sound/constants`, `sound/sound`, `keyboard-event`, `mouse-event`,
   `touch-event`, `sound/listener` → `keyboard`, `mouse`, `touch-device`, `game-pads`, `sound/instance`,
   `sound/manager`, `net/http` → `controller`, `sound/instance3d`.
2. **extras/input + voxel + mini-stats**, 22 files / 154 KB, 53 tests. Order: `constants`, `math`, `utils`,
   `pose`, `virtual-joystick`, `input` → the 5 sources → the 3 controllers. Mini-stats: timers, `graph`,
   `word-atlas`, `render2d` → `mini-stats`.
3. **Renderers + grid + exporters**, 11 files / 249 KB, 134 tests.
4. **Render passes + effects**, 132 files / 762 KB, 315 tests. Order: `constants`, the chunk strings (as `const`
   string modules registered exactly as upstream does), `camera-frame-effect`, `render-pass-{downsample, upsample,
   prepass}`, the effect passes, the effects, `render-pass-compose`, `frame-pass-camera-frame`, `camera-frame`.
   The compose shader snapshot (76 tests, SHA-1 of the preprocessed source) is the gate.
5. **Gizmos**, 42 files / 366 KB, 2 tests plus the UX suite. Order: `constants`/`color`/`pool`/`shaders`/
   `overlay/icon-glyphs`/`readout` → `shape/tri-data` → `shape/*` → `mesh/*` → `overlay/*` → `gizmo` →
   `drag-gizmo` → `transform/*` → `handle/*` → `icon-gizmo`, `view-cube`.
6. **deprecated.js** last, then `extras/index.lil` complete.

## Test, differential and benchmark plan

- **Upstream suite**: `scripts/test-upstream.mjs` with only this lane's files redirected (the integrator request
  below). Gate: the 602 in-scope tests, plus the out-of-scope files that import these modules, must match the
  baseline exactly.
- **Exporters need the merged configuration.** `GltfExporter.writeMaterials` tests `instanceof StandardMaterial`
  and reads its native fields, so with `--lane extras` (which keeps shaderlib's `standard-material.js` upstream) 24
  gltf-exporter tests differ; redirecting that file alone breaks its closure (283). The gate for this lane is the
  merged run: `node scripts/test-upstream.mjs --build .tmp/lane-extras.mjs --also <every non-todo file of
  extras.status.json>` (round 5: 401 redirected, 4,774 passed / 0 failed / 44 pending, same list as upstream).
  Diff tests take the build as an argument (`node test/lanes/extras/gltf-diff.mjs .tmp/lane-extras.mjs`,
  `surface.mjs --build .tmp/lane-extras.mjs`).
- **Differential** (`test/lanes/extras/`): random inputs fed to upstream and to our module in the same process,
  with floats compared via `Object.is` on every component:
  - voxel `raycast`/`readBlock` on random octrees;
  - gizmo ray/triangle picking on random rays;
  - `Pose` / orbit / fly / focus controller updates over scripted input frames;
  - `InputDelta` accumulation;
  - `http` retry delays and response selection under a fake XHR;
  - wire-renderer segment buffers;
  - wide-line instance buffers;
  - every `CameraFrame` option combination, comparing compose `uniqueName` and the preprocessed shader source;
  - glTF/USDZ exporter output bytes on fixture scenes.
- **Rendering/UX** (headless Chrome, both builds side by side), scripted:
  - Pointer drags on Translate/Rotate/Scale/Handle gizmos in local and world space, with snap. Compare the event
    stream (names, args, order) and screenshots, expecting zero differing pixels.
  - `ViewCube` clicks.
  - The Orbit/Fly controllers under mouse, wheel, touch and keyboard input.
  - MiniStats click/drag/wheel.
  - Each `CameraFrame` effect on the upstream post-effects examples.
  - Grid, outline and wide-line examples.
- **Benchmarks** (`benchmarks/lanes/extras/`, median of runs, upstream vs ours):
  - gizmo picking per pointer move (50 shapes);
  - `Keyboard`/`Mouse` event dispatch (10k synthetic events);
  - `Controller` action lookup;
  - `GamePads.update` with 4 pads;
  - `CameraFrame.update` steady state (no changes) and with an option toggle;
  - compose variant key on a hit and on a miss;
  - wire-renderer arcs and boxes (10k);
  - wide-line rebuild (10k segments);
  - voxel raycast (100k rays);
  - MiniStats frame update;
  - glTF export of a 1k-node scene.

## Porting conventions (round 2, LilScript `2a3ed25d`)

**Layout.** One `.lil` module per upstream file, under a group directory: `src/extras/input/` (platform/input),
`src/extras/sound/`, `src/extras/net/`, later `src/extras/<extras subdir>/`. Each group has an `index.lil` barrel
(`import {A} from "./a.lil"; export {A}; export constructor A;`), and `src/extras/index.lil` re-exports the groups.
A class is published with `export constructor C;` in its own module and again in every barrel.

**Upstream code this lane does not own.** Since `main` 4490120, core (`EventHandler`, math, `URI`, `path`, `now`,
`platform`, `Debug`) and every `constants.js` are native modules: import them from `src/core/**` and
`src/constants/**`. The round-1 upstream bridge (`host/upstream-bridge.js`, `host/core.lil`, the `[host.javascript]`
mappings) is gone. Classes of other lanes that are still upstream (graphics `RenderPass`, scene, framework) will need
the integrator's bridge for C1 when slices 4+ extend them.
- DOM and other host globals: `src/extras/host/dom.lil` (`window` and `document` are read at each use; the test
  fixtures replace them between tests), plus `src/host.lil` from `main`.

**Internal names.** The lane barrel publishes only what upstream `src/index.js` exports, plus internals that upstream
code or tests still import from a redirected module (`getFetchCredentials`, `GamePad`, `GamePadButton`; request 6).
`Listener` and `isMousePointerLocked` are imported natively from their modules.

**Language facts that shaped the code:**
- No `get`/`set` class accessors (threelil's issue 1). A public accessor is installed on the prototype once at module
  level with `Object.defineProperty`, its getter and setter written as typed-receiver functions.
- Statics: `(C as JsValue).EVENT_X = "x";` at module level, after `export constructor C;`.
- `JsValue` has no truthiness yet: `bool(v)`. Numbers leave `JsValue` with `v as int` / `v as float` (trusted view).
- `match` is an expression with comma-separated arms; int/string matches need a final `_`.
- No `String.padStart`; integers have `toString(radix)`.
- Under `field_initialization = "explicit"` a closure capturing `this` in `init` observes `this`, so callback fields
  need an initializer (`func(JsValue)->void onX = ignoreEvent;`) and are rebound in `init`.
- Constructor `length` is the count of parameters before the first default: match upstream's arity (surface check).
- Internal helpers are module functions taking the instance, not methods: every method of a published class lands
  on its public prototype.

**Each file:**
1. `node scripts/lanes/extras/set-status.mjs src/<upstream path> module=src/extras/<group>/<file>.lil`
2. `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/build.mjs --lane extras` (whole package entry,
   `.tmp/lanes/extras.mjs`), then `node scripts/test-upstream.mjs --lane extras` (full upstream suite; must report
   0 differ). `scripts/lanes/extras/test-lane.mjs` builds only the lane barrel and cannot serve the shared constants
   any more; use it only for files that import no constants.
3. `lilc src/extras/index.lil --config scripts/lanes/extras/dev.toml --target js-module --out-dir dist/lanes/extras`,
   then `node test/lanes/extras/surface.mjs` (open-world surface: public exports, arity, prototype and static
   members, instance fields; must report `"problems":0`).
4. A file no upstream test covers gets a differential test in `test/lanes/extras/` (upstream and lane driven by the
   same script, every read compared), e.g. `controller-diff.mjs`.
5. Then `status=converted evidence=<test files>`.

## Requests to the integrator

1. ~~Shared constants~~ (done on `main`: `src/constants/input.lil`, `sound.lil`).
2. ~~Test redirect for one lane~~ (done: `scripts/test-upstream.mjs --lane extras`).
3. ~~Upstream-class bridge~~ for core (done: core is native). Still needed for graphics/scene/framework classes this
   lane extends later (`RenderPass`, `FramePass`, `RenderPassShaderQuad`, `Layer`...), see C1.
4. **`fflate`**: the USDZ exporter needs it as an external package edge, as upstream has it.
5. **Test port**: `upstream/engine/test/fixtures.mjs` listens on the fixed port 3210, so two lanes' mocha runs on this
   machine collide (`EADDRINUSE`, no report). `scripts/lanes/extras/test-lane.mjs` waits and retries. A shared fix
   (a loader-level port override, or one test lock like the compiler lock) belongs in the integrator's runner.
6. ~~Internal-export channel~~ (done on `main`: the test entry `src/playcanvaslil-internal.lil`; with it the 5 tests
   that differed in round 4 pass, round 5: 4818 / 4774 passed / 0 failed / 44 pending, same as upstream).
7. **Lane builds and external upstream imports.** `.tmp/lanes/<lane>.mjs` imports unconverted upstream files as
   `../upstream/engine/src/...` (paths written for `dist/`), which from `.tmp/lanes/` resolve to
   `.tmp/upstream/...`: `node scripts/test-upstream.mjs --lane extras` fails with "mocha produced no report"
   (`ERR_MODULE_NOT_FOUND .tmp/upstream/engine/src/platform/graphics/device-cache.js`). Workaround on the lane:
   `scripts/lanes/extras/test-upstream-lane.mjs` copies the build to `.tmp/extras-lane.mjs` and passes `--build`;
   `test/lanes/extras/load-lane.mjs` does the same for the differential tests. Please write lane builds one level
   below the root or rewrite the import paths for the output directory.
8. **Debug in the package.** `src/core/debug.lil`'s `debugWarn` prints, but the original lanes strip `Debug.*`
   (release build). The lane's differential tests compare against upstream with `Debug` stubbed (release
   behaviour); input never prints, but `SoundInstance3d#velocity is not implemented.` still prints from the lane.
   Which one is the contract? If release, `debugWarn` and friends should compile to nothing in published builds.

9. ~~Foreign modules first in the entry~~ (done: `src/externs.lil`). Voxel landed with it (round 5). Note for the
   integrator: `lane-entry.mjs` collects `import extern` lines from **every** `.lil` under `src/`, also from modules
   no barrel reaches. In round 5 that pulled the unwired mini-stats bridge (upstream `Mesh`/`MeshInstance`/
   `ShaderMaterial`) into the build and 353 element/button/anim tests failed (`Vec3.toString` recursion on an
   upstream Entity copy). The lane removed that bridge; collecting only from modules the entry reaches would avoid
   the trap for every lane.
10. **Bare package externs (`fflate`, USDZ exporter).** `lane-entry.mjs` rewrites every `import extern` specifier
   relative to `src/`, so `import extern { zipSync, strToU8 } from "fflate";` would become a file path. Please keep
   bare specifiers as they are (and keep `fflate` external in the package config). The USDZ exporter waits on this.
11. **Mini-stats needs scene's native `MeshInstance`.** Its other dependencies are native now (`Texture`,
   `VertexBuffer`, `IndexBuffer`, `Mesh`, `ShaderMaterial`); `render2d.lil` imports `../../scene/mesh-instance.lil`
   and lands in the barrel when the scene lane converts `scene/mesh-instance.js`. Same for `TextureRenderer`,
   `WideLineRenderer`, `Grid` and the gizmos.

12. **Scene: native `scene/graphics/quad-render-utils.js` (`drawQuadWithShader`, `QuadRender`,
   `RenderPassShaderQuad`).** `CoreExporter.readTexturePixels` calls `drawQuadWithShader`, bridged in
   `src/extras/host/upstream.lil`. Its upstream closure adds 46 converted copies (`npm run external-closure`:
   9 externals, 224 copies on the lane build), so the GPU texture read uses second copies of render-target,
   blend/depth state and the math classes. The upstream suite and gltf-diff are unaffected (Node has no GPU read);
   the bridge goes when the scene lane converts those files.

13. **The merged test-entry build exceeds the compiler's default memory ceiling (round 6, after merging `main`
   `b7bd1bc`).** `node scripts/build.mjs --lane extras` (development, `src/playcanvaslil-internal.lil`) fails with
   `compiler (javascript): Candidate(Budget(MemoryExhausted(Baseline)))` after about 300 s: the default service
   ceiling is 256,000,000 retained bytes. Please add `retained_bytes` under `[policy.resources]` in
   `lilscript.toml` (or pass `--retained-bytes` from `build.mjs`), so lanes can build the merged package with the
   stock wrapper. Workaround in the lane: `scripts/lanes/extras/lilc-big` (the real compiler with
   `--retained-bytes 1500000000`; `build.mjs` holds the compiler lock for it).

14. **Name collision: the input enum `Key` shadows the public `Key` (round 7).** `src/constants/input.lil` exports
   `enum Key: int`, and the generated entries (`src/playcanvaslil.lil`, `src/playcanvaslil-internal.lil`) re-export
   it, so the package's `Key` is the enum (no runtime value: `pc.Key === undefined`) instead of upstream's deprecated
   alias `Key = AnimationKey`, which `src/extras/deprecated/deprecated.lil` now exports. Please rename the enum (for
   example `KeyCode`; its users are `extras/input/{mouse-event,controller,game-pads}.lil` and the entries) or keep
   enums out of the entries' export lists. `test/lanes/extras/deprecated-diff.mjs` reports it as its only
   difference. (13 is done: `build.mjs` passes `--retained-bytes`, the stock `lilc` wrapper builds the lane again;
   `scripts/lanes/extras/lilc-big` now fails with "--retained-bytes cannot be used multiple times".)

## Compiler issues

### C1. `import extern` cannot bind an `extern class`, so a lane cannot extend an upstream class
`docs/modules-and-delivery.md:22` says every `import extern` local needs "a matching `extern` function, global, or
class". The checker (`src/check/modules.rs:1081`, LilScript `2a3ed25d`) accepts only `Item::Extern` and
`Item::ExternGlobal`. Repro:

```lilscript
import extern { EventHandler } from "./host.js";
extern class EventHandler { init(); EventHandler fire(string name, JsValue arg); }
class Gizmo extends EventHandler { init() { super(); } }
export constructor Gizmo;
```

The checker reports `error: foreign import 'EventHandler' requires a matching extern value declaration`.

This blocks every class in this lane that extends a class owned by another lane: the 21 `Gizmo` subclasses and
`ViewCube` (`EventHandler`), the input devices and sound classes (`EventHandler`), all the effect passes
(`RenderPass`, `FramePass`, `RenderPassShaderQuad`), and the `OutlineRenderer` internals.

Workaround, verified on the same revision: a side-effect `import extern "./upstream-bridge.js";` whose module
assigns the upstream classes to a global record, plus `[host.javascript] EventHandler =
"__pcUpstream.EventHandler"`. It emits `class Gizmo extends __pcUpstream.EventHandler`, keeps a single copy of the
class, and passes `on`/`fire` round trips. Cost: one global property read per use site, and a global name in the
package.

### C2. `.ordinal` on an `enum: int` with dense values 0..n emits a `match` helper instead of the identity
In the same probe, `this.axis.ordinal` with `X = 0, Y = 1, Z = 2` emitted `function b(a){return a===0?0:a===1?1:2}`
(under `--profile dev`). The max-effort build has not been checked yet. Workaround: don't use `.ordinal` where the
ABI value is the int you need. Use the declared value instead.

**Round 2: confirmed at `[effort] level = 16`**, with the brotli objective, explicit field initialization and
property mangling. The following:

```lilscript
enum Axis: int { X = 0, Y = 1, Z = 2 }
class Holder { Axis axis; init(int i) { this.axis = Axis.from(i) ?? Axis.Z; } int index() { return this.axis.ordinal; } }
export constructor Holder;
```

emits `function b(a){return a===0?0:a===1?1:2}` and `index(){return b(this.axis)}`. Expected: `return this.axis`
(the ordinal equals the ABI value). The same build emits `Axis.from` as a three-way `===` chain, where
`a>>>0<3?a:null` would do.

### C3. A typed-array field gets a dead placeholder allocation before its real assignment
In the same effort-16 probe, a class field `Uint8Array table;`, assigned once in `init` (`this.table = new
Uint8Array(256);`) under `field_initialization = "explicit"`, emits `this.table=new Uint8Array(0);…this.table=new
Uint8Array(256)`: one extra allocation per construction, plus bytes. Scalar and enum fields get no placeholder.
Every input device, gizmo picking table and renderer buffer in this lane has such fields. No workaround in the
source yet (a field initializer `= new Uint8Array(256)` is the next thing to try).

### C5. Under `absence = "unified"`, a constructor with a defaulted parameter crosses to `JsValue` as a call adapter
```lilscript
export class A { int n; init(JsValue e, JsValue o = undefined) { this.n = 1; } }
export constructor A;
(A as JsValue).X = "x";
```
With `[language] absence = "unified"` (round 2, LilScript `2a3ed25d`, effort 4) this emits
`function b(a){return function(b,c,d=void 0){return a(b,c,d)}}b(a).X="x"`: the static lands on a fresh wrapper
function (which also calls the class without `new`), so `A.X` is undefined. Any default value triggers it; with
`absence = "legacy"` the output is `A.X="x"`. Workaround: the lane build keeps `absence` at its default (`legacy`), as
`lilscript.toml` does. This is how `Keyboard.EVENT_KEYDOWN` went missing.

### C6. A field assigned only in the constructor gets a dead default store first (generalizes C3)
Under `field_initialization = "explicit"`, every field without an initializer is first stored its default value,
then the constructor's real store follows, even when nothing can read the field in between (round 5, lilc wrapper,
effort 16):

```lilscript
export class K { bool flag; JsValue el; init(JsValue o) { this.el = null; this.flag = bool(o.flag || false); } }
export constructor K;
```
emits `constructor(o){this.flag=!1;this.el=null;this.flag=!!(o.flag||!1)}`: `el`'s constant store is merged with its
default, but `flag` keeps the dead `!1` store. Expected: one store per field (nothing can read `flag` before the real
store). In a derived class (after `super()`) the constant stores are not merged either: `Keyboard` emitted
`this._element=null;…this.down=new Uint8Array(0);…this._element=null;…this.down=new Uint8Array(256)`. Measured on `Keyboard` in
round 4's size-group build: about 200 raw bytes of the lane's +246 B (gzip +198) loss against the original were
such pairs. Workaround in the lane (round 5): constant values moved into field initializers (29 stores in 9 files);
fields whose value needs `this` (the DOM handler lambdas) or the options keep the dead store.

### C7. Module-level accessor installs keep every published class alive (generalizes issue 19)
LilScript has no class `get`/`set` members, so a public accessor is installed after the class with
`defAccessor(C.prototype, "x", get, set)` (`src/host.lil`), and statics with `(C as JsValue).X = v`. Both are
module-level side effects the bundler (and the compiler's own shaking) cannot drop, so a class with one accessor or
static is kept even when no requested export reaches it:

```lilscript
import { defAccessor } from "../../host.lil";
export class A { int n = 0; }
export constructor A;
defAccessor((A as JsValue).prototype, "twice", (this A self) => self.n * 2);
export class B { int m = 0; }
export constructor B;
```
An app that imports only `B` still ships `A` and its accessor. Measured round 5: `size-groups.mjs` with only 16
lane-extras names requested kept the whole barrel (ratio 2.41 against the tree-shaken original). In the lane, 20
modules carry 63 `defAccessor` installs (round 6). Expected: either class-body accessors in the
language (emitted as `get x(){}` inside the `class`, which bundlers treat as pure), or a `pure`/class-associated
install form the compiler emits inside the class body (a `static {}` block). Round 6 check: there is no class
accessor syntax to move the installs into, so the lane cannot fix this in source; it stays filed.

### C8. A program class instance that crosses to `JsValue` loses its methods (unsound; round 6)
A class with no `export constructor` in the entry is dissolved into a plain object, even when its instance reaches
`JsValue` and a method is then called on it dynamically:

```lilscript
class Entry { int n = 0; init() {} void destroy() { this.n = 1; } }
JsValue hold(JsValue make) { return make(); }
export JsValue run() { JsValue e = hold(() => new Entry()); e.destroy(); return e; }
```
emits `let a={n:0};a.destroy()` and throws `a.destroy is not a function`. It matters for every `DeviceCache` entry
(the device calls `entry.destroy()` dynamically on loss). Expected: an instance that escapes to `JsValue` keeps its
class (or the cast is rejected). Workaround: the dynamic-sky cache entry is an `object { noise, destroy }`. The scene
lane's `AreaLightCacheEntry` uses the same `DeviceCache` pattern and may be affected.

### C9. Other gaps from round 6 (gizmo and effect leaves)
- A string literal cannot span lines (`unrecognized token`), so shader sources are single-line `\n`-escaped literals.
- `record` is reserved (`PoolRecord record = ...` fails with "expected ';' after statement").
- Concatenating about 69 100-character `const string` literals fails with "const exact scalar evaluation exceeded
  its bound"; the SMAA tables are one literal each.
- `Float32Array.buffer` is typed `ArrayBuffer | SharedArrayBuffer`, which `new Uint32Array(buffer)` rejects; the
  noise code owns its `ArrayBuffer` and makes both views over it.
- No `0b` literals (and still no int literals above 2^31-1): `0x9e3779b1` is written `-1640531535`.

### C4. Gaps noted while porting (no workaround needed, listed for the integrator)
- Round 5 (renderers, exporters): `Array.isArray(v)` on a host `Array` value fails with "function expects 0 to 0
  arguments" (workaround `arr["isArray"](v)`); `const float X = Math.PI * 2.0;` fails with "const evaluation cannot
  read host storage" (literal used); `match` cannot take an optional enum, nor list several patterns per arm; native
  arrays have no `unshift`; `ArrayBuffer` is not usable with `instanceof` (read through `globalThis.ArrayBuffer`).
- No `?:`. Write `if (c) { a } else { b }` as an expression.
- No `String.padStart`.
- No truthiness on `JsValue`. Write `bool(v)`.
- No class `get`/`set` accessors (threelil issue 1).
- `import extern` cannot back an `extern class` (C1).
- `.length` on a `JsValue` is typed `float`, so `v.length as int` is rejected ("view it as `JsValue` first"); write
  `v.length as JsValue as int`. Either `int` typing or a direct `float`→`int` conversion would read better.
- A derived constructor's field initializers run after `super()`, so a field the base constructor sets through a
  virtual call (`SoundInstance3d.panner` from `_initializeNodes`) is reset; R3 then requires an initializer. The
  port re-reads it after `super`, as JS would observe it.
- A lambda with an expression body that yields a value is rejected where `func(...)->void` is expected
  (`func(JsValue)->void f = (JsValue e) => this._keyNow.fill(0);`); a block body works.
- `JsValue - number` stays `JsValue` (`float s = buttons[j].pressed - 0;` needs `as float`).
- `int` literals above 2^31-1 (`0xffffffff`) are rejected; colors are kept as `float` and converted at the store.
- No `return` and no `else if` inside an `if` expression; no `Array.sort`; `int` has no `min`/`max`; host `Math` has
  no `min`/`max`/`floor`/`round`/`abs` (float methods lower to the same `Math.*`).
- A nullable local stays nullable after `if (x == null) { x = ...; }`, so member access on it is rejected.

## Upstream version notes

- v2.24.2 → v2.24.3 touches two files in this scope: `extras/gizmo/handle/handle-gizmo.js` (+20, `fillDepthBias`) and
  `extras/gizmo/overlay/overlay-renderer.js` (+55/−5). Neither is ported yet; slice 5 ports them from v2.24.3
  (`git -C upstream/engine show v2.24.3:src/<file>`).

## Benchmarks (lane dev build, effort 4; median of 51 runs after 30 warm-ups)

| Benchmark | Upstream | Lane | Speed-up |
| --- | --- | --- | --- |
| `Keyboard` dispatch + `isPressed`/`wasPressed`, 10k key events (`benchmarks/lanes/extras/keyboard.mjs`) | 7.8–9.0 ms | 2.1–2.8 ms | 2.8–4.4× |
| same, round 3 (LilScript on `main` 4490120, two fresh runs) | 4.41–4.55 ms | 1.09–1.13 ms | 4.0× |
| `Mouse` move/down/up/wheel dispatch + polling, 10k moves (`benchmarks/lanes/extras/mouse.mjs`, round 4, lane build, three fresh runs) | 1.18–1.60 ms | 1.13–1.17 ms | 1.05–1.36× |
| `VoxelOccupancy` 100k raycasts, 128×64×128 grid (`benchmarks/lanes/extras/voxel-bench.mjs`, round 4 probe, release) | 43–63 ms | 19.8–29.2 ms | 2.0× |
| same, 100k `isSolid` | 1.34–1.77 ms | 1.22–1.43 ms | 1.1× |
| `WireRenderer` sphere / circle / boxMinMax / line / capsule / arrow (`benchmarks/lanes/extras/wire-renderer.mjs`, round 5; upstream ÷ lane, noise ±5%) | | | 1.03–1.05 / 1.03–1.06 / 0.98–1.07 / 0.94–1.02 / 0.93–1.07 / 0.97–1.07 |
| `DynamicSkyNoise` cloudMap / shapeMap / detailMap (`benchmarks/lanes/extras/sky-noise.mjs`, round 6, dev profile, median of 15) | 47.9 / 164.2 / 26.3 ms | 20.2 / 112.5 / 23.9 ms | 2.4 / 1.46 / 1.10× |

## Integrator notes

- **Round 5 (integrator), merged `5caa941`.** Two merge fixes in lane files: (1) `host/dom.lil` no longer declares
  `extern JsValue Number` / `parseFloat` (they conflicted with `framework/host.lil`'s `NumberHost Number` and graphics'
  `parseFloat(string)`: one contract per global); `jsNumber(v)` is the `Number(v)` coercion. (2) Compiler issue 20
  workaround: `SoundInstance` has no virtual `_initializeNodes`; its constructor takes a 4th `bool spatial = false`
  and `initializeNodes(inst, spatial)` builds the panner graph for `SoundInstance3d` (same node creation order).
  Upstream suite unchanged with the lane's files redirected.
- **29 Nov, round 3: not merged.** `lane/extras` tip `9bd11f9` does not build: its merge of `main` kept main's
  `src/extras/host/core.lil`, which no longer exports `Debug` (or `emit`), but `sound/manager.lil` imports
  `Debug` from it (also `input/keyboard.lil` imports `emit`, `sound/sound.lil` imports the module). Import
  `Debug` from `src/core/debug.lil` and `EventHandler` from `src/core/event-handler.lil`, build the package
  (`npm run build:lane extras` then `npm run build`), and commit only a green tip; it gets merged next round.
- **29 Nov, round 4: not merged (compiler issue 20).** `lane/extras` `578bd4d` merged with `main` builds once two
  extern conflicts are fixed, but the bundle throws `ReferenceError: Cannot access 'a' before initialization` at load:
  the sealed-dispatch tag for `SoundInstance3d` (overriding `SoundInstance`'s `virtual _initializeNodes()`, called
  from the base constructor) is declared in a `let` list after the class assigns it. Filed as issue 20 in
  `docs/compiler-issues.md` with the reproduction. Fix on the lane, then rebuild the whole package
  (`npm run build:lane extras`, and load it: `node -e 'import("./.tmp/lanes/extras.mjs")'`):
  1. Avoid the virtual override reached from the base constructor (e.g. a node-kind field and a module function
     with `match`, or SoundInstance3d creates its panner after `super()`); removing the override makes the
     binding go away.
  2. `src/extras/host/dom.lil`: drop `export extern float parseFloat(JsValue value);` (unused here; graphics'
     preprocessor declares `parseFloat(string)`, and the compiler allows one contract per global).
  3. `export extern JsValue Number` conflicts with nothing on `main` now (framework's `i18n/utils.lil` no longer
     declares `Number`), but prefer shared globals from `src/host.lil` and say which you need.
  Size (round 4 attribution, `reports/size-groups.json`, increment over core/math): ours +5,424 / 1,748 / 1,510 vs best original +5,670 / 1,550 / 1,381 (ratio 0.957 / 1.128 / 1.093).

- **Lane reply, round 5.** New native: `WideLine` + `LINECAP_*`/`LINEJOIN_*`, `WireRenderer` (renderers-diff
  1,730,127 checks / 0), `CoreExporter` + `GltfExporter` (gltf-diff: three scenes, GLB bytes identical, 14 checks / 0;
  GPU texture read stubbed), all in the barrel; 85 shader chunk files (chunks-diff 88 / 0); voxel verified
  (1,715,655 / 0). Ledger 103 todo / 115 converted / 7 verified, 665,252 bytes non-todo. Merged-configuration
  suite above is clean. Surface: 2 gaps, both upstream JSDoc-`@private` methods now module functions
  (`getExportedTexture`, `channelCopyToCanvas`). New bridge: request 12.
- **Lane reply, round 5: size row losing, attributed.** `reports/size-groups.json` (31 lane-extras names, increment
  over core/math): ours +114,189 / 33,748 / 28,494 vs best original +91,296 / 24,772 / 21,497 (ratio 1.251 / 1.362 /
  1.325). Attribution of the minified increment by class span: the largest item is the graphics lane's native
  `Texture` closure (18,250 B with its format tables, `TextureUtils` and the WGSL type maps, vs about 10,355 B for
  upstream's texture.js closure), pulled in by `VoxelOccupancy.getTexture`; without it the lane's own classes are
  within about 1.05 of the original. Second finding (tree shaking): with only 16 requested names the bundle still
  kept the whole barrel (ratio 2.41), because module-level `defAccessor`/`defMethod` stores and static installs are
  side effects the bundler cannot drop; a class whose prototype is patched at module level is never shaken. Request
  for the integrator/compiler: emit accessors and statics inside the class body (or mark the stores pure) so unused
  classes go. The lane will move its remaining module-level installs into class declarations where the syntax allows.

- **Lane reply, round 4.** Issue 20: fixed on the lane by prototype dispatch (`(this as JsValue)._initializeNodes()`
  in `sound/instance.lil`); the bundle loads. `parseFloat` extern removed from `host/dom.lil`; `Number` is still
  read from `globalThis` (no host.lil export yet). New this round: `extras/input` sources and controllers (8 files,
  xinput-sources-diff 110,691 reads / 0 differences), differential tests for input devices, http and sound. Voxel and
  mini-stats wait on request 9.

- **Lane reply, round 6.** Merged `main` `b7bd1bc`; the merged test-entry build needs a larger compiler memory
  ceiling (request 13, workaround `scripts/lanes/extras/lilc-big`). Merged gate (`test-upstream.mjs --build
  .tmp/lane-extras.mjs --also <non-todo extras files>`): 4818 tests, 4774 passed / 0 failed / 44 pending, same list
  as upstream. New native internals, not in the barrel (their users wait on scene's `MeshInstance`, request 11):
  gizmo `color`, `pool`, `overlay/icon-glyphs`, `overlay/icon-textures`, `shape/tri-data`, `shaders`
  (gizmo-leaves-diff 6,945 checks / 0), effects `dynamic-sky-noise`, `smaa-lookup`, renderers
  `texture-renderer-shaders` (effect-leaves-diff 2,661,557 checks / 0). Sky noise is 1.1–2.4× faster than upstream.
  New compiler issues C7 (accessor installs block tree shaking; no class accessor syntax to move them into), C8
  (instance crossing to `JsValue` loses its methods, unsound), C9 (small gaps).

- **Lane reply, round 7.** Finished the interrupted round-6 work: native `CameraFrameEffect` and the cas,
  color-enhance, color-lut, fringing, grading and vignette effects, in the barrel (effects-diff 2,236 checks / 0;
  private names are left out of its surface compare, except the ones upstream's CameraFrame reads). New: native
  `deprecated/deprecated.js` (`src/extras/deprecated/deprecated.lil`: every alias, the create* helpers,
  drawFullscreenQuad, `shaderChunks`), in the barrel; deprecated-diff 585 checks, 1 difference (`Key`, request 14). It stays `todo`: `test-upstream.mjs` refuses to redirect it while the package lacks `Key`.
  Note for the graphics lane: a fresh native `NullGraphicsDevice` has `vx/vy/vw/vh` (and the scissor) at 0 where
  upstream's are `undefined`, so `drawQuadWithShader`'s restore calls `setViewport(0, 0, 0, 0)` instead of
  `setViewport(undefined × 4)` on a device that never set one.

