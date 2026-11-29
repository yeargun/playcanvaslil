# Current comparison with the original

## Full-engine port: status

playcanvaslil is becoming the complete PlayCanvas engine (`playcanvas@2.24.3`) in LilScript. **Converted so far:
346 / 1,391 upstream files (2,842,106 / 9,697,694 bytes)**: core (math, shapes, events,
tags, utilities), every scalar constant as int/flag enums, and slices of graphics, shader-lib and materials, scene,
components, framework (anim, i18n, assets), input/sound/net and the WebGPU/gsplat/XR lane; see
[PORT_STATUS.md](PORT_STATUS.md). Seven lanes convert the subsystems in parallel
([docs/lanes/README.md](docs/lanes/README.md)). Unconverted upstream modules are still external imports. It is not
the complete engine.

Upstream tests (unchanged, `npm test`): 312 files, 4,818 tests; upstream 2.24.3 passes 4,774 with 44 pending, and
playcanvaslil's test entry with 296 converted files redirected gives the same list (4 more are held upstream in
[test/redirect-hold.json](test/redirect-hold.json) until their lane fixes them). Differential tests (`npm run
test:differential`): about 1.5 million bit-exact checks, 0 differences.

**Size of what is converted (gzip and Brotli are losses today).** The 1,096 names the package exports, against the
same names tree-shaken from upstream 2.24.3 sources by each original lane, with the same 7 unconverted upstream
modules kept external on both sides (`npm run build:original -- --subset dist/playcanvaslil.mjs --name package
--externals-of dist/playcanvaslil.mjs`, [reports/original-lanes-package.json](reports/original-lanes-package.json)).
Each of our rows is the build for that codec's objective (effort 16):

| | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| playcanvaslil (raw / gzip / Brotli objective) | 659,634 | 192,033 | 157,867 |
| best original (Oxc / Rolldown / Rolldown) | 685,290 | 180,805 | 150,495 |
| ratio | **0.963** | 1.062 | 1.049 |

The raw-objective build does not load yet (compiler issue 21), so its raw size counts only as a measurement.
Causes of the gzip/Brotli loss being worked on: descriptor-installed statics and accessors, compound assignments
on fields and the `.name` repair pass ([docs/compiler-issues.md](docs/compiler-issues.md) 7, 8, 17, 19).

Core speed (`node benchmarks/core.mjs`, minimum of 7 alternating fresh-process runs each, Brotli-objective build
while the raw one cannot load; ours ÷ upstream, below 1 is faster): Mat4 setTRS/transformPoint 0.80, EventHandler
fire 0.83, Tags 0.90, Vec3 normalize/length 0.93, Color 0.94, EventHandler churn 0.98, Mat4 mul2/invert 1.00,
**Vec3 add/cross 1.02, Quat mul/slerp 1.15 (losses)** ([reports/core-bench.json](reports/core-bench.json)).

Original `playcanvas` 2.24.3 builds the complete engine has to beat (`npm run build:original`,
[reports/original-lanes.json](reports/original-lanes.json)):

| Original lane | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| Vite 8.3.8 (Rolldown + Oxc) | 2,839,365 | 732,206 | 567,327 |
| Rolldown 1.3.3 | 2,848,910 | 732,079 | 566,304 |
| esbuild 0.28.2 | 2,856,154 | 747,032 | 579,510 |
| esbuild + Terser 5.51.4 | 2,911,473 | 736,039 | 566,109 |
| esbuild + Oxc 0.159.0 | 2,838,027 | 732,266 | 568,063 |
| shipped `playcanvas.min.mjs` (npm 2.24.3) | 2,895,086 | 752,629 | 583,571 |

## Legacy shader-processing comparison (2.22.0-beta.24)

PlayCanvas shader-processing subsystem: preprocessor, shader definitions, GLSL and WGSL processing, with shared host dependencies included. Original release Debug calls are stripped. This is not the complete engine.

Each compression row uses a separate LilScript compilation targeting that objective. Original results are the smallest of Terser, esbuild and Oxc for the named codec.

| Objective | LilScript bytes | Original minified bytes | Original minifier | LilScript build (s) | Original bundle + minify (s) |
|---|---:|---:|---|---:|---:|
| raw | 109,574 | 46,667 | Terser | 8.094 | 0.751 |
| gzip | 26,305 | 14,012 | Terser | 5.232 | 0.751 |
| brotli | 22,673 | 12,522 | Terser | 21.232 | 0.751 |

Original version: `playcanvas@2.22.0-beta.24`. gzip level 9; Brotli quality 11/window 22. Each time is one sequential fresh-output build on the recorded shared machine. Original timing starts from installed ESM and does not include the original repository’s TypeScript compilation. Dependency installation, tests and final file compression are excluded.

Validation: 234 checks across raw, gzip and Brotli main entries. This does not cover every package format or establish complete upstream API equivalence.

[Artifacts, hashes and settings](site/comparison.json) · [Commands, source identities and timings](site/comparison-builds.json) · [Exact checked source inputs](site/comparison-artifacts/sources.tar.gz).
