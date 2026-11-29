# playcanvaslil port status

Upstream: `playcanvas@2.24.3` (`playcanvas/engine` tag `v2.24.3`), submodule `upstream/engine`.
Scope: every `src/**/*.js` file reachable from `src/index.js` (1,390 exports, listed in
`test/upstream-exports.json`). Regenerate with `npm run status`; statuses and evidence are kept across runs.

Phases: 1 = core runtime + WebGL2 + framework + extras + deprecated; 2 = `src/platform/graphics/webgpu`;
3 = gaussian splatting (`*gsplat*`) and XR (`src/framework/xr`).
Statuses: `todo` (upstream JS), `converted` (LilScript, upstream tests redirected and green),
`verified` (converted + differential tests + rendering suite).

| Phase | verified (files / bytes) | converted | todo | total |
| --- | ---: | ---: | ---: | ---: |
| 1 | 40 / 500,802 | 407 / 3,125,280 | 737 / 4,430,661 | 1184 / 8,056,743 |
| 2 | 0 / 0 | 0 / 0 | 30 / 382,338 | 30 / 382,338 |
| 3 | 0 / 0 | 30 / 234,610 | 147 / 1,024,003 | 177 / 1,258,613 |
| total | 40 / 500,802 | 437 / 3,359,890 | 914 / 5,837,002 | 1391 / 9,697,694 |

Per lane (owners in `scripts/lib/lanes.mjs`; lane rows come from `docs/lanes/<lane>.status.json` on `main`):

| Lane | verified | converted | todo | total |
| --- | ---: | ---: | ---: | ---: |
| graphics | 0 / 0 | 89 / 730,119 | 7 / 215,837 | 96 / 945,956 |
| shaderlib | 33 / 395,530 | 0 / 0 | 531 / 948,040 | 564 / 1,343,570 |
| scene | 0 / 0 | 49 / 400,879 | 54 / 828,614 | 103 / 1,229,493 |
| components | 0 / 0 | 50 / 814,411 | 12 / 435,875 | 62 / 1,250,286 |
| framework | 0 / 0 | 35 / 199,607 | 128 / 1,028,886 | 163 / 1,228,493 |
| extras | 7 / 105,272 | 106 / 436,062 | 107 / 1,174,189 | 220 / 1,715,523 |
| next | 0 / 0 | 28 / 228,281 | 74 / 1,180,286 | 102 / 1,408,567 |
| integrator | 0 / 0 | 80 / 550,531 | 1 / 25,275 | 81 / 575,806 |

