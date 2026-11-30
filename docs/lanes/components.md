# Lane `components`: framework/components in native LilScript

Scope: upstream `src/framework/components/**` except `gsplat/`. That is **70 files, 1,256,235 bytes** at
`playcanvas@2.24.2` (`node scripts/lanes/components/inventory.mjs`). LilScript dir: `src/components/`. Ledger:
`docs/lanes/components.status.json`, written by `inventory.mjs --write`, which keeps existing statuses.

Upstream tests that touch the lane: **31 files, 782 tests, all passing upstream**
(`test/framework/components/**` minus gsplat). Biggest: text-element 123, script 104, image-element 52, collision
46, layout-calculator 36.

## Status

Round 1 (2026-11-28) was design only. Round 2: `main` still has no lane scaffolding (`src/components/index.lil`,
status folding, shared constant enums), so the lane converts leaves that need no cross-lane internals and keeps
them out of the exports.

Round 3: `main` (`d82d8e6`) has the package entry and core/math but still no lane scaffolding, so the lane
converted the next leaf, `element/markup.js`.

Round 4: `main` unchanged (`d82d8e6`), still no lane scaffolding. The lane converted
`sprite/sprite-animation-clip.js` on top of main's native `EventHandler`.

Round 5 (29 Nov): merged `main` `0e1b649`. Slice A (round 4b, `198ce29`: component, system, registry, zone,
audio-listener, layout-child, trigger, the four rigid-body result classes) was already merged. This round landed
slice B, written in the interrupted round: `sound/slot`, `camera/post-effect-queue`, `anim/component-layer`,
`screen/component` + `system`, `layout-group/component` + `system`, `button/component` + `system` (9 files).
`anim/component-binder.lil` is written but stays `todo`: it is internal, so the package (public names only)
cannot carry it until `anim/component.js` is converted.

Round 6 (29 Nov): slice C, written in the interrupted round 5b and finished here: `anim/component` + `system`
(which makes `anim/component-binder` count: the native AnimComponent uses it), `camera/component` + `system`,
`sound/component` + `system`, `scroll-view/component` + `system`, `scrollbar/component` + `system` (11 files,
200 KB). Fixes on the way: the base `Component`'s dense-index field is now `_denseSlot` (it collided with
upstream's public `SoundComponent#slot(name)`); camera priority order is a stable insertion sort over the typed
list (L8); `endXr` reads `xr?.camera` once like upstream.

Round 6 evidence: `node scripts/test-upstream.mjs --lane components --build .lane-out/components.mjs`, 312 files,
4,818 tests, 4,774 passed, 44 pending, same list as upstream, 90 files redirected. No differentials for slice C
yet (next round). Native audit, lane (47 files, 8,142 lines): jsvalue 1,526, stringCmp 62, optionals 254. The
JsValue count grew with the four big components (public `slots`, `layers`, scroll-view entity options).

Round 8 (30 Nov): merged `main` `cac908b` (51 commits). Bridges that still loaded upstream copies of classes other
lanes have converted now return the native classes: StandardMaterial, Texture (element, sprite, camera),
GraphNode, MorphInstance, SkinInstanceCache, getDefaultMaterial (render/model), SoundInstance/SoundInstance3d,
Light, and the scrollbar/scroll-view GraphNode and ElementDragHelper (now the lane's native one). `upstreamDebug()`
is gone: script/model/render call `core/debug.lil` functions, and the render clip-plane assert goes through the
public `Debug.assert` because tests stub it. With that the four scroll files pass redirected, so the hold entries
can go (request 8). Test command is now `node scripts/lanes/components/test.mjs [filters] [--no-hold]`
(request 9): 312 files, 4,774/4,818 passed, 44 pending, same list as upstream, 314 files redirected, `--no-hold`.

Round 7 (30 Nov): merged `main` `9bfdb31` (upstream pin v2.24.3; no v2.24.2→v2.24.3 change touches this lane).
The 8 `components/*/constants.js` files are the integrator's (`src/constants/components/*.lil`, converted on
`main`), so they left this lane's status file: the lane owns 62 files. Slice D landed, 13 files, 370 KB upstream:
- `element/component` + `system` + `element-drag-helper`. The element core is `element/element-base.lil`
  (`ElementComponentBase`, `ElementSystemBase`), which `ElementComponent` extends, so a native ImageElement/TextElement
  can import the base without an import cycle (the contract is the comment at the top of that file). Image and text
  are still upstream classes built through `element/upstream-element.lil`; every `_field`/method they read keeps its
  upstream name. The anchor/pivot/margin and screen-corner sync replaces the entity's `_sync` and allocates nothing.
- `light/component` + `system` (int light type with an `Unknown` arm, accessors forwarding to the upstream scene
  `Light` through a typed view), `render/component` + `system` and `model/component` + `system` (int `RenderType`/
  `ModelType`; one shared listener per mapped-material event with a `MaterialBinding` scope instead of a closure per
  mesh instance), `sprite/component` + `system` (int sprite type, 9-slice uniforms in preallocated Float32Arrays),
  `script/component` + `system` (typed `ScriptEntry` bookkeeping, `enum ScriptMethod`/`Phase`, script instances stay
  the JS edge).
- Evidence: `node scripts/test-upstream.mjs --lane components --build .lane-out/components.mjs --also <13 files>`,
  312 files, 4,774/4,818 passed, 44 pending, same list as upstream, 103 redirected. Differentials: element 400
  cases / 101,897 log entries (layout setters, reparenting, screens, masks, drags), light 400 / 9,833, sprite clip
  2,000 / 69,518 ops, all identical.
- Known deviations (to fix): an unknown element `type`/`fitMode` string becomes group/stretch (upstream keeps the
  raw string); a mask entity without an image gives stencil ref 0 instead of throwing; element layout setters move
  the entity directly, not through a user-replaced `entity.setLocalPosition`; light setters compare loosely (setting
  `affectDynamic = 1` when it is `true` returns early); a light `cookieScale` of `undefined` is treated as `null`;
  script `_scriptsIndex` is a null-prototype record; an unknown `_scriptMethod` name does nothing; the script
  execution-order counter renumbers at 2^31; sprite `_node` is not nulled on remove.
