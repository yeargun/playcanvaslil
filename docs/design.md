# playcanvaslil design log

Each decision with the measurement behind it. Newest last.

## 2026-11-28 · Round 1: baseline and scope

- **Upstream pinned to `v2.24.2`** (`c46a3cf`, npm `playcanvas@2.24.2`, published 2026-11-18).
- **Scope** = every file reachable from upstream `src/index.js` by static and dynamic relative imports:
  1,391 files, 9,695,053 bytes, 1,390 exports (`test/upstream-exports.json`). Phase 1: 1,184 files /
  8,055,202 B; phase 2 (`platform/graphics/webgpu`): 30 / 382,338 B; phase 3 (`*gsplat*`, `framework/xr`):
  177 / 1,257,513 B. Ledger: `PORT_STATUS.md`, `npm run status`.
- **Original lanes share one input**: upstream's own release transform pipeline
  (`utils/plugins/esbuild-transform-pipeline.mjs`: jscc release values, the 26-function Debug strip list,
  shader-chunk compaction, doc-comment stripping) is applied per file into `.tmp/original-src`, then each
  tool bundles/minifies that tree with target `es2022`. Console calls are kept in our lanes (behaviour
  preserving); the shipped `playcanvas.min.mjs` drops them and is listed as is. Every lane is checked to
  export all 1,390 names.

  | Lane | raw | gzip -9 | brotli 11 | build s |
  | --- | ---: | ---: | ---: | ---: |
  | Vite 8.3.8 (Rolldown + Oxc) | 2,839,269 | 732,117 | 566,920 | 0.82 |
  | Rolldown 1.3.3 | 2,848,811 | **732,032** | **566,193** | 0.62 |
  | esbuild 0.28.2 | 2,856,058 | 746,952 | 579,272 | 0.43 |
  | esbuild link + Terser 5.51.4 | 2,911,370 | 735,952 | 566,451 | 5.97 |
  | esbuild link + Oxc 0.159.0 | **2,837,931** | 732,230 | 568,120 | 0.38 |
  | shipped `playcanvas.min.mjs` | 2,894,970 | 752,544 | 583,478 | — |

  These are the per-codec targets for the open-world package (`reports/original-lanes.json`).
- **Upstream tests**: all 311 `test/**/*.test.mjs` files outside `test/bundles` (upstream's `npm test`
  selection, mocha options and fixtures). `scripts/test-upstream.mjs --baseline` records upstream's own
  pass/fail list in `test/upstream-baseline.json`; the normal mode redirects every `converted`/`verified`
  ledger file and bare `playcanvas` to the playcanvaslil build through `test/redirect-loader.mjs`, so
  unconverted upstream files import the converted classes (one copy of each class) and compares lists.
- **Old shader-processing port** (`src/shader-processing`, legacy LilScript, against `dbd2f58`) is kept
  building as `test:shader-legacy` but is `todo` in the ledger: it gets rewritten natively in current
  LilScript as part of the engine.