| Upstream file | Phase | Source bytes | Status | Evidence | Lane |
| --- | ---: | ---: | --- | --- | --- |
| `src/core/array-utils.js` | 1 | 370 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/block-allocator.js` | 1 | 24,558 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/constants.js` | 1 | 3,574 | converted | upstream suite (redirected) | integrator |
| `src/core/core.js` | 1 | 1,213 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/debug.js` | 1 | 6,159 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/event-handle.js` | 1 | 3,206 | converted | upstream suite; diff events+tags 249,489 checks | integrator |
| `src/core/event-handler.js` | 1 | 13,156 | converted | upstream suite; diff events+tags 249,489 checks | integrator |
| `src/core/guid.js` | 1 | 608 | converted | upstream suite (redirected) | integrator |
| `src/core/hash.js` | 1 | 1,304 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/indexed-list.js` | 1 | 2,499 | converted | upstream suite (redirected) | integrator |
| `src/core/map-utils.js` | 1 | 1,185 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/math/bit-packing.js` | 1 | 2,164 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/math/blue-noise.js` | 1 | 6,608 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/math/color.js` | 1 | 14,848 | converted | upstream suite; diff 60,130 checks | integrator |
| `src/core/math/constants.js` | 1 | 479 | converted | upstream suite; diff via curve | integrator |
| `src/core/math/curve-evaluator.js` | 1 | 6,732 | converted | internal; diff via curve+curve-set | integrator |
| `src/core/math/curve-set.js` | 1 | 9,692 | converted | upstream suite; diff curve+curve-set 265,953 checks | integrator |
| `src/core/math/curve.js` | 1 | 8,342 | converted | upstream suite; diff curve+curve-set 265,953 checks | integrator |
| `src/core/math/float-packing.js` | 1 | 3,594 | converted | upstream suite; diff float-packing+kernel 600,241 checks | integrator |
| `src/core/math/kernel.js` | 1 | 2,239 | converted | upstream suite; diff float-packing+kernel 600,241 checks | integrator |
| `src/core/math/mat3.js` | 1 | 12,105 | converted | upstream suite; diff 60,044 checks | integrator |
| `src/core/math/mat4.js` | 1 | 41,217 | converted | upstream suite; diff 66,085 checks | integrator |
| `src/core/math/math.js` | 1 | 11,617 | converted | upstream suite (redirected); diff vec3+math 58,859 checks | integrator |
| `src/core/math/quat.js` | 1 | 30,746 | converted | upstream suite; diff 60,072 checks | integrator |
| `src/core/math/random.js` | 1 | 4,453 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/math/vec2.js` | 1 | 25,753 | converted | upstream suite; diff 45,110 checks | integrator |
| `src/core/math/vec3.js` | 1 | 27,006 | converted | upstream suite (redirected); diff vec3+math 58,859 checks | integrator |
| `src/core/math/vec4.js` | 1 | 24,185 | converted | upstream suite; diff 40,087 checks | integrator |
| `src/core/numeric-ids.js` | 1 | 411 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/object-pool.js` | 1 | 1,864 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/path.js` | 1 | 6,887 | converted | upstream suite; diff shapes-core | integrator |
| `src/core/platform.js` | 1 | 4,273 | converted | upstream suite (redirected) | integrator |
| `src/core/preprocessor.js` | 1 | 30,000 | converted | upstream suite with this file redirected: 4,815 tests, 0 differences from test/upstream-baseline.json; test/lanes/graphics/preprocessor.differential.mjs: seeds 1 (20k), 3 (50k), 7 (200k), 0 failures; benchmarks/lanes/graphics/preprocessor.bench.mjs: 1.20-1.73x faster | graphics |
| `src/core/read-stream.js` | 1 | 3,834 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/ref-counted-cache.js` | 1 | 1,660 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/ref-counted-key-cache.js` | 1 | 2,855 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/ref-counted-object.js` | 1 | 557 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/secure-context-warning.js` | 1 | 824 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/set-utils.js` | 1 | 741 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/shape/bounding-box.js` | 1 | 17,828 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/bounding-sphere.js` | 1 | 4,663 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/frustum.js` | 1 | 13,461 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/oriented-box.js` | 1 | 4,658 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/plane.js` | 1 | 5,045 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/ray.js` | 1 | 2,794 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/shape/tri.js` | 1 | 4,254 | converted | upstream suite; diff shapes-core 6,482 checks | integrator |
| `src/core/sort.js` | 1 | 550 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/sorted-loop-array.js` | 1 | 4,427 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/string-ids.js` | 1 | 655 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/string.js` | 1 | 7,579 | converted | upstream suite; diff shapes-core | integrator |
| `src/core/tags-cache.js` | 1 | 4,406 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/tags.js` | 1 | 7,742 | converted | upstream suite; diff events+tags 249,489 checks | integrator |
| `src/core/time.js` | 1 | 359 | converted | internal; core upstream suite 829/829 | integrator |
| `src/core/tracing.js` | 1 | 2,315 | converted | upstream suite (redirected) | integrator |
| `src/core/uri.js` | 1 | 4,883 | converted | upstream suite; diff shapes-core | integrator |
| `src/core/wasm-module.js` | 1 | 7,035 | converted | internal; core upstream suite 829/829 | integrator |
| `src/deprecated/deprecated.js` | 1 | 14,970 | todo |  | extras |
| `src/extras/effects/auto-exposure/auto-exposure-effect.js` | 1 | 15,100 | todo |  | extras |
| `src/extras/effects/auto-exposure/auto-exposure-metering.js` | 1 | 1,518 | todo |  | extras |
| `src/extras/effects/auto-exposure/glsl/compose-ps.js` | 1 | 2,130 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/glsl/histogram-ps.js` | 1 | 1,688 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/glsl/meter-ps.js` | 1 | 2,265 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/glsl/sum-ps.js` | 1 | 491 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/passes/frame-pass-luminance-histogram.js` | 1 | 9,229 | todo |  | extras |
| `src/extras/effects/auto-exposure/passes/render-pass-histogram-step.js` | 1 | 3,076 | todo |  | extras |
| `src/extras/effects/auto-exposure/wgsl/compose-ps.js` | 1 | 2,282 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/wgsl/histogram-ps.js` | 1 | 1,798 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/wgsl/meter-ps.js` | 1 | 2,489 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/auto-exposure/wgsl/sum-ps.js` | 1 | 603 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/bloom/bloom-effect.js` | 1 | 6,124 | todo |  | extras |
| `src/extras/effects/bloom/glsl/compose-ps.js` | 1 | 458 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/bloom/passes/frame-pass-bloom.js` | 1 | 8,142 | todo |  | extras |
| `src/extras/effects/bloom/wgsl/compose-ps.js` | 1 | 574 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/cas/cas-effect.js` | 1 | 2,230 | todo |  | extras |
| `src/extras/effects/cas/glsl/compose-ps.js` | 1 | 1,947 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/cas/wgsl/compose-ps.js` | 1 | 2,226 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/color-enhance/color-enhance-effect.js` | 1 | 3,169 | todo |  | extras |
| `src/extras/effects/color-enhance/glsl/compose-ps.js` | 1 | 3,249 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/color-enhance/wgsl/compose-ps.js` | 1 | 3,384 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/color-lut/color-lut-effect.js` | 1 | 5,434 | todo |  | extras |
| `src/extras/effects/color-lut/glsl/compose-ps.js` | 1 | 3,876 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/color-lut/wgsl/compose-ps.js` | 1 | 4,217 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/dof-effect.js` | 1 | 5,144 | todo |  | extras |
| `src/extras/effects/dof/glsl/blur-ps.js` | 1 | 2,218 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/glsl/coc-ps.js` | 1 | 773 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/glsl/compose-ps.js` | 1 | 1,939 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/passes/frame-pass-dof.js` | 1 | 7,638 | todo |  | extras |
| `src/extras/effects/dof/passes/render-pass-coc.js` | 1 | 2,427 | todo |  | extras |
| `src/extras/effects/dof/passes/render-pass-dof-blur.js` | 1 | 5,017 | todo |  | extras |
| `src/extras/effects/dof/wgsl/blur-ps.js` | 1 | 2,609 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/wgsl/coc-ps.js` | 1 | 843 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dof/wgsl/compose-ps.js` | 1 | 2,194 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/dynamic-sky-effect.js` | 1 | 78,438 | todo |  | extras |
| `src/extras/effects/dynamic-sky/dynamic-sky-noise.js` | 1 | 17,644 | todo |  | extras |
| `src/extras/effects/dynamic-sky/glsl/atmosphere-ps.js` | 1 | 7,639 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/bake-ps.js` | 1 | 1,982 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/cloud-buffer-ps.js` | 1 | 1,696 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/clouds-ps.js` | 1 | 15,986 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/haze-fog-ps.js` | 1 | 1,243 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/haze-ps.js` | 1 | 2,119 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/lighting-blend-ps.js` | 1 | 913 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/glsl/sky-ps.js` | 1 | 4,469 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/passes/frame-pass-dynamic-sky-lighting.js` | 1 | 903 | todo |  | extras |
| `src/extras/effects/dynamic-sky/passes/render-pass-dynamic-sky-clouds.js` | 1 | 1,011 | todo |  | extras |
| `src/extras/effects/dynamic-sky/wgsl/atmosphere-ps.js` | 1 | 5,580 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/bake-ps.js` | 1 | 1,698 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/cloud-buffer-ps.js` | 1 | 1,256 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/clouds-ps.js` | 1 | 11,426 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/haze-fog-ps.js` | 1 | 1,303 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/haze-ps.js` | 1 | 2,253 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/lighting-blend-ps.js` | 1 | 753 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/dynamic-sky/wgsl/sky-ps.js` | 1 | 3,487 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/fringing/fringing-effect.js` | 1 | 1,756 | todo |  | extras |
| `src/extras/effects/fringing/glsl/compose-ps.js` | 1 | 433 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/fringing/wgsl/compose-ps.js` | 1 | 538 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/grading/glsl/compose-ps.js` | 1 | 1,078 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/grading/grading-effect.js` | 1 | 4,921 | todo |  | extras |
| `src/extras/effects/grading/wgsl/compose-ps.js` | 1 | 1,257 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/glsl/compose-ps.js` | 1 | 489 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/glsl/occlusion-ps.js` | 1 | 2,313 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/glsl/shape-ps.js` | 1 | 503 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/glsl/sprite-ps.js` | 1 | 636 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/glsl/sprite-vs.js` | 1 | 2,574 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/lens-flare-effect.js` | 1 | 20,330 | todo |  | extras |
| `src/extras/effects/lens-flare/lens-flare-shapes.js` | 1 | 8,248 | todo |  | extras |
| `src/extras/effects/lens-flare/lens-flare.js` | 1 | 8,526 | todo |  | extras |
| `src/extras/effects/lens-flare/passes/frame-pass-lens-flare.js` | 1 | 7,710 | todo |  | extras |
| `src/extras/effects/lens-flare/passes/render-pass-lens-flare-occlusion.js` | 1 | 3,393 | todo |  | extras |
| `src/extras/effects/lens-flare/passes/render-pass-lens-flare-sprites.js` | 1 | 3,809 | todo |  | extras |
| `src/extras/effects/lens-flare/wgsl/compose-ps.js` | 1 | 605 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/wgsl/occlusion-ps.js` | 1 | 2,455 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/wgsl/shape-ps.js` | 1 | 712 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/wgsl/sprite-ps.js` | 1 | 831 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/lens-flare/wgsl/sprite-vs.js` | 1 | 2,766 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/glsl/blend-ps.js` | 1 | 3,180 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/glsl/compose-ps.js` | 1 | 1,033 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/glsl/edge-ps.js` | 1 | 2,860 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/glsl/weights-ps.js` | 1 | 12,435 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/passes/frame-pass-smaa.js` | 1 | 8,770 | todo |  | extras |
| `src/extras/effects/smaa/passes/render-pass-smaa.js` | 1 | 2,617 | todo |  | extras |
| `src/extras/effects/smaa/smaa-effect.js` | 1 | 6,392 | todo |  | extras |
| `src/extras/effects/smaa/smaa-lookup.js` | 1 | 11,881 | todo |  | extras |
| `src/extras/effects/smaa/wgsl/blend-ps.js` | 1 | 3,678 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/wgsl/compose-ps.js` | 1 | 1,228 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/wgsl/edge-ps.js` | 1 | 3,119 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/smaa/wgsl/weights-ps.js` | 1 | 13,761 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/glsl/compose-ps.js` | 1 | 722 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/glsl/depth-aware-blur-ps.js` | 1 | 2,017 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/glsl/ssao-ps.js` | 1 | 8,190 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/passes/render-pass-depth-aware-blur.js` | 1 | 2,403 | todo |  | extras |
| `src/extras/effects/ssao/passes/render-pass-ssao.js` | 1 | 8,663 | todo |  | extras |
| `src/extras/effects/ssao/ssao-effect.js` | 1 | 6,401 | todo |  | extras |
| `src/extras/effects/ssao/wgsl/compose-ps.js` | 1 | 845 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/wgsl/depth-aware-blur-ps.js` | 1 | 2,105 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/ssao/wgsl/ssao-ps.js` | 1 | 8,343 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/taa/glsl/resolve-ps.js` | 1 | 8,105 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/taa/glsl/sample-catmull-rom-ps.js` | 1 | 2,579 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/taa/passes/render-pass-taa.js` | 1 | 10,001 | todo |  | extras |
| `src/extras/effects/taa/taa-effect.js` | 1 | 4,879 | todo |  | extras |
| `src/extras/effects/taa/wgsl/resolve-ps.js` | 1 | 9,303 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/taa/wgsl/sample-catmull-rom-ps.js` | 1 | 2,928 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/vignette/glsl/compose-ps.js` | 1 | 928 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/vignette/vignette-effect.js` | 1 | 3,619 | todo |  | extras |
| `src/extras/effects/vignette/wgsl/compose-ps.js` | 1 | 1,000 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/glsl/combine-ps.js` | 1 | 1,482 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/glsl/fog-ps.js` | 1 | 5,753 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/glsl/local-ps.js` | 1 | 13,912 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/glsl/local-vs.js` | 1 | 717 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/passes/frame-pass-volumetric-fog.js` | 1 | 15,388 | todo |  | extras |
| `src/extras/effects/volumetric-fog/passes/render-pass-volumetric-fog-combine.js` | 1 | 2,124 | todo |  | extras |
| `src/extras/effects/volumetric-fog/passes/render-pass-volumetric-fog-local.js` | 1 | 16,491 | todo |  | extras |
| `src/extras/effects/volumetric-fog/passes/render-pass-volumetric-fog.js` | 1 | 8,879 | todo |  | extras |
| `src/extras/effects/volumetric-fog/volumetric-fog-effect.js` | 1 | 10,512 | todo |  | extras |
| `src/extras/effects/volumetric-fog/wgsl/combine-ps.js` | 1 | 1,797 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/wgsl/fog-ps.js` | 1 | 6,258 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/wgsl/local-ps.js` | 1 | 15,223 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/effects/volumetric-fog/wgsl/local-vs.js` | 1 | 858 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/exporters/core-exporter.js` | 1 | 8,450 | todo |  | extras |
| `src/extras/exporters/gltf-exporter.js` | 1 | 49,236 | todo |  | extras |
| `src/extras/exporters/usdz-exporter.js` | 1 | 21,380 | todo |  | extras |
| `src/extras/gizmo/color.js` | 1 | 901 | todo |  | extras |
| `src/extras/gizmo/constants.js` | 1 | 2,509 | converted | upstream suite (redirected) | integrator |
| `src/extras/gizmo/drag-gizmo.js` | 1 | 4,489 | todo |  | extras |
| `src/extras/gizmo/gizmo.js` | 1 | 24,239 | todo |  | extras |
| `src/extras/gizmo/handle/bounding-box-gizmo.js` | 1 | 10,921 | todo |  | extras |
| `src/extras/gizmo/handle/box-gizmo.js` | 1 | 3,588 | todo |  | extras |
| `src/extras/gizmo/handle/camera-gizmo.js` | 1 | 7,823 | todo |  | extras |
| `src/extras/gizmo/handle/capsule-gizmo.js` | 1 | 8,782 | todo |  | extras |
| `src/extras/gizmo/handle/cone-gizmo.js` | 1 | 5,137 | todo |  | extras |
| `src/extras/gizmo/handle/cylinder-gizmo.js` | 1 | 5,607 | todo |  | extras |
| `src/extras/gizmo/handle/handle-gizmo.js` | 1 | 33,758 | todo |  | extras |
| `src/extras/gizmo/handle/light-gizmo.js` | 1 | 18,745 | todo |  | extras |
| `src/extras/gizmo/handle/shape-gizmo.js` | 1 | 1,419 | todo |  | extras |
| `src/extras/gizmo/handle/sphere-gizmo.js` | 1 | 2,085 | todo |  | extras |
| `src/extras/gizmo/icon-gizmo.js` | 1 | 6,488 | todo |  | extras |
| `src/extras/gizmo/mesh/mesh-line-batch.js` | 1 | 10,323 | todo |  | extras |
| `src/extras/gizmo/mesh/mesh-line.js` | 1 | 3,140 | todo |  | extras |
| `src/extras/gizmo/mesh/mesh-sector.js` | 1 | 4,006 | todo |  | extras |
| `src/extras/gizmo/overlay/icon-glyphs.js` | 1 | 2,428 | todo |  | extras |
| `src/extras/gizmo/overlay/icon-textures.js` | 1 | 2,312 | todo |  | extras |
| `src/extras/gizmo/overlay/overlay-icons.js` | 1 | 3,815 | todo |  | extras |
| `src/extras/gizmo/overlay/overlay-renderer.js` | 1 | 35,026 | todo |  | extras |
| `src/extras/gizmo/overlay/readout.js` | 1 | 1,842 | todo |  | extras |
| `src/extras/gizmo/overlay/shape-pool.js` | 1 | 2,439 | todo |  | extras |
| `src/extras/gizmo/pool.js` | 1 | 715 | todo |  | extras |
| `src/extras/gizmo/shaders.js` | 1 | 9,141 | todo |  | extras |
| `src/extras/gizmo/shape/arc-shape.js` | 1 | 6,019 | todo |  | extras |
| `src/extras/gizmo/shape/arrow-shape.js` | 1 | 6,215 | todo |  | extras |
| `src/extras/gizmo/shape/box-shape.js` | 1 | 1,658 | todo |  | extras |
| `src/extras/gizmo/shape/boxline-shape.js` | 1 | 6,211 | todo |  | extras |
| `src/extras/gizmo/shape/capsule-shape.js` | 1 | 2,614 | todo |  | extras |
| `src/extras/gizmo/shape/cone-shape.js` | 1 | 3,433 | todo |  | extras |
| `src/extras/gizmo/shape/glyph-shape.js` | 1 | 1,326 | todo |  | extras |
| `src/extras/gizmo/shape/plane-shape.js` | 1 | 8,593 | todo |  | extras |
| `src/extras/gizmo/shape/shape.js` | 1 | 11,959 | todo |  | extras |
| `src/extras/gizmo/shape/sphere-shape.js` | 1 | 1,837 | todo |  | extras |
| `src/extras/gizmo/shape/tri-data.js` | 1 | 2,449 | todo |  | extras |
| `src/extras/gizmo/transform/rotate-gizmo.js` | 1 | 27,842 | todo |  | extras |
| `src/extras/gizmo/transform/scale-gizmo.js` | 1 | 16,316 | todo |  | extras |
| `src/extras/gizmo/transform/transform-gizmo.js` | 1 | 28,778 | todo |  | extras |
| `src/extras/gizmo/transform/translate-gizmo.js` | 1 | 17,055 | todo |  | extras |
| `src/extras/gizmo/view-cube.js` | 1 | 13,076 | todo |  | extras |
| `src/extras/grid/grid.js` | 1 | 17,289 | todo |  | extras |
| `src/extras/grid/shaders.js` | 1 | 14,693 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/index.js` | 1 | 5,433 | todo |  | extras |
| `src/extras/input/constants.js` | 1 | 108 | converted | upstream suite (redirected) | integrator |
| `src/extras/input/controllers/fly-controller.js` | 1 | 3,172 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/controllers/focus-controller.js` | 1 | 3,138 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/controllers/orbit-controller.js` | 1 | 5,238 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/input.js` | 1 | 8,326 | converted | test/lanes/extras/xinput-diff.mjs | extras |
| `src/extras/input/math.js` | 1 | 230 | converted | test/lanes/extras/xinput-diff.mjs | extras |
| `src/extras/input/pose.js` | 1 | 7,087 | converted | test/lanes/extras/xinput-diff.mjs | extras |
| `src/extras/input/sources/dual-gesture-source.js` | 1 | 8,381 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/sources/gamepad-source.js` | 1 | 2,640 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/sources/keyboard-mouse-source.js` | 1 | 10,116 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/sources/multi-touch-source.js` | 1 | 6,795 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/sources/single-gesture-source.js` | 1 | 6,033 | converted | test/lanes/extras/xinput-sources-diff.mjs | extras |
| `src/extras/input/sources/virtual-joystick.js` | 1 | 1,913 | converted | test/lanes/extras/xinput-diff.mjs | extras |
| `src/extras/input/utils.js` | 1 | 949 | converted | test/lanes/extras/xinput-diff.mjs | extras |
| `src/extras/mini-stats/cpu-timer.js` | 1 | 1,187 | todo |  | extras |
| `src/extras/mini-stats/gpu-timer.js` | 1 | 442 | todo |  | extras |
| `src/extras/mini-stats/graph.js` | 1 | 3,765 | todo |  | extras |
| `src/extras/mini-stats/mini-stats.js` | 1 | 43,148 | todo |  | extras |
| `src/extras/mini-stats/render2d.js` | 1 | 11,624 | todo |  | extras |
| `src/extras/mini-stats/stats-timer.js` | 1 | 1,038 | todo |  | extras |
| `src/extras/mini-stats/word-atlas.js` | 1 | 5,029 | todo |  | extras |
| `src/extras/render-passes/camera-frame-effect.js` | 1 | 32,009 | todo |  | extras |
| `src/extras/render-passes/camera-frame.js` | 1 | 26,723 | todo |  | extras |
| `src/extras/render-passes/constants.js` | 1 | 4,896 | converted | upstream suite (redirected) | integrator |
| `src/extras/render-passes/frame-pass-camera-frame.js` | 1 | 46,571 | todo |  | extras |
| `src/extras/render-passes/glsl/downsample-ps.js` | 1 | 2,740 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/render-passes/glsl/upsample-ps.js` | 1 | 1,081 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/render-passes/render-pass-compose.js` | 1 | 18,749 | todo |  | extras |
| `src/extras/render-passes/render-pass-downsample.js` | 1 | 5,605 | todo |  | extras |
| `src/extras/render-passes/render-pass-prepass.js` | 1 | 6,827 | todo |  | extras |
| `src/extras/render-passes/render-pass-upsample.js` | 1 | 1,761 | todo |  | extras |
| `src/extras/render-passes/wgsl/downsample-ps.js` | 1 | 3,786 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/render-passes/wgsl/upsample-ps.js` | 1 | 1,745 | converted | test/lanes/extras/chunks-diff.mjs | extras |
| `src/extras/renderers/outline-renderer.js` | 1 | 23,526 | todo |  | extras |
| `src/extras/renderers/texture-renderer-shaders.js` | 1 | 10,342 | todo |  | extras |
| `src/extras/renderers/texture-renderer.js` | 1 | 21,478 | todo |  | extras |
| `src/extras/renderers/wide-line-renderer.js` | 1 | 37,250 | todo |  | extras |
| `src/extras/renderers/wide-line.js` | 1 | 11,432 | todo |  | extras |
| `src/extras/renderers/wire-renderer.js` | 1 | 34,418 | todo |  | extras |
| `src/extras/voxel/voxel-occupancy.js` | 1 | 23,236 | verified | test/extras/voxel/voxel-occupancy.test.mjs; test/lanes/extras/voxel-diff.mjs | extras |
| `src/framework/anim/binder/anim-binder.js` | 1 | 3,371 | converted | upstream test/framework/anim/** + components/anim: 207/207 same list; test/lanes/framework/anim-binder.differential.mjs (joinPath/splitPath/encode, 6,000 checks equal) | framework |
| `src/framework/anim/binder/default-anim-binder.js` | 1 | 10,064 | todo |  | framework |
| `src/framework/anim/constants.js` | 1 | 327 | converted | upstream suite (redirected) | integrator |
| `src/framework/anim/controller/anim-blend-tree-1d.js` | 1 | 3,695 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-blend-tree-2d-cartesian.js` | 1 | 2,576 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-blend-tree-2d-directional.js` | 1 | 3,051 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-blend-tree-direct.js` | 1 | 1,549 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-blend-tree.js` | 1 | 4,873 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-controller.js` | 1 | 29,583 | converted | upstream test/framework/anim/** (16 files, 172 tests) against the lane test build (.tmp/framework-test.mjs): 172/172 same list | framework |
| `src/framework/anim/controller/anim-node.js` | 1 | 3,025 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-state.js` | 1 | 6,562 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/anim-transition.js` | 1 | 3,686 | converted | upstream test/framework/anim/** (controller, evaluator, state-graph) + components/anim, against the lane test build (.tmp/framework-test.mjs, internals exported): 255/255 same list | framework |
| `src/framework/anim/controller/constants.js` | 1 | 3,718 | converted | upstream suite (redirected) | integrator |
| `src/framework/anim/evaluator/anim-blend.js` | 1 | 2,269 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-cache.js` | 1 | 5,178 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-clip.js` | 1 | 8,100 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-curve.js` | 1 | 2,550 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-data.js` | 1 | 1,156 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-evaluator.js` | 1 | 9,937 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-events.js` | 1 | 1,231 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-snapshot.js` | 1 | 1,231 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-target-value.js` | 1 | 4,868 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-target.js` | 1 | 2,183 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/evaluator/anim-track.js` | 1 | 4,002 | converted | upstream test/framework/anim + test/framework/components/anim: 196/196 as baseline with the file redirected; test/lanes/framework/anim-evaluator.differential.mjs bit-exact (300 seeds, 532,794 checks) | framework |
| `src/framework/anim/state-graph/anim-state-graph.js` | 1 | 5,716 | converted | upstream test/framework/anim/** + components/anim + handlers, lane test build: 207/207 same list | framework |
| `src/framework/app-base.js` | 1 | 79,380 | todo |  | framework |
| `src/framework/app-options.js` | 1 | 4,084 | todo |  | framework |
| `src/framework/app-stats.js` | 1 | 17,881 | todo |  | framework |
| `src/framework/application.js` | 1 | 12,697 | todo |  | framework |
| `src/framework/asset/asset-file.js` | 1 | 762 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/asset/asset-list-loader.js` | 1 | 8,285 | todo |  | framework |
| `src/framework/asset/asset-localized.js` | 1 | 6,623 | todo |  | framework |
| `src/framework/asset/asset-reference.js` | 1 | 6,744 | todo |  | framework |
| `src/framework/asset/asset-registry.js` | 1 | 34,785 | todo |  | framework |
| `src/framework/asset/asset.js` | 1 | 30,871 | converted | full upstream suite (all lanes redirected, + net/http.js) against the lane test build: no test differs beyond the pre-existing extras list; --lane framework differs only where upstream handlers stub upstream http (9) | framework |
| `src/framework/asset/constants.js` | 1 | 2,790 | converted | upstream suite (redirected) | integrator |
| `src/framework/bundle/bundle-registry.js` | 1 | 12,095 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/bundle/bundle.js` | 1 | 2,641 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/components/anim/component-binder.js` | 1 | 11,053 | converted | src/components/anim/component-binder.lil, internal: reached through the native AnimComponent; upstream anim-controller.test imports upstream component-binder.js directly (not public), so that one test file still runs upstream's copy; Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/anim/component-layer.js` | 1 | 12,696 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); upstream anim component tests | components |
| `src/framework/components/anim/component.js` | 1 | 29,545 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/anim/system.js` | 1 | 8,179 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/animation/component.js` | 1 | 24,725 | todo |  | components |
| `src/framework/components/animation/system.js` | 1 | 4,254 | todo |  | components |
| `src/framework/components/audio-listener/component.js` | 1 | 1,641 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/audio-listener/system.js` | 1 | 1,653 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/button/component.js` | 1 | 35,604 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); button.differential.mjs 2000 cases / 79,328 ops identical | components |
| `src/framework/components/button/constants.js` | 1 | 334 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/button/system.js` | 1 | 3,234 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); button.differential.mjs | components |
| `src/framework/components/camera/component.js` | 1 | 58,180 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/camera/post-effect-queue.js` | 1 | 13,241 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); upstream camera tests | components |
| `src/framework/components/camera/system.js` | 1 | 6,085 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/collision/component.js` | 1 | 27,145 | todo |  | components |
| `src/framework/components/collision/system.js` | 1 | 34,130 | todo |  | components |
| `src/framework/components/collision/trigger.js` | 1 | 2,696 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/component.js` | 1 | 6,885 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/element/component.js` | 1 | 92,556 | converted | src/components/element/component.lil + element-base.lil; element differential 400 cases / 101,897 log entries identical; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/element/constants.js` | 1 | 905 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/element/element-drag-helper.js` | 1 | 10,155 | converted | src/components/element/element-drag-helper.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/element/image-element.js` | 1 | 47,172 | todo |  | components |
| `src/framework/components/element/markup.js` | 1 | 15,018 | converted | upstream: full suite (311 files, 4815 tests: 4771 passed, 44 pending) matches baseline with markup.js redirected (scripts/lanes/components/test-lane.mjs); differential: test/lanes/components/markup.differential.mjs, 200000 seeded cases identical (symbols, style JSON with key order, style sharing, input identity, warnings); bench: benchmarks/lanes/components/markup.bench.mjs, ratios 0.125-0.384; wired in src/components/index.lil on main core/constants | components |
| `src/framework/components/element/system.js` | 1 | 29,670 | converted | src/components/element/system.lil (ElementSystemBase in element-base.lil); Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/element/text-element.js` | 1 | 89,045 | todo |  | components |
| `src/framework/components/gsplat/component.js` | 3 | 34,675 | todo |  | next |
| `src/framework/components/gsplat/gsplat-asset-loader.js` | 3 | 12,908 | todo |  | next |
| `src/framework/components/gsplat/system.js` | 3 | 12,185 | todo |  | next |
| `src/framework/components/joint/component.js` | 1 | 44,235 | todo |  | components |
| `src/framework/components/joint/constants.js` | 1 | 1,506 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/joint/system.js` | 1 | 4,234 | todo |  | components |
| `src/framework/components/layout-child/component.js` | 1 | 5,361 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/layout-child/system.js` | 1 | 2,265 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/layout-group/component.js` | 1 | 14,666 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); layout-group.differential.mjs 500 cases / 26,421 log entries identical | components |
| `src/framework/components/layout-group/constants.js` | 1 | 492 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/layout-group/layout-calculator.js` | 1 | 27,166 | converted | upstream: test/framework (109 files, 1742 tests) match baseline with layout-calculator.js redirected (scripts/lanes/components/test-lane.mjs); differential: test/lanes/components/layout-calculator.differential.mjs, 20000 seeded cases, 444636 writes + 2243 throws identical (Object.is); wired in src/components/index.lil on main core/constants | components |
| `src/framework/components/layout-group/system.js` | 1 | 5,477 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); layout-group.differential.mjs | components |
| `src/framework/components/light/component.js` | 1 | 45,427 | converted | src/components/light/component.lil; light differential 400 cases / 9,833 log entries identical; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/light/system.js` | 1 | 3,904 | converted | src/components/light/system.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/model/component.js` | 1 | 39,189 | converted | src/components/model/component.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/model/system.js` | 1 | 5,862 | converted | src/components/model/system.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/particle-system/component.js` | 1 | 61,834 | todo |  | components |
| `src/framework/components/particle-system/system.js` | 1 | 12,155 | todo |  | components |
| `src/framework/components/registry.js` | 1 | 11,047 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/render/component.js` | 1 | 42,299 | converted | src/components/render/component.lil (+ render/upstream-render.lil); Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/render/system.js` | 1 | 4,547 | converted | src/components/render/system.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/rigid-body/component.js` | 1 | 42,743 | todo |  | components |
| `src/framework/components/rigid-body/constants.js` | 1 | 1,325 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/rigid-body/contact-point.js` | 1 | 4,317 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/rigid-body/contact-result.js` | 1 | 2,110 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/rigid-body/raycast-result.js` | 1 | 1,932 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/rigid-body/single-contact-result.js` | 1 | 3,446 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/rigid-body/system.js` | 1 | 44,203 | todo |  | components |
| `src/framework/components/screen/component.js` | 1 | 11,795 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); screen.differential.mjs 500 cases / 29,553 log entries identical | components |
| `src/framework/components/screen/constants.js` | 1 | 386 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/screen/system.js` | 1 | 5,824 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); screen.differential.mjs | components |
| `src/framework/components/script/component.js` | 1 | 44,105 | converted | src/components/script/component.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/script/system.js` | 1 | 9,689 | converted | src/components/script/system.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/scroll-view/component.js` | 1 | 42,560 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/scroll-view/constants.js` | 1 | 704 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/scroll-view/system.js` | 1 | 3,886 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/scrollbar/component.js` | 1 | 12,177 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/scrollbar/system.js` | 1 | 1,806 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/sound/component.js` | 1 | 21,186 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/sound/slot.js` | 1 | 23,724 | converted | Slice B native LilScript; full upstream suite 4774/4818 same list with lane redirected (29 Nov r5); sound-slot.differential.mjs 2000 cases / 67,962 ops identical | components |
| `src/framework/components/sound/system.js` | 1 | 5,425 | converted | Slice C native LilScript; full upstream suite 4774/4818 same list with lane + slice C redirected (90 files, 29 Nov r6) | components |
| `src/framework/components/sprite/component.js` | 1 | 33,287 | converted | src/components/sprite/component.lil (+ sprite/upstream-sprite.lil); Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/sprite/constants.js` | 1 | 297 | converted | upstream suite (redirected) | integrator |
| `src/framework/components/sprite/sprite-animation-clip.js` | 1 | 15,576 | converted | upstream: full suite (311 files, 4815 tests: 4771 passed, 44 pending) matches baseline with core/event-handler.js, core/event-handle.js and sprite-animation-clip.js redirected (scripts/lanes/components/test-lane.mjs, build test/lanes/components/entries/sprite-clip.lil); differential: test/lanes/components/sprite-animation-clip.differential.mjs, 30000 seeded cases / 1034831 ops identical (state via Object.is, listener counts, component call and event traces); bench: benchmarks/lanes/components/sprite-animation-clip.bench.mjs, ratios 0.77-0.81 (process-isolated); size loss: 1656 vs 1424 B brotli (compiler issue L3: accessor ABI); verified pending: sprite rendering/UX check with the sprite component; wired in src/components/index.lil on main core/constants | components |
| `src/framework/components/sprite/system.js` | 1 | 9,319 | converted | src/components/sprite/system.lil; Slice D native LilScript; full upstream suite 4774/4818 same list with lane + slice D redirected (103 files, 30 Nov r7) | components |
| `src/framework/components/system.js` | 1 | 12,047 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/zone/component.js` | 1 | 3,487 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/components/zone/system.js` | 1 | 1,412 | converted | Slice A native LilScript port; wired in src/components/index.lil | components |
| `src/framework/constants.js` | 1 | 817 | converted | upstream suite (redirected) | integrator |
| `src/framework/entity.js` | 1 | 33,062 | todo |  | framework |
| `src/framework/font/canvas-font.js` | 1 | 17,167 | todo |  | framework |
| `src/framework/font/constants.js` | 1 | 70 | converted | upstream suite (redirected) | integrator |
| `src/framework/font/font.js` | 1 | 2,925 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/globals.js` | 1 | 202 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/graphics/picker.js` | 1 | 21,287 | todo |  | framework |
| `src/framework/graphics/primitive-cache.js` | 1 | 3,349 | todo |  | framework |
| `src/framework/graphics/render-pass-picker.js` | 1 | 8,362 | todo |  | framework |
| `src/framework/graphics/scene-depth-reader.js` | 1 | 20,854 | todo |  | framework |
| `src/framework/gsplat/gsplat-processor.js` | 3 | 19,151 | todo |  | next |
| `src/framework/handlers/anim-clip.js` | 1 | 641 | todo |  | framework |
| `src/framework/handlers/anim-state-graph.js` | 1 | 702 | todo |  | framework |
| `src/framework/handlers/animation.js` | 1 | 1,006 | todo |  | framework |
| `src/framework/handlers/audio.js` | 1 | 919 | todo |  | framework |
| `src/framework/handlers/basis-worker.js` | 1 | 18,275 | todo |  | framework |
| `src/framework/handlers/basis.js` | 1 | 13,226 | todo |  | framework |
| `src/framework/handlers/binary.js` | 1 | 1,059 | todo |  | framework |
| `src/framework/handlers/bundle.js` | 1 | 3,725 | todo |  | framework |
| `src/framework/handlers/container.js` | 1 | 8,882 | todo |  | framework |
| `src/framework/handlers/css.js` | 1 | 859 | todo |  | framework |
| `src/framework/handlers/cubemap.js` | 1 | 14,692 | todo |  | framework |
| `src/framework/handlers/folder.js` | 1 | 391 | todo |  | framework |
| `src/framework/handlers/font.js` | 1 | 6,022 | todo |  | framework |
| `src/framework/handlers/gsplat.js` | 3 | 1,833 | todo |  | framework |
| `src/framework/handlers/handler.js` | 1 | 13,768 | todo |  | framework |
| `src/framework/handlers/hierarchy.js` | 1 | 1,105 | todo |  | framework |
| `src/framework/handlers/html.js` | 1 | 809 | todo |  | framework |
| `src/framework/handlers/json.js` | 1 | 1,129 | todo |  | framework |
| `src/framework/handlers/loader.js` | 1 | 16,207 | todo |  | framework |
| `src/framework/handlers/material.js` | 1 | 14,487 | todo |  | framework |
| `src/framework/handlers/model.js` | 1 | 3,309 | todo |  | framework |
| `src/framework/handlers/placeholder-textures.js` | 1 | 9,702 | todo |  | framework |
| `src/framework/handlers/render.js` | 1 | 6,244 | todo |  | framework |
| `src/framework/handlers/scene-settings.js` | 1 | 594 | todo |  | framework |
| `src/framework/handlers/scene-utils.js` | 1 | 1,193 | todo |  | framework |
| `src/framework/handlers/scene.js` | 1 | 1,304 | todo |  | framework |
| `src/framework/handlers/script.js` | 1 | 7,391 | todo |  | framework |
| `src/framework/handlers/shader.js` | 1 | 858 | todo |  | framework |
| `src/framework/handlers/sprite.js` | 1 | 5,041 | todo |  | framework |
| `src/framework/handlers/template.js` | 1 | 1,358 | todo |  | framework |
| `src/framework/handlers/text.js` | 1 | 1,019 | todo |  | framework |
| `src/framework/handlers/texture-atlas.js` | 1 | 14,305 | todo |  | framework |
| `src/framework/handlers/texture.js` | 1 | 11,789 | todo |  | framework |
| `src/framework/handlers/untar.js` | 1 | 4,564 | todo |  | framework |
| `src/framework/i18n/constants.js` | 1 | 541 | converted | upstream suite (redirected) | integrator |
| `src/framework/i18n/i18n-parser.js` | 1 | 1,464 | converted | full upstream suite (all lanes redirected, + net/http.js) against the lane test build: no test differs beyond the pre-existing extras list; --lane framework differs only where upstream handlers stub upstream http (9) | framework |
| `src/framework/i18n/i18n.js` | 1 | 14,565 | converted | full upstream suite (all lanes redirected, + net/http.js) against the lane test build: no test differs beyond the pre-existing extras list; --lane framework differs only where upstream handlers stub upstream http (9) | framework |
| `src/framework/i18n/utils.js` | 1 | 4,261 | converted |  | framework |
| `src/framework/input/element-input.js` | 1 | 42,460 | todo |  | framework |
| `src/framework/lightmapper/bake-light-ambient.js` | 1 | 2,107 | todo |  | framework |
| `src/framework/lightmapper/bake-light-simple.js` | 1 | 1,601 | todo |  | framework |
| `src/framework/lightmapper/bake-light.js` | 1 | 2,799 | todo |  | framework |
| `src/framework/lightmapper/bake-mesh-node.js` | 1 | 757 | todo |  | framework |
| `src/framework/lightmapper/lightmap-filters.js` | 1 | 5,228 | todo |  | framework |
| `src/framework/lightmapper/lightmapper.js` | 1 | 43,323 | todo |  | framework |
| `src/framework/lightmapper/render-pass-lightmapper.js` | 1 | 1,151 | todo |  | framework |
| `src/framework/parsers/anim-clip.js` | 1 | 1,746 | todo |  | framework |
| `src/framework/parsers/anim-state-graph.js` | 1 | 1,028 | todo |  | framework |
| `src/framework/parsers/audio.js` | 1 | 1,663 | todo |  | framework |
| `src/framework/parsers/binary.js` | 1 | 666 | todo |  | framework |
| `src/framework/parsers/draco-decoder.js` | 1 | 9,211 | todo |  | framework |
| `src/framework/parsers/draco-worker.js` | 1 | 12,071 | todo |  | framework |
| `src/framework/parsers/glb-animation.js` | 1 | 1,462 | todo |  | framework |
| `src/framework/parsers/glb-container-parser.js` | 1 | 2,241 | todo |  | framework |
| `src/framework/parsers/glb-container-resource.js` | 1 | 16,015 | todo |  | framework |
| `src/framework/parsers/glb-model.js` | 1 | 1,778 | todo |  | framework |
| `src/framework/parsers/glb-parser.js` | 1 | 70,020 | todo |  | framework |
| `src/framework/parsers/glb-resource-extension.js` | 1 | 2,645 | todo |  | framework |
| `src/framework/parsers/glb/extensions/ext-mesh-gpu-instancing.js` | 1 | 2,669 | todo |  | framework |
| `src/framework/parsers/glb/extensions/index.js` | 1 | 2,015 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-draco-mesh-compression.js` | 1 | 6,325 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-gaussian-splatting.js` | 1 | 7,618 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-lights-punctual.js` | 1 | 4,627 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-anisotropy.js` | 1 | 1,082 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-clearcoat.js` | 1 | 2,042 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-diffuse-transmission.js` | 1 | 1,476 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-dispersion.js` | 1 | 328 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-emissive-strength.js` | 1 | 368 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-ior.js` | 1 | 304 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-iridescence.js` | 1 | 1,530 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-pbr-specular-glossiness.js` | 1 | 2,291 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-sheen.js` | 1 | 1,411 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-specular.js` | 1 | 1,471 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-transmission.js` | 1 | 859 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-unlit.js` | 1 | 1,118 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-variants.js` | 1 | 1,157 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-materials-volume.js` | 1 | 1,131 | todo |  | framework |
| `src/framework/parsers/glb/extensions/khr-texture-transform.js` | 1 | 1,371 | todo |  | framework |
| `src/framework/parsers/glb/extensions/meshopt-compression.js` | 1 | 2,543 | todo |  | framework |
| `src/framework/parsers/glb/extensions/texture-source.js` | 1 | 497 | todo |  | framework |
| `src/framework/parsers/glb/gltf-accessor.js` | 1 | 10,254 | todo |  | framework |
| `src/framework/parsers/gsplat-lcc2.js` | 3 | 4,908 | todo |  | framework |
| `src/framework/parsers/gsplat-octree.js` | 3 | 2,040 | todo |  | framework |
| `src/framework/parsers/json-animation.js` | 1 | 3,045 | todo |  | framework |
| `src/framework/parsers/json-model.js` | 1 | 16,584 | todo |  | framework |
| `src/framework/parsers/json.js` | 1 | 633 | todo |  | framework |
| `src/framework/parsers/material/json-standard-material.js` | 1 | 7,428 | todo |  | framework |
| `src/framework/parsers/meshopt-decoder.js` | 1 | 5,068 | todo |  | framework |
| `src/framework/parsers/ply.js` | 1 | 24,046 | todo |  | framework |
| `src/framework/parsers/scene.js` | 1 | 3,606 | todo |  | framework |
| `src/framework/parsers/sog-bundle.js` | 1 | 15,823 | todo |  | framework |
| `src/framework/parsers/sog.js` | 1 | 12,257 | todo |  | framework |
| `src/framework/parsers/sprite-sheet.js` | 1 | 5,618 | todo |  | framework |
| `src/framework/parsers/template.js` | 1 | 935 | todo |  | framework |
| `src/framework/parsers/text.js` | 1 | 781 | todo |  | framework |
| `src/framework/parsers/texture/basis.js` | 1 | 2,338 | todo |  | framework |
| `src/framework/parsers/texture/dds.js` | 1 | 6,273 | todo |  | framework |
| `src/framework/parsers/texture/hdr.js` | 1 | 6,377 | todo |  | framework |
| `src/framework/parsers/texture/img-alpha-test.js` | 1 | 2,761 | todo |  | framework |
| `src/framework/parsers/texture/img.js` | 1 | 5,627 | todo |  | framework |
| `src/framework/parsers/texture/ktx.js` | 1 | 5,854 | todo |  | framework |
| `src/framework/parsers/texture/ktx2.js` | 1 | 4,861 | todo |  | framework |
| `src/framework/parsers/texture/texture.js` | 1 | 1,727 | todo |  | framework |
| `src/framework/physics/ammo/ammo-physics-body.js` | 1 | 8,388 | todo |  | framework |
| `src/framework/physics/ammo/ammo-physics-joint.js` | 1 | 15,646 | todo |  | framework |
| `src/framework/physics/ammo/ammo-physics-shape.js` | 1 | 15,493 | todo |  | framework |
| `src/framework/physics/ammo/ammo-physics-world.js` | 1 | 21,980 | todo |  | framework |
| `src/framework/physics/ammo/constants.js` | 1 | 560 | converted | upstream suite (redirected) | integrator |
| `src/framework/physics/null/null-physics-world.js` | 1 | 781 | todo |  | framework |
| `src/framework/physics/physics-body.js` | 1 | 5,476 | todo |  | framework |
| `src/framework/physics/physics-joint.js` | 1 | 2,069 | todo |  | framework |
| `src/framework/physics/physics-world.js` | 1 | 17,430 | todo |  | framework |
| `src/framework/scene-registry-item.js` | 1 | 1,028 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/scene-registry.js` | 1 | 16,531 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/script.js` | 1 | 1,729 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/script/constants.js` | 1 | 1,091 | converted | upstream suite (redirected) | integrator |
| `src/framework/script/script-attributes.js` | 1 | 15,781 | todo |  | framework |
| `src/framework/script/script-create.js` | 1 | 6,858 | todo |  | framework |
| `src/framework/script/script-registry.js` | 1 | 11,450 | todo |  | framework |
| `src/framework/script/script-type.js` | 1 | 3,723 | todo |  | framework |
| `src/framework/script/script-types.js` | 1 | 141 | converted | upstream framework/{scene-registry,bundle,handlers,asset,application,components/element,components/script} (37 files, 670 tests) + full suite, against the lane test build: same list | framework |
| `src/framework/script/script.js` | 1 | 16,297 | todo |  | framework |
| `src/framework/template.js` | 1 | 1,433 | todo |  | framework |
| `src/framework/xr/constants.js` | 3 | 5,964 | converted | upstream suite (redirected) | integrator |
| `src/framework/xr/xr-anchor.js` | 3 | 7,515 | converted | test/lanes/next/xr-b.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-anchors.js` | 3 | 15,144 | converted | test/lanes/next/xr-b.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-dom-overlay.js` | 3 | 3,556 | converted | test/lanes/next/xr-b.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-finger.js` | 3 | 1,581 | converted | test/framework/xr (26/26); framework/ suite; hand differential (scratch, 40 frames) | next |
| `src/framework/xr/xr-hand.js` | 3 | 9,103 | converted | test/framework/xr via XrInputSource; not exported yet (request 6) | next |
| `src/framework/xr/xr-hit-test-source.js` | 3 | 5,738 | converted | test/framework/xr/xr-hit-test-source.test.mjs; test/lanes/next/xr-b.differential.mjs | next |
| `src/framework/xr/xr-hit-test.js` | 3 | 13,267 | converted | test/framework/xr/xr-hit-test.test.mjs; test/lanes/next/xr-b.differential.mjs | next |
| `src/framework/xr/xr-image-tracking.js` | 3 | 6,751 | converted | test/lanes/next/xr-c.differential.mjs; test/framework/xr/xr-manager.test.mjs | next |
| `src/framework/xr/xr-input-source.js` | 3 | 23,372 | converted | test/framework/xr/xr-input-source.test.mjs; framework/ suite | next |
| `src/framework/xr/xr-input.js` | 3 | 10,256 | converted | test/framework/xr/xr-manager.test.mjs; framework/ suite | next |
| `src/framework/xr/xr-joint.js` | 3 | 5,390 | converted | test/framework/xr/xr-joint.test.mjs; framework/ suite | next |
| `src/framework/xr/xr-light-estimation.js` | 3 | 7,384 | converted | test/lanes/next/xr-b.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-manager.js` | 3 | 42,380 | todo |  | next |
| `src/framework/xr/xr-mesh-detection.js` | 3 | 5,184 | converted | test/lanes/next/xr-c.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-mesh.js` | 3 | 3,962 | converted | test/framework/xr/xr-mesh.test.mjs; test/lanes/next/xr-c.differential.mjs | next |
| `src/framework/xr/xr-plane-detection.js` | 3 | 5,571 | converted | test/lanes/next/xr-c.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-plane.js` | 3 | 6,170 | converted | test/framework/xr/xr-plane.test.mjs; test/lanes/next/xr-c.differential.mjs | next |
| `src/framework/xr/xr-tracked-image.js` | 3 | 5,542 | converted | test/lanes/next/xr-c.differential.mjs; framework/ suite | next |
| `src/framework/xr/xr-view.js` | 3 | 12,449 | todo |  | next |
| `src/framework/xr/xr-views.js` | 3 | 7,802 | todo |  | next |
| `src/index.js` | 1 | 25,275 | todo |  | integrator |
| `src/platform/graphics/bind-group-format.js` | 1 | 16,363 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/bind-group.js` | 1 | 16,640 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/blend-state-utils.js` | 1 | 2,265 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/blend-state.js` | 1 | 19,180 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/buffer-utils.js` | 1 | 2,285 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/built-in-textures.js` | 1 | 1,509 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/compute-pass.js` | 1 | 6,351 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/compute.js` | 1 | 28,241 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/constants.js` | 1 | 66,553 | converted | upstream suite; diff shapes-core (pixelFormatInfo + tables) | integrator |
| `src/platform/graphics/debug-graphics.js` | 1 | 1,539 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/depth-state.js` | 1 | 7,291 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/device-cache.js` | 1 | 1,631 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/draw-commands.js` | 1 | 5,541 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/dynamic-buffer.js` | 1 | 3,168 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/dynamic-buffers.js` | 1 | 6,235 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/frame-pass.js` | 1 | 12,207 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/gpu-profiler.js` | 1 | 9,165 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/graphics-device-create.js` | 1 | 8,710 | todo |  | graphics |
| `src/platform/graphics/graphics-device.js` | 1 | 71,292 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/index-buffer.js` | 1 | 10,631 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/mesh-instance-storage.js` | 1 | 9,505 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/multi-sampled-texture-cache.js` | 1 | 1,003 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-bind-group-format.js` | 1 | 156 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-bind-group.js` | 1 | 169 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-draw-commands.js` | 1 | 193 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-dynamic-buffers.js` | 1 | 1,735 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-graphics-device.js` | 1 | 4,449 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/null/null-index-buffer.js` | 1 | 205 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-render-target.js` | 1 | 271 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-shader.js` | 1 | 206 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-texture.js` | 1 | 256 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-uniform-buffer.js` | 1 | 218 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/null/null-vertex-buffer.js` | 1 | 238 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/primitive-utils.js` | 1 | 1,136 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/render-pass.js` | 1 | 36,590 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/render-target.js` | 1 | 52,513 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/scene-color-map-handle.js` | 1 | 2,787 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/scene-depth-map-handle.js` | 1 | 4,984 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/scope-id.js` | 1 | 1,205 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/scope-space.js` | 1 | 1,335 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/shader-chunks/compute/dispatch-threads.js` | 1 | 1,776 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/compute/scene-color.js` | 1 | 2,917 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/compute/scene-depth.js` | 1 | 3,946 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/gles3.js` | 1 | 2,877 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/half-types.js` | 1 | 847 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/shared-wgsl.js` | 1 | 998 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/shared.js` | 1 | 553 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu-clear.js` | 1 | 1,566 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu-depth-resolve.js` | 1 | 1,532 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu-mipmap-3d.js` | 1 | 3,305 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu-mipmap.js` | 1 | 3,828 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu-wgsl.js` | 1 | 30 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/frag/webgpu.js` | 1 | 3,136 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/vert/gles3.js` | 1 | 379 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/vert/webgpu-wgsl.js` | 1 | 51 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-chunks/vert/webgpu.js` | 1 | 631 | converted | test/lanes/graphics/shader-chunks.check.mjs: byte-identical to the upstream default export (16/16); consumed by shader-definition-utils under the redirected suite; default-export modules are not redirectable, upstream importers keep upstream copies | graphics |
| `src/platform/graphics/shader-definition-utils.js` | 1 | 15,966 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/shader-processor-glsl.js` | 1 | 24,189 | converted | upstream suite with the lane redirected (round 4); differential test/lanes/graphics/shader-processor-glsl.differential.mjs | graphics |
| `src/platform/graphics/shader-processor-options.js` | 1 | 6,038 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/shader.js` | 1 | 15,242 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/stencil-parameters.js` | 1 | 7,178 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/storage-buffer.js` | 1 | 7,769 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/texture-utils.js` | 1 | 4,593 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/texture-view.js` | 1 | 2,946 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/texture.js` | 1 | 68,919 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/transform-feedback.js` | 1 | 15,930 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/uniform-buffer-format.js` | 1 | 11,417 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/uniform-buffer.js` | 1 | 16,007 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/upload-stream.js` | 1 | 3,130 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/version.js` | 1 | 383 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/versioned-object.js` | 1 | 475 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/vertex-buffer.js` | 1 | 8,042 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/vertex-format.js` | 1 | 14,438 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/vertex-iterator.js` | 1 | 17,247 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/view-bind-group-format.js` | 1 | 2,131 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/webgl/webgl-bind-group-format.js` | 1 | 402 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-bind-group.js` | 1 | 1,676 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-buffer.js` | 1 | 2,554 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-draw-commands.js` | 1 | 2,538 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-dynamic-buffer.js` | 1 | 2,427 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-dynamic-buffers.js` | 1 | 4,000 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-gpu-profiler.js` | 1 | 5,434 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-graphics-device.js` | 1 | 137,067 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-index-buffer.js` | 1 | 951 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-mipmap-renderer.js` | 1 | 12,004 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-render-target.js` | 1 | 20,584 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-shader-input.js` | 1 | 3,234 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/graphics/webgl/webgl-shader-processor-glsl.js` | 1 | 5,260 | converted | upstream suite with the lane redirected (round 4); differential test/lanes/graphics/shader-processor-glsl.differential.mjs | graphics |
| `src/platform/graphics/webgl/webgl-shader.js` | 1 | 18,748 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-texture.js` | 1 | 41,440 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-uniform-buffer.js` | 1 | 552 | converted | upstream suite, lane redirected (round 2): 4,818 tests, 4,774 pass / 0 fail / 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-upload-stream.js` | 1 | 8,606 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-vertex-buffer.js` | 1 | 5,676 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgl/webgl-xr-bridge.js` | 1 | 10,118 | todo |  | graphics |
| `src/platform/graphics/webgl/webgl-xr-msaa-copy.js` | 1 | 6,793 | converted | round 3: full upstream suite with the lane barrel build redirected (scripts/lanes/graphics/build-lane.sh): 4,818 tests, 4,774 passed, 0 failed, 44 pending, 0 differences from test/upstream-baseline.json | graphics |
| `src/platform/graphics/webgpu/constants.js` | 2 | 5,536 | todo |  | next |
| `src/platform/graphics/webgpu/navigator-gpu.js` | 2 | 1,173 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-bind-group-format.js` | 2 | 8,981 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-bind-group.js` | 2 | 9,085 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-buffer.js` | 2 | 5,411 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-clear-renderer.js` | 2 | 4,846 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-compute-pipeline.js` | 2 | 4,187 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-compute.js` | 2 | 12,904 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-debug.js` | 2 | 5,978 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-draw-commands.js` | 2 | 4,045 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-dynamic-buffer.js` | 2 | 1,732 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-dynamic-buffers.js` | 2 | 4,507 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-gpu-profiler.js` | 2 | 1,446 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-graphics-device.js` | 2 | 89,644 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-index-buffer.js` | 2 | 889 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-mipmap-renderer.js` | 2 | 13,400 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-pipeline.js` | 2 | 2,695 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-query-set.js` | 2 | 6,067 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-render-pipeline.js` | 2 | 20,767 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-render-target.js` | 2 | 29,513 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-resolver.js` | 2 | 7,075 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-shader-processor-wgsl.js` | 2 | 66,395 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-shader.js` | 2 | 12,288 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-texture.js` | 2 | 31,776 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-uniform-buffer.js` | 2 | 483 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-upload-stream.js` | 2 | 8,137 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-utils.js` | 2 | 510 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-vertex-buffer-layout.js` | 2 | 4,357 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-vertex-buffer.js` | 2 | 595 | todo |  | next |
| `src/platform/graphics/webgpu/webgpu-xr-bridge.js` | 2 | 17,916 | todo |  | next |
| `src/platform/graphics/xr-bridge.js` | 1 | 6,082 | converted | upstream suite with the lane redirected (round 4) | graphics |
| `src/platform/input/constants.js` | 1 | 12,558 | converted | upstream suite (redirected) | integrator |
| `src/platform/input/controller.js` | 1 | 12,939 | converted | upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/controller-diff.mjs (84 reads, 0 differ) | extras |
| `src/platform/input/game-pads.js` | 1 | 32,967 | converted | test/platform/input/game-pads.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input | extras |
| `src/platform/input/keyboard-event.js` | 1 | 1,445 | converted | test/platform/input/keyboard.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/input/keyboard.js` | 1 | 12,304 | converted | test/platform/input/keyboard.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/input/mouse-event.js` | 1 | 5,306 | converted | test/platform/input/mouse.test.mjs; test/platform/input/mouse-movement.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/input/mouse.js` | 1 | 13,411 | converted | test/platform/input/mouse.test.mjs; test/platform/input/mouse-movement.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/input/touch-device.js` | 1 | 6,106 | converted | test/platform/input/touch-device.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/input/touch-event.js` | 1 | 3,916 | converted | test/platform/input/touch-device.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:input; test/lanes/extras/input-devices-diff.mjs | extras |
| `src/platform/net/http.js` | 1 | 30,674 | verified | test/platform/net/http.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:net; test/lanes/extras/http-diff.mjs | extras |
| `src/platform/sound/constants.js` | 1 | 311 | converted | upstream suite (redirected) | integrator |
| `src/platform/sound/instance.js` | 1 | 34,405 | verified | test/platform/sound/instance.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:sound; test/lanes/extras/sound-diff.mjs | extras |
| `src/platform/sound/instance3d.js` | 1 | 7,312 | verified | test/platform/sound/instance.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:sound; test/lanes/extras/sound-diff.mjs | extras |
| `src/platform/sound/listener.js` | 1 | 2,712 | verified | test/platform/sound/instance.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:sound; test/lanes/extras/sound-diff.mjs | extras |
| `src/platform/sound/manager.js` | 1 | 5,899 | verified | test/platform/sound/instance.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:sound; test/lanes/extras/sound-diff.mjs | extras |
| `src/platform/sound/sound.js` | 1 | 1,034 | verified | test/platform/sound/instance.test.mjs; test/framework/handlers/audio-handler.test.mjs; upstream suite --lane extras (4774/4774, 0 differ); surface:sound; test/lanes/extras/sound-diff.mjs | extras |
| `src/scene/animation/animation.js` | 1 | 2,055 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29); differential test/lanes/scene/skeleton.differential.mjs: 300 programs x 60 steps, 1,313,400 values bit-exact | scene |
| `src/scene/animation/skeleton.js` | 1 | 10,338 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29); differential test/lanes/scene/skeleton.differential.mjs: 300 programs x 60 steps, 1,313,400 values bit-exact | scene |
| `src/scene/area-light-luts.js` | 1 | 3,405 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/batching/batch-group.js` | 1 | 2,317 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/batching/batch-manager.js` | 1 | 37,355 | todo |  | scene |
| `src/scene/batching/batch.js` | 1 | 3,138 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/batching/skin-batch-instance.js` | 1 | 1,417 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/camera-shader-params.js` | 1 | 10,402 | verified | src/shaderlib/camera-shader-params.lil; differential: 20 runs x 300 random setters, defines/getters/markDirty calls equal, hash equality classes equal (hash value is internal and differs); upstream suite matches baseline with the file redirected (leaves.test.mjs); programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/camera.js` | 1 | 46,821 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/clip-planes.js` | 1 | 4,814 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29); differential test/lanes/scene/leaves.differential.mjs (865,542 values bit-exact) | scene |
| `src/scene/composition/layer-composition.js` | 1 | 29,499 | todo |  | scene |
| `src/scene/composition/render-action.js` | 1 | 1,641 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/compress/compress-utils.js` | 1 | 1,844 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/compress/decompress.js` | 1 | 1,612 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/constants.js` | 1 | 35,232 | converted | upstream suite; diff shapes-core (scene tables) | integrator |
| `src/scene/fog-params.js` | 1 | 1,213 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/frame-graph.js` | 1 | 10,854 | todo |  | scene |
| `src/scene/geometry/box-geometry.js` | 1 | 6,401 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/capsule-geometry.js` | 1 | 2,733 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/circle-geometry.js` | 1 | 4,699 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/cone-base-geometry.js` | 1 | 11,278 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/cone-geometry.js` | 1 | 2,708 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/cylinder-geometry.js` | 1 | 2,733 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/dome-geometry.js` | 1 | 3,111 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/geometry-utils.js` | 1 | 6,726 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/geometry.js` | 1 | 2,135 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/plane-geometry.js` | 1 | 3,811 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/rounded-box-geometry.js` | 1 | 10,214 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/sphere-geometry.js` | 1 | 4,640 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/geometry/torus-geometry.js` | 1 | 4,454 | converted | full upstream suite with geometry/* redirected: 4771 passed, 44 pending, 0 mismatches vs baseline (scripts/lanes/scene/test.mjs); bit-exact differential test/lanes/scene/geometry.differential.mjs (227 configs, 213,464 elements) (re-run round 3 with core and graph-node redirected too: same); rendering check pending | scene |
| `src/scene/graph-node.js` | 1 | 63,395 | converted | full upstream suite with core (17 files), geometry/* and graph-node redirected to src/scene/lane.lil: 4771 passed, 44 pending, 0 mismatches vs baseline; bit-exact differential test/lanes/scene/graph-node.differential.mjs (300 seeded programs, 36,000 steps, 8,216,285 floats, events and exceptions equal); rendering check pending | scene |
| `src/scene/graphics/env-lighting.js` | 1 | 10,850 | todo |  | scene |
| `src/scene/graphics/fisheye-projection.js` | 1 | 3,896 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/graphics/frame-pass-color-grab.js` | 1 | 5,882 | todo |  | scene |
| `src/scene/graphics/frame-pass-depth-grab.js` | 1 | 5,361 | todo |  | scene |
| `src/scene/graphics/light-cube.js` | 1 | 1,413 | todo |  | scene |
| `src/scene/graphics/lightmap-cache.js` | 1 | 674 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/graphics/noise-textures.js` | 1 | 1,247 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/graphics/post-effect.js` | 1 | 3,280 | todo |  | scene |
| `src/scene/graphics/prefix-sum-kernel.js` | 1 | 11,377 | todo |  | scene |
| `src/scene/graphics/quad-render-utils.js` | 1 | 4,041 | todo |  | scene |
| `src/scene/graphics/quad-render.js` | 1 | 6,278 | todo |  | scene |
| `src/scene/graphics/radix-sort/compute-radix-sort-base.js` | 1 | 12,269 | todo |  | scene |
| `src/scene/graphics/radix-sort/compute-radix-sort-multipass.js` | 1 | 25,416 | todo |  | scene |
| `src/scene/graphics/radix-sort/compute-radix-sort-onesweep.js` | 1 | 31,599 | todo |  | scene |
| `src/scene/graphics/radix-sort/compute-radix-sort.js` | 1 | 12,743 | todo |  | scene |
| `src/scene/graphics/render-pass-shader-quad.js` | 1 | 10,235 | todo |  | scene |
| `src/scene/graphics/reproject-texture.js` | 1 | 19,040 | todo |  | scene |
| `src/scene/gsplat-unified/constants.js` | 3 | 365 | converted | upstream suite (redirected) | integrator |
| `src/scene/gsplat-unified/gsplat-alloc-id.js` | 3 | 366 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-asset-loader-base.js` | 3 | 1,903 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-budget-balancer.js` | 3 | 9,752 | converted | native src/next/gsplat/budget-balancer.lil (octree instances read through extern class declarations until converted); upstream: 27 gsplat test files, 308/308 pass with this file redirected (with both sort workers), same pass list as upstream (scripts/lanes/next/test-upstream-lane.mjs); differential test/lanes/next/budget-balancer.differential.mjs: 1,596 cuts identical (positions bit-exact, stamps, stop) over 60 random scenes, both modes; size effort 16: 1,976/987/870 B vs upstream esbuild 2,027/949/874; benchmarks/lanes/next/budget-balancer.bench.mjs: unresolved (0.59-1.34x on a saturated machine), re-measure | next |
| `src/scene/gsplat-unified/gsplat-director.js` | 3 | 19,671 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-frustum-culler.js` | 3 | 9,016 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-hybrid-renderer-scratch.js` | 3 | 2,847 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-hybrid-renderer.js` | 3 | 43,876 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-info.js` | 3 | 19,975 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-interval-compaction.js` | 3 | 22,685 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-interval-data.js` | 3 | 2,248 | converted | native src/next/gsplat/interval-data.lil (internal); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected | next |
| `src/scene/gsplat-unified/gsplat-lod-colors.js` | 3 | 2,004 | converted | native src/next/gsplat/lod-colors.lil (internal); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected | next |
| `src/scene/gsplat-unified/gsplat-lod-tree.js` | 3 | 7,742 | converted | native src/next/gsplat/lod-tree.lil (internal; flat per-entry typed tables); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected (300 random manifests) | next |
| `src/scene/gsplat-unified/gsplat-manager.js` | 3 | 41,935 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-octree-instance.js` | 3 | 50,883 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-octree-node.js` | 3 | 1,674 | converted | native src/next/gsplat/octree-node.lil (internal); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected | next |
| `src/scene/gsplat-unified/gsplat-octree.js` | 3 | 29,674 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-octree.resource.js` | 3 | 4,785 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-params.js` | 3 | 42,248 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-placement-state-tracker.js` | 3 | 2,858 | converted | native src/next/gsplat/placement-state-tracker.lil (internal); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected | next |
| `src/scene/gsplat-unified/gsplat-placement.js` | 3 | 10,928 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-projector-constants.js` | 3 | 2,539 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-projector.js` | 3 | 42,779 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-quad-renderer.js` | 3 | 19,011 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-renderer.js` | 3 | 10,539 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-shadow-renderer.js` | 3 | 39,563 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-sort-bin-weights.js` | 3 | 5,706 | converted | native src/next/gsplat/sort-bin-weights-api.lil over the kernel shared with the unified sort worker (internal); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-leaves.differential.mjs: 14,898 entries identical (bits/bytes), perturbation detected; unified-sorter differential still 480 sorts identical after the kernel split | next |
| `src/scene/gsplat-unified/gsplat-unified-sort-worker.js` | 3 | 21,979 | converted | kernel src/next/gsplat/unified-splat-sorter.lil (+ sort-bin-weights.lil), message shell test/lanes/next/unified-sort-worker-shell.mjs; upstream: 27 gsplat test files, 308/308 pass with this file redirected, same pass list as upstream (scripts/lanes/next/test-upstream-lane.mjs); differential test/lanes/next/unified-sorter.differential.mjs: 480 sorts bit-identical (binned/log depth/radial, intervals, negative scale, NaN, overflow warnings); benchmarks/lanes/next/unified-sort.bench.mjs: binned 0.96-0.98x, log depth 0.65-0.78x, radial 0.71x (1.75M) / 1.0x (175k); shell is JS until the worker delivery entry exists (lane doc request 1) | next |
| `src/scene/gsplat-unified/gsplat-unified-sorter.js` | 3 | 9,054 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-varyings.js` | 3 | 12,110 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-work-buffer-render-pass.js` | 3 | 14,074 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-work-buffer.js` | 3 | 17,939 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-world-state.js` | 3 | 13,231 | todo |  | next |
| `src/scene/gsplat-unified/gsplat-world.js` | 3 | 54,926 | todo |  | next |
| `src/scene/gsplat/gsplat-compressed-data.js` | 3 | 11,640 | converted | native src/next/gsplat/gsplat-compressed-data.lil (internal; kept upstream in the package redirect); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-data.differential.mjs: 6,688 entries identical over 120 PLY + 60 compressed scenes, perturbations detected; bench (1M): decompress 0.047x, getCenters 0.898x | next |
| `src/scene/gsplat/gsplat-compressed-resource.js` | 3 | 4,889 | todo |  | next |
| `src/scene/gsplat/gsplat-container.js` | 3 | 7,331 | todo |  | next |
| `src/scene/gsplat/gsplat-data.js` | 3 | 15,330 | converted | native src/next/gsplat/gsplat-data.lil (public GSplatData; columns resolved once per call into a PlyCol table, radix-sorted Morton order); upstream: full suite with the lane redirected (test-output/lane-next.mjs), 4774/4818 passed, 0 failed, same pass list as upstream, 72 files redirected (2026-11-29); upstream: gsplat tests against the internals build (test-output/next-barrel.mjs, scripts/lanes/next/build-internals.mjs) with this file redirected: 208/208 passed, same pass list, 16 files redirected (2026-11-29); differential test/lanes/next/gsplat-data.differential.mjs: 6,688 entries identical over 120 PLY + 60 compressed scenes, perturbations detected; benchmarks/lanes/next/gsplat-data.bench.mjs (1M splats): calcMortonOrder 0.022x, reorderData 0.118x, reorder 0.755x, calcAabb 0.491x, getCenters 0.767x, shBands 0.123x | next |
| `src/scene/gsplat/gsplat-format.js` | 3 | 23,109 | todo |  | next |
| `src/scene/gsplat/gsplat-instance.js` | 3 | 8,969 | todo |  | next |
| `src/scene/gsplat/gsplat-resource-base.js` | 3 | 13,144 | todo |  | next |
| `src/scene/gsplat/gsplat-resource-cleanup.js` | 3 | 1,699 | todo |  | next |
| `src/scene/gsplat/gsplat-resource.js` | 3 | 12,017 | todo |  | next |
| `src/scene/gsplat/gsplat-sog-blind.js` | 3 | 5,495 | todo |  | next |
| `src/scene/gsplat/gsplat-sog-data.js` | 3 | 21,807 | todo |  | next |
| `src/scene/gsplat/gsplat-sog-resource.js` | 3 | 8,613 | todo |  | next |
| `src/scene/gsplat/gsplat-sort-worker.js` | 3 | 11,862 | converted | worker entry src/next/gsplat/sort-worker.lil over kernel splat-sorter.lil, compiled as a bare script (free name `myself`); test/lanes/next/sort-worker-shell.mjs serves it as `SortWorker` (new Function, so GSplatSorter`s toString() delivery runs unchanged); upstream: 27 gsplat test files incl. test/scene/gsplat-sorter.test.mjs, 308/308 pass with both sort workers redirected, same pass list (scripts/lanes/next/test-upstream-lane.mjs); differential test/lanes/next/sort-worker.differential.mjs: 960 messages / 214 sorted replies identical (GSplatSorter message sequences, mapping on/off, order handback, skips) + 8 sorts of 50k splats in real worker_threads workers; kernel differential splat-sorter.differential.mjs 300 sorts + 60 skips; benchmarks/lanes/next/sort-worker.bench.mjs (whole message path): 0.78-0.82x at 100k, 0.66-0.80x at 1M, 0.50-0.88x at 3M; size loss: 4,022 / 1,828 / 1,597 B (raw/gzip/brotli, effort 16) vs upstream esbuild-minified 3,173 / 1,596 / 1,424 B; compiler issues in lane doc | next |
| `src/scene/gsplat/gsplat-sorter.js` | 3 | 6,481 | todo |  | next |
| `src/scene/gsplat/gsplat-streams.js` | 3 | 6,287 | todo |  | next |
| `src/scene/immediate/immediate-batch.js` | 1 | 9,222 | todo |  | scene |
| `src/scene/immediate/immediate-batches.js` | 1 | 801 | todo |  | scene |
| `src/scene/immediate/immediate.js` | 1 | 8,551 | todo |  | scene |
| `src/scene/immediate/line-writer.js` | 1 | 6,083 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29); differential test/lanes/scene/leaves.differential.mjs (865,542 values bit-exact) | scene |
| `src/scene/layer.js` | 1 | 31,196 | todo |  | scene |
| `src/scene/light-mask.js` | 1 | 1,348 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29); differential test/lanes/scene/leaves.differential.mjs (865,542 values bit-exact) | scene |
| `src/scene/light.js` | 1 | 43,988 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29); differential test/lanes/scene/light.differential.mjs: 300 programs x 80 steps, 2,778,517 values equal | scene |
| `src/scene/lighting/light-list.js` | 1 | 4,682 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/lighting/light-slot-uniforms.js` | 1 | 20,979 | todo |  | scene |
| `src/scene/lighting/light-texture-atlas.js` | 1 | 14,277 | todo |  | scene |
| `src/scene/lighting/lighting-params.js` | 1 | 10,944 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/lighting/lights-buffer.js` | 1 | 11,668 | todo |  | scene |
| `src/scene/lighting/world-clusters-debug.js` | 1 | 8,429 | todo |  | scene |
| `src/scene/lighting/world-clusters.js` | 1 | 15,785 | todo |  | scene |
| `src/scene/materials/default-material.js` | 1 | 1,206 | verified | src/shaderlib/default-material.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): get/set per device, DeviceCache asserts equal | shaderlib |
| `src/scene/materials/lit-material-options-builder.js` | 1 | 9,547 | verified | src/shaderlib/lit-material-options-builder.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/materials/lit-material-options.js` | 1 | 456 | verified | src/shaderlib/lit-material-options.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/materials/lit-material.js` | 1 | 3,673 | verified | src/shaderlib/lit-material.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): LitMaterial option fields and user chunks: sources byte-identical | shaderlib |
| `src/scene/materials/material-debug.js` | 1 | 10,766 | verified | src/shaderlib/material-debug.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): 1,000 cases: unapplied/mutated-override reports and warnings equal | shaderlib |
| `src/scene/materials/material-property.js` | 1 | 3,813 | verified | src/shaderlib/material-property.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): MaterialProperty fields and every converter on random values, storage bit-equal | shaderlib |
| `src/scene/materials/material-uniform-buffer-layout.js` | 1 | 5,176 | verified | src/shaderlib/material-uniform-buffer-layout.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): random property lists: layout keys, offsets and asserts equal | shaderlib |
| `src/scene/materials/material.js` | 1 | 58,949 | verified | src/shaderlib/material.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): Material state (blend/depth/stencil, cull, parameters, copy/clone, unknown blendType assert), 16,784 checks | shaderlib |
| `src/scene/materials/shader-material.js` | 1 | 7,801 | verified | src/shaderlib/shader-material.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): ShaderMaterial getShaderVariant: vshader/fshader/attributes/name byte-identical, cache classes equal | shaderlib |
| `src/scene/materials/standard-material-map-transforms.js` | 1 | 12,270 | verified | src/shaderlib/standard-material-map-transforms.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): map transform uniforms on random materials, bit-equal | shaderlib |
| `src/scene/materials/standard-material-options-builder.js` | 1 | 22,160 | verified | src/shaderlib/standard-material-options-builder.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/materials/standard-material-options.js` | 1 | 3,442 | verified | src/shaderlib/standard-material-options.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/materials/standard-material-parameters.js` | 1 | 6,119 | verified | src/shaderlib/standard-material-parameters.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): parameter tables equal | shaderlib |
| `src/scene/materials/standard-material-textures.js` | 1 | 3,209 | verified | src/shaderlib/standard-material-textures.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): texture descriptors, identifiers and sharing equal | shaderlib |
| `src/scene/materials/standard-material-validator.js` | 1 | 6,882 | verified | src/shaderlib/standard-material-validator.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): random valid/invalid inputs: results and warnings equal | shaderlib |
| `src/scene/materials/standard-material.js` | 1 | 109,680 | verified | src/shaderlib/standard-material.lil (+ scripts/lanes/shaderlib/gen-standard-material.mjs); upstream suite with the file redirected shows no failure beyond the 23 the main merge brings (leaves.test.mjs); standard-material.differential.mjs: 207,299 checks equal (274 accessors, defaults, random writes, dirty flag, modified uniforms, copy); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): standard-material.differential (207,299 checks) and StandardMaterial user chunks, 0 differ | shaderlib |
| `src/scene/mesh-instance.js` | 1 | 78,339 | todo |  | scene |
| `src/scene/mesh.js` | 1 | 46,801 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/model.js` | 1 | 6,383 | todo |  | scene |
| `src/scene/morph-instance.js` | 1 | 9,967 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/morph-target.js` | 1 | 3,167 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/morph.js` | 1 | 12,207 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending | scene |
| `src/scene/particle-system/cpu-updater.js` | 1 | 19,593 | todo |  | scene |
| `src/scene/particle-system/gpu-updater.js` | 1 | 7,944 | todo |  | scene |
| `src/scene/particle-system/particle-emitter.js` | 1 | 47,390 | todo |  | scene |
| `src/scene/particle-system/particle-material.js` | 1 | 3,078 | todo |  | scene |
| `src/scene/picker-id.js` | 1 | 292 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/render-view.js` | 1 | 5,673 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/render.js` | 1 | 2,217 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/renderer/culler.js` | 1 | 22,688 | todo |  | scene |
| `src/scene/renderer/forward-renderer.js` | 1 | 39,328 | todo |  | scene |
| `src/scene/renderer/frame-pass-multi-view.js` | 1 | 5,705 | todo |  | scene |
| `src/scene/renderer/frame-pass-postprocessing.js` | 1 | 689 | todo |  | scene |
| `src/scene/renderer/frame-pass-update-clustered.js` | 1 | 2,892 | todo |  | scene |
| `src/scene/renderer/layer-render-step.js` | 1 | 2,071 | todo |  | scene |
| `src/scene/renderer/light-camera.js` | 1 | 3,122 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/renderer/mesh-instance-sorter.js` | 1 | 6,250 | converted | round 4: full upstream suite (v2.24.3, 4818 tests) with the lane test build redirected (scripts/lanes/scene/test-entry.mjs + test-upstream --lane scene): 4774 passed, 44 pending, same pass/fail list as upstream; differential and rendering check pending; differential test/lanes/scene/leaves.differential.mjs (865,542 values bit-exact) | scene |
| `src/scene/renderer/render-pass-cookie-renderer.js` | 1 | 7,304 | todo |  | scene |
| `src/scene/renderer/render-pass-forward.js` | 1 | 28,286 | todo |  | scene |
| `src/scene/renderer/render-pass-shadow-directional.js` | 1 | 2,539 | todo |  | scene |
| `src/scene/renderer/render-pass-shadow-local-clustered.js` | 1 | 2,064 | todo |  | scene |
| `src/scene/renderer/render-pass-shadow-local-non-clustered.js` | 1 | 1,384 | todo |  | scene |
| `src/scene/renderer/renderer.js` | 1 | 57,839 | todo |  | scene |
| `src/scene/renderer/shadow-map-cache.js` | 1 | 2,139 | todo |  | scene |
| `src/scene/renderer/shadow-map.js` | 1 | 6,074 | todo |  | scene |
| `src/scene/renderer/shadow-renderer-directional.js` | 1 | 20,977 | todo |  | scene |
| `src/scene/renderer/shadow-renderer-local.js` | 1 | 6,018 | todo |  | scene |
| `src/scene/renderer/shadow-renderer.js` | 1 | 38,478 | todo |  | scene |
| `src/scene/renderer/view-textures.js` | 1 | 3,206 | todo |  | scene |
| `src/scene/renderer/world-clusters-allocator.js` | 1 | 7,100 | todo |  | scene |
| `src/scene/scene.js` | 1 | 37,393 | todo |  | scene |
| `src/scene/shader-lib/chunk-utils.js` | 1 | 686 | verified | src/shaderlib/chunk-utils.lil; differential: every encoding, equal results; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/get-program-library.js` | 1 | 1,193 | verified | src/shaderlib/get-program-library.lil; differential: unset device throws as upstream, first library kept; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/glsl/chunks/chunk-validation.js` | 1 | 5,068 | verified | src/shaderlib/chunk-validation.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): validateUserChunks and StandardMaterial user chunks through the lit shader (versions, removed/renamed names, warnings) | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/bayer.js` | 1 | 923 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (bayerPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/clipPlanes.js` | 1 | 2,158 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (clipPlanesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/decode.js` | 1 | 1,313 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (decodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/encode.js` | 1 | 1,431 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (encodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/envAtlas.js` | 1 | 901 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (envAtlasPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/envProc.js` | 1 | 256 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (envProcPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/flat-normal.js` | 1 | 2,304 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (flatNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/float-as-uint.js` | 1 | 1,269 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (floatAsUintPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/fog.js` | 1 | 1,159 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (fogPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/gamma.js` | 1 | 951 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (gammaPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/linearizeDepth.js` | 1 | 627 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (linearizeDepthPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/msdf.js` | 1 | 3,483 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (msdfPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/outputTex2D.js` | 1 | 141 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (outputTex2DPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/pick.js` | 1 | 931 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (pickPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/reversibleTonemap.js` | 1 | 900 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (reversibleTonemapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/scene-textures.js` | 1 | 1,946 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (sceneTexturesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/screenDepth.js` | 1 | 2,716 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (screenDepthPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/shadow-caster.js` | 1 | 1,888 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (shadowCasterPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/shadow-evsm-exponent.js` | 1 | 481 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (shadowEVSMExponentPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/spherical.js` | 1 | 343 | todo | generated into src/shaderlib/chunks/glsl/common-frag.lil (sphericalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemapping.js` | 1 | 767 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingAces.js` | 1 | 243 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingAcesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingAces2.js` | 1 | 843 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingAces2PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingAgx.js` | 1 | 2,580 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingAgxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingFilmic.js` | 1 | 473 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingFilmicPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingHejl.js` | 1 | 377 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingHejlPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingLinear.js` | 1 | 93 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingLinearPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingNeutral.js` | 1 | 687 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingNeutralPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/frag/tonemapping/tonemappingNone.js` | 1 | 77 | todo | generated into src/shaderlib/chunks/glsl/common-frag-tonemapping.lil (tonemappingNonePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/fullscreenQuad.js` | 1 | 197 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (fullscreenQuadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/msdf.js` | 1 | 907 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (msdfVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/normalCore.js` | 1 | 1,276 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (normalCoreVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/quad.js` | 1 | 394 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (quadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/skin.js` | 1 | 1,513 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (skinVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/skinBatch.js` | 1 | 712 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (skinBatchVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/transform.js` | 1 | 2,082 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (transformVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/transformCore.js` | 1 | 1,879 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (transformCoreVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/common/vert/transformInstancing.js` | 1 | 278 | todo | generated into src/shaderlib/chunks/glsl/common-vert.lil (transformInstancingVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/formats/containerCompactWrite.js` | 3 | 2,564 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag-formats.lil (glslCompactWrite); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/formats/containerPackedWrite.js` | 3 | 1,625 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag-formats.lil (glslPackedWrite); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplat.js` | 3 | 4,374 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (gsplatPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatCopyToWorkbuffer.js` | 3 | 4,897 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (glslGsplatCopyToWorkBufferPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatModify.js` | 3 | 511 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (gsplatModifyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatPacking.js` | 3 | 1,166 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (gsplatPackingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatProcess.js` | 3 | 1,461 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (glslGsplatProcess); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatSogCenters.js` | 3 | 721 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (glslSogCentersPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/frag/gsplatWorkBufferGeometry.js` | 3 | 4,209 | todo | generated into src/shaderlib/chunks/glsl/gsplat-frag.lil (gsplatWorkBufferGeometryPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/varyings/gsplatVaryingDeclPS.js` | 3 | 238 | todo | generated into src/shaderlib/chunks/glsl/gsplat-varyings.lil (glslVaryingDeclPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/varyings/gsplatVaryingDeclVS.js` | 3 | 247 | todo | generated into src/shaderlib/chunks/glsl/gsplat-varyings.lil (glslVaryingDeclVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/compressed.js` | 3 | 2,669 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatCompressedVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/compressedSH.js` | 3 | 1,504 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatCompressedSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerCompactRead.js` | 3 | 2,360 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (glslCompactRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerDecl.js` | 3 | 304 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatContainerDeclVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerFloatRead.js` | 3 | 300 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatContainerFloatReadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerPackedRead.js` | 3 | 1,729 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (glslPackedRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerRead.js` | 3 | 300 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatContainerReadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/containerSimpleRead.js` | 3 | 249 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (glslContainerSimpleRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/sog.js` | 3 | 3,408 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatSogVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/sogBlind.js` | 3 | 851 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatSogBlindVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/sogBlindField.js` | 3 | 336 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (glslBlindField); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/sogSH.js` | 3 | 1,274 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatSogSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/uncompressed.js` | 3 | 830 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatUncompressedVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/formats/uncompressedSH.js` | 3 | 2,138 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert-formats.lil (gsplatUncompressedSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplat.js` | 3 | 4,198 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatCenter.js` | 3 | 3,647 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatCenterVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatCommon.js` | 3 | 1,214 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatCommonVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatCopyInstancedQuad.js` | 3 | 1,692 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (glslGsplatCopyInstancedQuadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatCorner.js` | 3 | 6,896 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatCornerVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatEvalSH.js` | 3 | 3,634 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatEvalSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatFormat.js` | 3 | 89 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatFormatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatHelpers.js` | 3 | 2,660 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatHelpersVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatModify.js` | 3 | 1,163 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatModifyVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatOutput.js` | 3 | 988 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatOutputVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatQuatToMat3.js` | 3 | 742 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatQuatToMat3VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatSource.js` | 3 | 1,026 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatSourceVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatSplat.js` | 3 | 543 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatSplatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatStreamDecl.js` | 3 | 409 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (glslStreamDecl); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatStreamOutput.js` | 3 | 316 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (glslStreamOutput); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/gsplat/vert/gsplatStructs.js` | 3 | 1,438 | todo | generated into src/shaderlib/chunks/glsl/gsplat-vert.lil (gsplatStructsVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/frag/cookie-blit-2d.js` | 1 | 167 | todo | generated into src/shaderlib/chunks/glsl/internal-frag.lil (cookieBlit2DPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/frag/cookie-blit-cube.js` | 1 | 313 | todo | generated into src/shaderlib/chunks/glsl/internal-frag.lil (cookieBlitCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/frag/immediateLine.js` | 1 | 207 | todo | generated into src/shaderlib/chunks/glsl/internal-frag.lil (immediateLinePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/frag/reproject.js` | 1 | 8,407 | todo | generated into src/shaderlib/chunks/glsl/internal-frag.lil (reprojectPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/morph/frag/morph.js` | 1 | 1,073 | todo | generated into src/shaderlib/chunks/glsl/internal-morph-frag.lil (morphPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/morph/vert/morph.js` | 1 | 342 | todo | generated into src/shaderlib/chunks/glsl/internal-morph-vert.lil (morphVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/vert/cookie-blit.js` | 1 | 288 | todo | generated into src/shaderlib/chunks/glsl/internal-vert.lil (cookieBlitVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/vert/immediateLine.js` | 1 | 330 | todo | generated into src/shaderlib/chunks/glsl/internal-vert.lil (immediateLineVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/internal/vert/reproject.js` | 1 | 258 | todo | generated into src/shaderlib/chunks/glsl/internal-vert.lil (reprojectVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lightmapper/frag/bakeDirLmEnd.js` | 1 | 647 | todo | generated into src/shaderlib/chunks/glsl/lightmapper-frag.lil (bakeDirLmEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lightmapper/frag/bakeLmEnd.js` | 1 | 891 | todo | generated into src/shaderlib/chunks/glsl/lightmapper-frag.lil (bakeLmEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lightmapper/frag/bilateralDeNoise.js` | 1 | 3,444 | todo | generated into src/shaderlib/chunks/glsl/lightmapper-frag.lil (glslBilateralDeNoisePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lightmapper/frag/dilate.js` | 1 | 1,001 | todo | generated into src/shaderlib/chunks/glsl/lightmapper-frag.lil (glslDilatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/TBN.js` | 1 | 2,122 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (TBNPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/ambient.js` | 1 | 1,337 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (ambientPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/aoDiffuseOcc.js` | 1 | 178 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (aoDiffuseOccPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/aoSpecOcc.js` | 1 | 1,192 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (aoSpecOccPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/base.js` | 1 | 266 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (basePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/baseNineSliced.js` | 1 | 213 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (baseNineSlicedPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/baseNineSlicedTiled.js` | 1 | 236 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (baseNineSlicedTiledPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/blurVSM.js` | 1 | 645 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (blurVSMPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/clusteredLight.js` | 1 | 27,610 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (clusteredLightPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/clusteredLightCookies.js` | 1 | 1,134 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (clusteredLightCookiesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/clusteredLightShadows.js` | 1 | 3,186 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (clusteredLightShadowsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/clusteredLightUtils.js` | 1 | 2,172 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (clusteredLightUtilsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/combine.js` | 1 | 842 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (combinePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/cookie.js` | 1 | 1,646 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (cookiePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/cubeMapProject.js` | 1 | 754 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (cubeMapProjectPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/cubeMapRotate.js` | 1 | 233 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (cubeMapRotatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/debug-output.js` | 1 | 798 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (debugOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/debug-process-frontend.js` | 1 | 299 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (debugProcessFrontendPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/end.js` | 1 | 344 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (endPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/falloffInvSquared.js` | 1 | 563 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (falloffInvSquaredPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/falloffLinear.js` | 1 | 179 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (falloffLinearPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/fresnelSchlick.js` | 1 | 1,047 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (fresnelSchlickPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/iridescenceDiffraction.js` | 1 | 3,522 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (iridescenceDiffractionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightDiffuseLambert.js` | 1 | 161 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightDiffuseLambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightDirPoint.js` | 1 | 104 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightDirPointPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightSheen.js` | 1 | 898 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightSheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightSpecularAnisoGGX.js` | 1 | 1,587 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightSpecularAnisoGGXPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightSpecularBlinn.js` | 1 | 662 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightSpecularBlinnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightSpecularGGX.js` | 1 | 1,097 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightSpecularGGXPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/lightDeclaration.js` | 1 | 3,712 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (lightDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/lightEvaluation.js` | 1 | 230 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (lightEvaluationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/lightFunctionLight.js` | 1 | 12,086 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (lightFunctionLightPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/lightFunctionShadow.js` | 1 | 9,916 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (lightFunctionShadowPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/lighting.js` | 1 | 1,848 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (lightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowCascades.js` | 1 | 1,604 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowCascadesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowEVSM.js` | 1 | 3,424 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowEVSMPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowPCF1.js` | 1 | 655 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowPCF1PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowPCF3.js` | 1 | 2,611 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowPCF3PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowPCF5.js` | 1 | 2,229 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowPCF5PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowPCSS.js` | 1 | 5,755 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowPCSSPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lighting/shadowSoft.js` | 1 | 5,552 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-lighting.lil (shadowSoftPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/lightmapAdd.js` | 1 | 1,466 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (lightmapAddPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/litMain.js` | 1 | 767 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (litMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/ltc.js` | 1 | 14,293 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (ltcPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/metalnessModulate.js` | 1 | 566 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (metalnessModulatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/outline-declaration.js` | 1 | 88 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (outlineDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/outline-output.js` | 1 | 114 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (outlineOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/output.js` | 1 | 30 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (outputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/outputAlpha.js` | 1 | 329 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (outputAlphaPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-forward/litForwardBackend.js` | 1 | 9,599 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-forward.lil (litForwardBackendPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-forward/litForwardDeclaration.js` | 1 | 1,773 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-forward.lil (litForwardDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-forward/litForwardMain.js` | 1 | 1,799 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-forward.lil (litForwardMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-forward/litForwardPostCode.js` | 1 | 2,587 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-forward.lil (litForwardPostCodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-forward/litForwardPreCode.js` | 1 | 678 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-forward.lil (litForwardPreCodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-other/litOtherMain.js` | 1 | 639 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-other.lil (litOtherMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/pass-shadow/litShadowMain.js` | 1 | 2,558 | todo | generated into src/shaderlib/chunks/glsl/lit-frag-pass-shadow.lil (litShadowMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflDir.js` | 1 | 164 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflDirPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflDirAniso.js` | 1 | 843 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflDirAnisoPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionCC.js` | 1 | 162 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionCCPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionCube.js` | 1 | 437 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionEnv.js` | 1 | 1,953 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionEnvPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionEnvHQ.js` | 1 | 990 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionEnvHQPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionPlanar.js` | 1 | 3,345 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionPlanarPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionSheen.js` | 1 | 719 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionSheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/reflectionSphere.js` | 1 | 641 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (reflectionSpherePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/refractionCube.js` | 1 | 916 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (refractionCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/refractionDynamic.js` | 1 | 3,281 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (refractionDynamicPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/spot.js` | 1 | 275 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (spotPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/startNineSliced.js` | 1 | 77 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (startNineSlicedPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/startNineSlicedTiled.js` | 1 | 498 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (startNineSlicedTiledPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/twoSidedLighting.js` | 1 | 615 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (twoSidedLightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/frag/viewDir.js` | 1 | 107 | todo | generated into src/shaderlib/chunks/glsl/lit-frag.lil (viewDirPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/litMain.js` | 1 | 3,497 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (litMainVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/normal.js` | 1 | 228 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (normalVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uv0.js` | 1 | 697 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uv0VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uv1.js` | 1 | 77 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uv1VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uvSet.js` | 1 | 185 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uvSetVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uvSetAttribute.js` | 1 | 164 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uvSetAttributeVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uvSetVarying.js` | 1 | 172 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uvSetVaryingVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uvTransform.js` | 1 | 280 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uvTransformVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/lit/vert/uvTransformUniforms.js` | 1 | 169 | todo | generated into src/shaderlib/chunks/glsl/lit-vert.lil (uvTransformUniformsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle-shader.js` | 1 | 1,269 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_shaderPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle-simulation.js` | 1 | 646 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_simulationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle.js` | 1 | 719 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particlePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleInput.js` | 1 | 841 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleInputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleOutput.js` | 1 | 577 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterAABB.js` | 1 | 795 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterAABBPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterEnd.js` | 1 | 51 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterInit.js` | 1 | 1,045 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterInitPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterNoRespawn.js` | 1 | 154 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterNoRespawnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterOnStop.js` | 1 | 74 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterOnStopPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterRespawn.js` | 1 | 196 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterRespawnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterSphere.js` | 1 | 621 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterSpherePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particleUpdaterStart.js` | 1 | 2,932 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particleUpdaterStartPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_blendAdd.js` | 1 | 167 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_blendAddPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_blendMultiply.js` | 1 | 117 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_blendMultiplyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_blendNormal.js` | 1 | 57 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_blendNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_end.js` | 1 | 147 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_endPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_halflambert.js` | 1 | 169 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_halflambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_lambert.js` | 1 | 121 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_lambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_lighting.js` | 1 | 275 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_lightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_normalMap.js` | 1 | 199 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_normalMapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/frag/particle_soft.js` | 1 | 198 | todo | generated into src/shaderlib/chunks/glsl/particle-frag.lil (particle_softPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle-shader.js` | 1 | 2,118 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_shaderVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle.js` | 1 | 3,156 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particleVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particleAnimFrameClamp.js` | 1 | 139 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particleAnimFrameClampVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particleAnimFrameLoop.js` | 1 | 145 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particleAnimFrameLoopVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particleAnimTex.js` | 1 | 560 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particleAnimTexVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_TBN.js` | 1 | 259 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_TBNVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_billboard.js` | 1 | 131 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_billboardVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_cpu.js` | 1 | 3,353 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_cpuVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_cpu_end.js` | 1 | 566 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_cpu_endVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_customFace.js` | 1 | 132 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_customFaceVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_end.js` | 1 | 553 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_endVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_init.js` | 1 | 1,564 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_initVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_localShift.js` | 1 | 93 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_localShiftVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_mesh.js` | 1 | 219 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_meshVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_normal.js` | 1 | 92 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_normalVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_pointAlong.js` | 1 | 171 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_pointAlongVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_soft.js` | 1 | 69 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_softVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_stretch.js` | 1 | 349 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_stretchVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/particle/vert/particle_wrap.js` | 1 | 271 | todo | generated into src/shaderlib/chunks/glsl/particle-vert.lil (particle_wrapVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/render-pass/frag/compose/compose.js` | 1 | 3,241 | todo | generated into src/shaderlib/chunks/glsl/render-pass-frag-compose.lil (composePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/render-pass/frag/scene-depth-read.js` | 1 | 1,958 | todo | generated into src/shaderlib/chunks/glsl/render-pass-frag.lil (glslSceneDepthReadPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/skybox/frag/skybox.js` | 1 | 3,377 | todo | generated into src/shaderlib/chunks/glsl/skybox-frag.lil (skyboxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/skybox/vert/skybox.js` | 1 | 2,420 | todo | generated into src/shaderlib/chunks/glsl/skybox-vert.lil (skyboxVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/alphaTest.js` | 1 | 116 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (alphaTestPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/anisotropy.js` | 1 | 910 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (anisotropyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/ao.js` | 1 | 934 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (aoPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/clearCoat.js` | 1 | 440 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (clearCoatPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/clearCoatGloss.js` | 1 | 607 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (clearCoatGlossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/clearCoatNormal.js` | 1 | 517 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (clearCoatNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/detailModes.js` | 1 | 686 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (detailModesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/diffuse.js` | 1 | 921 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (diffusePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/diffuseTransmission.js` | 1 | 603 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (diffuseTransmissionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/diffuseTransmissionColor.js` | 1 | 718 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (diffuseTransmissionColorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/emissive.js` | 1 | 662 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (emissivePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/gloss.js` | 1 | 610 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (glossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/ior.js` | 1 | 216 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (iorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/iridescence.js` | 1 | 481 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (iridescencePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/iridescenceThickness.js` | 1 | 696 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (iridescenceThicknessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/lightmap.js` | 1 | 782 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (lightmapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/litShaderArgs.js` | 1 | 1,928 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (litShaderArgsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/litShaderCore.js` | 1 | 636 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (litShaderCorePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/metalness.js` | 1 | 568 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (metalnessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/normalMap.js` | 1 | 1,162 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (normalMapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/opacity-dither.js` | 1 | 1,925 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (opacityDitherPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/opacity.js` | 1 | 557 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (opacityPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/parallax.js` | 1 | 14,276 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (parallaxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/sheen.js` | 1 | 460 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (sheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/sheenGloss.js` | 1 | 604 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (sheenGlossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/specular.js` | 1 | 620 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (specularPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/specularityFactor.js` | 1 | 705 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (specularityFactorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/stdDeclaration.js` | 1 | 6,880 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (stdDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/stdFrontEnd.js` | 1 | 7,778 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (stdFrontEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/thickness.js` | 1 | 537 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (thicknessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/chunks/standard/frag/transmission.js` | 1 | 587 | todo | generated into src/shaderlib/chunks/glsl/standard-frag.lil (transmissionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/glsl/collections/compose-chunks-glsl.js` | 1 | 1,271 | todo | generated into src/shaderlib/chunks/glsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/glsl/collections/gsplat-chunks-glsl.js` | 3 | 2,643 | todo | generated into src/shaderlib/chunks/glsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/glsl/collections/particle-chunks-glsl.js` | 1 | 4,290 | todo | generated into src/shaderlib/chunks/glsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/glsl/collections/shader-chunks-glsl.js` | 1 | 15,681 | todo | generated into src/shaderlib/chunks/glsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/program-library.js` | 1 | 6,713 | verified | src/shaderlib/program-library.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/shader-lib/programs/lit-options-utils.js` | 1 | 1,360 | verified | src/shaderlib/lit-options-utils.lil; differential: generateKey/generateLightsKey of 300 randomly edited options (sparse lights, chunk keys, user props) equal; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/programs/lit-shader-options.js` | 1 | 7,221 | verified | src/shaderlib/lit-shader-options.lil; differential: own keys in order, every default value and type equal; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/programs/lit-shader.js` | 1 | 29,222 | verified | src/shaderlib/lit-shader.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/shader-lib/programs/lit.js` | 1 | 3,162 | verified | src/shaderlib/lit.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/shader-lib/programs/particle.js` | 1 | 3,934 | verified | src/shaderlib/particle.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): particle generator, 900 option sets: sources byte-identical, cache classes equal | shaderlib |
| `src/scene/shader-lib/programs/shader-generator-shader.js` | 1 | 5,957 | verified | src/shaderlib/shader-generator-shader.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): ShaderMaterial programs (GLSL/WGSL shaderDesc, defines, passes): sources byte-identical | shaderlib |
| `src/scene/shader-lib/programs/shader-generator.js` | 1 | 472 | verified | src/shaderlib/shader-generator.lil; differential: definesHash of 400 random define maps (mixed value types, escapes) equal; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/programs/standard.js` | 1 | 24,707 | verified | src/shaderlib/standard.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/shader-lib/shader-chunk-map.js` | 1 | 5,034 | verified | src/shaderlib/shader-chunk-map.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); program-source differential pending; programs differential (test/lanes/shaderlib/programs.differential.mjs): seeded StandardMaterial/LitMaterial settings x shader pass x object defines x vertex format x lights x camera params, GLSL (clustered and not) and WGSL, 22,000 shader variants, processed vshader/fshader/attributes/defines byte-identical and shader-cache classes equal both ways | shaderlib |
| `src/scene/shader-lib/shader-chunks.js` | 1 | 4,673 | verified | src/shaderlib/shader-chunks.lil (maps are the native ShaderChunkMap); differential: per-device/language maps, 60 random edit sequences of key/useWGSL/isDirty/version/entries, copy, registerValidation; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/shader-lib/shader-utils.js` | 1 | 14,399 | verified | src/shaderlib/shader-utils.lil; upstream suite matches baseline with the file redirected (leaves.test.mjs); differential (round 8, materials[-api].differential.mjs, GLSL+WGSL, 0 differ): createShader/createShaderFromCode via ShaderMaterial programs, asserts equal | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/comp/dispatch-core.js` | 1 | 412 | todo | generated into src/shaderlib/chunks/wgsl/common-comp.lil (dispatchCoreCS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/comp/indirect-core.js` | 1 | 797 | todo | generated into src/shaderlib/chunks/wgsl/common-comp.lil (indirectCoreCS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/comp/sort-indirect-args.js` | 1 | 2,216 | todo | generated into src/shaderlib/chunks/wgsl/common-comp.lil (sortIndirectArgsCS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/bayer.js` | 1 | 1,038 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (bayerPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/clipPlanes.js` | 1 | 2,254 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (clipPlanesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/decode.js` | 1 | 1,312 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (decodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/encode.js` | 1 | 1,441 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (encodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/envAtlas.js` | 1 | 948 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (envAtlasPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/envProc.js` | 1 | 274 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (envProcPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/flat-normal.js` | 1 | 2,351 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (flatNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/float-as-uint.js` | 1 | 1,286 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (floatAsUintPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/fog.js` | 1 | 1,268 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (fogPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/gamma.js` | 1 | 1,023 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (gammaPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/linearizeDepth.js` | 1 | 678 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (linearizeDepthPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/msdf.js` | 1 | 4,433 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (msdfPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/outputTex2D.js` | 1 | 300 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (outputTex2DPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/pick.js` | 1 | 1,002 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (pickPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/reversibleTonemap.js` | 1 | 918 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (reversibleTonemapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/scene-textures.js` | 1 | 2,038 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (sceneTexturesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/screenDepth.js` | 1 | 2,898 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (screenDepthPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/shadow-caster.js` | 1 | 1,929 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (shadowCasterPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/shadow-evsm-exponent.js` | 1 | 479 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (shadowEVSMExponentPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/spherical.js` | 1 | 391 | todo | generated into src/shaderlib/chunks/wgsl/common-frag.lil (sphericalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemapping.js` | 1 | 941 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingAces.js` | 1 | 289 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingAcesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingAces2.js` | 1 | 946 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingAces2PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingAgx.js` | 1 | 2,707 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingAgxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingFilmic.js` | 1 | 520 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingFilmicPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingHejl.js` | 1 | 498 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingHejlPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingLinear.js` | 1 | 102 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingLinearPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingNeutral.js` | 1 | 718 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingNeutralPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/frag/tonemapping/tonemappingNone.js` | 1 | 86 | todo | generated into src/shaderlib/chunks/wgsl/common-frag-tonemapping.lil (tonemappingNonePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/shared/fogMath.js` | 1 | 437 | todo | generated into src/shaderlib/chunks/wgsl/common-shared.lil (fogMathPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/fullscreenQuad.js` | 1 | 323 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (fullscreenQuadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/meshInstanceStorage.js` | 1 | 865 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (meshInstanceStorageVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/msdf.js` | 1 | 1,134 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (msdfVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/normalCore.js` | 1 | 1,787 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (normalCoreVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/quad.js` | 1 | 514 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (quadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/skin.js` | 1 | 1,548 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (skinVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/skinBatch.js` | 1 | 756 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (skinBatchVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/transform.js` | 1 | 2,286 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (transformVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/transformCore.js` | 1 | 3,288 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (transformCoreVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/common/vert/transformInstancing.js` | 1 | 306 | todo | generated into src/shaderlib/chunks/wgsl/common-vert.lil (transformInstancingVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-common.js` | 3 | 10,562 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatCommonSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-interval-cull.js` | 3 | 3,447 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatIntervalCullSource, computeGsplatIntervalCullSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-interval-scatter.js` | 3 | 2,173 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatIntervalScatterSource, computeGsplatIntervalScatterSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-project-common.js` | 3 | 3,063 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatProjectCommonSource, computeGsplatProjectCommonSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-projector-write-indirect-args.js` | 3 | 2,311 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatProjectorWriteIndirectArgsSource, computeGsplatProjectorWriteIndirectArgsSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-projector.js` | 3 | 14,110 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatProjectorSource, computeGsplatProjectorSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-shadow-cull.js` | 3 | 6,123 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatShadowCullSource, computeGsplatShadowCullSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-shadow-indirect-args.js` | 3 | 1,574 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatShadowIndirectArgsSource, computeGsplatShadowIndirectArgsSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/compute-gsplat-write-indirect-args.js` | 3 | 3,786 | todo | generated into src/shaderlib/chunks/wgsl/gsplat.lil (computeGsplatWriteIndirectArgsSource, computeGsplatWriteIndirectArgsSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/formats/containerCompactWrite.js` | 3 | 2,556 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag-formats.lil (wgslCompactWrite); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/formats/containerPackedWrite.js` | 3 | 1,327 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag-formats.lil (wgslPackedWrite); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplat.js` | 3 | 5,801 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (gsplatPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatCopyToWorkbuffer.js` | 3 | 5,907 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (wgslGsplatCopyToWorkBufferPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatModify.js` | 3 | 552 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (gsplatModifyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatPacking.js` | 3 | 822 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (gsplatPackingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatProcess.js` | 3 | 1,670 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (wgslGsplatProcess); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatSogCenters.js` | 3 | 867 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (wgslSogCentersPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/frag/gsplatWorkBufferGeometry.js` | 3 | 4,320 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-frag.lil (gsplatWorkBufferGeometryPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingCacheReadVS.js` | 3 | 220 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingCacheReadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingCacheWriteCS.js` | 3 | 188 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingCacheWriteCS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingDeclCS.js` | 3 | 340 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingDeclCS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingDeclPS.js` | 3 | 267 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingDeclPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingDeclVS.js` | 3 | 397 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingDeclVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/varyings/gsplatVaryingFlushVS.js` | 3 | 182 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-varyings.lil (wgslVaryingFlushVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/compressed.js` | 3 | 2,915 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatCompressedVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/compressedSH.js` | 3 | 1,711 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatCompressedSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerCompactRead.js` | 3 | 2,370 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (wgslCompactRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerDecl.js` | 3 | 364 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatContainerDeclVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerFloatRead.js` | 3 | 328 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatContainerFloatReadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerPackedRead.js` | 3 | 1,803 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (wgslPackedRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerRead.js` | 3 | 328 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatContainerReadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/containerSimpleRead.js` | 3 | 279 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (wgslContainerSimpleRead); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/sog.js` | 3 | 3,694 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatSogVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/sogBlind.js` | 3 | 860 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatSogBlindVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/sogBlindField.js` | 3 | 341 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (wgslBlindField); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/sogSH.js` | 3 | 2,603 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatSogSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/uncompressed.js` | 3 | 906 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatUncompressedVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/formats/uncompressedSH.js` | 3 | 4,104 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert-formats.lil (gsplatUncompressedSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplat.js` | 3 | 5,461 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatCenter.js` | 3 | 3,570 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatCenterVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatCommon.js` | 3 | 1,317 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatCommonVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatComputeSplat.js` | 3 | 420 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (computeSplatSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatComputeStreamDecl.js` | 3 | 610 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (wgslComputeStreamDecl); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatCopyInstancedQuad.js` | 3 | 2,105 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (wgslGsplatCopyInstancedQuadVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatCorner.js` | 3 | 7,661 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatCornerVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatEvalSH.js` | 3 | 4,045 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatEvalSHVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatFormat.js` | 3 | 89 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatFormatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatHelpers.js` | 3 | 2,675 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatHelpersVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatHybrid.js` | 3 | 10,507 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatHybridVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatModify.js` | 3 | 1,209 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatModifyVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatOutput.js` | 3 | 996 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatOutputVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatQuatToMat3.js` | 3 | 798 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatQuatToMat3VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatSource.js` | 3 | 1,494 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatSourceVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatSplat.js` | 3 | 580 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatSplatVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatStreamDecl.js` | 3 | 444 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (wgslStreamDecl); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatStreamOutput.js` | 3 | 407 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (wgslStreamOutput); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/gsplat/vert/gsplatStructs.js` | 3 | 1,421 | todo | generated into src/shaderlib/chunks/wgsl/gsplat-vert.lil (gsplatStructsVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/frag/cookie-blit-2d.js` | 1 | 356 | todo | generated into src/shaderlib/chunks/wgsl/internal-frag.lil (cookieBlit2DPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/frag/cookie-blit-cube.js` | 1 | 514 | todo | generated into src/shaderlib/chunks/wgsl/internal-frag.lil (cookieBlitCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/frag/immediateLine.js` | 1 | 317 | todo | generated into src/shaderlib/chunks/wgsl/internal-frag.lil (immediateLinePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/frag/reproject.js` | 1 | 9,419 | todo | generated into src/shaderlib/chunks/wgsl/internal-frag.lil (reprojectPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/morph/frag/morph.js` | 1 | 1,018 | todo | generated into src/shaderlib/chunks/wgsl/internal-morph-frag.lil (morphPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/morph/vert/morph.js` | 1 | 483 | todo | generated into src/shaderlib/chunks/wgsl/internal-morph-vert.lil (morphVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/vert/cookie-blit.js` | 1 | 401 | todo | generated into src/shaderlib/chunks/wgsl/internal-vert.lil (cookieBlitVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/vert/immediateLine.js` | 1 | 488 | todo | generated into src/shaderlib/chunks/wgsl/internal-vert.lil (immediateLineVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/internal/vert/reproject.js` | 1 | 396 | todo | generated into src/shaderlib/chunks/wgsl/internal-vert.lil (reprojectVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lightmapper/frag/bakeDirLmEnd.js` | 1 | 801 | todo | generated into src/shaderlib/chunks/wgsl/lightmapper-frag.lil (bakeDirLmEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lightmapper/frag/bakeLmEnd.js` | 1 | 1,179 | todo | generated into src/shaderlib/chunks/wgsl/lightmapper-frag.lil (bakeLmEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lightmapper/frag/bilateralDeNoise.js` | 1 | 3,820 | todo | generated into src/shaderlib/chunks/wgsl/lightmapper-frag.lil (wgslBilateralDeNoisePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lightmapper/frag/dilate.js` | 1 | 1,529 | todo | generated into src/shaderlib/chunks/wgsl/lightmapper-frag.lil (wgslDilatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/TBN.js` | 1 | 2,304 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (TBNPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/ambient.js` | 1 | 1,542 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (ambientPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/aoDiffuseOcc.js` | 1 | 217 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (aoDiffuseOccPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/aoSpecOcc.js` | 1 | 1,277 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (aoSpecOccPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/base.js` | 1 | 143 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (basePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/baseNineSliced.js` | 1 | 214 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (baseNineSlicedPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/baseNineSlicedTiled.js` | 1 | 237 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (baseNineSlicedTiledPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/blurVSM.js` | 1 | 875 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (blurVSMPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/clusteredLight.js` | 1 | 28,922 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (clusteredLightPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/clusteredLightCookies.js` | 1 | 1,281 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (clusteredLightCookiesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/clusteredLightShadows.js` | 1 | 3,770 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (clusteredLightShadowsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/clusteredLightUtils.js` | 1 | 2,564 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (clusteredLightUtilsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/combine.js` | 1 | 1,055 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (combinePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/cubeMapProject.js` | 1 | 869 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (cubeMapProjectPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/cubeMapRotate.js` | 1 | 254 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (cubeMapRotatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/debug-output.js` | 1 | 810 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (debugOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/debug-process-frontend.js` | 1 | 335 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (debugProcessFrontendPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/end.js` | 1 | 353 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (endPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/falloffInvSquared.js` | 1 | 606 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (falloffInvSquaredPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/falloffLinear.js` | 1 | 187 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (falloffLinearPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/fresnelSchlick.js` | 1 | 1,099 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (fresnelSchlickPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/iridescenceDiffraction.js` | 1 | 3,903 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (iridescenceDiffractionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightDiffuseLambert.js` | 1 | 171 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightDiffuseLambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightDirPoint.js` | 1 | 113 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightDirPointPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightSheen.js` | 1 | 950 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightSheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightSpecularAnisoGGX.js` | 1 | 1,713 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightSpecularAnisoGGXPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightSpecularBlinn.js` | 1 | 692 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightSpecularBlinnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightSpecularGGX.js` | 1 | 1,160 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightSpecularGGXPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/lightDeclaration.js` | 1 | 3,979 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (lightDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/lightEvaluation.js` | 1 | 230 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (lightEvaluationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/lightFunctionLight.js` | 1 | 12,987 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (lightFunctionLightPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/lightFunctionShadow.js` | 1 | 10,898 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (lightFunctionShadowPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/lighting.js` | 1 | 2,035 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (lightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowCascades.js` | 1 | 1,757 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowCascadesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowEVSM.js` | 1 | 3,978 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowEVSMPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowPCF1.js` | 1 | 948 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowPCF1PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowPCF3.js` | 1 | 3,447 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowPCF3PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowPCF5.js` | 1 | 2,926 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowPCF5PS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lighting/shadowSoft.js` | 1 | 6,088 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-lighting.lil (shadowSoftPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/lightmapAdd.js` | 1 | 1,569 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (lightmapAddPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/litMain.js` | 1 | 767 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (litMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/ltc.js` | 1 | 15,319 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (ltcPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/metalnessModulate.js` | 1 | 567 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (metalnessModulatePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/outline-declaration.js` | 1 | 90 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (outlineDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/outline-output.js` | 1 | 141 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (outlineOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/output.js` | 1 | 30 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (outputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/outputAlpha.js` | 1 | 375 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (outputAlphaPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-forward/litForwardBackend.js` | 1 | 10,176 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-forward.lil (litForwardBackendPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-forward/litForwardDeclaration.js` | 1 | 2,138 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-forward.lil (litForwardDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-forward/litForwardMain.js` | 1 | 1,924 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-forward.lil (litForwardMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-forward/litForwardPostCode.js` | 1 | 2,587 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-forward.lil (litForwardPostCodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-forward/litForwardPreCode.js` | 1 | 678 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-forward.lil (litForwardPreCodePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-other/litOtherMain.js` | 1 | 747 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-other.lil (litOtherMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/pass-shadow/litShadowMain.js` | 1 | 2,754 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag-pass-shadow.lil (litShadowMainPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflDir.js` | 1 | 169 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflDirPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflDirAniso.js` | 1 | 902 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflDirAnisoPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionCC.js` | 1 | 175 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionCCPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionCube.js` | 1 | 551 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionEnv.js` | 1 | 2,240 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionEnvPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionEnvHQ.js` | 1 | 1,226 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionEnvHQPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionPlanar.js` | 1 | 3,615 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionPlanarPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionSheen.js` | 1 | 886 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionSheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/reflectionSphere.js` | 1 | 879 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (reflectionSpherePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/refractionCube.js` | 1 | 948 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (refractionCubePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/refractionDynamic.js` | 1 | 3,415 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (refractionDynamicPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/spot.js` | 1 | 283 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (spotPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/startNineSliced.js` | 1 | 78 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (startNineSlicedPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/startNineSlicedTiled.js` | 1 | 571 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (startNineSlicedTiledPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/twoSidedLighting.js` | 1 | 612 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (twoSidedLightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/frag/viewDir.js` | 1 | 113 | todo | generated into src/shaderlib/chunks/wgsl/lit-frag.lil (viewDirPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/litMain.js` | 1 | 4,074 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (litMainVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/normal.js` | 1 | 257 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (normalVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uv0.js` | 1 | 736 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uv0VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uv1.js` | 1 | 84 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uv1VS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uvSet.js` | 1 | 191 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uvSetVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uvSetAttribute.js` | 1 | 166 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uvSetAttributeVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uvSetVarying.js` | 1 | 179 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uvSetVaryingVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uvTransform.js` | 1 | 306 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uvTransformVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/lit/vert/uvTransformUniforms.js` | 1 | 173 | todo | generated into src/shaderlib/chunks/wgsl/lit-vert.lil (uvTransformUniformsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle-shader.js` | 1 | 1,412 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_shaderPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle-simulation.js` | 1 | 646 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_simulationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle.js` | 1 | 938 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particlePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleInput.js` | 1 | 501 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleInputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleOutput.js` | 1 | 207 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleOutputPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterAABB.js` | 1 | 940 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterAABBPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterEnd.js` | 1 | 83 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterInit.js` | 1 | 1,087 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterInitPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterNoRespawn.js` | 1 | 187 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterNoRespawnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterOnStop.js` | 1 | 82 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterOnStopPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterRespawn.js` | 1 | 282 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterRespawnPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterSphere.js` | 1 | 790 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterSpherePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particleUpdaterStart.js` | 1 | 3,955 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particleUpdaterStartPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_blendAdd.js` | 1 | 192 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_blendAddPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_blendMultiply.js` | 1 | 130 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_blendMultiplyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_blendNormal.js` | 1 | 73 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_blendNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_end.js` | 1 | 167 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_endPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_halflambert.js` | 1 | 203 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_halflambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_lambert.js` | 1 | 133 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_lambertPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_lighting.js` | 1 | 344 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_lightingPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_normalMap.js` | 1 | 370 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_normalMapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/frag/particle_soft.js` | 1 | 222 | todo | generated into src/shaderlib/chunks/wgsl/particle-frag.lil (particle_softPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle-shader.js` | 1 | 2,186 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_shaderVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle.js` | 1 | 4,362 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particleVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particleAnimFrameClamp.js` | 1 | 173 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particleAnimFrameClampVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particleAnimFrameLoop.js` | 1 | 183 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particleAnimFrameLoopVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particleAnimTex.js` | 1 | 847 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particleAnimTexVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_TBN.js` | 1 | 585 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_TBNVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_billboard.js` | 1 | 238 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_billboardVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_cpu.js` | 1 | 3,889 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_cpuVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_cpu_end.js` | 1 | 642 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_cpu_endVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_customFace.js` | 1 | 239 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_customFaceVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_end.js` | 1 | 623 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_endVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_init.js` | 1 | 1,524 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_initVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_localShift.js` | 1 | 98 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_localShiftVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_mesh.js` | 1 | 381 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_meshVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_normal.js` | 1 | 103 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_normalVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_pointAlong.js` | 1 | 171 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_pointAlongVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_soft.js` | 1 | 76 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_softVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_stretch.js` | 1 | 515 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_stretchVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/particle/vert/particle_wrap.js` | 1 | 333 | todo | generated into src/shaderlib/chunks/wgsl/particle-vert.lil (particle_wrapVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/compute-prefix-sum.js` | 1 | 3,449 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (prefixSumSource, prefixSumSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/compute-radix-sort-4bit.js` | 1 | 2,561 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (radixSort4bitSource, radixSort4bitSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/compute-radix-sort-reorder.js` | 1 | 4,316 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (radixSortReorderSource, radixSortReorderSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/onesweep-binning.js` | 1 | 19,389 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (onesweepBinningSource, onesweepBinningSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/onesweep-global-hist.js` | 1 | 9,021 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (onesweepGlobalHistSource, onesweepGlobalHistSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/radix-sort/onesweep-scan.js` | 1 | 3,265 | todo | generated into src/shaderlib/chunks/wgsl/radix-sort.lil (onesweepScanSource, onesweepScanSource); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/render-pass/frag/compose/compose.js` | 1 | 3,489 | todo | generated into src/shaderlib/chunks/wgsl/render-pass-frag-compose.lil (composePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/render-pass/frag/scene-depth-read.js` | 1 | 2,136 | todo | generated into src/shaderlib/chunks/wgsl/render-pass-frag.lil (wgslSceneDepthReadPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/skybox/frag/skybox.js` | 1 | 4,202 | todo | generated into src/shaderlib/chunks/wgsl/skybox-frag.lil (skyboxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/skybox/vert/skybox.js` | 1 | 2,987 | todo | generated into src/shaderlib/chunks/wgsl/skybox-vert.lil (skyboxVS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/alphaTest.js` | 1 | 136 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (alphaTestPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/anisotropy.js` | 1 | 979 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (anisotropyPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/ao.js` | 1 | 1,031 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (aoPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/clearCoat.js` | 1 | 516 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (clearCoatPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/clearCoatGloss.js` | 1 | 690 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (clearCoatGlossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/clearCoatNormal.js` | 1 | 580 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (clearCoatNormalPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/detailModes.js` | 1 | 753 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (detailModesPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/diffuse.js` | 1 | 1,043 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (diffusePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/diffuseTransmission.js` | 1 | 704 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (diffuseTransmissionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/diffuseTransmissionColor.js` | 1 | 840 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (diffuseTransmissionColorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/emissive.js` | 1 | 744 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (emissivePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/gloss.js` | 1 | 708 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (glossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/ior.js` | 1 | 225 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (iorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/iridescence.js` | 1 | 557 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (iridescencePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/iridescenceThickness.js` | 1 | 781 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (iridescenceThicknessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/lightmap.js` | 1 | 943 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (lightmapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/litShaderArgs.js` | 1 | 2,259 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (litShaderArgsPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/litShaderCore.js` | 1 | 527 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (litShaderCorePS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/metalness.js` | 1 | 658 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (metalnessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/normalMap.js` | 1 | 1,329 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (normalMapPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/opacity-dither.js` | 1 | 2,100 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (opacityDitherPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/opacity.js` | 1 | 624 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (opacityPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/parallax.js` | 1 | 14,790 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (parallaxPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/sheen.js` | 1 | 528 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (sheenPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/sheenGloss.js` | 1 | 683 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (sheenGlossPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/specular.js` | 1 | 725 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (specularPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/specularityFactor.js` | 1 | 818 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (specularityFactorPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/stdDeclaration.js` | 1 | 8,923 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (stdDeclarationPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/stdFrontEnd.js` | 1 | 7,819 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (stdFrontEndPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/thickness.js` | 1 | 619 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (thicknessPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/chunks/standard/frag/transmission.js` | 1 | 665 | todo | generated into src/shaderlib/chunks/wgsl/standard-frag.lil (transmissionPS); test/lanes/shaderlib/chunks.differential.mjs byte-identical | shaderlib |
| `src/scene/shader-lib/wgsl/collections/compose-chunks-wgsl.js` | 1 | 1,271 | todo | generated into src/shaderlib/chunks/wgsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/wgsl/collections/gsplat-chunks-wgsl.js` | 3 | 2,731 | todo | generated into src/shaderlib/chunks/wgsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/wgsl/collections/particle-chunks-wgsl.js` | 1 | 4,290 | todo | generated into src/shaderlib/chunks/wgsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js` | 1 | 15,979 | todo | generated into src/shaderlib/chunks/wgsl/collections.lil; test/lanes/shaderlib/chunks.differential.mjs byte-identical (names, order, code) | shaderlib |
| `src/scene/shader-pass.js` | 1 | 6,178 | verified | src/shaderlib/shader-pass.lil; differential: pass tables, defines in order, per-device cache, user options; upstream suite matches baseline with the file redirected (leaves.test.mjs) | shaderlib |
| `src/scene/skin-instance-cache.js` | 1 | 5,032 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/skin-instance.js` | 1 | 5,854 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/skin.js` | 1 | 981 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
| `src/scene/skybox/sky-geometry.js` | 1 | 1,172 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/skybox/sky-mesh.js` | 1 | 4,513 | todo |  | scene |
| `src/scene/skybox/sky.js` | 1 | 8,800 | todo |  | scene |
| `src/scene/sprite.js` | 1 | 11,510 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs) with the file redirected: 4,774 passed / 44 pending / 0 mismatches, 105 files redirected (2026-11-29) | scene |
| `src/scene/texture-atlas.js` | 1 | 4,119 | converted | full upstream suite, lane test build (scripts/lanes/scene/test-entry.mjs; package entry + lane internals) redirected: 4,774 passed / 44 pending / 0 mismatches (2026-11-29) | scene |
