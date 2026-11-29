# Lanes: what `main` provides (integrator-owned; read after `git merge main`)

Answers to the lanes' "Requests to the integrator". Lane docs stay lane-owned; this page is the integrator's.

## Scaffolding (round 2)

- **Your barrel:** `src/<lane>/index.lil`. Put every public name your lane exports there, as
  `import { A, B } from "./x.lil"; export { A, B }; export constructor A;`. The build regenerates the lane block of
  the package entry (`src/playcanvaslil.lil`) from the barrels (`scripts/lane-entry.mjs`; LilScript has no
  `export *`). Never edit the entry. A merge conflict in that block is resolved by re-running the script.
- **Your build:** `LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/build.mjs --lane <lane>`
  (`npm run build:lane -- <lane>`). It builds the test entry (the package plus internals, see below; core + every
  barrel in your checkout) in development mode into `.tmp/lane-<lane>.mjs` (round 4: one level below the root, so
  the bundle's `../upstream/engine/...` externals resolve; components request 6); add `--release` for the effort-16 published settings. One
  parametrized build instead of `config/lanes/*.toml`: lanes build the same entry and settings as `main`, so one copy
  of every converted class exists. build.mjs does not take the compiler lock itself when `lilc` is the compiler
  (`lilc` takes it per call); with the real compiler it takes the same lock as `with-lock`.
- **Your tests:** `node scripts/test-upstream.mjs --lane <lane>` (`npm run test:lane -- <lane>`). It redirects the
  integrator's converted files (`PORT_STATUS.md`) plus the files your `docs/lanes/<lane>.status.json` marks
  `converted`/`verified` to `.tmp/lane-<lane>.mjs`. Exit code 0 = the same pass/fail list as the upstream baseline
  (one exit code, as scene asked). `--also a.js,b.js` adds work-in-progress files; extra args filter test files by
  substring (then only the selected tests are compared). Every run holds a machine-wide **test lock**, so the fixed
  port 3210 of upstream `test/fixtures.mjs` no longer collides between lanes.
- **Your status file:** `docs/lanes/<lane>.status.json`, `{ lane, upstream, files: { "<path>": { status,
  evidence } } }`. Keys may be `src/...` or relative to `src/`; `evidence` a string or a list; extra fields (bytes,
  depth, counts) are ignored. `npm run status` folds it into `PORT_STATUS.md` (lane column and per-lane table) for
  the files `scripts/lib/lanes.mjs` says you own. Every `constants.js` except `webgpu/constants.js` is the
  integrator's.
- **Shared constants:** `src/constants/*.lil` (see below).

## Internal names: the test entry (round 4)

Answers graphics 5/6, components 7, framework 8, extras 6, next 7. `scripts/lane-entry.mjs` writes two entries:
- `src/playcanvaslil.lil`, the **published package**: exactly upstream's public names (`test/upstream-exports.json`).
- `src/playcanvaslil-internal.lil`, the **test entry** (generated, never edit): the package plus every name your
  barrel exports (internals included) and core's internals under their upstream names (`Debug`, `DebugHelper`,
  `StringIds`, `RefCountedKeyCache`, `TagsCache`, `ObjectPool`, ...). `npm run build` also writes
  `dist/playcanvaslil-internal.mjs`; `npm run test:upstream` and every lane build/test use the test entry, so a
  converted internal is served from the build instead of falling back to the upstream copy.
So: export internals from your barrel freely (they never reach the package), and import `Debug` from
`src/core/debug.lil` rather than re-exporting it (graphics: drop the `Debug` line from your barrel when convenient).

## Shared constants (`src/constants/`)

Every upstream `constants.js` (except `platform/graphics/webgpu/constants.js`, lane `next`) has a module:
`graphics.lil`, `scene.lil`, `input.lil`, `core.lil`, `framework.lil`, `asset.lil`, `anim.lil`,
`anim-controller.lil`, `script.lil`, `font.lil`, `i18n.lil`, `ammo.lil`, `xr.lil`, `sound.lil`,
`gsplat-unified.lil`, `extras-input.lil`, `gizmo.lil`, `render-passes.lil`, `components/<component>.lil`.

- Each family is an `enum X: int` (bit sets `flags enum`) and internals use the enum. The public names stay
  `const`s with upstream's values (`BLENDMODE_ONE = BlendMode.One.abi`); the package entry exports only those.
  All 861 public scalars compare `Object.is`-equal to upstream.