- Native audit, lane (64 files, 14,280 lines): jsvalue 2,319, stringCmp 92, optionals 592. Up with the five big
  components (extern views of upstream scene/framework objects, user option bags); this has to come down as the
  scene/framework lanes land native classes.

Round 8b (30 Nov): every file in the lane is `converted`, 62 / 62 (1,250,286 B). Native ImageElement and
TextElement landed first (`cw/image`, `cw/text`). After them came the last ten files, drafted in side worktrees
`../.cw/{physics,jointanim,particle}` and finished here: `animation`, `collision`, `rigid-body`, `joint` and
`particle-system` (component + system each). Fixes on the way:
- rigid-body `teleport`/`apply*` omitted numeric arguments default to NaN. Upstream passes `undefined` through, so
  `teleport(p, n, n, 0)` gives a NaN rotation.
- animation `updateSkeleton` reads `duration` before `loop`, as upstream does, and uses the native Asset and
  AssetRegistry.
- the animation and particle differentials log throws as behaviour.

Evidence:
- upstream suite, 312 files: 4,774 / 4,818 passed, 44 pending, same list as upstream, 402 redirected;
- physics differential: 300 cases / 37,801 entries identical;
- joint differential: 300 cases / 4,523 entries identical;
- particle-system differential: 1,000 cases / 56,039 entries identical;
- animation differential: 996 / 1,000 identical. The 4 that differ (cases 247, 326, 829, 921) come from the scene
  lane's native `Skeleton.addTime`: it tests `anim != null`, where upstream tests `!== null`. After a blended
  `play()` whose previous animation was deleted, `fromSkel.animation = undefined`; upstream throws a TypeError
  there and the native Skeleton returns. That belongs to the scene lane (integrator note below).

Native audit, lane (76 files, 22,625 lines): jsvalue 3,175, stringCmp 109, optionals 1,165. The next rounds cut
these, starting with the biggest files. The particle system still bridges the upstream `ParticleEmitter` (scene
lane, todo).

Round 5 evidence (lane build `node scripts/build.mjs --lane components --out .lane-out/components.mjs`, see
request 6 for why the out path is one level deep):
- `node scripts/test-upstream.mjs --lane components --build .lane-out/components.mjs`: 312 files, 4,818 tests,
  4,774 passed, 44 pending, same pass/fail list as upstream.
- Differentials (all identical): `button` 2,000 cases / 79,328 ops / 29,511 trace entries; `sound-slot` 2,000
  cases / 67,962 ops; `layout-group` 500 cases / 26,421 log entries; `screen` 500 cases / 29,553 log entries.
- Native audit (lane, 36 files): jsvalue 914, stringCmp 51, stringMatch 0, optionals 107.

`sprite/sprite-animation-clip.js` (15.6 KB) became `src/components/sprite/sprite-animation-clip.lil`:
- clip state is scalar (`float` time/frame/fps, `bool` flags); the class extends `src/core/event-handler.lil`;
- the sprite, atlas, mesh instance, SpriteComponent and asset registry (other lanes, still upstream) are typed
  `extern class` views, not `JsValue`; only `spriteAsset` (an id or an `Asset`, public) and `name` stay `JsValue`;
- listeners are module-level functions with the clip as receiver, so `off(name, fn, clip)` matches `on`, as with
  upstream's prototype methods; the non-upstream helpers (`clipDuration`, `setFrameAndTime`, `setTimeAndFrame`,
  `setSprite`, `setSpriteAsset`) are module functions, so the prototype carries only upstream's names;
- kept quirks: `_onTextureAtlasLoad` after the sprite asset was cleared dereferences the missing asset and throws
  upstream's TypeError; `fps || Number.MIN_VALUE` (0, -0 and NaN); math.clamp's comparison order (NaN frames).
- one deviation: `clip.loop` reads back `true`/`false`; upstream stores `data.loop || false` verbatim (a
  truthy non-boolean comes back as itself).

Lane test build (`test/lanes/components/entries/sprite-clip.lil` exports `EventHandle`, `EventHandler` and the
clip, so the redirected run keeps one EventHandler class):

    ~/eddocu-work/playcanvaslil/lilc test/lanes/components/entries/sprite-clip.lil \
      --config scripts/lanes/components/split.toml --target js-module --out-dir .tmp/lane-components/r4/z

