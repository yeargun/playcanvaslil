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
