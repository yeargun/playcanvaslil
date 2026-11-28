// BlueNoise is internal (not public API): this runs only against a build that exports it (src/wip entries).
import { lil, upstream, surface, report, float, rand, int, same, pick } from './harness.mjs';
const { BlueNoise: U, blueNoiseData: ud } = await upstream('core/math/blue-noise.js');
const { Vec4: UV4 } = await upstream('core/math/vec4.js');
const { BlueNoise: L, blueNoiseData: ld, Vec4: LV4 } = lil;
if (!L) { console.log('blue-noise: build does not export BlueNoise (internal); skipped'); process.exit(0); }

surface(U, L, 'BlueNoise');
same(Array.from(ud()), Array.from(ld()), 'blueNoiseData');
same(ud().constructor.name, ld().constructor.name, 'blueNoiseData type');
for (const seed of [undefined, 0, 1, 7, 255, 1023, 1024, 5000, 0.25, 1.5, -3, NaN, Infinity, ...Array.from({ length: 30 }, () => int(4000))]) {
  const u = new U(seed), l = new L(seed);
  same(Object.keys(u), Object.keys(l), `keys(${seed})`);
  for (let i = 0; i < 1100; i++) {
    if (rand() < 0.5) same(u.value(), l.value(), `value seed=${seed} i=${i}`);
    else if (rand() < 0.5) { const a = u.vec4(), b = l.vec4(); same([a.x, a.y, a.z, a.w], [b.x, b.y, b.z, b.w], `vec4 seed=${seed} i=${i}`); }
    else { const a = new UV4(), b = new LV4(); u.vec4(a); l.vec4(b); same([a.x, a.y, a.z, a.w], [b.x, b.y, b.z, b.w], `vec4(dest) seed=${seed} i=${i}`); }
    same(u.seed, l.seed, `seed seed=${seed} i=${i}`);
  }
}
report('blue-noise');
