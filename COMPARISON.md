# Current comparison with the original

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
