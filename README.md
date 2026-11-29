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
317 / 1,391 upstream files (2,544,819 / 9,697,694 bytes; 17 verified, 300 converted)**: core (math, shapes, events,
tags, utilities), every scalar constant as int/flag enums, and slices of graphics, shader-lib and materials, scene,
components, framework (anim, i18n, assets), input/sound/net and the WebGPU/gsplat/XR lane; see
[PORT_STATUS.md](PORT_STATUS.md). Seven lanes convert the subsystems in parallel
([docs/lanes/README.md](docs/lanes/README.md)). Unconverted upstream modules are still external imports. It is not
the complete engine.

Upstream tests (unchanged, `npm test`): 312 files, 4,818 tests; upstream 2.24.3 passes 4,774 with 44 pending, and
playcanvaslil's test entry with 267 converted files redirected gives the same list (4 more are held upstream in
[test/redirect-hold.json](test/redirect-hold.json) until their lane fixes them). Differential tests (`npm run
test:differential`): about 1.5 million bit-exact checks, 0 differences.

**Size of what is converted (a loss today).** The 981 names the package exported in round 3, against the same
names tree-shaken from upstream sources by each original lane
([reports/original-lanes-converted.json](reports/original-lanes-converted.json)):

| | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| playcanvaslil (LilScript, effort 16) | 161,907 | 52,882 | 44,379 |
| best original (Vite / Vite / Terser) | 150,994 | 48,603 | 41,204 |

Causes being worked on: descriptor-installed statics and accessors, compound assignments on fields and the
`.name` repair pass ([docs/compiler-issues.md](docs/compiler-issues.md) 7, 8, 17, 19).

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
