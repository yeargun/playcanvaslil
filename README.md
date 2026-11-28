# playcanvaslil

The PlayCanvas engine reimplemented in LilScript: work in progress. Today the package contains only the earlier shader-processing port; it is not the complete engine yet.

[Live comparison and examples](https://yeargun.github.io/playcanvaslil/) · [Checked repository package](https://yeargun.github.io/playcanvaslil/downloads/package.tgz) · [Package build evidence](https://yeargun.github.io/playcanvaslil/package-build.json)

```sh
npm install https://yeargun.github.io/playcanvaslil/downloads/package.tgz
```

```js
import {Preprocessor} from "playcanvaslil"
const shader = Preprocessor.run("#define ACTIVE\n#ifdef ACTIVE\nvoid main() {}\n#endif")
```

The repository download contains the checked build of this checkout. npm publication is independent; an npm install can resolve a different published snapshot.

## Full-engine port: status

playcanvaslil is becoming the complete PlayCanvas engine (`playcanvas@2.24.2`) in LilScript. **Converted so far:
0 / 1,391 upstream files (0 / 9,695,053 bytes)**; see [PORT_STATUS.md](PORT_STATUS.md). The shader-processing
subsystem below is an earlier port against `2.22.0-beta.24` that is being rewritten for the engine.

Upstream tests (unchanged, `npm test`): 311 files, 4,815 tests; upstream 2.24.2 passes 4,771 with 44 pending.
Original `playcanvas` 2.24.2 builds every playcanvaslil release has to beat (`npm run build:original`,
[reports/original-lanes.json](reports/original-lanes.json)):

| Original lane | raw | gzip -9 | Brotli 11 |
| --- | ---: | ---: | ---: |
| Vite 8.3.8 (Rolldown + Oxc) | 2,839,269 | 732,117 | 566,920 |
| Rolldown 1.3.3 | 2,848,811 | 732,032 | 566,193 |
| esbuild 0.28.2 | 2,856,058 | 746,952 | 579,272 |
| esbuild + Terser 5.51.4 | 2,911,370 | 735,952 | 566,451 |
| esbuild + Oxc 0.159.0 | 2,837,931 | 732,230 | 568,120 |
| shipped `playcanvas.min.mjs` | 2,894,970 | 752,544 | 583,478 |

## Comparison with the original

[Current raw, gzip and Brotli results and build times](COMPARISON.md) compare three independently targeted LilScript compilations with the smallest recorded original result for each codec from Terser, esbuild and Oxc. Exact bytes, configuration hashes, source inputs and commands are downloadable from the comparison page. Package formats and browser application bundles have different boundaries from the standalone comparison entries.

## Compatibility and scope

The measured boundary includes preprocessing, shader definitions, GLSL processing and WGSL reflection, including shared host dependencies. Original release Debug calls are stripped before minification. Public constructors, descriptors, arity and PlayCanvas format objects remain part of the compatibility checks. The package is a private research distribution; use the checked repository download for inspection.

## Rebuild and verify

Set `LILSCRIPT_COMPILER` to the current LilScript executable. Builds use one compiler job at a time.

```sh
npm ci
npm run build
npm test
npm run check:site
```

See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for licensing and upstream attribution.