- **Upstream baseline** (`test/upstream-baseline.json`): 4,815 tests, 4,771 passed, 0 failed, 44 pending in
  ~26 s (needs `canvas@3.2.3` for jsdom's 2D context; without it 59 mini-stats/font/atlas tests fail).
- **Redirect rule, measured**: redirecting `graph-node.js` alone to a bundle fails 1 test (`#tags` gets the
  bundle's `Tags`, the test the upstream one). Redirecting the import closure (13 files) gives 736/736 in
  math, graph-node, event-handler and entity tests. So converted files must form an import-closed set:
  convert bottom-up (leaves first), and a converted file's upstream dependencies are converted too. Names
  a converted upstream file exports but the build does not (internals like `Debug`) fall back to the
  upstream original, loaded unredirected.

## 2026-11-28 · Round 2: engine package plumbing, core/math, events, tags

- **One engine package.** `lilscript.toml` now builds `src/playcanvaslil.lil` → `dist/playcanvaslil.mjs`
  (effort 16, brotli objective, identifiers + properties mangled, compiler-owned delivery). The legacy
  shader-processing port builds from `config/shader-legacy.toml` as before. `scripts/build.mjs` holds a
  machine-wide compiler lock; `--dev` (no search) and `--engine` (published engine only) take
  `--entry <wip.lil> --out <file>` so parallel agents build their own work-in-progress entries.
  `package.json` `exports["."]` is the engine. The entry exports only converted modules; until phase 1 is
  complete the upstream tests (redirect) and the browser suite fill the rest from upstream.
- **Redirect safety.** `test/redirect-loader.mjs` now refuses a redirected upstream file whose *public*
  names (`test/upstream-exports.json`) the build lacks. Measured why: the first entry forgot
  `export constructor Vec3;`, and the old fallback silently served upstream's Vec3 while the suite passed.
  `scripts/test-upstream.mjs --also a.js,b.js` redirects work-in-progress files without editing the ledger.
- **Differential tests** (`test/differential/*.differential.mjs`, `npm run test:differential`): shared
  harness with deterministic xorshift draws including specials (±0, NaN, ±Infinity, 1e±30), `Object.is`
  on every number after every step, and a surface check (prototype own names, descriptors, method arity,
  statics with descriptors and frozenness, constructor `.length`/`.name`). Upstream private prototype
  members a port turns into module functions are listed per class (`dropped`), never public ones.
- **Public class pattern** (R12 syntax only): `class X` + `export constructor X;` in the entry. Static
  fields (`static ZERO = Object.freeze(...)`) are plain assignments on the constructor (writable,
  enumerable, configurable as class fields are); static methods and accessors use `Object.defineProperty`
  with receiver literals `(this X self) => ...` (non-enumerable, configurable). `clone()` reads
  `(this as JsValue).constructor` as upstream. `src = this` defaults are `X? src = null` + `src ?? this`
  (arity unchanged). Arguments upstream accepts as array-or-number stay `JsValue` and are read with
  `x["length"]` (compiler issue 3).
- **EventHandler**: `_callbacks` / `_callbackActive` stay `Map<name, EventHandle[]>`: upstream tests and
  engine code read them (`asset._callbacks.get('remove').length`). Calls between EventHandle and
  EventHandler are static; `fire` keeps upstream's re-entrancy rules (the active list is copied only when
  a listener changes it during dispatch). `removed` is an accessor as upstream.
- **Tags**: `_index` stays a plain object (tag names are user strings; upstream's `has('toString')` sees
  inherited keys and the port keeps that). `_has` / `_processArguments` become module functions
  (`flatTags`, `queryTags`, `hasAny`): dropped private prototype members.
- **Curves** (group B): curve types are `enum CurveType: int` with upstream's values inside; the public
  `CURVE_*` constants keep their names and values. `CurveEvaluator` (internal) has float fields and keeps
  the spline end knots as scalars, so evaluation allocates nothing. `random.js` and `bit-packing.js` are
  written in LilScript but stay `todo` in the ledger until a converted module imports them (they have no
  public names, so the public build cannot carry them yet).
- **Size, first measurement (loss).** The 19 converted public names, effort 16 brotli objective:
  playcanvaslil 39,846 raw / 11,808 gzip / 9,851 brotli vs the same names from upstream sources through the
  original lanes (best: Oxc 35,465 raw, Oxc 10,090 gzip, Vite 8,458 brotli;
  `reports/original-lanes-converted.json`). Loses by 12% / 17% / 16%. Known contributors: the descriptor-based
  statics and accessors (`Object.defineProperty` per member where a class body would do), `publishNames`
  (issue 7), the `clone()` sequence (issue 2). Next: measure each by building variants and move statics into
  class-body form where the language allows.
- **Compiler lock.** `scripts/build.mjs` takes `~/eddocu-work/playcanvaslil/compiler.lock`, the same lock as
  `with-lock` and the lanes' `lilc`, and treats a lock held by an ancestor (`with-lock npm run build`) as its own.

## 2026-11-28 · Round 2 (cont.): lane scaffolding, shared constants, v2.24.3

- **Upstream v2.24.3** (`2e89103f4`). Diff: 7 files, all lane-owned (gizmo `HandleGizmo`/overlay: extras;
  gsplat GLSL/WGSL chunks: shaderlib). Baseline: 312 files, 4,818 tests, 4,774 pass / 0 fail / 44 pending.
- **Lane barrels.** LilScript has no `export *` and no `export { } from` (probed on 2a3ed25d), so the package
  entry must name every public name. `scripts/lane-entry.mjs` regenerates two marked blocks of
  `src/playcanvaslil.lil` before every build: the lanes' barrels (`src/<lane>/index.lil`) and the shared
  constants (public names only). Lanes never edit the entry.
- **Lane builds** are one parametrized build (`build.mjs --lane <lane>`), not per-lane configs: every lane
  builds the same entry with the same settings into `.tmp/lanes/<lane>.mjs`, so one copy of each converted class
  exists in every lane test. `test-upstream.mjs --lane <lane>` redirects the integrator's converted files plus
  the lane's. Locks (`scripts/lib/lock.mjs`): the compiler lock is the one `with-lock`/`lilc` use; a test lock
  serializes mocha (fixed port 3210), and the runner also waits for the port, deletes the old report first and
  fails when mocha crashes (measured why: a lane's mocha held 3210 and the runner read the previous report and
  wrote a bogus baseline).
- **Ownership** of every upstream file is a function (`scripts/lib/lanes.mjs`); `PORT_STATUS.md` has a lane
  column and a per-lane table, and lane rows come from `docs/lanes/<lane>.status.json` as merged into `main`.
- **Shared constants** (`src/constants/`, 26 modules, 874 scalars; 861 public, all `Object.is`-equal to
  upstream). One `enum X: int` per family (bit sets `flags enum`); public names are `const`s defined from the
  variant (`BLENDMODE_ONE = BlendMode.One.abi`, folded by the compiler: the probe emits the literal). String
  families are int enums in declaration order with an ABI table and `xxxAbi`/`xxxFrom` for the API edge, never
  `enum: string` (owner's rule). Aliases name the first variant with the value. Bootstrapped once by
  `scripts/gen-constants.mjs`; the files are hand-edited source from now on (`--check` reports upstream drift).
  Exported arrays are not `const` where upstream's are mutable (`const` arrays are frozen in the output).
- **Size with constants:** the engine build is 66,846 raw / 21,869 gzip / 17,734 brotli for 876 exports (was
  39,846 / 11,808 / 9,851 for 19).

## 2026-11-29 · Round 3: lane merges, native audit, public names only

- **Merged** graphics `8d9be23`, shaderlib `8eedfac`, scene `a6e044c`, components `198ce29`, next `98352c9`.
  Extras `9bd11f9` was not merged because its tip does not build. Ledger: 137 / 1,391 files converted or
  verified (990,534 B).
- **Externals ordering.** Shaderlib imports five upstream graphics modules as externals. Single-file delivery
  refuses a foreign import reached after a source initializer (compiler issue 18), so the entry imports
  `./shaderlib/upstream.lil` first. In the test loader, those externals' own imports resolve to upstream originals:
  redirecting them into the bundle formed an ESM cycle (TDZ on `SEMANTIC_POSITION`). They import only leaves
  (Debug, constants, math, platform, preprocessor), so the duplicates are inert.
- **Public names only.** `scripts/lane-entry.mjs` re-exports only names in `test/upstream-exports.json`. Barrel
  internals (`ConeBaseGeometry`, `Markup`, `Trigger`) stay out of the package and are listed in a comment in
  the entry. The package has 981 exports, all upstream's.
- **Native audit** (`npm run native-audit`, legacy shader-processing excluded): jsvalue 1,575, stringCmp 101,
  stringMatch 22, unions 0, optionals 211. Worst files: extras `net/http.lil` (76 / 11 / 22), integrator
  `core/event-handler.lil` (44 JsValue), components `system.lil` (61 / 11).
- **Size, same 981 names, a loss:** ours 161,907 raw / 52,882 gzip / 44,379 brotli (compiler `62a4d082`, effort
  16, brotli objective). Best original: Vite 150,994 raw, Vite 48,603 gzip, Terser 41,204 brotli. Ratios are 1.072,
  1.088 and 1.077. The original subset also contains the five upstream graphics files that our bundle leaves
  external, so the real gap is wider. Next: attribute bytes per module (`npm run analyze`) and fix the largest
  contributors (accessor/static installs, compiler issues C3/C4 in shaderlib; `publishNames` tables).

## 2026-11-29 · Round 4: graphics merge, external closures, test entry

- **Merged** graphics `0c5027c` (52 files native: render state, device cache, scope/version, vertex format, render
  target, storage buffer, null and webgl leaves, shader chunks, shader definition utils). `src/shaderlib/upstream.lil`
  now takes `DeviceCache` and `ShaderDefinitionUtils` from the native graphics modules. Merge fixes: framework's
  `i18n/utils.lil` uses a native `isInteger` (`n % 1.0 == 0.0`) instead of an `extern Number` contract (the compiler
  allows one contract per global). `[policy.resources] logical_work` raised to 2e10 for the larger package.
- **External closures.** Every upstream module the bundle imports as an external loads its own imports, transitively,
  as upstream originals. A converted module inside that closure then exists twice: two registries, two classes for
  `instanceof`, two `Debug`s. `npm run external-closure` lists, for each external, the converted modules its closure
  holds (exit 1 when any). Now: 3 externals (`shader.js`, `uniform-buffer-format.js`, `bind-group-format.js`), 34
  converted copies, all identity-free leaves (constants, Debug, math, shader chunks, platform) except `Debug`.
  Rule: **an external may not reach a converted module with identity** (registries, caches, classes users test with
  `instanceof`). Shaderlib `9978fdc` broke it (`env-lighting.js`, `view-textures.js` reach `ShaderPass`: two
  registries, 91 failing tests), so it was not merged.
- **Extras not merged:** compiler issue 20 (sealed-dispatch tag binding declared after the subclass that assigns it).
- **Size attribution** (`scripts/size-groups.mjs` → `reports/size-groups.json`): each entry section built on top of
  core/math, ours vs best original lane per codec. Losing rows: shaderlib 1.88/1.68/1.63, scene 1.41/1.49/1.45,
  core-shapes 1.19/1.23/1.18, framework 1.12/1.24/1.18, core-math (base) 1.10/1.15/1.13, core-events
  1.09/1.17/1.16, extras 0.96/1.13/1.09, runtime utilities 1.09/1.07/1.03. Winning: constants 0.50/0.55/0.52,
  components 0.99/1.01/0.98.

## 2026-11-30 · Round 6: v2.24.3 throughout, fair package row, per-codec engine builds

- **npm `playcanvas` 2.24.3** (published 2026-11-23, 7 days old today) replaces 2.24.2 for the shipped lane and the
  JS twins; the original lanes now embed the submodule's revision `2e89103f4` (they had a pinned `c46a3cf73`, the
  v2.24.2 commit). Shipped `playcanvas.min.mjs` 2.24.3: 2,895,086 / 752,629 / 583,571.
- **Fair package row.** `build-original.mjs --externals-of <build>` keeps external, in every original lane, the
  upstream modules our build imports, so both sides count the same code. Same 1,096 names, 7 shared externals:
  ours 659,634 (raw objective) / 192,033 (gzip objective) / 157,867 (Brotli objective) vs best original 685,290
  (Oxc) / 180,805 (Rolldown) / 150,495 (Rolldown): 0.963 / 1.062 / 1.049.
- **Per-codec engine builds**: `node scripts/build.mjs --engine --codec raw|gzip` → `dist/playcanvaslil.<codec>.mjs`
  (`npm run build:raw`). The gzip objective gains only 322 B gzip over the Brotli objective (192,033 vs 192,355).
  The raw build fails at load (compiler issue 21), so `benchmarks/core.mjs` (now the minimum of alternating runs,
  default `--build dist/playcanvaslil.raw.mjs`) ran on the Brotli build this round: Quat 1.15 and Vec3 add/cross 1.02
  lose, the other seven rows win (0.80–1.00).
- **Bridges switched to native graphics** (graphics G7): scene's and shaderlib's `Texture`, `IndexBuffer`,
  `VertexBuffer`, `VertexIterator`, scene color/depth map handles, `UniformBuffer(Format)`, `UniformFormat`,
  `BindGroup`, and next's `xr-view` `Texture`. The package now imports 7 upstream modules; the
  camera-handle tests that the scene merge broke pass again.

### Round 7 (integrator, 30 Nov)

- **Merged** graphics `d063238` (device core, 16 files), shaderlib `9729179` (33 files verified by material
  differentials), components `d2eea45` (slice D: element, light, render, model, sprite, script), framework `c7e1983`
  (native `Asset`, `I18n`), extras `04bd4fa`, next `cd03ea9`. Ledger: 477 / 1,391 converted or verified
  (3,860,692 B), 914 todo.
- **One class per identity, measured.** The merge first failed 2,440 upstream tests: components' Node-only
  `loadUpstream` bridges handed out upstream copies of classes their owners now ship natively, so `instanceof` and
  the per-device caches split (`getDefaultMaterial` read an empty `DeviceCache`; `rootBone` was dropped because the
  entity was not an `instanceof` the upstream `GraphNode`; model assets compared against an upstream `Asset`).
  Pointing the getters at the native classes (default material, `Asset`, `Debug`, `GraphNode`, `MorphInstance`,
  `SkinInstanceCache`, `ElementDragHelper`) brought the suite back to upstream's list with 344 files redirected
  and the four held scroll files included. Rule: a bridge getter whose upstream file is `converted` returns the
  native class.
- **Raw objective loads.** `[mangle] pool_strings = false` for the raw objective only (compiler issue 21's TDZ is in
  the pool's declaration order; inline literals are also the speed-first form). `dist/playcanvaslil.raw.mjs`
  907,551 B. The raw objective is now 5,572 B *larger* raw than the Brotli objective (901,979): it trades bytes for
  no pooled reads, so its speed has to pay for that.
- **Core speed on the raw build** (minimum of 11 alternating fresh-process runs, load average ≈ 9): Mat4 TRS 0.75,
  events fire 0.79, on/off 0.94, tags 0.91, Color 0.91, Vec3 normalize 0.96; Vec3 add/cross 1.05, Mat4 mul2/invert
  1.01, Quat 1.00. The last three emit the same statements as upstream (checked in the output), and on this
  machine the same row moves between 0.73 and 1.05 from run to run, so they are parity, not measured wins. Quat
  `transformVector` drops upstream's three redundant negations per component (`a + b * -c` → `a - b * c`, exact in
  IEEE arithmetic; the differentials stay at 0 differences on the raw build).
- **Size, fair row, a loss and worse than round 6.** Same 1,141 names, same 4 upstream externals
  (`frame-pass-color-grab`, `frame-pass-depth-grab`, `render-pass-shader-quad`, `view-textures`): ours 901,979 raw
  (Brotli objective; the raw objective is 907,551) / 254,002 gzip / 208,205 Brotli against the best original 842,742
  (Oxc) / 218,346 (Rolldown) / 179,601 (Rolldown): 1.070 / 1.163 / 1.159 (round 6 was 0.963 / 1.062 / 1.049 for
  1,096 names). This round's merges brought in mostly code with many `JsValue` crossings: the native audit went from
  5,783 to 7,306 `JsValue` uses, 2,319 of them in components. Next: attribute the bytes per group
  (`scripts/size-groups.mjs`) and send each lane its losing row.

### Round 8 (30 Nov, integrator)

- **Merged** shaderlib `f27906e`, components `a7a959d`, framework `d6e166f`, next `f025753`; suite on the merged test
  build 4,818 / 4,774 / 0 / 44, same list as upstream, 344 redirected; differential 0 differences.
- **Build memory ceiling.** The merged engine exceeds the compiler's 256 MB service default
  (`MemoryExhausted(Baseline)` after ~20 s). `[policy.resources] retained_bytes` can only lower that ceiling, so
  `scripts/build.mjs` passes `--retained-bytes 12000000000` (compiler issue 22). Builds take 55–90 s each.
- **One class per upstream file in the package.** Framework's `CanvasFont` imported upstream `Texture` and next's
  gsplat bridge imported upstream `UploadStream` while graphics ships both natively; the package carried two copies
  of each. Both now use the native class; package externals are 6.
- **Release builds drop core's debug helpers.** `core/debug.lil` helpers are `debug void` (R15), so `strip_debug`
  removes their calls. The `Debug`/`DebugHelper` host registrations stay in the published build because lane code
  still calls `(Debug as JsValue).assert(...)` (40 calls; graphics, shaderlib, scene, components told). Once those go,
  the registrations can move to the internal entry.
- **Size, fair row** (1,155 names, 6 externals): ours 949,613 (raw obj) / 269,907 (gzip obj) / 220,610 (Brotli obj)
  vs best 894,659 Oxc / 233,578 Rolldown / 192,313 Rolldown = 1.061 / 1.156 / 1.147 (round 7 1.070 / 1.163 / 1.159).
  Still a loss; per-group attribution is next.
- **Site gallery and examples.** `examples/<app>/app.js` (8 apps, `start(pc, canvas)` takes the engine namespace) and
  `site/examples.html` run each app on upstream and on playcanvaslil side by side with fps / median frame ms. All 8
  render on upstream 2.24.3; on playcanvaslil each stops at `pc.Application` (or `pc.ElementInput`) because the
  framework's app classes are not converted. Assets are copied from the upstream submodule at site build time.
- **Package validation** is now `scripts/package-check.mjs` (suite + differential + `npm pack`, hashes of the
  advertised builds into `site/package-build.json`); the Pages deploy had failed since round 6 because the old,
  externally produced validation no longer matched `dist/`.