`split.toml` = `kernel.toml` + `[delivery] mode = "split"`: the clip imports upstream `asset.js`, which extends
the redirected `EventHandler`; a single file hoists that import above the EventHandler initializers (the compiler
refuses it), split delivery evaluates the EventHandler chunk first. The out dir sits four levels deep (externals
are spelled from the entry's directory).

- Upstream: full suite with `core/event-handler.js`, `core/event-handle.js` and `sprite-animation-clip.js`
  redirected: 311 files, 4,815 tests (4,771 passed, 44 pending), 0 differences from baseline.
- Differential (`test/lanes/components/sprite-animation-clip.differential.mjs`): 30,000 seeded cases, 1,034,831
  operations (fps/loop/speed incl. 0, -0, NaN; frame/time writes; `_update`; play/pause/resume/stop; sprite and
  spriteAsset swaps by id, Asset and unknown id; registry add, asset load/remove, atlas load, sprite and atlas
  change events; current-clip switches; `_destroy`), identical state (Object.is) and call/event traces after
  every operation.

| Sprite clips | Upstream ns/op | LilScript ns/op | Ratio |
| --- | ---: | ---: | ---: |
| `_update`, 100 clips | 35.7 | 29.1 | 0.81 |
| `_update`, 10k clips | 142.5 | 110.4 | 0.77 |
| frame + time writes, 1k clips | 205.2 | 160.3 | 0.78 |

(`benchmarks/lanes/components/sprite-animation-clip.bench.mjs`: each side in its own process, 7 alternating
runs; in one process the side allocated second lost up to 2x at 10k clips to memory placement, whichever it was.)

Size, a loss: the clip chunk is 5,865 / 1,813 / 1,656 B raw / gzip / brotli (effort 4) vs upstream minified by
esbuild 5,574 / 1,569 / 1,424 B. Of the brotli bytes, 114 are `publishNames` (host.lil, inlined here; one shared
copy in the package) and ~110 the seven `Object.defineProperty` accessors (issue L3); the rest is 1,432 B vs
upstream's whole 1,424 B. A local `accessor()` helper saved 196 B raw but cost 10 B brotli, so it was dropped.

`element/markup.js` (15.0 KB) became `src/components/element/markup.lil`:
- one reader scans the symbols once, int `Token` and `Problem` enums, no per-token arrays;
- tags are struct-of-arrays by tag id, edges are visited in position order over a `Uint8Array` and an `Int32Array`
  stack;
- only the per-symbol style objects are host objects (the text element and user code read them).

Upstream quirks it keeps: a zero-length tag stays on the stack to the end; `__proto__` names add no key;
substring whitespace tests on multi-character symbols; the warning text. On a markup error the input array
itself is returned.

| Markup.evaluate | Symbols | Upstream µs | LilScript µs | Ratio |
| --- | ---: | ---: | ---: | ---: |
| plain text, 100 words | 682 | 8.24 | 3.17 | 0.384 |
| styled, 20 words | 501 | 91.26 | 11.39 | 0.125 |
| styled, 200 words | 4990 | 438.95 | 115.94 | 0.264 |
| styled, 2000 words | 48952 | 4999.49 | 1089.29 | 0.218 |

(`benchmarks/lanes/components/markup.bench.mjs`, Node 26, median of 15 alternating runs.) Standalone module size:
3,195 / 1,456 / 1,321 B raw / gzip / brotli (effort 4), vs upstream `markup.js` minified by esbuild at
4,839 / 1,801 / 1,638 B. Differential: `test/lanes/components/markup.differential.mjs`, 200,000 seeded cases
(well-formed, overlapping, edited, tag soup, multi-character symbols) identical in symbols, style JSON with key
order, style-object sharing, input identity and warnings.

Build: `~/eddocu-work/playcanvaslil/lilc src/components/element/markup.lil --config
scripts/lanes/components/kernel.toml --target js-module --out-dir .tmp/lane-components/r3`, then copy
`markup.js` to `markup.mjs`.

Round 2 converted `layout-group/layout-calculator.js` (11.8 KB upstream), as
`src/components/layout-group/layout-solver.lil` (native, flat typed storage, int axes) plus
`layout-calculator.lil` (the public `calculateLayout` JsValue edge). Lane-local constant enums live in
`src/components/enums.lil` until the shared modules land; built with `scripts/lanes/components/kernel.toml`:

    ~/eddocu-work/playcanvaslil/lilc src/components/layout-group/layout-calculator.lil \
      --config scripts/lanes/components/kernel.toml --target js-module --out-dir .tmp/lane-components/r2

(the out dir must sit three levels deep: externals are emitted with source-relative paths).

| Layout (calculateLayout via the public API) | Children | Upstream µs | LilScript µs | Ratio |
| --- | ---: | ---: | ---: | ---: |
| row, stretch both, wrap | 10 | 9.95 | 0.89 | 0.090 |
| row, stretch both, wrap | 100 | 85.51 | 6.41 | 0.075 |
| row, stretch both, wrap | 1000 | 560.86 | 75.35 | 0.134 |
| column, shrink, no wrap | 10 | 7.62 | 0.60 | 0.078 |
| column, shrink, no wrap | 100 | 72.25 | 14.54 | 0.201 |
| column, shrink, no wrap | 1000 | 939.19 | 75.93 | 0.081 |

(`benchmarks/lanes/components/layout-calculator.bench.mjs`, Node 26, median of alternating runs; bundle
8,041 B raw at effort 4, LilScript `2a3ed25d`.)

## What upstream looks like (v2.24.2 facts the design rests on)

- **Base classes are already thin.**
  - `Component` (6.9 KB) extends `EventHandler`. It relays `set(name, old, new)` → `set_<name>`, routes
    `set_enabled` to `onEnable`/`onDisable`, and has `get data` → `system.store[guid].data`. The schema accessor
    path (`Component._buildAccessors`, `system.schema`, `DataType`) is legacy-only; it exists for external add-ons
    (playcanvas-spine) and is tested by `legacy-component.test.mjs`. Engine components keep private fields
    behind setters.
  - `ComponentSystem.addComponent`:
    1. creates the component and its data;
    2. writes `store[guid] = {entity, data}`, `entity[id]` and `entity.c[id]`;
    3. runs `initializeComponentData`;
    4. fires `add(entity, component)`.
  - `removeComponent` fires `component beforeremove`, then `system beforeremove`, deletes the store entry, then
    fires `system remove(entity, data)`.
  - `ComponentSystemRegistry` is an event bus with typed id fields. Upstream's own frame order lives in
    `app-base.js` (framework lane), not here: `update` → `animationUpdate` → `postUpdate`, with physics inside
    the backend's `world.step`.
- **Physics goes through a backend interface** (`framework/physics/physics-world.js`, ammo and null worlds;
  framework lane). Components never touch `Ammo`, except the `typeof Ammo` probe in
  `RigidBodyComponentSystem.onLibraryLoaded`. Body, shape and joint descriptors in that interface are
  **string-typed** (`type: 'box'`, `'dynamic'`, motion `'free'`). The joint component passes *itself* as the
  `settings` bag, so the backend reads its getters.
- **The only outside runtime dependencies on lane files:**
  - `framework/entity.js` imports every component class.
  - `framework/application.js` imports every system.
  - `framework/app-base.js` imports the registry.
  - `deprecated.js` and `framework/physics/ammo/*` import the rigid-body/joint constants.
  - `scene/batching/batch-manager.js` duck-reads private fields (see Internal API).
  - Everything else (extras, element-input, pickers, anim-target-value) is a JSDoc `@import` only.
- **System update loops** iterate `this.store` with `for…in`. Store keys are guids
  (`xxxxxxxx-xxxx-4xxx-…`, never array-index-like), so the loop order is component insertion order.

## Design

### Rules applied lane-wide

1. **Public strings become int enums at the setter.**
   - The public setter takes the upstream string, maps it once with a `match` in one parse function per family,
     and stores an `enum X: int`. The getter returns the upstream string from a `const string[]` indexed by
     `ordinal`. Nothing inside dispatches on the string again.
   - Unknown strings keep upstream behaviour per property. For example, `render.type` accepts any primitive
     name: an unknown value maps to `RenderType.Unknown`, and the raw string is kept for the getter only.

   | Family | Values (ABI string → enum) | Where |
   | --- | --- | --- |
   | `RenderType` / `ModelType` | asset, box, capsule, cone, cylinder, plane, sphere, torus | render, model |
   | `CollisionType` | box, sphere, capsule, cylinder, cone, mesh, compound | collision (indexes the impl table) |
   | `BodyType` | static, dynamic, kinematic | rigid-body |
   | `JointType`, `JointMotion` | fixed/ball/hinge/slider/6dof; free/limited/locked | joint |
   | `LightType` | directional, omni (+ alias `point`), spot | light |
   | `CookieChannel` | r, g, b, a, rgb | light |
   | `ElementType`, `FitMode` | group/image/text; stretch/contain/cover | element |
   | `ScaleMode` | none, blend | screen |
   | `SpriteType` | simple, animated | sprite |
   | `DistanceModel` | linear, inverse, exponential | sound |
   | `ButtonVisualState` | (internal only) default, hover, pressed, inactive | button |
   | `DragAxis`, `Axis` | (internal only) none/x/y | drag helper, scroll view, scrollbar, layout |
   | `ScriptMethod` | (internal only) initialize, postInitialize, update, postUpdate, swap | script |

   Int families (`ORIENTATION_*`, `FITTING_*`, `BUTTON_TRANSITION_MODE_*`, `SCROLL_MODE_*`,
   `SCROLLBAR_VISIBILITY_*`, `BODYGROUP_*`/`BODYMASK_*` as a `flags enum`, `PROJECTION_*`, `SHADOW_*`, …) come
   from the integrator's shared constant modules. Upstream numeric values are kept as ABI.

   **Crossing the physics interface.** Until the framework lane gives `PhysicsWorld` int descriptors, the
   collision, rigid-body and joint code passes the ABI string (`enum.abi` / table lookup) to
   `createShape`, `createBody` and `createJoint` at that single call. See the requests below.

2. **Dense per-system lists instead of `for…in store`.**
   - Each engine system keeps `components: XComponent[]` plus `int count`, and each component its `int slot`.
   - Removal must preserve insertion order, because upstream's `for…in` order is observable through the order of
     update side effects and events (sprite `end`/`loop`, sound, anim). So a removal outside a loop shifts the
     tail down, and a removal during a loop tombstones the slot (`null`) and compacts after the loop, as
     `SortedLoopArray` does.
   - `system.store` stays populated for the public/legacy surface: user code reads `system.store[guid].data`, and
     `Component.data` reads it.
   - Benchmarked against `for…in` at 1k/10k components (see the plan below).

3. **Event names are const strings.** `set_<name>` is built per set upstream. Each property gets a precomputed
   `const string` (`"set_enabled"`), and the relay fires it only when `hasEvent` says someone listens.
   `fire('set', …)` always happens: it is public. The same goes for `add:${id}` asset-registry names: they are
   built once per bind, never per frame.
4. **Small value state is scalar fields.** Tint tweens, scroll velocity, drag start points, anchor and margin
   caches, and layout spacing are `float` fields, or `struct`s such as `struct Rect { float x, y, z, w; }`.
   Public `Vec2`/`Vec3`/`Vec4`/`Color` objects returned by getters stay real objects (users mutate them, and
   element-input mutates `screenCorners`/`worldCorners` in place), allocated once per component as upstream does.
5. **Closures and string-keyed property access go away.** The things to remove:
   - `this[name]` dispatch in button (`_setTint`, visual state → field name);
   - axis/dimension name strings in scroll-view, scrollbar and the layout calculator;
   - `'_' + name` writes in particle-system setters;
   - `script[method](dt)` with a string method.

   They become `match` on an int, or direct field access. The override points that stay dynamic are only the
   ones users can override: `Script` methods (`initialize`, `postInitialize`, `update`, `postUpdate`, `swap`,
   attribute events) and user `ComponentSystem` subclasses.

### Per component

- **element** (element, image-element, text-element, markup, drag helper, system: ~283 KB, the biggest and most
  user-visible part).
  - **Transform chain.** The `_sync` override that `ElementComponent` installs on its entity (`_sync`,
    `setPosition`, `setLocalPosition`) stays an override: it is upstream's mechanism, and the scene lane's
    GraphNode sync calls it. Inside, the chain anchor → size → local TRS → margin → screenToWorld → model → world
    → pivot works on `Mat4` fields with scalar math, and has dirty flags as bools on the component.
  - **Allocations.** `_parseUpToScreen` returns a struct, not an object literal. `getOffsetPosition` writes into
    a scratch vector. The mask `StencilParameters` objects are created once per mask element and reused.
  - **text-element.** Glyphs are `Int32Array` code points (surrogate pairs resolved once), not `string[]`
    symbols. Per-glyph colour, outline and shadow indices are `Uint16Array`; palettes are `Float32Array` with
    strides 4/5/6 (colour+alpha, outline, shadow). Per-page vertex data is written straight into reused
    `Float32Array`s that grow by doubling. Line data (widths, gaps, starts) is `Float32Array`/`Int32Array`.
    Font chars are resolved once per code point into an int-keyed cache, so there are no per-character regex
    tests on the hot loop. The word-break and CJK classification tables become `const` code-point ranges.
  - **markup.** Parses into flat tag arrays (tag kind enum, value index), and the resolved per-symbol styles
    become int palette indices. Public `markup` results never leave the component.
  - **Vertex output.** Vertex buffers, UVs and index order stay byte-identical to upstream. The differential
    test compares the locked VB/IB bytes.
- **screen.**
  - Bound elements: `_elements` is an array and index, not a `Set` plus `forEach` closures.
  - Draw-order sync stays queued per `prerender`. It walks children depth-first exactly as upstream, so the
    numbering stays identical.
- **button.**
  - `ButtonVisualState` is an int enum. Tints are `float` fields, and the tween lerps them into one scratch
    `Color`: no `new Color` per frame.
  - Event order is kept: `hoverend`/`pressedend` before `hoverstart`/`pressedstart`, then the re-fired input
    events.
- **scroll-view, scrollbar.**
  - Axis is int 0/1, and dimension reads go through a `match` (calculatedWidth/Height).
  - `_syncScrollbarEnabledState` still writes `entity.enabled` every frame (observable: it fires state events
    only on change upstream too).
  - The mouse-wheel `Vec2` and the recursive input-disable closure are removed.
- **layout-group / layout-calculator.**
  - The calculator is rewritten on struct-of-arrays scratch buffers: `Float32Array` per field (min, max,
    calculated, fit proportions, positions), sized once per group and regrown on demand.
  - Lines are `Int32Array` start/end, and axis access is `[axis]` indexing on scalar pairs.
  - The `reflow` event payload (`{bounds: Vec4}`) and the `element.calculatedWidth`/`calculatedHeight` writes and
    `setLocalPosition` calls happen in the same order as upstream. Float operations keep upstream's order (the
    differential test checks it bit-exactly).
  - The reflow queue sorts by `graphDepth` with the same stable comparator.
