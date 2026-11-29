// VoxelOccupancy hot queries, upstream vs the lane build: 100k raycasts (with point and normal) and 100k isSolid
// probes on a 128x64x128 room-like grid, median of runs after warm-up. Run it alternately in fresh processes; the
// machine is loaded, so compare medians across runs.
//   node benchmarks/lanes/extras/voxel-bench.mjs [--build .tmp/lanes/extras.mjs] [--only upstream|lane]
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from '../../../test/lanes/extras/load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = { ...(await upSrc('extras/voxel/voxel-occupancy.js')), ...(await upSrc('core/math/vec3.js')), ...(await upSrc('core/shape/ray.js')) };
const lane = await importLaneBuild(arg('--build'));

// The octree encoder of upstream's test, compacted.
const encode = ([nx, ny, nz], solid) => {
  const [nbx, nby, nbz] = [nx / 4, ny / 4, nz / 4];
  let depth = 0;
  while ((1 << depth) < Math.max(nbx, nby, nbz)) depth++;
  const E = 0, S = 1;
  const build = (bx, by, bz, span) => {
    if (bx >= nbx || by >= nby || bz >= nbz) return E;
    if (span === 1) {
      const m = [0, 0];
      for (let bit = 0; bit < 64; bit++) if (solid(bx * 4 + (bit & 3), by * 4 + ((bit >> 2) & 3), bz * 4 + (bit >> 4))) m[bit >> 5] = (m[bit >> 5] | (1 << (bit & 31))) >>> 0;
      if (!m[0] && !m[1]) return E;
      if (m[0] === 0xffffffff && m[1] === 0xffffffff) return S;
      return { m };
    }
    const h = span / 2, c = [];
    for (let o = 0; o < 8; o++) c.push(build(bx + (o & 1) * h, by + ((o >> 1) & 1) * h, bz + ((o >> 2) & 1) * h, h));
    if (c.every((x) => x === E)) return E;
    if (c.every((x) => x === S)) return S;
    return { c };
  };
  const nodes = [], leaf = [], q = [build(0, 0, 0, 1 << depth)].filter((x) => x !== E);
  for (let i = 0; i < q.length; i++) {
    const n = q[i];
    if (n === S) nodes.push(0xff000000);
    else if (n.m) { nodes.push(leaf.length / 2); leaf.push(...n.m); } else {
      let mask = 0; const first = q.length;
      n.c.forEach((x, o) => { if (x !== E) { mask |= 1 << o; q.push(x); } });
      nodes.push(((mask << 24) | first) >>> 0);
    }
  }
  return {
    metadata: { version: '1.1', voxelResolution: 0.25, leafSize: 4, treeDepth: depth, nodeCount: nodes.length, leafDataCount: leaf.length,
      gridBounds: { min: [-16, -8, -16], max: [-16 + nx * 0.25, -8 + ny * 0.25, -16 + nz * 0.25] } },
    data: new Uint32Array([...nodes, ...leaf]).buffer
  };
};
const SIZE = [128, 64, 128];
const { metadata, data } = encode(SIZE, (x, y, z) => y < 2 || x === 0 || x === 127 || z === 127 ||
  (x > 40 && x < 60 && z > 30 && z < 90 && y < 40) || ((x * 7 + y * 13 + z * 29) % 97 === 0) ||
  ((x - 90) ** 2 + (y - 30) ** 2 + (z - 64) ** 2 < 300));

// Seeded rays and probes, shared by both sides as plain numbers.
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const N = 100000;
const rays = new Float64Array(N * 7);
for (let i = 0; i < N; i++) {
  let dx = rnd() * 2 - 1, dy = rnd() * 2 - 1, dz = rnd() * 2 - 1;
  const l = Math.hypot(dx, dy, dz);
  dx /= l; dy /= l; dz /= l;
  rays.set([-16 + rnd() * 32, -8 + rnd() * 16, -16 + rnd() * 32, dx, dy, dz, rnd() < 0.5 ? Infinity : rnd() * 20], i * 7);
}
const probes = new Float64Array(N * 3);
for (let i = 0; i < N * 3; i++) probes[i] = (rnd() - 0.5) * 34;

function run(lib) {
  const voxels = new lib.VoxelOccupancy(metadata, data);
  const ray = new lib.Ray(new lib.Vec3(), new lib.Vec3());
  const point = new lib.Vec3(), normal = new lib.Vec3(), pos = new lib.Vec3();
  let check = 0;
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const o = i * 7;
    ray.origin.set(rays[o], rays[o + 1], rays[o + 2]);
    ray.direction.set(rays[o + 3], rays[o + 4], rays[o + 5]);
    if (voxels.raycast(ray, rays[o + 6], point, normal)) check += point.x + point.y * 3 + normal.z;
  }
  const t1 = performance.now();
  for (let i = 0; i < N; i++) {
    pos.set(probes[i * 3], probes[i * 3 + 1], probes[i * 3 + 2]);
    if (voxels.isSolid(pos)) check++;
  }
  const t2 = performance.now();
  return { raycast: t1 - t0, isSolid: t2 - t1, check };
}

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const result = {};
const only = arg('--only');
for (const [name, lib] of [['upstream', up], ['lane', lane]]) {
  if (only && only !== name) continue;
  for (let i = 0; i < 10; i++) run(lib);
  const rc = [], so = [];
  let check = 0;
  for (let i = 0; i < 21; i++) { const r = run(lib); rc.push(r.raycast); so.push(r.isSolid); check = r.check; }
  result[name] = { raycastMs: +median(rc).toFixed(3), isSolidMs: +median(so).toFixed(3), check };
}
if (!only && result.upstream.check !== result.lane.check) throw new Error(`results differ: ${JSON.stringify(result)}`);
console.log(JSON.stringify(result));
