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
| WebGPU | 30 | 0 | 0 | design below |
| gsplat (scene, unified, framework, component) | 53 | 0 | 0 | sort kernel written, bit-exact and faster (below); not wired |
| XR | 21 | 0 | 0 | design below |

Main has no lane scaffolding yet (no `src/next/index.lil`, no shared constant enums, no lane config), so nothing
is wired into exports. The kernel below is a leaf with no cross-lane imports.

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

Still to do: the worker entry (message edge; see "Workers" below) and `GSplatSorter`, then run
`test/scene/gsplat-sorter.test.mjs` redirected.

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
   `SortWorker.toString()`. We need delivery entries for `src/next/gsplat/sort-worker.lil` and
   `src/next/gsplat/unified-sort-worker.lil` in the package build, plus a way for the main bundle to get each
   worker's code (a URL next to the bundle, or the compiled worker text as a `const` string the main bundle
   turns into a `Blob` URL; upstream ships one file, so the string is the closer match).
2. **Shared enums this lane needs from the constants modules:** `PixelFormat`, `TextureDimension` (int, with
   the public strings at the edge), `SampleType`, `ShaderStage` flags, `UniformType`, `PrimitiveType`, blend/
   compare/cull/stencil enums, `BufferUsage` flags, `DeviceType`; gsplat constants
   (`scene/constants.js` GSPLAT_*); `framework/xr/constants.js` (this lane can write that one if you prefer).
3. **Old shader-processing WGSL file.** Tell the graphics lane that `src/next/webgpu/shader-processor-wgsl.lil`
   replaces `src/shader-processing/webgpu-shader-processor-wgsl.lil`.
4. **Lane build config.** Until `config/lanes/next.toml` exists, this lane builds kernels with
   `scripts/lanes/next/kernel.toml` (effort 4) into `.tmp/lane-next/`.

## Compiler issues

- No `final` modifier, and no conditional expression where the operand is parenthesised:
  `float d = ((i & 1) != 0 ? a : b) * dx;` fails with "expected `)`" at the `?`. Worked around with a helper
  function. Minimal repro: `float f(int i, float a, float b) { return ((i & 1) != 0 ? a : b) * 2.0; }`.
- `Math.log2` is not in the catalog; declared through an `extern class MathHost { pure float log2(float); }`
  as nanoid's port does.

## Integrator notes

(none yet)