- **layout-child.** Seven scalar fields. `maxWidth`/`maxHeight` are `float?` (upstream allows null).
- **render, model.**
  - Type enum plus primitive cache lookup by enum.
  - The `_properties` order, which matters upstream, becomes an explicit ordered list of setter calls in
    `cloneComponent`/`initializeComponentData`, not a string loop.
  - The layer-listener block shared by render, model, camera, light, sprite and particle is one module-level
    helper struct (`LayerHooks`), not six copies.
- **camera.** `system.cameras` is kept sorted by priority with the same stable sort. `PostEffectQueue` keeps its
  render targets in arrays. The `onPostprocessing` closure is created once, as upstream.
- **light.**
  - Setters write straight through to the scene lane's `Light` with the same clamps.
  - `refreshProperties` becomes an explicit ordered sequence of assignments in upstream's `_properties` order,
    not `this[name] = this[name]`.
  - `_properties` stays exported, as the upstream string list (it is public).
- **sprite.** `SpriteAnimationClip` keeps time, fps and frame as floats/ints, and frames are resolved to int
  indices once per sprite change. The order clip event → component event is kept.
- **particle-system.**
  - Properties carry a `flags enum ParticleSetterKind { ResetMaterial, Rebuild, Graph }` table indexed by
    property id.
  - Setters are generated as one small method each (no `'_' + name`).
  - The system update is a dense loop with upstream's fixed-step substepping.
