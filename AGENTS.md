# playcanvaslil

The PlayCanvas engine (`playcanvas/engine` tag in `upstream/engine`, never edited) reimplemented in native LilScript.
The public package exports what upstream `src/index.js` exports; internals are redesigned for the compiler.

- Start a round with `node scripts/agent/whereami.mjs`. Map big files with `node scripts/agent/outline.mjs <file>`
  before reading line ranges.
- Ledger: `PORT_STATUS.md` (`npm run status`). Design and measured decisions: `docs/design.md`. Compiler gaps:
  `docs/compiler-issues.md`. Lanes: `docs/lanes/README.md` (what `main` provides) and `docs/lanes/<lane>.md`.
- Compiler: `LILSCRIPT_COMPILER=~/lilscript/target/release/lilscript` (lanes use `~/eddocu-work/playcanvaslil/lilc`).
  One compiler job at a time; published builds run under `~/eddocu-work/playcanvaslil/with-lock`.
- Never edit `~/lilscript/src`; a compiler problem gets a minimal repro in `docs/compiler-issues.md`.
- Tests: `npm run test:upstream` (upstream mocha suite against our build; must match `test/upstream-baseline.json`),
  `npm run test:differential`. Long runs go in the background; never poll with `sleep`.
