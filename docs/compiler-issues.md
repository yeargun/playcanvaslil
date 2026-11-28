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