- **script.** The hot loop calls `script.update(dt)` through a direct member call per `ScriptMethod` (`match`),
  not `script[method]`. It keeps:
  - the `SortedLoopArray` semantics (safe mutation while iterating) and `_executionOrder` sorting;
  - the destroy deferral during loops;
  - the exact event sequence (`create`, `create:name`, `enable`/`disable`, `state`, `destroy`, `destroy:name`,
    `swap`, `move`);
  - the debug-only try/catch → `error` event.

  The `once('preInitialize')` closure is replaced by a per-component pending flag.
- **anim, animation.**
  - Component-side parameters are a dense array of `{type: AnimParamType(int), float/int/bool value}` structs,
    plus a name → index map built at state-graph load. The public `getFloat(name)` etc. look up the index once.
  - `_consumedTriggers` becomes an `Int32Array` list cleared each frame, with no `forEach` closure.
  - The binder resolves property paths once at bind time into typed setters. The framework lane owns the
    evaluator, controller and their string constants: the components lane consumes them.
- **sound.** Slots are a dense array plus a name → index map. The public `slots` object stays a dict view. The
  per-frame position update walks the dense list. The order slot event → component event is kept.
- **collision, rigid-body, joint.**
  - Contact processing keeps upstream's event order exactly (see the survey in round 1).
  - `frameCollisions`/`collisions` become per-body int-id arrays with a generation counter, not a fresh `{}`
    every step.
  - `forwardContacts`/`reverseContacts` are reused scratch arrays.
  - The pools stay `ObjectPool`-like, but typed.
- **zone, audio-listener.** Trivial. Upstream's zone `_checkState` fires `enable` on both branches, and that is
  public behaviour, so it is kept.

### Conversion order (leaves first, import-closed slices)

The import depth inside the lane comes from `inventory.mjs`:

| Depth | Files | Bytes |
| --- | ---: | ---: |
| 0 | 21 | 139,041 |
| 1 | 22 | 737,867 |
| 2 | 20 | 273,596 |
| 3 | 3 | 45,302 |
| 4 | 2 | 54,737 |
| 5 | 2 | 5,692 |

Each slice is import-closed inside the lane. Files outside the lane are external imports of the upstream module.
`framework/entity.js` ↔ components is an ESM cycle upstream too: our bundle imports upstream `entity.js`
externally, and entity's imports of component paths are redirected back to our bundle.

