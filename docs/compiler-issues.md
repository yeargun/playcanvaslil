# LilScript compiler issues met by playcanvaslil

Minimal repros for compiler gaps; each with its measured cost on the port and the workaround used.
Compiler: `~/lilscript` (revision recorded in `LILSCRIPT_REVISION` per published build). Config for the repros:
`[delivery] mode = "single"`, one entry `main.lil`, `--target js-module`.

## 1. Exporting an unused `extern` value crashes the JavaScript backend (3cbdfd53)

```lil
export extern JsValue Error;
export int one() { return 1; }
```

`compiler (javascript): Candidate(Unsupported(Unsupported { span: .., feature: "source cell has no selected
JavaScript storage" }))`. Same with a non-exported `extern` that is never read in some module graphs.
Workaround: host globals live in `src/host.lil` and each module imports only the ones it reads. Cost: none.

## 2. `new` through a local constructor value is emitted as a sequence expression (3cbdfd53)

```lil
export class P { float x; init(float x = 0.0) { this.x = x; }
  JsValue clone() { JsValue c = (this as JsValue).constructor; return new c(this.x); } }
export constructor P;
```

emits `clone(){let r,t=this.constructor;return new ((r=this.x,t))(r)}` where
`clone(){return new this.constructor(this.x)}` has the same evaluation order (the constructor is read before
the arguments in both). Every `clone()` of the math classes (Vec2/3/4, Quat, Mat3/4, Color) pays it: about
20 raw bytes each before compression. Workaround: none (source shape is upstream's own).

## 3. `.length` of a `JsValue` is typed `float`

`JsValue r; r.length.truthy()` is refused (`float has no member truthy`), and `r.length === 3` compares a float.
Upstream reads `x.length` on values that may be numbers (`new Vec3(1, 2, 3)`), where it is `undefined`.
Workaround: `r["length"]` keeps the read dynamic. Cost: none in output (`r.length` is emitted).

## 4. Typed `Map<K, V>` has no iteration and no `size`

The checker knows `get`, `set`, `has`, `delete`, `clear` only. Upstream's `EventHandler.off()` iterates
`for (const [key, callbacks] of this._callbackActive)`.

```lil
export int count(Map<string, int> m) { int n = 0; for (string k of m.keys()) n++; return n; }  // map has no member `keys`
```

Workaround: `(m as JsValue).forEach((int v, string k) => ...)` (same iteration semantics as `for...of` on a
Map). Cost: a dynamic call and a closure per `off()` without a name (rare path).

## 5. Narrowing of `T?` does not flow past `break` / `continue`

```lil
export int first(int[]? a) {
  for (;;) { if (a == null) break; int[] b = a; return b.length; }   // expected `int[]`, found `int[]?`
  return 0;
}
```

Workaround: nest the use inside `if (x != null) { ... }` (EventHandler.fire). Cost: none in output.

## 6. Small language gaps met in core/math (group B)

- `new Int32Array(f.buffer)` with `Float32Array f` is refused (`expects int, ArrayBuffer or SharedArrayBuffer,
  found ArrayBuffer | SharedArrayBuffer`). Workaround: a named `ArrayBuffer` passed to both views.
- Unary `~` is not a token (`int d = s & ~(m << k);`). Workaround: `x ^ -1`.
- No typed `sort(comparator)`, no inserting `splice(i, 0, v)`, no `toFixed` / `padStart` on typed values.
  Workaround: JsValue calls for those (`Curve.add` insert is a manual shift loop).
- Converting a `float` to an `int` typed-array length needs `x as JsValue as int`.

## 7. Functions installed through descriptors lose upstream's `.name` (2a3ed25d)

```lil
export class V { float x; }
export constructor V;
Object.defineProperty(V as JsValue, "fromArray", object { value: (JsValue a) => new V(), configurable: true });
```

The emitted arrow gets the mangled binding's name (`V.fromArray.name === "b"`), while upstream's
`static fromArray() {}` is named `fromArray`; module-level functions published as object members (`math.clamp`)
and accessors installed with `defineProperty` (`get`/`set` should be `"get key"`/`"set key"`) do the same. The
upstream surface tests and the differential surface check read `.name`. Workaround: `publishNames(target)` in
`src/host.lil` renames them once at load. Cost: about 330 raw / 170 brotli bytes plus one pass over 10 objects at
startup. Wanted: name functions installed as a descriptor `value`/`get`/`set` or object-literal member after their
key, as JavaScript's own NamedEvaluation does for class members.

## Issues reported by the lanes (folded 2026-11-28, round 2; repros in each lane's `docs/lanes/<lane>.md`)

8. **No `get`/`set` accessors in class bodies** (scene 1; threelil 1). Every public accessor is an
   `Object.defineProperty` at module level; costs startup calls, bytes, and the accessor `.name` (issue 7).
9. **`virtual` calls ignore JS subclass overrides of a published sealed class** (framework CI-1, scene 2;
   threelil 3). `export sealed class Script { virtual void update(float dt) {} }` + JS `class Mine extends Script
   { update(dt) {...} }`: LilScript `s.update(dt)` runs the base body. R8 says a prototype method is used "where
   identity is observed"; a published constructor is such a place. Workaround: `(s as JsValue).update(dt)` at the
   real override points. Cost: no inlining of script methods in the closed world.
10. **`import extern` cannot bind an `extern class`** (extras C1). A lane cannot extend an upstream class it
    imports. Workaround: a JS bridge module that puts the classes on a global record plus `[host.javascript]
    X = "__pcUpstream.X"`. Cost: one global read per use and a global name.
11. **`.ordinal` on a dense `enum: int` emits a match helper** (extras C2, development profile): `a===0?0:a===1?1:2`
    for an identity. Workaround: use `.abi` where values are the ordinals (the shared constants do).
12. **Required const evaluation of string concatenation costs ~25 steps per character** (shaderlib C1): a 4,372-char
    `const string` concatenation needs `[language.const_evaluation] steps` >= 114,688. Workaround: plain module
    `string`s for the three concatenated chunks.
13. **A private `const string` used by a function and inside an exported const array is emitted twice**
    (shaderlib C2). 369 shader chunks (740,604 raw bytes) appear twice in the all-chunks bundle; brotli hides most
    of it, raw and gzip pay.
14. **No `?:` conditional** (next): `int a = p > 0 ? p : 1;` fails; expression `if` works and lowers to `?:`.
    `docs/language.md` mentions neither. **Statement `match` arms cannot be blocks** (`K.A => { r = 1; }` parses as
    a record). **`int` has no `min`/`max`.** **`x + 0` index offsets are kept** (`b[n+0]`). **An inlined
    constructor keeps field defaults next to its init values** (`{weights:new Float32Array(0),…,weights:new
    Float32Array(64)}`: a dead allocation and duplicate keys, ~80 raw bytes per site).
15. **`flags enum` cannot name the empty set** (integrator, constants): `flags enum G: int { None = 0, A = 1 }` is
    refused ("each declared flag must name a distinct nonzero bit"). Upstream has `BODYGROUP_NONE = 0`. Workaround:
    the empty value is a plain `const int`. Not a bug; noted.
16. **Integer-keyed store on an empty `object {}` panics aggregate folding** (`src/program/rules/aggregates.rs:1297:38`):
    ```lil
    export JsValue make() { JsValue o = object {}; o[0] = "a"; return o; }
    ```
    panics the compiler (`internal error: entered unreachable code` on `Key::Index`). Workaround: populate
    integer-keyed tables inside a loop helper (`idxObj(string[] vals)`) or use string-literal keys in `object { ... }`.
    Cost: small helper function (actually saves bytes across repeated lookup tables).
17. **Internal calls to published class methods emit module-level functions + prototype trampolines**:
    When LilScript calls `this.normalize()` or `a.mul2(b, c)` on a published class, the compiler lifts the body to a
    standalone `let` function and turns the prototype method into a trampoline (`normalize(a=void 0){return C(this,a)}`).
    On hot leaf math methods (`Vec3.length/normalize`, `Mat4.mul2`) this adds ~1.6 KB across 42 trampolines and costs
    12–37% V8 speed in microbenchmarks. Workaround: inline scalar reads in hot cross-method callers (`Mat4`, `Mat3`,
    `Quat`, `Vec2/3/4`) so leaf methods stay directly on the prototype.
18. **Single-file delivery refuses a foreign import reached after a source initializer** (`62a4d082`):
    "a foreign module must evaluate after a source initializer; single-file static imports cannot preserve that
    order". Repro: `a.lil` = `export int[] t = [1, 2];`; `b.lil` = `import extern { X } from "./x.js";
    export extern JsValue X;`; entry `import { t } from "./a.lil"; import { X } from "./b.lil"; export { t, X };`.
    The order is real for ESM (imports hoist), but the compiler could hoist a foreign module whose import list is
    known not to read the source module (no cycle) instead of refusing. Workaround (round 3): the entry imports
    `./shaderlib/upstream.lil` before any other module. Cost: none in bytes; the scaffolding goes when graphics
    converts `Shader`, `ShaderDefinitionUtils`, `UniformBufferFormat`, `BindGroupFormat`, `DeviceCache`.
19. **Math classes stay alive through their module-level statics** (`Vec3.ZERO`, `Mat4.IDENTITY`, ... are frozen instances installed at load; the compiler keeps the classes even when no export reaches them). See
    `docs/design.md`; every size group is measured as an increment over core/math for that reason.
20. **Sealed-dispatch tag binding declared after the class that assigns it: TDZ at load** (`62a4d082`, dev and
    production). A `sealed` base class with a `virtual` method that a subclass overrides gets a tag binding for the
    subclass: `(a!==void 0&&this instanceof a?derived:base)(this)` in the base, and `X=a=class Derived extends …`
    at the subclass. In small programs `let a` is the first declaration of the bundle (correct). In the merged
    package (main `52a0c39` + `lane/extras` `578bd4d`, `SoundInstance` sealed with `virtual _initializeNodes()`,
    `SoundInstance3d` overriding it) the compiler puts `a` inside a `let` list ~134 KB *later* (between scene
    string constants), so loading the bundle throws `ReferenceError: Cannot access 'a' before initialization` at
    `LA=a=class SoundInstance3d`. `a` is never read at module level; only the base constructor reads it. Removing
    the override makes the binding disappear (build loads); removing the module-level accessor installs does not.
    Small repros (one module; three modules with two sealed hierarchies, string consts, `Object.defineProperty`
    after the class) all place `let a` first, so it depends on the bundle's declaration grouping. Reproduce:
    `git worktree add .tmp/bisect lane/extras`, apply the two merge fixes from round 4 (`framework/i18n/utils.lil`
    native `isInteger`, drop the unused `parseFloat` extern in `extras/host/dom.lil`), `node scripts/build.mjs
    --dev`, `node -e 'import("./dist/playcanvaslil.mjs")'`. Cost: blocks the extras merge (14 converted files).
    Workaround for the lane: no virtual override reached from the base constructor (e.g. the base constructor
    calls a module function that matches on a node-kind field, or SoundInstance3d builds its panner after
    `super()` returns).

    Round 5: worked around on `main` to merge extras (`SoundInstance` builds the 3D graph from a constructor flag; no
    virtual override reached from the base constructor). The compiler issue stands: any sealed hierarchy with an
    override can hit it in the merged package.
21. **Raw objective: a pooled float literal is declared after a module initializer that reads it: TDZ at load**
    (`62a4d082`, `[objective] codecs = "raw"`, effort 16, production). `src/core/math/math.lil`'s
    `export JsValue math = object { DEG_TO_RAD: 3.141592653589793 / 180.0, ... }` compiles to
    `qF={DEG_TO_RAD:Ha,...}` at byte ~105k of `dist/playcanvaslil.raw.mjs`, while the pool declaration
    `...,U="beforeremove",o="number",Ha=.017453292519943295,...` sits at byte ~357k, so importing the raw build throws
    `ReferenceError: Cannot access 'Ha' before initialization`. The brotli and gzip builds of the same source load
    (they don't pool that literal). Naming it `const float DEG_TO_RAD = ...` before the object literal gives the same
    output. A one-module and a two-module repro (the literal in an object literal plus three uses in methods) don't
    pool it, so it needs the package's pool size. Reproduce: `node scripts/build.mjs --engine --codec raw`, then
    `node -e 'import("./dist/playcanvaslil.raw.mjs")'`. Cost: no loadable raw-objective build, so the speed rows
    (which must run on raw) can't be measured; round 6 ran them on the brotli build and labelled them so.

    Round 7: worked around in `scripts/build.mjs`: the raw objective builds with `[mangle] pool_strings = false`
    (literals stay inline, which is also the speed-first choice), and `dist/playcanvaslil.raw.mjs` loads (907,560 B,
    1,141 exports). The compiler issue stands for the pooled objectives: the pool's declaration can land after a
    module initializer that reads it.

22. **(Integrator, round 8) `[policy.resources] retained_bytes` cannot raise the 256 MB service default.** After the
    round-8 merges the engine build fails in ~20 s with `Candidate(Budget(MemoryExhausted(Baseline)))`. The project
    value is `min`'d with the service ceiling (`ServiceOptions::default().retained_bytes = 256_000_000`, raised only
    by the CLI flag `--retained-bytes`), so `retained_bytes = 12000000000` in `lilscript.toml` has no effect and the
    message doesn't say which ceiling bound. Worked around: `scripts/build.mjs` passes `--retained-bytes
    12000000000` (build then takes ~85 s). Ask: name the binding ceiling in the error, and document that the project
    key only lowers it.

23. **(Integrator, round 9) A recursive function's nullable return is folded to `null` in production (62a4d082).**
    Miscompile: the result of the recursive call is dropped and every caller sees `null`.

    ```lil
    export class Node { Node[] kids = []; bool tagged = false; }
    export constructor Node;
    Node? lastTagged(Node node) {
      Node[] c = node.kids;
      if (c.length == 0) return null;
      Node? last = null;
      for (int i = 0; i < c.length; i++) { if (c[i].tagged) last = c[i]; }
      if (last == null) return null;
      Node? child = lastTagged(last);
      if (child != null) return child;
      return last;
    }
    export bool hasLastTagged(Node n) { return lastTagged(n) != null; }
    ```

    With this repo's `lilscript.toml` (production, effort 16) it emits
    `b=a=>{...if(!a)return;b(a)}, hasLastTagged=function(a){b(a);return!1}`: `hasLastTagged` is always false
    although `return last` returns a non-null node. Effect on the port: `ImageRenderable.setUnmaskDrawOrder` (UI
    masks) put every unmask mesh at its own element's draw order + 0.5, so one upstream test failed
    (`ElementComponent Draw Order Unmask drawOrder`) and nested UI masks unmask in the wrong order. Development
    builds are correct, which is why the lane suite passed. Worked around: `lastElementChild` in
    `src/components/element/image-element.lil` is a loop (the loop form compiles correctly). Cost: none. Other
    recursive functions returning `T?` may be affected; repro and output in `.tmp/repro23` on the round-9 machine.
