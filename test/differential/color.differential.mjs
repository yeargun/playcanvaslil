import { lil, upstream, surface, sequence, report, float, rand, int, same, pick } from './harness.mjs';
const { Color: U } = await upstream('core/math/color.js');
const { Color: L } = lil;

surface(U, L, 'Color');
// Mostly in [0, 1] so toString's hex path and the sRGB curves' both branches are exercised.
const comp = () => { const r = rand(); return r < 0.6 ? rand() : r < 0.7 ? rand() * 0.01 : float(); };
const mk = () => { const a = [comp(), comp(), comp(), comp()]; return [new U(...a), new L(...a)]; };
const other = (pairs) => pairs[int(pairs.length)];
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const opt = (p) => rand() < 0.5 ? [[], []] : v1(p);
const hexDigits = '0123456789abcdefABCDEFxg';
const hex = () => {
  const n = pick([0, 1, 3, 6, 6, 6, 8, 8, 8, 7, 9, 12]);
  let s = rand() < 0.9 ? '#' : '';
  for (let i = 0; i < n; i++) s += rand() < 0.97 ? '0123456789abcdefABCDEF'[int(22)] : hexDigits[int(hexDigits.length)];
  return s;
};
const bool = () => pick([undefined, true, false, 1, 0, 'x', null]);
sequence({
  name: 'Color', steps: 30000, make: mk, state: (c) => [c.r, c.g, c.b, c.a],
  ops: {
    clone: () => [[], []], copy: v1, equals: v1,
    set: () => { const a = [comp(), comp(), comp()]; if (rand() < 0.5) a.push(comp()); return [a, a]; },
    lerp: (p) => { const [u1, l1] = other(p), [u2, l2] = other(p), s = float(); return [[u1, u2, s], [l1, l2, s]]; },
    linear: opt, gamma: opt, mulScalar: () => { const s = float(); return [[s], [s]]; },
    fromString: () => { const h = hex(); return [[h], [h]]; },
    fromArray: () => { const a = [comp(), rand() < 0.2 ? undefined : comp(), null, comp(), comp()]; const o = int(3); return [[a, o], [a.slice(), o]]; },
    toString: () => { const a = [bool(), bool()].slice(0, int(3)); return [a, a]; },
    toArray: () => { const r = int(4), f = bool(); const mkArgs = () => r === 0 ? [] : r === 1 ? [[9, 9]] : r === 2 ? [[9, 9], 1] : [[9, 9], 2, f]; return [mkArgs(), mkArgs()]; },
  },
});
// Fixed fromString / toString cases.
for (const h of ['#000000', '#ffffff', '#FF8000', '#ff800080', '#12345678', '#fff', '', '#', '#zzzzzz', '#ffffffff', '#80000000', '0x00ff00', 'abcdef', '#1234567', '#123456789']) {
  const u = new U().fromString(h), l = new L().fromString(h);
  same([u.r, u.g, u.b, u.a], [l.r, l.g, l.b, l.a], `fromString(${h})`);
}
for (const c of [[0, 0, 0, 0], [1, 1, 1, 1], [0.5, 0.25, 0.75, NaN], [NaN, 0.5, -1, 2], [1.5, 0, 0, 1], [0.0019, 0.998, 0.5, -0.1], [-0, 1e-7, 1, 0.5]]) {
  const u = new U(...c), l = new L(...c);
  for (const args of [[], [true], [false], [true, true], [undefined, 1], [1]]) same(u.toString(...args), l.toString(...args), `toString(${c};${args})`);
}
// Throws: fromString of a non-string.
for (const v of [5, null, undefined, {}]) {
  let eu, el; try { new U().fromString(v); } catch (e) { eu = e; } try { new L().fromString(v); } catch (e) { el = e; }
  same(eu?.constructor?.name, el?.constructor?.name, `fromString(${v}) throws`);
}
// Constructor forms.
for (const args of [[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4], [[4, 5, 6]], [[4, 5, 6, 7]], [[4, 5]], [[4, 5, 6, undefined]], [new Float32Array([0.1, 0.2, 0.3])], [undefined, 2, 3], [[1, 2, 3, 4, 5]]]) {
  const u = new U(...args), l = new L(...args);
  same([u.r, u.g, u.b, u.a], [l.r, l.g, l.b, l.a], `new Color(${JSON.stringify(args)})`);
}
report('color');
