// Internal group-B modules (bit-packing, random): only built with the work-in-progress entry that exports them.
import { lil, upstream, report, rand, int, same, float } from './harness.mjs';
if (!lil.bitPackingSet) { console.log('internal-b: build does not export internals (skipped)'); process.exit(0); }
const { BitPacking } = await upstream('core/math/bit-packing.js');
const { random } = await upstream('core/math/random.js');
const { Vec3 } = lil;
const i32 = () => rand() < 0.5 ? int(256) : (rand() * 4294967296) | 0;
for (let n = 0; n < 100000; n++) {
  const s = i32(), v = i32(), sh = int(40), m = rand() < 0.3 ? undefined : i32();
  const mm = m === undefined ? [] : [m];
  same(BitPacking.set(s, v, sh, ...mm), lil.bitPackingSet(s, v, sh, ...mm), `set(${s},${v},${sh},${m})`);
  same(BitPacking.get(s, sh, ...mm), lil.bitPackingGet(s, sh, ...mm), `get(${s},${sh},${m})`);
  same(BitPacking.all(s, sh, ...mm), lil.bitPackingAll(s, sh, ...mm), `all(${s},${sh},${m})`);
  same(BitPacking.any(s, sh, ...mm), lil.bitPackingAny(s, sh, ...mm), `any(${s},${sh},${m})`);
  const i = rand() < 0.5 ? int(4096) : (rand() * 4294967296) >>> 0;
  same(random.radicalInverse(i), lil.radicalInverse(i), `radicalInverse(${i})`);
  const num = 1 + int(500), idx = int(num + 1);
  const pu = { x: 0, y: 0 }, pl = { x: 0, y: 0 };
  random.circlePointDeterministic(pu, idx, num); lil.circlePointDeterministic(pl, idx, num);
  same(pu, pl, `circlePointDeterministic(${idx},${num})`);
  const se = rand() < 0.5 ? [] : [rand(), rand()];
  const qu = new Vec3(), ql = new Vec3();
  random.spherePointDeterministic(qu, idx, num, ...se); lil.spherePointDeterministic(ql, idx, num, ...se);
  same([qu.x, qu.y, qu.z], [ql.x, ql.y, ql.z], `spherePointDeterministic(${idx},${num},${se})`);
}
report('bit-packing + random (internal)');
