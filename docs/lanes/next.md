# Lane `next`: WebGPU, gaussian splats, XR

Scope (upstream v2.24.2 `src/`): `platform/graphics/webgpu/**` (30 files, 382 KB), `scene/gsplat/**` (15, 159 KB),
`scene/gsplat-unified/**` (34, 591 KB), `framework/gsplat/**` (1, 19 KB), `framework/components/gsplat/**`
(3, 60 KB), `framework/xr/**` (21, 204 KB). **104 files, 1,414,896 bytes.** LilScript lives in `src/next/`.
Ledger: `docs/lanes/next.status.json` (regenerate with `node scripts/lanes/next/status.mjs`).

Public symbols from this scope (`src/index.js`):
- `WebgpuGraphicsDevice`;
- `GSplatCompressedResource`, `GSplatContainer`, `GSplatData`, `GSplatFormat`, `GSplatInstance`,
  `GSplatOctreeResource`, `GSplatProcessor`, `GSplatResource`, `GSplatVaryings`, `GSplatResourceBase`,
  `GSplatSogData`, `GSplatSogResource`, `GSplatComponent`, `GSplatComponentSystem` (`GSplatParams` is reached
  as `app.scene.gsplat`; the GSPLAT_* constants live in `scene/constants.js`, owned by the integrator/scene);
- every `framework/xr/constants.js` name and 19 `Xr*` classes (`XrMesh`, `XrBridge` and `WebgpuXrBridge` are
  internal).

## State

| Area | Files | Converted | Verified | Notes |
| --- | --- | --- | --- | --- |
| WebGPU | 30 | 29 | 24 | round 8: 8 leaves, constants, buffers (base/vertex/index/uniform/dynamic), pipelines, profiler, bind group, clear renderer, resolver (below) |
| gsplat (scene, unified, framework, component) | 53 | 36 | 26 | sort workers, budget balancer, GSplatData/GSplatCompressedData, unified leaves; round 8: octree, octree resource, world state, sorter, SOG data, loader base, hybrid scratch, the resource family (format, streams, cleanup, base, resource, compressed, SOG, blind, container) |
| XR | 20 | 19 | 0 | every file but `xr-manager`, `webgpu-xr-bridge`; `xr-view(s)` wired round 8 (extend native RenderView) |

Main has the lane scaffolding since round 5 (upstream v2.24.3; no diff in this lane's scope from v2.24.2). Public
names go through `src/next/index.lil`; builds are `node scripts/build.mjs --lane next` and tests
`node scripts/test-upstream.mjs --lane next`. `framework/xr/constants.js` is the integrator's
(`src/constants/xr.lil`) and is no longer in this lane's ledger (103 files, 1,408,932 bytes).

**Lane build (round 8).** Main's lane build now writes the test entry (package plus every barrel name, internals
included) to `.tmp/lane-next.mjs`, one level deep, so externals resolve (request 8 done). Differentials take
`--build .tmp/lane-next.mjs` (or `PLAYCANVASLIL_LANE_NEXT_BUILD=.tmp/lane-next.mjs`). Work in progress builds alone
through a slice entry: `node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/<slice>.lil --name
<slice>` → `test-output/<slice>.mjs`, so parallel agents never break each other's builds. A fast full type check:
`~/eddocu-work/playcanvaslil/lilc --check --target js-module --entry internal=src/playcanvaslil-internal.lil`.

    LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/build.mjs --lane next
    node scripts/test-upstream.mjs --lane next [--also <wip files>]

### Round 8 (`src/next/webgpu/`, `src/next/gsplat/`)