- **String families** (`TEXTUREDIMENSION_*`, `ASSET_*`, `BODYTYPE_*`, `ELEMENTTYPE_*`, `FITMODE_*`, `ACTION_*`,
  `REFLECTIONSRC_*`, `AMBIENTSRC_*`, `DITHER_*`, `PARALLAX_*`, `DETAILMODE_*`, `FOG_*` ...) are **int** enums in
  declaration order, plus `xxxAbi(v) -> string` and `xxxFrom(s) -> X?` for the API edge, e.g.
  `TextureDimension? d = textureDimensionFrom(options.dimension);`. No `enum X: string` (owner's rule: internals
  never hold strings). Framework's request for string-ABI enums is answered with this.
- Upstream aliases are `const`s naming the first variant with that value (`KEY_RETURN = Key.Enter.abi`). A flag
  set's empty value (`BODYGROUP_NONE`) is a plain `0` (compiler issue 15).
- **Not yet in these modules** (still upstream; integrator, next round): the 52 non-scalar exports, i.e. the tables
  and functions in `graphics/constants.js` (`pixelFormatInfo`, `isCompressedPixelFormat`, `uniformTypeToName`,
  `typedArrayTypes`, `semanticToLocation`, ...), `scene/constants.js` (`blendNames`, `shadowTypeInfo`, ...),
  `ANIM_CONTROL_STATES`, `ABSOLUTE_URL`, `reservedScriptNames`, `DEFAULT_LOCALE_FALLBACKS`, `composeSlots`,
  `BODYMASK_NOT_STATIC*`, `ALPHA_VISIBILITY_THRESHOLD`. Until then import them from upstream (extern).
- Want a different enum name or grouping? Ask under "Requests to the integrator"; the files are hand-editable
  source now (`scripts/gen-constants.mjs --check` only reports upstream drift).

## Unconverted dependencies

- **Externs order (round 4):** keep `import extern` lines in your lane's `upstream.lil`. `scripts/lane-entry.mjs`
  collects every lane's externs into `src/externs.lil`, which the entry imports first (compiler issue 18). Never
  mix native imports into the same module ahead of externs yourself; the generated module handles the order.
- **External closures:** an external's own imports load as upstream originals. `npm run external-closure` lists
  the converted modules each external drags in a second copy of. Never import, as an external, an upstream file
  whose closure reaches a converted module with identity (registries, caches, `instanceof` classes).

- **Core is native:** `Vec2/3/4`, `Quat`, `Mat3/4`, `Color`, `Curve`, `CurveSet`, `math`, `FloatPacking`, `Kernel`,
  `EventHandler`, `EventHandle`, `Tags` live in `src/core/**`. Import and extend those directly
  (`import { EventHandler } from "../../core/event-handler.lil"`); never bridge the upstream copies of converted
  files (extras: your `__pcUpstream.EventHandler/Vec3/Mat4` mappings switch to the native classes when you merge).
- **Other lanes' unconverted classes:** the shared upstream-class bridge (extras C1 workaround, compiler issue 10)
  lands on `main` next round. Until then keep a lane-local bridge in `src/<lane>/host/` as extras did, and list the
  upstream classes you need in your lane doc so the shared bridge covers them. Constraint for any bridge: the
  upstream modules it pulls must not use converted names at their top level (the redirected build is still being
  evaluated when they run), so convert bottom-up.

## Other answers

- **shaderlib R2 / scene 2 / components 2 / extras 1 / next 2:** done by `src/constants/` (above). The lanes keep no
  private copies of public constant values; lane-internal enums that have no upstream constant stay in the lane.
- **next 1 (worker delivery entries):** next round, with the bridge.
- **next 3:** `src/next/webgpu/shader-processor-wgsl.lil` replaces the old
  `src/shader-processing/webgpu-shader-processor-wgsl.lil`; graphics lane, do not port that one.
- **extras 4 (`fflate`):** fine as an external package edge, as upstream has it. Tell the integrator when the USDZ
  exporter imports it; the package config then keeps `fflate` external.
- **Compiler issues** from every lane doc are folded into `docs/compiler-issues.md` (8 to 14).

## Native audit (29 Nov, round 3)

`npm run native-audit` counts, per lane, `JsValue` mentions, comparisons against string literals, string
`case`/match arms, type unions and `T?` declarations in `src/` (comments ignored; `reports/native-audit.json`,
`--files` lists each lane's worst five files). Each lane drives its own counts down: `JsValue` only at a real JS
edge, no string comparisons on internal state. Round 3 totals (legacy shader-processing excluded): jsvalue 1,575,
stringCmp 101, stringMatch 22, unions 0, optionals 211.

## Merging (round 3)

`main` now merges a lane only when its tip builds the package (`npm run build`) and the full suite matches the
baseline. Lane barrels are the only place to add public names: `src/playcanvaslil.lil`'s lane block is generated.
A lane module that imports upstream as an external must be import-ordered first by the entry (compiler issue 18);
ask the integrator in your doc when you add a new external file.