| Slice | Files | ~Bytes | Contents |
| --- | ---: | ---: | --- |
| A | 25 | ~110 KB | `component.js`, `system.js`, `registry.js`, the 9 `constants.js` (as imports of the shared enums), rigid-body contact/raycast results, zone, audio-listener, layout-child, `layout-calculator`, `markup`, `collision/trigger` |
| B | 11 | ~405 KB | UI: element (component, image, text, drag helper, system), screen, button, scroll-view, scrollbar, layout-group (+ systems) |
| C | 15 | ~350 KB | render, model, camera (+ post-effect-queue), light, sprite (+ clip), particle-system |
| D | 19 | ~390 KB | script, anim (component, binder, layer, system), animation, sound (+ slot), collision, rigid-body, joint |

UI comes first after the base because it is the most user-visible part, and it has the most tests (element
family: 240 tests).

## Internal API (what other lanes may call natively)

Stable once slice A lands. Everything here is also reachable as upstream's JS surface.

- `Component`, `ComponentSystem`, `ComponentSystemRegistry`: public classes with upstream's members.
  Natively:
  - `ComponentSystem.componentCount(): int` and `componentAt(int): Component`, the dense list for iteration
    without `for…in`;
  - `Component.slot: int`.
- **For the framework lane** (entity, application, element-input):
  - every component class and system class, under upstream names;
  - `ElementComponent` natively exposes `screenCorners`/`worldCorners` (`Vec3[]`, mutable in place),
    `maskedBy`, `drawOrder: int`, `layers: int[]`, `screen`, `useInput: bool`, plus
    `isScreenSpace(): bool` and `screenScale(): float` (the values element-input reads through
    `element.screen.screen.screenSpace` and `.scale`);
  - `ButtonComponent.hitPadding: Vec4`.
- **For the scene lane** (batch manager): `ElementComponent.textModel(): Model?`,
  `imageMeshInstance(): MeshInstance?`, `imageUnmaskMeshInstance(): MeshInstance?`, and
  `SpriteComponent.meshInstance(): MeshInstance?`. The upstream private names (`_text._model`,
  `_image._renderable.meshInstance`, `sprite._meshInstance`) keep working too: the batch manager reads them
  duck-typed until it switches to the native calls.
- **For extras / framework graphics**: `CameraComponent.camera` (scene `Camera`), `LightComponent.light`
  (scene `Light`), with upstream's public getters.
- **Enums owned here**, exported from `src/components/index.lil`: `CollisionType`, `BodyType`, `JointType`,
  `JointMotion`, `ElementType`, `FitMode`, `ScaleMode`, `SpriteType`, `RenderType`, `LightType`,
  `CookieChannel`, each with `parseX(string): X` and `xName(X): string`. The physics backend (framework lane)
  should switch its descriptors to `CollisionType`/`BodyType`/`JointType`/`JointMotion`.

## Test, differential and benchmark plan

- **Upstream tests.** `npm run test:upstream -- --lane components` (requested option) redirects the lane's
  `converted` files. A file is `converted` when all 782 lane tests, plus every other upstream test, still match
  the baseline.
- **Differential tests** (`test/lanes/components/*.differential.mjs`; each runs upstream and ours on seeded
  random input and compares bit-exactly):
  - `layout-calculator`: random element sets, orientations, fittings, wrap and reverse. Compares calculated
    sizes, local positions and the bounds Vec4.
  - `text-element`: random strings (ASCII, CJK, emoji/surrogates, RTL markers, markup tags), fonts (msdf and
    bitmap fixtures from upstream tests), widths, autoFit, wrapLines, maxLines and alignment. Compares
    `textWidth`/`textHeight`, `lines`, and the VB/IB bytes per mesh.
  - `markup`: random tag soups, comparing tag output and symbol styles.
  - `element`: random anchor/pivot/margin/size trees under screen-space and world screens. Compares
    `worldTransform`, `screenCorners`, `worldCorners`, `canvasCorners` and the `aabb` floats.
  - `sprite-animation-clip`: random fps/loop/speed/dt sequences, comparing frame, time and the event trace.
  - `button`: scripted hover/press sequences, comparing tint per frame (floats) and the event trace.
  - `scroll-view`: scripted drags and wheel input, comparing the scroll Vec2 and velocity per frame.
  - **Event traces**: a recorder wraps `EventHandler.fire` on every component and system and compares full
    sequences (name + args identity) for add/remove/enable/disable/clone/destroy of every component type, and
    rigid-body contact sequences through the null physics world plus scripted contact pairs.
- **Rendering/UX** (headless Chrome, upstream vs ours, zero differing pixels + identical event traces after
  scripted mouse/touch input). Examples: `user-interface/button-basic`, `button-sprite`, `scroll-view`,
  `layout-group`, `text`, `text-auto-font-size`, `text-emojis`, `text-localization`, `text-typewriter`,
  `world-ui`, `world-to-screen`, `particle-system`, `custom-shaders`. The upstream-vs-ours harness is the
  integrator's; the lane adds scripted input sequences under `test/lanes/components/ux/`.
- **Benchmarks** (`benchmarks/lanes/components/`, Node + jsdom, median of 15 runs, both warmed):
  - system iteration (dense vs `for…in`) at 1k/10k components;
  - element `_sync` on 10k screen-space elements;
  - text layout of 10k chars (msdf, wrap);
  - layout-group reflow of 1k children;
  - script `update` dispatch for 10k script instances;
  - button tween over 1k buttons;
  - sprite clip update for 10k clips;
  - component add/remove/clone churn (1k entities × 8 components);
  - `set` event fire with and without listeners.

## Requests to the integrator

1. **Status file format.** This lane writes `docs/lanes/components.status.json` as
   `{lane, upstream, files: {"src/framework/components/…js": {status, evidence[], bytes, depth}}}`. Tell me if
   `npm run status` wants another shape.
