# Current comparison with the original

## Full-engine port: status

playcanvaslil is becoming the complete PlayCanvas engine (`playcanvas@2.24.3`) in LilScript. **Converted so far:
17 / 1,391 upstream files (242,659 / 9,697,694 bytes)**: `core/math` (Vec2/3/4, Quat, Mat3/4, Color, Curve,
CurveSet, math, FloatPacking, Kernel), `EventHandler`/`EventHandle` and `Tags`, plus 861 public scalar constants
from every `constants.js` as int/flag enums; see [PORT_STATUS.md](PORT_STATUS.md). Seven lanes convert the other
subsystems in parallel ([docs/lanes/README.md](docs/lanes/README.md)). It is not the complete engine.

Upstream tests (unchanged, `npm test`): 312 files, 4,818 tests; upstream 2.24.3 passes 4,774 with 44 pending, and
playcanvaslil with its converted files redirected gives the same list. Differential tests (`npm run
test:differential`): about 1.5 million bit-exact checks, 0 differences.

**Size of what is converted (a loss today).** The 876 names `dist/playcanvaslil.mjs` exports, against the same
names tree-shaken from upstream sources by each original lane
([reports/original-lanes-converted.json](reports/original-lanes-converted.json)):

| | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| playcanvaslil (LilScript, effort 16) | 66,846 | 21,869 | 17,734 |
| best original (esbuild + Terser) | 64,325 | 20,853 | 16,996 |

Causes being worked on: descriptor-installed statics and accessors, the `.name` repair pass and the `clone()`
sequence ([docs/compiler-issues.md](docs/compiler-issues.md) 2, 7, 8).

Original `playcanvas` 2.24.3 builds the complete engine has to beat (`npm run build:original`,
[reports/original-lanes.json](reports/original-lanes.json)):

| Original lane | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| Vite 8.3.8 (Rolldown + Oxc) | 2,839,365 | 732,206 | 566,961 |
| Rolldown 1.3.3 | 2,848,910 | 732,079 | 566,523 |
| esbuild 0.28.2 | 2,856,154 | 747,032 | 579,207 |
| esbuild + Terser 5.51.4 | 2,911,473 | 736,040 | 565,894 |
| esbuild + Oxc 0.159.0 | 2,838,027 | 732,266 | 567,679 |
| shipped `playcanvas.min.mjs` (npm 2.24.2 until 2.24.3 is 7 days old) | 2,894,970 | 752,544 | 583,478 |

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