Evidence (dev lane build `.tmp/lane-next.mjs`). Upstream suite in the merged configuration (every lane's converted
files plus `--also` the lane's 39 new files: `node scripts/test-upstream.mjs --also <files> --build
.tmp/lane-next.mjs`): 4774 passed, 0 failed, 44 pending, same list as upstream, 336 redirected. Lane-only mode
(`--lane next`) differs in 1 test, "GSplatSogData ... destroys the temporary centers texture when its readback fails":
it stubs `ShaderUtils.createShader` and spies on `Texture.prototype`, which lane-only mode keeps upstream while the
native SOG data calls main's native classes. It passes once those are redirected, as on main.

| Slice | Differential | Entries | Perturbations |
| --- | --- | --- | --- |
| 8 WebGPU leaves (utils, navigator-gpu, debug, query-set, draw-commands, upload-stream, vertex-buffer-layout, bind-group-format) | `webgpu-leaves.differential.mjs` | 75,671 | 8/8 |
| WebGPU buffers, dynamic buffers, pipelines, profiler, bind group, clear renderer, resolver | `webgpu-b.differential.mjs` (slice `slice-webgpu-b`) | 158,204 | 7/7 |
| gsplat octree, octree resource, world state, projector constants, loader base, hybrid scratch, sorter, SOG data | `gsplat-oct.differential.mjs` (slice `slice-gsplat-oct`) | 776,163 | 7/7 |
| gsplat resource family (9 files; no bridge left, base uses native `Mesh`) | `gsplat-res.differential.mjs` (slice `slice-gsplat-res`) | 3,350 | 7/7 |

- Dynamic buffers extend graphics' native `DynamicBuffer(s)`; only upstream `Shader` stays bridged (shaderlib's).
  The sorter keeps `SortWorker`, `QuadRender` and `UploadStream` bridged (`upstream-octree.lil`).
- Deviation, documented in the harness: a v2 SOG codebook's null entry 0, read through `createIter` before
  `prepareCodebook` patches it, is 0 in the lane's float fields where upstream stores `null` (arithmetic reads
  both as 0). Real loads patch it first.
- Bench (`benchmarks/lanes/next/gsplat-oct.bench.mjs`, dev build, lane/upstream time): octree build 5461 nodes
  0.63, submit+flush 0.31, world state 0.91, SOG decompress 0.87, **SOG iterator 1.39** (to fix: per-read
  codebook lookups).
- Harness fix: `webgpu-b` encoded its logs after both runs while the tag map was reset per run, so upstream objects
  lost their tags; the buffers perturbation was "caught" only by that. Tags are now never cleared and the buffers
  perturbation changes the first upload.
- Slice builds: `build-internals.mjs --entry` writes a copy of `internals.toml` with the `public` entry replaced (a
  second `--entry public=` is refused), the toml now declares `[host.javascript] HostMap`, and upstream imports are
  rebased onto `test-output/`. A slice entry imports `src/externs.lil` first (compiler issue 18).
- `GSplatOctree.getFileResource` returns `undefined` for an absent file, as upstream's `Map.get` (a typed map's
  `get` reads `null`; caught by gsplat-octree-streaming.test.mjs).
- Open: `GSplatResourceBase` is not sealed (issue 20 workaround below: `ResourceKind` + `match`). Upstream asserts
  are not compared by `gsplat-res`. Native Texture's height for 0 elements is 0 where upstream computes NaN
  (graphics lane; 0 dropped from the harness pools).

### Round 9 (`src/next/webgpu/`, `src/next/gsplat/`)

New native files, each with a bit-exact differential (fake GPU device logging every call; floats as bits):

| Slice | Files | Differential | Entries | Perturbations |
| --- | --- | --- | --- | --- |
| WGSL processor | `shader-processor-wgsl` (graphics' native bind formats and view bind group format) | `wgsl.differential.mjs` (slice `slice-wgsl`) | 57,441 over 16,915 cases incl. the 29 upstream test shaders | 7/7 |
| Texture family | `texture`, `render-target`, `mipmap-renderer`, `shader` (graphics' native GLSL processor) | `webgpu-c.differential.mjs` (slice `slice-webgpu-c`) | 163,418 | 4/4 |
| Pipelines | `render-pipeline`, `compute`, `xr-bridge` | `webgpu-d.differential.mjs` (slice `slice-webgpu-d`) | 137,116 | 3/3 |
| Unified gsplat | `info`, `placement`, `frustum-culler`, `interval-compaction`, `params`, `unified-sorter`, `alloc-id` (+ `upstream-unified`: PrefixSumKernel (scene), GSplatVaryings, unified sort worker text) | `gsplat-u.differential.mjs` (slice `slice-gsplat-u`) | 192,169 | 6/6 |

`WebgpuShader` calls both processors through their public statics (`WebgpuShaderProcessorWGSL.run`/`runCompute`/
`getWorkgroupSize`, `ShaderProcessorGLSL.run`): upstream's context-restore test stubs `run`, so the statics are
patchable behaviour, not a facade. The round-9 tip was interrupted before commit; this round (still round 9) merged
`main`, swapped the bridges to graphics' native classes (upstream storage formats in a native `BindGroupFormat`
were dropped by its `as?` checks: 11 upstream tests), and re-ran everything.

- Bench (lane/upstream time, release slices, medians of fresh runs, loaded Mac): WGSL `run` 0.44, `extract` 0.39,
  `runCompute` 0.95; render pipeline `get` hit 0.70–0.73, miss 0.53–0.64; frustum culler 0.92–1.00, compaction
  upload 0.90, info intervals 0.91.
- SOG iterator (`gsplat-oct.bench.mjs`): the three iterators (`GSplatData`, compressed, SOG) now name their method
  `read` (the class is reflected, so the name stays) instead of a `defMethod` facade calling `readSplat`: the facade
  was a second, non-inlined call per splat (the body is over V8's inlining budget). One iterator alive: 1.00–1.05
  median, min 0.98–1.01 (parity: identical float operations; stripping every per-read branch from the emitted code
  measured no gain, so the remainder is V8 context-specialising upstream's single closure). Two SOG files alive
  (any scene with two splat assets): 0.67–0.70. Decompress 0.76–0.88.
- Deviations (documented in the harnesses): `getSampler` with no sample type caches under 0 (upstream
  "undefined"); `ColorAttachment/DepthAttachment.format` is a prototype accessor; `multisampledDepthBufferKey`
  starts `null` (upstream `undefined`); a failed transpile leaves `null` code; mipmap view labels are debug-only;
  GSplatParams: `antiAlias = null` reads back `undefined`, invalid `renderer`/`debug`/`workBufferUpdate` numbers fall
  back to Auto/None/Auto and an invalid `dither` string is ignored (upstream stores them); `sorter.pendingSorted` is
  the order array (the manager only tests it); render pipeline cache `values()` buckets hold pipelines; the WGSL
  processor does not keep upstream's regex state after a throwing `extract`.
- Open for the owner's rules: the alpha-to-coverage check in `render-pipeline.lil` still compares GPU format
  strings (should be a `PixelFormat` flag table); the WGSL processor keeps `resource.access`/`resource.type` as
  parsed strings (should be `StorageAccess`/`WgslType` enums on the resource struct).
- Full lane build: main's build.mjs passes `--retained-bytes` (request 13 done); `scripts/lanes/next/lilc-big` is
  kept for the slice builds.

### XR, converted in round 5 (`src/next/xr/`)

17 native classes: `XrJoint`, `XrFinger`, `XrHand` (internal), `XrInputSource`, `XrInput` (group A);
`XrHitTestSource`, `XrHitTest`, `XrAnchor`, `XrAnchors`, `XrDomOverlay`, `XrLightEstimation` (group B);
`XrPlane`, `XrPlaneDetection`, `XrMesh` (internal), `XrMeshDetection`, `XrTrackedImage`, `XrImageTracking`
(group C). The WebXR objects are `extern class` declarations with typed fields (poses, transforms, points), so
the per-frame code reads floats, not `JsValue`; `JsValue` stays for spaces, the polygon/orientation/label
pass-throughs, user callbacks and the session. Public getters are installed with `defAccessor` on the prototype,
statics (`EVENT_*`) as upstream.

- Upstream: full suite with the lane redirected **4774/4818, same pass list as upstream** (71 files
  redirected; `xr-hand.js` and `xr-mesh.js` stay upstream in the redirect, internal names not in the package).
- Differential: group B (`test/lanes/next/xr-b.differential.mjs`): anchors 57, light estimation 22, DOM overlay
  7, hit test 44 log entries identical. Group C (`xr-c.differential.mjs`): public surface 55, planes 53, meshes
  32, images 24 entries equal. Group A has only a scratch hand differential (40 frames); a committed one is the
  next step before `verified`.
- Native audit (lane totals): jsvalue 341, stringCmp 3, stringMatch 0, unions 0, optionals 90. Worst files:
  `xr-anchors` 52, `xr-input-source` 31, `xr-input` 31, `xr-hit-test` 25, `xr-image-tracking` 22 (+2 string
  comparisons: the `"tracked"`/`"emulated"` WebXR tracking state, read once per image per frame).

### Gsplat data and unified leaves, converted in round 6 (`src/next/gsplat/`)

`GSplatData` (public, in the package) and `GSplatCompressedData`, plus the unified leaves `constants`,
`GSplatOctreeNode`, `buildGSplatIntervalData`, `GSplatSortBinWeights` (`sort-bin-weights-api.lil`, over the kernel
the unified sort worker shares in `sort-bin-weights.lil`), the LOD debug colors, `buildLodTree` and
`GSplatPlacementStateTracker`. `GSplatData` resolves the vertex columns once per call into a `PlyCol`-indexed
table and runs flat `Float32Array` loops; `calcMortonOrder` is an LSD radix sort of 30-bit codes.
`gsplat-alloc-id.lil` is written but stays todo: the exported `NumericIds` instance loses `get` to property
mangling (core `NumericIds` is not a published class), and its callers are not converted yet.

- **Internals build.** The package drops internal names, so `node scripts/lanes/next/build-internals.mjs` builds
  `test/lanes/next/internals.lil` (the barrel's internals plus core math) into `test-output/next-barrel.mjs`
  (`scripts/lanes/next/internals.toml`: the package config without `[host.javascript]`). Differentials of
  internal modules and the internals upstream run use it.
- Upstream: full suite with the lane build, **4774/4818, 0 failed, same pass list** (72 files redirected, GSplatData
  included). gsplat tests against the internals build with all 9 new files and the balancer redirected (16
  files): **208/208, same pass list**.
- Differential: `gsplat-data.differential.mjs` 6,688 entries identical (120 PLY + 60 compressed scenes);
  `gsplat-leaves.differential.mjs` 14,898 entries identical (octree nodes, 200 world states, 40 bin-weight
  sequences, LOD colors, 300 LOD-tree manifests, 100 placement sequences). Every module's perturbation is caught.
  `unified-sorter.differential.mjs` still 480 sorts identical after the bin-weights kernel split.
- Bench (`benchmarks/lanes/next/gsplat-data.bench.mjs`, median, 1M splats; internals build): calcMortonOrder
  **0.022×**, reorderData 0.118×, reorder 0.755×, calcAabb 0.491×, getCenters 0.767×, shBands 0.123×; compressed
  decompress **0.047×**, getCenters 0.898×. 100k: every row below 0.94×.
- `createIter` returns a class that is not published, so its `read` was mangled away ("iter.read is not a
  function" in 5 upstream tests). The method is now `readSplat` and `read` is installed on the prototype with
  `defMethod` (compiler issue below).

### Splat sort kernel (`src/next/gsplat/splat-sorter.lil`)

Native rewrite of the body of upstream `SortWorker` (`scene/gsplat/gsplat-sort-worker.js`) as a `SplatSorter`
class with flat typed state (centers, chunk spheres xyzr, a `Float64Array` bound and last camera, reused key and
count buffers, three `Int32Array(32)` histogram tables). No objects, closures or allocation per sort once the
buffers have their size. It keeps upstream's float operation order and its edge cases: `Math.max/min` NaN
propagation in the chunk histogram, the undefined read past bin 31 (key 0), the else-if bound update, in-place
zeroing of non-finite centers, the binary search's `Math.abs(~m)` result, and the camera epsilon skip.

- Differential (`test/lanes/next/splat-sorter.differential.mjs`): 60 seeded scenes (1 to 50,000 splats; uniform,
  clustered with outliers, flat, NaN/±Inf centers; with and without chunk bounds; with and without mapping), 6
  cameras each including a repeated one. **300 sorts and 60 skips identical** (order arrays compared exactly,
  counts equal).
- Benchmark (`benchmarks/lanes/next/splat-sort.bench.mjs`, Node 26.13, same thread, median of 15 alternating runs,
  effort-4 lane build):

  | Splats | Upstream ms | LilScript ms | Ratio |
  | ---: | ---: | ---: | ---: |
  | 100,000 | 0.690 | 0.504 | 0.731 |
  | 1,000,000 | 8.666 | 7.033 | 0.812 |
  | 3,000,000 | 39.210 | 29.422 | 0.750 |

### Splat sort worker (`src/next/gsplat/sort-worker.lil`), converted in round 3

The message edge of upstream `SortWorker` in LilScript: a `SortWorkerState` holding the kernel, the order
buffer on loan from `GSplatSorter`, and the camera as six floats. Each message is read once (R12 `JsValue` at
the edge only: `order`, `centers`/`chunks`, `hasOwnProperty('mapping')`, `cameraPosition`, `cameraDirection`),
then the same `update()` rules as upstream: no sort without an order buffer and both camera halves, a skip when
the camera moved less than the epsilon, and the buffer handed back (`{order, count, sortTime}`, transferred).

Delivery until request 1 lands: the entry is compiled as a **bare script** (`--target js --format bare`) whose
one free name is `myself` (`extern JsValue myself;`). `test/lanes/next/sort-worker-shell.mjs` serves it as
`SortWorker = new Function('myself', script)`, a real function whose `toString()` is source, so upstream's
`GSplatSorter` builds `(${SortWorker.toString()})(port)` and runs it in a web or Node worker unchanged.

    ~/eddocu-work/playcanvaslil/lilc --config scripts/lanes/next/kernel.toml --target js --format bare \
      -o .tmp/lane-next/sort-worker.js src/next/gsplat/sort-worker.lil

- Upstream tests: both sort workers redirected in one run (`test/lanes/next/lane-build.mjs`), 27 gsplat test
  files incl. `test/scene/gsplat-sorter.test.mjs`: **308/308, same pass list**. A missing worker script fails
  the run (redirect live).
- Differential (`test/lanes/next/sort-worker.differential.mjs`): 64 seeded GSplatSorter-style message scripts
  (init with and without chunks, camera updates with and without the order buffer back, mapping on and off,
  `data`-wrapped and bare messages): **960 messages, 214 sorted replies identical** (reply keys, order bytes,
  count). Plus 8 sorts of 50,000 splats in **real `worker_threads` workers** built from both functions'
  `toString()`: identical.
- Benchmark (`benchmarks/lanes/next/sort-worker.bench.mjs`, whole message path on an in-thread port, median of
  21 alternating runs, two runs on the shared Mac): **0.78–0.82× at 100k, 0.66–0.80× at 1M, 0.50–0.88× at 3M**.
- **Size is a loss**: effort 16, 4,022 / 1,828 / 1,597 B raw/gzip/brotli vs upstream's `SortWorker` minified
  by esbuild 3,173 / 1,596 / 1,424 B (+12% brotli). With the `|0`, `__proto__:null` and `-(1/0)` noise
  removed by hand (estimate only) it is still 1,555 B: the rest is the single sorter living on mangled object
  fields (`a.c`, `a.e`) where upstream keeps closure locals. Filed below (C-W1); not hand-flattened, since the
  kernel is a reusable class the unified path and tests use too.

Field defaults moved from `init()` into the field declarations in all four classes (cleaner, and it avoids the
duplicate-key constructor codegen): splat-sorter worker 4,274 → 4,022 B raw at effort 16, unified kernel
5,557 → 5,535 B at effort 4 (5,529 at 16, 2,241 gzip, 1,973 brotli vs upstream esbuild-minified unified worker
+ bin weights 5,302 / 2,538 / 2,239: **a win on gzip and brotli**).

### Unified sort kernel (`src/next/gsplat/unified-splat-sorter.lil`, `sort-bin-weights.lil`)

Native rewrite of upstream `UnifiedSortWorker` (`scene/gsplat-unified/gsplat-unified-sort-worker.js`) and
`GSplatSortBinWeights`. `UnifiedSplatSorter` holds a `Map<int, Float32Array>` of centers per resource id (looked
up once per placement per sort, never per splat), the layout as flat `Int32Array` spans (`spanStart` per
placement, `spanFirst`/`spanEnd` per span, empty interval lists normalized to one whole span), the compact-index
to pixel `indexMap`, and one `ArrayBuffer` per sort size viewed as `Int32Array` keys and `Float32Array`
distances (upstream's in-place float-bits trick). Sort parameters cross as one `Float64Array`, 14 numbers per
placement (direction, local camera position, offset, scale, AABB min/max). The key family is an
`enum SortKeys: int { Binned, LogDepth, LogRadial }`; no closures (upstream passes a per-splat callback per
placement), no per-sort objects.

Exactness notes: upstream's out-of-range typed-array reads/writes are reproduced explicitly. A distance outside
bins 0..32 reads a NaN table entry (`NO_BIN`), giving key 0 as upstream's `undefined` does; a key outside the key
range is stored and counted in a trash slot one past the keys (upstream's no-op increment), and the counting
sort then skips it, leaving its order slot untouched. Both are selects, not branches: the first version with
`if/else` in the binned loop ran 1.35–1.5× upstream at 175k splats. Bit-pattern differences are taken in floats
(a negative near value's bits otherwise overflow int32), and the radial path reads bits unsigned (a NaN can carry
the sign bit).

- Message shell `test/lanes/next/unified-sort-worker-shell.mjs` (upstream's `UnifiedSortWorker(myself)`
  contract, flattens each message once; JS until the worker delivery entry exists, request 1).
- Upstream tests (`scripts/lanes/next/test-upstream-lane.mjs`): every upstream test file mentioning gsplat (27
  files), baseline vs `gsplat-unified-sort-worker.js` redirected to the shell: **308/308 pass both, same pass
  list**. The redirect is live (a bogus kernel path fails the run).
- Differential (`test/lanes/next/unified-sorter.differential.mjs`): 80 seeded worlds (1–3 resources of 1 to
  20,000 splats; uniform, clustered with far outliers, thin slab; NaN centers; AABBs shrunk to force overflow;
  1–4 placements with random intervals and pixel gaps; negative scales; near clips 0.1/0.01/0/−1/2), 6 sorts
  each over all three key families. **480 sorts identical** (order buffers, count, version, warning text and
  once-only warning).
- Benchmark (`benchmarks/lanes/next/unified-sort.bench.mjs`, Node 26.13, same thread, whole message path incl.
  the shell, 4 placements over 2 resources, a quarter culled into 64 intervals each, median of 21 alternating
  runs after 10 warm-ups, effort-4 lane build; the Mac was shared and absolute times drifted up to 3×, so read
  the ratios):

  | Splats | Binned | Log depth | Radial |
  | ---: | ---: | ---: | ---: |
  | 174,976 | 0.98 | 0.73–0.78 | 1.01–1.03 |
  | 1,749,952 | 0.96–1.00 | 0.65–0.68 | 0.71 |
  | 5,249,984 | 0.94–0.99 | 0.45–0.71 | 0.67–0.69 |

  Effort-16 build: 5,545 B vs 5,557 B at effort 4, same ratios within noise. Losses to work on: radial at 175k
  is a tie, binned is only at parity (its loop is the same arithmetic as upstream's; next try is a per-placement
  fast path when the placement's AABB provably bounds its keys, so no select is needed).

### Budget balancer (`src/next/gsplat/budget-balancer.lil`), converted in round 4

Native rewrite of upstream `GSplatBudgetBalancer` (`scene/gsplat-unified/gsplat-budget-balancer.js`): the
splat-budget cut through the octree instances' LOD trees, a min-heap of refinements keyed by switch point on the
`ln s` axis. The public class has one field (`state`) and one method (`balance`); the heap (parallel
`Float64Array` keys, `Int32Array` instance indices and nodes) and the instance list live in a module-private
`CutState`, and visit/schedule/refine are module functions, so the compiler may mangle and inline all of it.
The octree instances are still upstream's classes; the kernel sees them through `extern class` declarations of
exactly the fields it reads and writes (`LodOctreeInstance`, `LodOctree`, `LodPlacement`): typed arrays,
ints and floats, no `JsValue` but the map key. Float operations keep upstream's order.

- Upstream tests: 27 gsplat test files (incl. `gsplat-budget-balancer.test.mjs` and the hierarchical/
  streaming octree tests that run the cut), baseline vs this file redirected together with both sort workers:
  **308/308 pass both, same pass list**.
- Differential (`test/lanes/next/budget-balancer.differential.mjs`): 60 random scenes (1–3 instances of nested
  leaf manifests with 2–6 levels, empty levels, spread files, random LOD ranges, base distances, multipliers,
  FOV scale and behind-camera penalty), 12 camera frames each with Infinity/0/random/1e12 budgets in both
  modes, through upstream's `GSplatOctree`/`GSplatOctreeInstance`: **1,596 cuts identical** (189,705
  refinements; positions compared as float64 bits, stamps, stop, axis). Mutating the limit clamp or the heap
  growth in the built module makes it fail.
- Size (effort 16, `.tmp/lane-next/kernel16.toml`): **1,976 / 987 / 870 B** (raw / gzip / brotli) vs upstream
  esbuild-minified 2,027 / 949 / 874: wins raw and brotli, loses gzip by 38 B.
- Benchmark (`benchmarks/lanes/next/budget-balancer.bench.mjs`, 8k–34k-node octrees, camera orbiting, median of
  rounds): **unresolved**. The machine ran at load average 20–40 this round and the same build measured 0.59× to
  1.34× upstream between runs, with upstream's own time moving 2×. Most of a balance is upstream's
  `measureTreeNode`, shared by both sides; the kernel's own loop is the same arithmetic, so parity is expected.
  Re-measure on a quiet machine before calling it either way.
- The first version returned early from `scheduleNode`; the compiler then turned the function into a `?:`
  chain and inlined `push` as an IIFE inside it, a closure allocated per push (issue below). Written as one
  `if` block with a `delta` local, `push` inlines as a statement and the build is 6 B smaller.

## Design rules for this lane

The brief's owner rules apply everywhere: int enums and flags, no string state inside, flat typed per-item data,
statically resolvable calls, no `JsValue` except at the WebGPU/WebXR/DOM/worker edges, and those as R12 syntax.
Three things are specific to this lane.

1. **Host API strings are tables, not state.** WebGPU (`GPUTextureFormat`, blend factors, load ops, feature
   names) and WebXR (`'immersive-vr'`, `'local-floor'`, handedness, hand-joint names) need strings at the call.
   Internally everything is the int enum; one `const string[]` per family is indexed at the call that builds a
   descriptor, and one reverse lookup exists only where the host hands a string back
   (`getPreferredCanvasFormat()`, the XR layer format, `inputSource.handedness`, `targetRayMode`).
2. **Public string constants stay public strings.** `XRTYPE_VR = 'immersive-vr'` and the like are upstream ABI
   (users compare and pass them). They are converted to the internal enum once, in the public setter or method
   (`xr.start(camera, type, space)`, `isAvailable(type)`), and back only for getters that return them.
3. **Workers run compiled code, not `Function.toString()`.** Upstream builds its sort workers from
   `SortWorker.toString()` (and the unified sorter the same way). Our output is mangled and shared, so a worker
   must be its own delivery entry (`gsplat-sort-worker.js`, `gsplat-unified-sort-worker.js`) compiled from a
   small `.lil` entry that owns the message edge and calls the kernel. That needs integrator support (request 1).

## WebGPU (`src/next/webgpu/`)

### Import graph, leaves first

- L0: `constants` (format table), `webgpu-utils`, `navigator-gpu`, `webgpu-debug`, `webgpu-vertex-buffer-layout`,
  `webgpu-dynamic-buffer`, `webgpu-query-set`, `webgpu-upload-stream`, `webgpu-draw-commands`, `webgpu-compute`,
  `webgpu-xr-bridge`, `webgpu-clear-renderer`.
- L1: `webgpu-buffer`, `webgpu-pipeline`, `webgpu-bind-group`, `webgpu-render-target`, `webgpu-resolver`,
  `webgpu-mipmap-renderer`, `webgpu-bind-group-format`, `webgpu-texture`, `webgpu-shader-processor-wgsl`,
  `webgpu-dynamic-buffers`, `webgpu-gpu-profiler`.
- L2: `webgpu-uniform-buffer`, `webgpu-vertex-buffer`, `webgpu-index-buffer`, `webgpu-compute-pipeline`,
  `webgpu-render-pipeline`, `webgpu-shader`.
- L3: `webgpu-graphics-device`.

No cycles. Outside dependencies are almost all `platform/graphics/*` (graphics lane): `graphics-device`,
`constants`, `bind-group(-format)`, `uniform-buffer(-format)`, `dynamic-buffer(s)`, `render-pass`, `render-target`,
`storage-buffer`, `texture-utils`, `texture-view`, `shader`, `blend-state`, `depth-state`, `stencil-parameters`,
`gpu-profiler`, `multi-sampled-texture-cache`, `primitive-utils`, `xr-bridge`, `debug-graphics`, three shader
chunks (`webgpu-clear`, `webgpu-mipmap(-3d)`, `webgpu-depth-resolve`); plus `core/debug`, `core/hash`,
`core/string-ids`, `core/math/math`, `core/secure-context-warning`, `scene/mesh-instance-storage`. Each impl class
is the backend half of a graphics-lane class (`WebgpuTexture` behind `Texture`, etc.), so the WebGPU slice
converts after, or together with, the graphics lane's device base and resource classes. Until then those are
external upstream imports.

### Data layout

- **Formats.** `PixelFormat` (int, graphics lane's enum) is the only texture format inside. `gpuTextureFormats`
  becomes `const string[]` indexed by it; add one internal value for `'depth24plus'`, which has no PIXELFORMAT.
  Checks such as `format === 'depth24plus-stencil8'`, `format.includes('stencil')` and the alpha-to-coverage
  `Set` of format strings become a `PixelFormat` property table (`hasStencil`, `isDepth`, `a2cCapable`,
  `isFloat32`) built as `const` bit flags.
- **Render pipeline cache.** Upstream's key is already a 20-word `Uint32Array` hashed with FNV-1a into
  `Map<u32, entry[]>`. We keep the key words (they are what makes the cache correct) and replace the bucket
  `Map` with an open-addressed table on `Int32Array` (hash → slot, slot → entry id, entry keys in one flat
  `Uint32Array` of 20 × capacity). The descriptor tables (topology, blend op/factor, compare, cull, front face,
  stencil op, index format) stay int-indexed `const string[]`. `_usesDepthBias` tests the PRIMITIVE int, not
  the topology string. **Fix to carry over carefully:** upstream creates a new `GPUShaderModule` on every
  pipeline miss (`getVertexShaderModule()` is not cached). The number of `createShaderModule` calls is
  observable in GPU call streams, so we match it first and file any change as an explicit decision.
- **Compute pipeline cache.** Same scheme, 3-word key.
- **Bind group format key** (upstream: a string such as `#1T:3-float-2d-false` interned through `StringIds`).
  Pack each entry into two ints (kind, binding, visibility, sample type, view dimension, multisampled, access)
  and hash the int words. `key` stays an int, as upstream exposes it to the pipeline key.
- **Render target key** (string of samples and format names, interned): pack `samples`, depth `PixelFormat`
  and up to 8 color `PixelFormat`s into ints and intern the int tuple.
- **Vertex buffer layout cache** (string key from `renderingHashString`): key on the `(renderingHash0,
  renderingHash1)` int pair. `gpuVertexFormats[type]` + `x${n}` becomes one precomputed `const string[]`
  indexed by `type * 8 + normalized * 4 + components`.
- **Sampler and view caches.** View key from 4 packed ints (base mip, mip count, base layer, layer count);
  sampler description from int address/filter modes, with `minFilter === 'linear'` tests done on the ints.
- **Enums.** `BufferBindingType {Uniform, Storage, ReadOnlyStorage}`, `StorageAccess {Read, Write, ReadWrite}`,
  `TextureDimension` (int, with upstream's public `TEXTUREDIMENSION_*` strings converted at the edge),
  `LoadOp`/`StoreOp` as bools, `DepthResolve {Sample0, Min, Max}`, `MipmapVariant {Box2D, Unfilterable2D,
  Gaussian2D, Box3D, Unfilterable3D}`, `GpuFeature` (about 30, a `flags`-style bitset of supported features
  plus a name table), `QueryKind {Timestamp, Occlusion}`.
- **Dynamic uniform buffers.** A page pool on parallel arrays (`GPUBuffer[]`, offset `Int32Array`, mapped
  `bool`), bump allocation with no `UsedBuffer` object per page, and a bind group per (page, byte size) in an
  int-keyed table instead of `Map<byteSize, BindGroup>`. `submit()` appends copy commands without `unshift`.
- **Frame path allocates nothing.** Upstream's release-mode `passEncoder.label = \`${name}-PassEncoder…\``
  becomes debug-only. Labels are observable in tools but not in pixels or the call stream the tests compare. The
  dirty-texture `Set.forEach` closure becomes an id array.

### WGSL shader processor

This lane owns `webgpu-shader-processor-wgsl.js`. The old `src/shader-processing/webgpu-shader-processor-wgsl.lil`
(JsValue-heavy, old language version) is replaced by `src/next/webgpu/shader-processor-wgsl.lil`; the graphics
lane, which owns the old directory, deletes the old file when ours is wired (request 3). Plan:

- One scan of the preprocessed source into a line table (`Int32Array` of start/end/kind), replacing the
  regex-plus-`substring` cutting that is O(n) per cut. Kinds: `Attribute`, `Varying`, `Uniform`, `Resource`,
  `Directive`, `Other`.
- `UniformLine` and `ResourceLine` become structs of ints: name as a source slice, `WgslType` enum (parsed once
  from the type token through a `const` name table), array size, `TexBase`, `SampleType`, `StorageAccess`,
  `PixelFormat`.
- Uniform renaming (`name` → `ub_x.name`) becomes one tokenizing pass over identifiers with an
  identifier → uniform index lookup, instead of one global RegExp per uniform (O(U × n)).
- Output must be **byte-identical** to upstream for the same inputs (`test/platform/graphics/webgpu/
  shader-processor-wgsl*.test.mjs` plus a differential over every shader the examples generate: compare
  `vshader`, `fshader` and the reflected formats).

### Hot-path benchmarks

`renderPipeline.get` hit and miss, `setBindGroup` plus dynamic UB alloc for 10k draws per frame, bind group
format and render target key construction, WGSL processing of the standard material variants. Node runs use the
`webgpu` npm package (Dawn) that `test/webgpu-device.mjs` uses; browser runs need a headless Chrome with WebGPU.
If the runner has none, logic tests run on Dawn in Node and the rendering check is recorded as pending.

## Gaussian splats (`src/next/gsplat/`)

### Import graph, leaves first

1. Leaves: `gsplat-data`, `gsplat-format`, `gsplat-streams`, `gsplat-resource-cleanup`, `gsplat-sog-blind`,
   `gsplat-sort-worker` (kernel done); unified `constants`, `gsplat-alloc-id`, `gsplat-asset-loader-base`,
   `gsplat-budget-balancer`, `gsplat-interval-data`, `gsplat-lod-colors`, `gsplat-lod-tree`, `gsplat-octree-node`,
   `gsplat-placement-state-tracker`, `gsplat-projector-constants`, `gsplat-sort-bin-weights`,
   `gsplat-unified-sort-worker`, `gsplat-world-state`, `gsplat-info`, `gsplat-frustum-culler`, `gsplat-renderer`,
   `gsplat-hybrid-renderer-scratch`; `framework/gsplat/gsplat-processor`.
2. `gsplat-compressed-data`, `gsplat-sog-data`, `gsplat-resource-base`, `gsplat-sorter`, `gsplat-octree`,
   `gsplat-placement`, `gsplat-varyings`, `gsplat-work-buffer-render-pass`, `gsplat-unified-sorter`.
3. `gsplat-resource`, `gsplat-compressed-resource`, `gsplat-sog-resource`, `gsplat-container`, `gsplat-instance`,
   `gsplat-octree.resource`, `gsplat-octree-instance`, `gsplat-work-buffer`, `gsplat-params`,
   `gsplat-interval-compaction`, `gsplat-projector`, `gsplat-quad-renderer`.
4. `gsplat-world`, `gsplat-hybrid-renderer`, `gsplat-shadow-renderer`.
5. `gsplat-manager`, then `gsplat-director`.
6. `components/gsplat/{gsplat-asset-loader, component, system}`.

The pure-data leaves (data, compressed data decode, budget balancer, interval data, LOD tree, world state, sort
bin weights, both sort kernels) need only `core/math` and `core/shape`, so they go first. Everything that
touches textures, storage buffers, compute, shader-material or mesh instances waits for the graphics, scene and
shaderlib lanes' classes, or imports them from upstream meanwhile.

Outside dependencies: graphics (`constants`, `texture(-utils)`, `render-target`, `storage-buffer`,
`upload-stream`, `compute`, `shader`, `bind-group-format`, `uniform-buffer-format`, `render-pass`,
`device-cache`, `blend-state`); scene (`constants`, `mesh(-instance)`, `graph-node`, `camera`, `picker-id`,
`renderer/shadow-renderer`, `graphics/{quad-render, render-pass-shader-quad, prefix-sum-kernel,
fisheye-projection, radix-sort/compute-radix-sort}`); shaderlib (`materials/shader-material`, `shader-utils`,
`shader-chunks`, the `gsplat` GLSL/WGSL chunks and collections); framework (`asset`, `asset-reference`,
`component`, `component-system`, the glb `khr-gaussian-splatting` extension); core (`math/*`, `shape/*`,
`event-handler`, `platform`, `path`, `tracing`, `numeric-ids`, `block-allocator`, `set-utils`, `hash`).

### Data layout

- **Splat columns.** `GSplatData` keeps its public `elements`/`properties` shape (`{name, count, properties:
  [{name, type, byteSize, storage}]}`, used by PLY consumers). Internally the loader resolves every column
  once into a `PlyCol` enum table (X, Y, Z, ROT0–3, SCALE0–2, FDC0–2, OPACITY, OPACITY_LINEAR, FREST0–71) of
  `Float32Array?` slots, so `getProp('x')`'s two linear searches per lookup and the 72 `f_rest_${i}` probes in
  `shBands` happen once. `calcMortonOrder` sorts packed 30-bit Morton codes in one `Uint32Array` with a counting
  sort instead of a `Map` of JS arrays. `SplatIterator` becomes index loops over the column table.
- **Compressed PLY.** Already flat (`chunkData` 12/18 floats per 256-splat chunk; `vertexData` 4 u32 per splat:
  position 11/10/11, rotation 2+10/10/10, scale 11/10/11, color 8888; `shData0-2` 16 B per splat). Decode stays
  scalar per splat, without Vec3/Quat temporaries.
- **Texture packing** (uncompressed resource): splatColor RGBA16F, transformA RGBA32U (f32 center bits plus two
  halfs), transformB RGBA16F, SH 11/10/11 in RGBA32U. One pass per splat writing straight into the texture
  arrays, `Float32Array`/`Uint32Array` aliases on one buffer for the f32 bits, and a table-driven half encoder;
  no `new Array(72)` scratch.
- **SOG.** Meta JSON is read once at the edge into ints and float arrays (`version`, codebooks into one
  `Float32Array`, blind fields into `BlindType` enum plus offset). Shader text for blind accessors is built
  once per field set.
- **Streams.** `StreamId` enum for the built-in streams (packedTexture, chunkTexture, shTexture0–2, splatColor,
  transformA/B, splatSH_*, means_l/u, quats, scales, sh0, sh_labels, sh_centroids, sogCodebook, dataColor,
  dataTransformA/B, dataCenter, pcId) with a `const string[]` for shader names; user streams
  (`addExtraStreams`, `GSplatProcessor`, `GSplatVaryings`) get ids after the built-ins, and their names stay
  strings because users pass them.
- **Work buffer.** Unchanged layout (COMPACT 20 B per splat, LARGE 32 B). Sub-draws as u32 ×4. The render-info
  cache key becomes an int hash of (format hash, work-buffer format hash, modifier hash, define bits) computed
  when one of them changes, and `getInputDeclarations()` runs on a cache miss only (upstream builds the shader
  text before every lookup).
- **Octree.** The typed SoA hierarchy stays. `nodes[].lods[]` (`{file: url, fileIndex, offset, count}`) becomes
  three `Int32Array`s indexed by `node * lodCount + lod`; file URLs live in one `string[]` indexed by file id and
  are read only by the loader. `placement.intervals: Map<node, Vec2>` becomes a node-indexed `Int32Array` pair
  with a stamp. The asset loader keys on file id; it is polled through a ready bitset instead of
  `getResource(url)` per pending file per update.
- **World state.** `GSplatInfo` per splat (BoundingBox, Mat4, three closures) becomes rows in parallel typed
  arrays indexed by splat slot; `prepareSortParameters` (upstream TODO) writes one `Float32Array` of 16 floats
  per placement, transferred to the worker.
- **Enums.** `SortCmd {AddCenters, RemoveCenters, Intervals, Sort}`, `SortKeyMode {Radial, LogDepth,
  DepthBins}`, `ProjectorVariant` flags (6 bits, replacing the `'lpfams'` template-string key), `BlindType {U8,
  U16, U24, U32, F16, F32, Unorm8, Unorm16}`, `StreamId`. Public string constants (`GSPLATDATA_LARGE =
  'large'`, `GSPLAT_BUDGET_TARGET = 'target'`, …) are converted at their setters
  (`GSplatParams.dataFormat`, `splatBudgetMode`).

### Workers

Both sorters (legacy `gsplat-sorter.js:88` and unified `gsplat-unified-sorter.js:61`) build their worker from
`Function.toString()` (the unified one also injects `GSplatSortBinWeights.toString()`), launched through a Blob
URL in browsers and `new Worker(src, {eval: true})` in Node. Ours are compiled worker entries (request 1) with a
typed protocol: an int command plus flat buffers (centers, intervals, a `Float32Array` of sort parameters per
placement) instead of arrays of objects with Vec3s that are structured-cloned on every sort. The messages are
internal (the worker is not public), so the protocol is ours to choose; the results (`order`, `count`) and the
`sorted`/`gsplat:sorted` events stay as upstream.

### Hot paths

- CPU sort (both kernels): flat typed loops, no closures or result objects per sort.
- `GSplatManager.sortCpu`: upstream allocates per splat per sort (2 Vec3s and 2 arrays); ours writes into one
  reused `Float32Array`.
- `GSplatDirector.update`: `Map.forEach` closures over cameras and layers become arrays indexed by
  camera/layer slot.
- `applyWorkBufferUpdates`: per-splat Mat4 compare without closures; the SH color-update test inverts only when
  the transform changed.
- Hybrid renderer: the ~25-field `projector.dispatch({...})` literal becomes a reused uniform block written
  field by field.

## XR (`src/next/xr/`)

### Import graph, leaves first

- L0: `constants`, `xr-finger`, `xr-joint`, `xr-anchor`, `xr-plane`, `xr-mesh`, `xr-tracked-image`,
  `xr-hit-test-source`, `xr-dom-overlay`, `xr-view` (needs `scene/render-view`, `Texture` and the bridge).
- L1: `xr-hand`, `xr-anchors`, `xr-plane-detection`, `xr-mesh-detection`, `xr-image-tracking`,
  `xr-light-estimation`, `xr-hit-test`, `xr-views`.
- L2: `xr-input-source`. L3: `xr-input`.
- L4: `webgpu-xr-bridge` (with the graphics lane's `platform/graphics/xr-bridge.js` facade), then `xr-manager`.

Outside dependencies: `core/event-handler` (every class but four), `core/platform`, `core/math/*`,
`core/shape/ray`, `core/time`, `core/debug`, `core/secure-context-warning` (integrator); `scene/render-view`
(scene lane); `platform/graphics/{texture,constants,xr-bridge}` (graphics lane).

### Data layout

- **Enums** (internal; the public constants stay strings): `XrType {Inline, Vr, Ar}`, `XrSpace {Viewer, Local,
  LocalFloor, BoundedFloor, Unbounded}`, `XrTargetRay {Gaze, Screen, Pointer}`, `XrEye {None, Left, Right}` and
  `XrHandedness {None, Left, Right}` (two enums: their strings coincide but they are different families),
  `XrTrackable {Point, Plane, Mesh}`, `XrDepthUsage {Cpu, Gpu}`, `XrDepthFormat {L8A8, R16U, F32}`,
  `HandJoint` (25 values in WebXR order, with a `const string[25]` of joint names), and `XrFeature`
  flags (`camera-access`, `depth-sensing`, hit test, anchors, planes, meshes, image tracking, light estimation,
  DOM overlay, hand tracking).
- **Availability.** `_available[type]` becomes a `bool[3]` indexed by `XrType`. The `available:<type>` event
  name is built from the public string at fire time, as upstream does.
- **Hands.** One `Float32Array(25 × 8)` per hand (position 3, rotation 4, radius 1) filled from
  `getJointPose`, plus a `Float32Array(25 × 16)` of local matrices computed lazily. `XrJoint` objects (public:
  `hand.joints`, `getJointById`) become views that read the hand's arrays by joint index. `getJointById(string)`
  maps the string to `HandJoint` once. The 6 string lookups per frame for the ray become constant indices.
- **Views.** A fixed array indexed by `XrEye` instead of the per-frame `Map` keyed by eye string. The per-frame
  `_indexTmp` Map, `for…of` iterators and `indexOf` go away. CPU depth uploads reuse one `Uint8Array` view per
  view when the buffer is unchanged.
- **Tracked sets** (planes, meshes, anchors, images). Upstream keeps a `Map` keyed by the WebXR object and
  iterates it every frame. The host object is the only identity WebXR gives us, so a `Map<JsValue, int>` from
  host object to dense id stays at the edge, and the per-frame work runs over the dense arrays. Image tracking's
  per-frame `index = {}` goes away.
- **Input sources.** Grip/ray/velocity state as flat floats on the source. Hit-test sources keep one result
  callback per source (upstream registers a closure per source, and the call order is public), dispatched
  without per-frame closures.

### Events (public; order is kept exactly)

The manager fires `available`(type, bool) then `available:<type>`; `start` after the reference space resolves;
`end` before state resets; `update`, `error`, `visibility:change`, `frameratechange`. Subsystems subscribe to the
manager's start/end in constructor order (hitTest, imageTracking, planeDetection, meshDetection, input,
lightEstimation, anchors, views) and so run before user handlers. Input events fire on the `XrInputSource` first,
then on `XrInput`. Hands fire `tracking`/`trackinglost`; emulated squeeze fires `squeezestart`, then `squeeze` and
`squeezeend` on release. The rest (hit test, planes, meshes, anchors, images, light estimation, views) are listed
in the upstream survey and are tested through the upstream suite's `fake-webxr.mjs`.

## Internal API other lanes may call natively

Nothing is wired yet. Planned, so other lanes can design against it:

- `src/next/webgpu`: `WebgpuGraphicsDevice` (a `GraphicsDevice` subclass; graphics lane owns the base), and the
  impl classes the graphics lane's resource classes create through `device.create*Impl()`. Native call surface:
  `gpuTextureFormat(PixelFormat) -> string`, `pixelFormatFromGpu(string) -> PixelFormat`.
- `src/next/gsplat`: `SplatSorter` (sort kernel, above); `GSplatComponent`/`GSplatComponentSystem` for the
  components lane's system registry; the shader-lib side (`gsplat` chunks) stays with the shaderlib lane.
- `src/next/xr`: `XrManager` for `AppBase` (framework lane): `app.xr.update(frame) -> bool`, `xr.active`,
  `xr.views`; `XrView` extends scene's `RenderView`.

## Test, differential and benchmark plan

- **Upstream tests touching this scope** (redirected with this lane's files):
  - WebGPU: `test/platform/graphics/webgpu/*` (19 files: navigator-gpu, bind-group-format, buffer,
    context-restore, debug, destroy, draw-commands, pipeline-binding, read-buffer, recovery-destroy,
    render-pipeline, render-target, resolver, scissor, shader-processor-wgsl(-compute), texture, upload-stream,
    vertex-buffer-binding, xr-bridge), plus `platform/graphics/{buffer-upload, compute-dispatch-threads,
    gpu-profiler, graphics-device-create, primitive-count, resource-counts, shader-processor-material-uniforms,
    shader-processor-view-textures, shader-screen-size}`, `scene/renderer/view-uniform-*`,
    `scene/shader-lib/standard-texture-bias`.
  - gsplat: `framework/components/gsplat/{component, gsplat-asset-loader, system}`,
    `framework/handlers/{gsplat-handler, container-handler}`, `framework/parsers/{gsplat-lcc2, sog}`,
    `scene/{gsplat-sog-data, gsplat-sog-v3, gsplat-sorter}`, `scene/gsplat-unified/*` (14 files).
  - XR: `framework/xr/*` (8 files, with `fake-webxr.mjs`), `framework/application.test.mjs`,
    `framework/input/element-input.test.mjs`.
- **Differential** (bit-exact, seeded): splat sort (done), unified sort worker, SOG/compressed decode and
  texture packing, PLY parse into `GSplatData`, octree LOD selection and budget balancing, WGSL processor output
  over the examples' shaders, pipeline/bind-group/render-target keys, XR hand joint math under
  `fake-webxr.mjs` poses.
- **Rendering/UX**: the splat examples (`gaussian-splatting/*`) and compute examples on WebGPU in headless
  Chrome, screenshots and GL/GPU call streams against upstream; WebGL2 for the splat examples as well. XR has
  no headless device: logic through `fake-webxr.mjs`, plus a WebXR emulator run if one is available.
- **Benchmarks** (`benchmarks/lanes/next/`): splat sort (done), unified sort, splat data packing and texture
  upload, octree LOD/culling per frame, pipeline cache hit/miss, dynamic UB alloc, WGSL processing.

## Requests to the integrator

1. **Worker delivery entries.** The splat sorters run in workers that upstream creates from
   `SortWorker.toString()`. `src/next/gsplat/sort-worker.lil` now exists and builds as a bare script
   (`--target js --format bare`, one free name `myself`); the unified one follows. The package build needs to
   compile each as its own bare script and embed the text as a `const` string the main bundle turns into a
   `Blob` URL (or `new Worker(src, {eval: true})` in Node); upstream ships one file, so the string is the closer
   match. Until then the lane's shell wraps the script in `new Function('myself', script)`.
2. **Shared enums this lane needs from the constants modules:** `PixelFormat`, `TextureDimension` (int, with
   the public strings at the edge), `SampleType`, `ShaderStage` flags, `UniformType`, `PrimitiveType`, blend/
   compare/cull/stencil enums, `BufferUsage` flags, `DeviceType`; gsplat constants
   (`scene/constants.js` GSPLAT_*); `framework/xr/constants.js` (this lane can write that one if you prefer).
3. **Old shader-processing WGSL file.** Tell the graphics lane that `src/next/webgpu/shader-processor-wgsl.lil`
   replaces `src/shader-processing/webgpu-shader-processor-wgsl.lil`.
4. **Lane build config.** Until `config/lanes/next.toml` exists, this lane builds kernels with
   `scripts/lanes/next/kernel.toml` (effort 4) into `.tmp/lane-next/`.
5. **`test-upstream` lane option.** Until `scripts/test-upstream.mjs` can redirect one lane's files, the lane runs
   `scripts/lanes/next/test-upstream-lane.mjs` (baseline vs redirected, gsplat tests). Note for the option:
   upstream's `test/fixtures.mjs` listens on port 3210, so two lanes running mocha at once fail with
   `EADDRINUSE` (seen this round); the runner needs a lock like the compiler's. Round 4: the graphics lane's
   mocha held the port, mocha wrote no report and the lane runner read the previous run's stale report. The
   lane runner now deletes each report first, waits for the port to be free, and fails without a report;
   `scripts/test-upstream.mjs` should do the same.
6. *(Done in main round 4: the enum is `XrHandedness`; `XrHand` is public from round 8.)* **`XrHand` name clash.** `src/constants/xr.lil` exports an enum named `XrHand`; upstream's public
   `XrHand` is the class (`framework/xr/xr-hand.js`). Rename the enum (e.g. `XrHandedness`) so the lane can
   export the class.
7. **Internal names for the redirect.** `GSplatBudgetBalancer`, `XrMesh` (and soon `XrHand`) are internal; the
   lane exports them from its barrel, `lane-entry.mjs` drops them from the package, so the redirect serves the
   upstream originals for them. That is fine for tests; just noting the converted modules are dead in the
   package until a converted caller imports them natively.
8. *(Done: lane builds are `.tmp/lane-<l>.mjs`.)* **Lane build output depth.** `node scripts/build.mjs --lane <l>` writes `.tmp/lanes/<l>.mjs`, whose
   `../upstream/engine/...` externals do not resolve (they point at `.tmp/upstream`). Write lane builds one
   directory below the root (e.g. `test-output/lanes-<l>.mjs`) or rewrite the external paths on copy.

9. *(Done: `src/externs.lil` orders every extern first; XrView/XrViews extend the native RenderView and are wired
   since round 8.)* **XrView needs its foreign imports first in the entry.** `xr-view.lil` extends upstream `RenderView` (through
   `xr-view.host.js`, issue 10's global workaround) and creates upstream `Texture`s (`import extern`). Wired into
   the barrel, the package build fails with "a foreign module must evaluate after a source initializer"
   (compiler issue 18), as shaderlib's did. Either import a `src/next/upstream.lil` (this lane would write it)
   at the top of `src/playcanvaslil.lil` like `./shaderlib/upstream.lil`, or merge the scene lane's native
   `RenderView` (converted on `lane/scene`) and graphics `Texture`, after which XrView needs no foreign module.
   Until then `xr-view.lil`/`xr-views.lil` stay unwired.
10. **Publish `NumericIds`** (core, integrator) or give it a `defMethod`'d `get`: the lane's `GsplatAllocId`
    instance loses `get` to property mangling. Round 8: an entry that re-exports `NumericIds` with `export constructor`
    keeps `get` (the slice does); the barrel does it in `alloc-id.lil`, which the entry must also re-export.
11. **Graphics: `getPrimitiveCount` is int** and wraps above 2^31 for uint32 indirect counts;
    `src/next/webgpu/draw-commands.lil` counts in float locally. Tell the graphics lane.
12. **Text element test in dev builds (round 8, resolved):** "TextElement never computes a NaN text mesh bounding
    box" failed on the merged dev lane build before the latest merge and passes now; noting it in case it returns
    (it patches `BoundingBox.prototype.compute`, which a direct native call bypasses).

13. **Retained-bytes ceiling for lane builds.** `node scripts/build.mjs --lane next` fails with
    `Candidate(Budget(MemoryExhausted(Baseline)))` at the CLI's default 256 MB since round 9. Pass
    `--retained-bytes` (the scene lane uses 4 GiB) from build.mjs; the lane wraps lilc meanwhile
    (`scripts/lanes/next/lilc-big`).
14. **Graphics: export `calcDispatchSize`** from `src/graphics/compute.lil`; `interval-compaction.lil` calls it
    through `(Compute as JsValue)` until then. Native `UniformFormat` stores 0 where upstream has NaN for an invalid
    uniform (cache key `:0` vs `:NaN`), and native Texture height for 0 elements is 0 (upstream NaN).

15. **Graphics: `getViewBindGroupFormat(device, BindBaseFormat[])`.** Upstream's view group also takes the mesh
    instance storage buffer (the WGSL processor passes it), but `src/graphics/view-bind-group-format.lil` types the
    list `BindTextureFormat[]`; the WGSL processor passes its list through `as JsValue as BindTextureFormat[]`
    until then (only common fields are read).

## Compiler issues

- **Round 9:** `match` has no or-patterns (`A, B => x`: "expected `=>` after match pattern"). `int? i = m.get(k);
  if (i == null) continue; use(i);` does not narrow after `continue` (early return does), nor after assignment.
  `strip_debug = true` drops calls to `debug void` functions in the development slice build while `debugAssert`
  stays. A class cannot contain `debug` methods. A `defMethod`/`defAccessor` facade on a class prototype silently
  replaces a class method of the same name (infinite recursion; renamed the methods). An expression-`if` arm is
  emitted as an immediately-invoked function (`decodeSogOpacity`). No way to iterate `Map.values()`.
  Expression-`if` has no `else if` chain.

- No `final` modifier, and no conditional expression where the operand is parenthesised:
  `float d = ((i & 1) != 0 ? a : b) * dx;` fails with "expected `)`" at the `?`. Worked around with a helper
  function. Minimal repro: `float f(int i, float a, float b) { return ((i & 1) != 0 ? a : b) * 2.0; }`.
- `Math.log2` is not in the catalog; declared through an `extern class MathHost { pure float log2(float); }`
  as nanoid's port does.

- **No `?:` conditional at all** in the current compiler (`3cbdfd53`): `int a = p > 0 ? p : 1;` fails with
  "expected `;` after statement"; expression-`if` works (`int a = if (p > 0) { p } else { 1 };`) and lowers to
  `?:`. If `?:` is meant to be gone, `docs/language.md` should say so; it does not mention either.
- **Statement `match` arms cannot be blocks**: `match (k) { K.A => { r = 1; } K.B => { r = 2; } }` fails with
  "expected `:` after record key" (the block parses as a record literal). Worked around with an `if` chain.
- **`.buffer` is typed `ArrayBuffer | SharedArrayBuffer`, which the typed-array constructors refuse**:
  `Float32Array f = new Float32Array(1); Int32Array i = new Int32Array(f.buffer);` fails ("expects an `int`,
  `ArrayBuffer`, or `SharedArrayBuffer`, found `ArrayBuffer | SharedArrayBuffer`"). Worked around by allocating
  the `ArrayBuffer` first and viewing it twice.
- **`int` has no `min`/`max`** (float has): `pairs.max(1)` fails with "int has no member `max`".
- **Codegen: inlined constructor keeps field defaults next to the init values**: a `SortBinWeights` field
  initialised by `new SortBinWeights()` emits `{weights:new Float32Array(0),…,lastBucketCount:0,weights:new
  Float32Array(64),…}`, one dead allocation and the keys twice (≈80 raw bytes here).
- **C-W1 Codegen: a single class instance in an application is not dissolved into locals.** The sort worker
  script holds one `SortWorkerState` and one `SplatSorter` for its whole life; every field access stays a
  mangled property read (`a.c`, `a.e`, 11 fields) where upstream's closure keeps them as locals. Costs about
  130 B brotli of the 173 B loss vs upstream's minified `SortWorker` (above). Repro: `class S { int n = 0;
  void bump() { this.n++; } } S s = new S(); extern JsValue myself; myself.addEventListener("message",
  (JsValue m) => s.bump());` built `--target js --format bare` keeps `s.n`.
- **Codegen: an object literal converted to `JsValue` gets `__proto__:null`**: `{ order: b, count: c } as
  JsValue` emits `{__proto__:null,order:b,count:c}`. Upstream's reply has `Object.prototype` (observable on an
  in-thread port: `reply.hasOwnProperty` throws; a real worker's structured clone hides it), and it costs 15 raw
  bytes. Repro: `extern JsValue sink; void f(int c) { sink.postMessage({ count: c } as JsValue); }`.
- **Codegen: `-Infinity` is emitted as `-(1/0)`** (6 times in the worker; `-1/0` is the same value, 2 bytes
  shorter each).
- **Codegen: index arithmetic keeps `|0` on every product and sum** (85 in the 4 KB worker, e.g.
  `b[(c*3|0)+1|0]`), where the operands are small non-negative ints bounded by a typed-array length.
- **No `final` modifier** still (round 3, compiler `2a3ed25d`: `final class` is a parse error); classes stay
  plain.
- **Codegen: `x + 0` index offsets are kept**: with `const int PARAM_DIR_X = 0;`, `params[o + PARAM_DIR_X]`
  emits `b[n+0]`.

- **Codegen: a single-use method inlined into a `?:` chain becomes an IIFE** (a closure allocated per call on a
  hot path). Repro (`kernel.toml`, effort 4 and 16): `class H { int n = 0; Int32Array a = new Int32Array(4);
  void push(int v) { int i = this.n; this.n = i + 1; while (i > 0) { if (this.a[i - 1] <= v) break;
  this.a[i] = this.a[i - 1]; i--; } this.a[i] = v; } } float schedule(H h, int x) { if (x == 0) return 0.0;
  if (x > 5) return 1.0; h.push(x); return 0.0; }` emits `b>5?1:(((a,b)=>{let c=a.n;…})(a,b),0)`. It should
  stay a statement `if` chain (or call a hoisted function). Worked around in `budget-balancer.lil`.
- **Codegen: `for (K k, V v of map)` with an unused key emits a dead `d[0];`** and iterates entries
  (`for(let d of a){d[0];b=b+d[1]}`); with the key unused it could iterate `m.values()`. Repro:
  `float total(Map<JsValue, float> m) { float t = 0.0; for (JsValue k, float v of m) t += v; return t; }`.
- **Arrays have no `clear()`, maps no `values()`**: `instances.clear()` fails with "array has no member
  `clear`"; `m.values()` with "map has no member `values`". `instances.length = 0` works. `docs/language.md`
  §8 spells map iteration `for (k, v of map)`, but the checker requires typed names `for (K k, V v of map)`.
- **Mangling: a dissolved private class's fields stay long property names** (`this.state={instances:[],
  heapKey:…,heapSize:0}` with `[mangle] properties = true`): `CutState` is module-private and never escapes,
  yet `heapKey`/`heapInst`/`heapNode`/`heapSize`/`instances` keep their names (≈60 raw bytes here).

- **A class that is not published but is returned from a published method loses its method names** (round 6,
  `GSplatData.createIter` -> `SplatIterator.read`; 5 upstream tests failed with "iter.read is not a function").
  R6 says a value crossing a declared boundary is reflected; the returned instance is not. Repro: `class It {
  int n = 0; void read(int i) { this.n = i; } } export class D { It make() { return new It(); } } export
  constructor D;` with `[mangle] properties = true`: `new D().make().read` is undefined. Workaround: rename the
  method and install the public name with `defMethod(proto, "read", ...)`. A same-named prototype install recurses
  forever (the class method keeps the name `read` once a `defMethod` names it).
- **`.length` on a `JsValue` is typed `float`**, so `x.length as int` is refused ("`as` views a `JsValue` as a type,
  found `float`"); `x.length.toInt()` works. Other members (`x.byteLength as int`) are `JsValue`.
- **A nullable local is not narrowed after `if (v == null) continue;`** (it is after `return`): `XrEye? e =
  f(); if (e == null) continue; int k = e.abi;` fails with "type `XrEye?` has no member `abi`". Worked around
  with `if (e != null) { ... }`.
- **Hex literals above `0x7fffffff` are refused** for `int` ("integer literal is outside the signed 32-bit
  range"): `x & 0xff0000ff` (Morton bit spreading). Worked around with an equivalent mask (`0x030000ff`, the high
  bits are 0 there); upstream's spelling should be accepted as the int32 bit pattern.

- **`x >>> 0` is typed `int` and emits `x>>>0|0`**, which wraps back to signed: unsigned 32-bit values need
  `float(x) + 4294967296.0` for negatives (`unsigned()` in `query-set.lil`, `draw-commands.lil`). Repro:
  `float f(int x) { return float(x >>> 0); }` returns -1 for `-1`. Uint32Array elements read as `int` the same way.
- **`int[]` has no `sort`** ("array has no member `sort`"); `(a as JsValue).sort(cmp)` works.
- **R3 counts a lambda capturing `this` as an observation**: a field assigned after `device.on("x", () =>
  this.f())` in `init` needs an explicit initializer.
- **Issue 20, smaller repro (round 8, gsplat resources):** a `sealed` base with one `virtual` method
  (`export sealed class Base { int n = 0; init() {} virtual int value() { return 1; } void destroy() { queue(this); } }`),
  a subclass in another file overriding it, a third file importing the base (`queue`/`total` over `Base[]`), and
  any one `import extern { Mesh } from "./mesh.js";` in the entry: the dispatch tag's `let a` is emitted at the end
  of the bundle and loading throws `ReferenceError: Cannot access 'a' before initialization`. Without the extern
  the program loads. Workaround in `gsplat-resource-base.lil`: not sealed, a `ResourceKind` int enum and `match`.

## Integrator notes

- **Round 5 (integrator), merged `ce18aeb`.** Clean merge; suite unchanged with the lane's files redirected.
  Request 6 is done: the constants enum is `XrHandedness` (`src/constants/xr.lil`), so `XrHand` the class can go
  in your barrel. Request 8: lane builds are `.tmp/lane-<lane>.mjs`, one level below the root.
- **29 Nov, round 4: merged `8fdef5b`** (17 XR classes). `src/constants/xr.lil`'s enum is now `XrHandedness`
  (`xrHandednessAbi`/`xrHandednessFrom`), so the class `XrHand` can be exported (your request 6). Internal names
  (`GSplatBudgetBalancer`, `XrMesh`) now reach the test build (`src/playcanvaslil-internal.lil`, request 7); the
  published package still drops them. Lane builds are `.tmp/lane-next.mjs`.
- Round 6 (30 Nov): `src/next/xr/xr-view.lil` takes graphics' native `Texture` (its `import extern` put a second
  upstream `Texture` closure in the package through `src/externs.lil`). Your tip `4f1a8cb` is marked WIP
  (interrupted), so it was not merged; merge `main` and commit a green tip.
- **30 Nov, round 8: merged `f025753`.** Conflict in `xr/xr-view.lil` (header comment only) resolved to `main`. Integrator switched `gsplat/upstream-octree.lil` `UploadStream` to graphics' native class. Package externs are now 6: frame-pass grabs, `QuadRender`, `RenderPassShaderQuad`, `SortWorker` (request 1: bare worker delivery is still open), view-textures.