2. **Shared enums.** The 9 `framework/components/*/constants.js` files: brief job 1 says the integrator converts
   every `constants.js`. Please keep the string-valued ones (`BODYTYPE_*`, `ELEMENTTYPE_*`, `FITMODE_*`,
   `SCALEMODE_*`, `SPRITETYPE_*`, joint `MOTION_*`) exported as their public `const string`s, and add
   `enum X: int` twins (ordinal order as in the table above) that the lane imports. If you prefer the lane to own
   those enums, say so and I'll put them in `src/components/enums.lil`.
3. **`--lane components`** in `scripts/test-upstream.mjs`, and a `config/lanes/components.toml` lane build.
4. **Shared test lock.** Upstream's `test/fixtures.mjs` listens on the fixed port 3210, so concurrent lane test
   runs collide (`EADDRINUSE`). `scripts/lanes/components/test-lane.mjs` waits and retries meanwhile; a lock
   (like `with-lock`) around `test-upstream` runs would remove the race for everyone.
5. **Framework lane:** int-typed `PhysicsWorld` descriptors (shape, body type, joint type, motion). Until then
   this lane passes ABI strings at that one call.

6. **Lane build output depth** (new, r5). `build.mjs --lane` writes `.tmp/lanes/<lane>.mjs` (two levels deep),
   but externals are spelled for a depth-1 output (`../upstream/engine/...`), so they resolve to
   `.tmp/upstream/...` and fail to load; with a symlink there, the redirect loader's external-closure check
   compares symlink URLs against realpaths and the shaderlib externals cycle back into the half-evaluated build
   (`Cannot access 'SEMANTIC_POSITION' before initialization`). Workaround: `--out .lane-out/<lane>.mjs` plus
   `--build .lane-out/<lane>.mjs`. Please emit lane builds at depth 1 (or rewrite externals to the out dir).
7. **Internal names in the package** (new, r5). `AnimComponentBinder`, `Markup`, `Trigger` are not upstream public
   names, so the entry drops them and their redirects silently stay upstream. A lane-internal-names list the test
   build keeps (not the published one) would let internal files count as converted.

8. **Drop the scroll holds** (new, r8). The four `scrollbar`/`scroll-view` entries in `test/redirect-hold.json`
   pass now (their bridges loaded upstream `GraphNode`, so `instanceof` failed on native entities). Please remove
   them.
9. **Lane test mode redirects too little** (new, r8). `test-upstream.mjs --lane components` redirects only the
   integrator's converted files plus the lane's. Lane code imports other lanes' native classes (GraphNode,
   getDefaultMaterial, Light...) while upstream tests then load upstream copies of the same files, so `instanceof`
   and device caches split (23 false failures after merging main). `scripts/lanes/components/test.mjs` runs the
   merged-package shape instead (every converted row of `PORT_STATUS.md` plus the lane status file via
   `--also`). Consider making that the `--lane` default.

10. **`.tmp/` must exist** (new, r8b). `scripts/build.mjs` writes `.tmp/entry-<pid>.toml` without creating
    `.tmp/`; a checkout whose `.tmp/` was cleaned fails with ENOENT. Please `mkdirSync('.tmp', {recursive: true})`.
11. **Scene lane:** `src/scene/animation/skeleton.lil` `addTime` should keep upstream's `this._animation !== null`
    (undefined passes the test and then throws). Repro: `node test/lanes/components/animation.differential.mjs 300
    .lane-out/components.mjs` stops at case 247.

## Compiler issues

- **L1. No conditional expression.** `return a ? b : c;` is a parse error (`expected ';'`). Workaround: `if`
  statements or a tiny helper (`textOr`). Cost: none in output; the compiler emits `?:` itself.
- **L2. `for (;;)` without a `break` does not count as non-terminating.** `Token f() { for (;;) { if (x) return
  A; } }` is refused with "must return a value". Workaround: `while (cond) {...} return ...;`. Cost: none.

- **L3. No accessor members on published classes.** Upstream's `get duration() {…}` / `set frame(v) {…}` can
  only be published as `Object.defineProperty(Ctor.prototype, "frame", {get, set, configurable: true})` plus
  `publishNames` for the `get frame` function names. Cost on SpriteAnimationClip: ~110 B brotli for the
  descriptors and 114 B for the inlined `publishNames` loop (5,865/1,656 B raw/br vs 5,574/1,424 B upstream). Ask:
  `get`/`set` members on classes, emitted as class-body accessors.
- **L4. A function value cannot be `const` module data.** `const JsValue onLoad = (this Clip self) => {…};` is
  refused ("const data cannot contain a callable identity"); a plain module binding works. Cost: none.
- **L5. Single-file delivery refuses an `import extern` of a module that must run after source initializers**
  (here upstream `asset.js`, which extends the redirected EventHandler). Workaround: `[delivery] mode = "split"`
  for lane test builds. Cost: one extra request in lane builds only.
- **L6. No narrowing after an early exit.** `T? x = f(); if (x == null) continue; x.field` is refused
  ("`T?` has no member"); `if (x == null) return; ...` likewise. Workaround: `if (x != null) { ... }` or a helper
  taking `T`. Cost: none.
- **L7. `NaN` and `Number` are unknown identifiers** in lane sources (the catalog lists them as globals).
  Workaround: `0.0 / 0.0`. Cost: none (folded).
- **L8. Typed arrays `T[]` have no `sort`** ("array has no member `sort`"); `sort` exists only on `JsValue`
  arrays. Workaround: a stable insertion sort (camera priorities; same order as `Array#sort` for a consistent
  comparator). Cost: a few bytes; faster for upstream's insert-one-then-sort use.
- **L9. `x as T` on a `T?` is refused** ("view it as JsValue first"); there is no checked unwrap for an optional
  that upstream dereferences unconditionally (e.g. `app.xr.start(...)` throwing when `xr` is null). Workaround:
  `x as JsValue as T`, which adds a JsValue hop to the audit count.
