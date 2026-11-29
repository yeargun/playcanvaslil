# playcanvaslil

The PlayCanvas engine reimplemented in LilScript: work in progress. Today the package holds the converted core (math, events, tags, constants); it is not the complete engine yet. The earlier shader-processing port is `playcanvaslil/shader-processing-legacy`.

[Live comparison and examples](https://yeargun.github.io/playcanvaslil/) · [Checked repository package](https://yeargun.github.io/playcanvaslil/downloads/package.tgz) · [Package build evidence](https://yeargun.github.io/playcanvaslil/package-build.json)

```sh
npm install https://yeargun.github.io/playcanvaslil/downloads/package.tgz
```

```js
import {Vec3, Mat4, Quat} from "playcanvaslil"
const m = new Mat4().setTRS(new Vec3(1, 2, 3), new Quat().setFromEulerAngles(0, 90, 0), Vec3.ONE)
console.log(m.transformPoint(new Vec3(1, 0, 0)))
```

The repository download contains the checked build of this checkout. npm publication is independent; an npm install can resolve a different published snapshot.

## Full-engine port: status

playcanvaslil is becoming the complete PlayCanvas engine (`playcanvas@2.24.3`) in LilScript. **Converted so far:
986 / 1,391 upstream files (4,994,063 / 9,697,694 bytes; 538 verified, 448 converted)**: core (math, shapes, events,
tags, utilities), every scalar constant as int/flag enums, most of graphics (WebGL2 and null devices), the shader
chunk collections and program generation (22,000 shader variants byte-identical), slices of scene, components,
framework (assets, anim, i18n, fonts), input/sound/net and the WebGPU/gsplat/XR lane; see
[PORT_STATUS.md](PORT_STATUS.md). Seven lanes convert the subsystems in parallel
([docs/lanes/README.md](docs/lanes/README.md)). Six unconverted upstream modules are still external imports, and the
package does not export `Application`, `AppBase` or `Entity` yet, so no app starts on it. It is not the complete
engine.

Upstream tests (unchanged, `npm test`): 312 files, 4,818 tests; upstream 2.24.3 passes 4,774 with 44 pending, and
playcanvaslil's test entry with 344 converted files redirected gives the same list (nothing held in
[test/redirect-hold.json](test/redirect-hold.json)). Differential tests (`npm run test:differential`): about 1.5
million bit-exact checks, 0 differences.

**Size of what is converted (all three are losses today).** The 1,155 names the package exports, against the
same names tree-shaken from upstream 2.24.3 sources by each original lane, with the same 6 unconverted upstream
modules kept external on both sides (`npm run build:original -- --subset dist/playcanvaslil.mjs --name package
--externals-of dist/playcanvaslil.mjs`, [reports/original-lanes-package.json](reports/original-lanes-package.json)).
Each of our rows is the build for that codec's objective (effort 16):

| | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| playcanvaslil (raw / gzip / Brotli objective) | 949,613 | 269,907 | 220,610 |
| best original (Oxc / Rolldown / Rolldown) | 894,659 | 233,578 | 192,313 |
| ratio | 1.061 | 1.156 | 1.147 |

Known causes being worked on: lane code calling `Debug` through the host (not strippable in release),
descriptor-installed statics and accessors, compound assignments on fields and the `.name` repair pass
([docs/compiler-issues.md](docs/compiler-issues.md) 7, 8, 17, 19).

Core speed (`node benchmarks/core.mjs`, raw-objective build `dist/playcanvaslil.raw.mjs`, minimum of alternating
fresh-process runs on a loaded machine; ours ÷ upstream, below 1 is faster): Mat4 setTRS/transformPoint 0.78,
EventHandler fire 0.78, Tags 0.89, EventHandler churn 0.95, Color 0.96, Vec3 normalize/length 0.97, Quat 0.97,
Mat4 mul2/invert 1.00, **Vec3 add/cross 1.06 (a loss; the emitted statements match upstream's, and this row moved
between 0.73 and 1.05 across round-7 runs)** ([reports/core-bench.json](reports/core-bench.json)).

**Live gallery** ([site/examples.html](site/examples.html), sources in [examples/](examples)): eight apps run on
upstream and on playcanvaslil side by side with fps and frame-time readouts. Today only the upstream side runs; the
playcanvaslil side reports `pc.Application is not a constructor` until the framework lane converts the app classes.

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

## Comparison with the original

[Current raw, gzip and Brotli results and build times](COMPARISON.md) compare three independently targeted LilScript compilations with the smallest recorded original result for each codec from Terser, esbuild and Oxc. Exact bytes, configuration hashes, source inputs and commands are downloadable from the comparison page. Package formats and browser application bundles have different boundaries from the standalone comparison entries.

## Compatibility and scope

The legacy comparison below measures the earlier shader-processing port (preprocessing, shader definitions, GLSL processing and WGSL reflection, including shared host dependencies). Original release Debug calls are stripped before minification. Public constructors, descriptors, arity and PlayCanvas format objects remain part of the compatibility checks. The package is a private research distribution; use the checked repository download for inspection.

## Rebuild and verify

Set `LILSCRIPT_COMPILER` to the current LilScript executable. Builds use one compiler job at a time.

```sh
npm ci
npm run build
npm test
npm run check:site
```

See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for licensing and upstream attribution.