- **L10. `match` arms cannot be block bodies.** `match (t) { A => { f(); g(); } ... }` fails with "expected `:` after
  record key" (the `{` parses as a record literal). Workaround: an if-chain, or one helper function per arm.
  Cost: none. (Hit in sound, sprite, script.)
- **L11. A module-level function binding must be declared above the class that uses it.**
  `class C { void m() { this.on("x", onX, this); } } JsValue onX = (this C self) => {...};` is refused with
  "cannot read before its declaration" although `m` runs later. Workaround: declare listeners first. Cost: none.
- **L12. No `delete` on `Record<T>`, no 3-argument `splice` on `T[]`.** Both go through `as JsValue`, which adds to
  the JsValue audit count (script component). Ask: `record.delete(key)` / `T[].splice(i, n, x)`.
- **L13. No late-initialized non-null field.** With `field_initialization = "explicit"`, a non-null field whose
  value needs `this` (`AssetReference(..., this, ..., this)`) is refused, and the kernel-config `--check` does not
  report it (only the build does). Workaround: a nullable field filled once at the end of `init`; one null check
  per access (render component).
- **Noted, no repro needed yet:** before the `_setFrame` rewrite, a 3-parameter `clamp` helper was inlined as an
  immediately-called arrow (`((a,b)=>a>=b?b:a<=0?0:a)(v, n-1)`), which allocates per call unless V8 removes it.

## Integrator notes

- **Round 5 (integrator), merged `dcaf40a`.** Resolved `anim/upstream-anim.lil` and `camera/upstream-camera.lil`
  to native classes where main has them: `AnimEvaluator`, `AnimStateGraph`, `AnimController` (framework lane),
  `Camera` (scene), `ShaderPass` (shaderlib); `DefaultAnimBinder` and `Entity` still go through `loadUpstream`.
  **Held upstream** (`test/redirect-hold.json`): the four scrollbar/scroll-view component+system files. Redirected
  together in the merged package they fail 29 tests (`scrollbar/component.test.mjs` 15: `handleEntity` reads back
  null, track sizes 0; `scroll-view/component.test.mjs` 14). Reproduce: `node scripts/test-upstream.mjs --no-hold
  scrollbar scroll-view` on `main`. Remove the entries from the hold file when they pass.
- **29 Nov, round 4: merged `35af40a`.** Integration fix on `main`: `system.lil` and `audio-listener/system.lil`
  called `upstreamDebug()` (the upstream `Debug` loaded through `createRequire`). With the new test entry
  (`docs/lanes/README.md`, "Internal names") upstream tests get the native `Debug`, so the test clearing
  `Debug._loggedMessages` cleared the wrong copy (`#addComponent() option validation warns only once` failed). Both
  now import `debugWarnOnce`/`debugAssert` from `src/core/debug.lil`, and `Debug.call(fn)` became a direct call.
  `upstreamDebug()` in `upstream.lil` is unused now: delete it, and replace the other `createRequire` loads with
  native imports (they return undefined in a browser). Merge `main` before editing those files.
  Second fix, after merging scene and framework: 19 tests failed on `main` (button 9, anim 10) because the bridges
  still loaded upstream `GraphNode` (button `instanceof` check, so `imageEntity` came back null) and upstream
  `AnimBinder`/`AnimTransition`/`AnimTarget`/`AnimTrack` (anim layer), while those classes are native now.
  `button/upstream-button.lil`, `anim/upstream-anim.lil` and `camera/upstream-camera.lil` (`RenderTarget`,
  `DebugGraphics`) return the native classes. Rename those getters to plain imports when you next touch the files.
  Rule: every round, after `git merge main`, check each `loadUpstream` against `PORT_STATUS.md`; a converted target
  means two classes. Lane builds are now `.tmp/lane-components.mjs` (depth 1, your request 6), and internal names
  reach the test build (request 7).

- **29 Nov, round 3: merged `198ce29`.** The lane edited `src/playcanvaslil.lil` (integrator file); the lane block
  there is generated by `scripts/lane-entry.mjs` from `src/components/index.lil`, so the conflict was resolved
  by regenerating it. Edit only your barrel. `src/components/upstream.lil` resolves upstream classes through
  `process.getBuiltinModule('module').createRequire`, which works only in Node: in a browser every getter returns
  `undefined`. Replace each getter with the owning lane's native import as they land (scene's `GraphNode` is on
  `main` now).
- Round 7 (merged `d2eea45`): the merged package failed 2,440 upstream tests until the bridges used native
  classes. Main switched these getters (merge `main` before your next edit to them): `default-material` (render and
  model systems call shaderlib's `getDefaultMaterial` directly), `upstreamAsset` (framework's native `Asset`),
  `upstreamDebug` (core `Debug`), render's `upstreamGraphNode`/`upstreamMorphInstance`/`upstreamSkinInstanceCache`
  (scene), and the scroll bridge's `GraphNode` and `ElementDragHelper`. With them the four scroll files pass, so
  `test/redirect-hold.json` is empty. Still on `loadUpstream` (Node-only; browsers get `undefined`): `Texture`
  (camera, element, sprite), `StandardMaterial` (element, sprite), `Light`, `SoundInstance(3d)`: all converted by
  their owners, so switch them next. Rule of thumb: a getter whose upstream file is `converted`/`verified` in
  `PORT_STATUS.md` must return the native class.
- **30 Nov, round 8: merged `a7a959d`.** Conflicts in `upstream.lil`, `render/upstream-render.lil`, `scrollbar/upstream-scroll.lil` (both sides had switched the same bridges to native): kept `main`'s `upstreamDebug`, dropped the duplicate getters/imports, kept your `upstreamGetDefaultMaterial` and scroll imports. Calls through `upstreamDebug()`/`(Debug as JsValue).x(...)` are not stripped in release: use `debugAssert`/`debugWarn`... from `core/debug.lil` (now `debug void`). Hold list stays empty (request 8).
