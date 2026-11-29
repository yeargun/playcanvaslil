// Differential test for VoxelOccupancy: upstream's src/extras/voxel/voxel-occupancy.js and the lane build are fed
// the same seeded voxel grids (random, clustered, solid, empty, octrees whose root spans fewer blocks than the grid),
// the same rays (inside and outside the grid, axis aligned, diagonal, grazing, special values) and the same point
// queries, and every result is compared bit-exactly (Object.is on every number): raycast hits, the point and normal
// written (or not written), isSolid, isVoxelSolid (integer, fractional and out-of-range coordinates), readBlock into a
// Uint32Array and into a number array, _decodeBlocks, the getters, the instance fields, the debug warnings, and the
// public surface (constructor arity, prototype members, accessors).
//   node test/lanes/extras/voxel-diff.mjs [build] [--no-build]
// The build is the package lane build (default .tmp/lanes/extras.mjs, `node scripts/build.mjs --lane extras`), which
// applies lilscript.toml's `strip_debug = true` (upstream's release build strips Debug the same way). The debug output
// is compared on a development build of src/extras/voxel/index.lil (scripts/lanes/extras/dev.toml, strip_debug=false)
// that the test makes in .tmp/lanes/voxel-dev/ (LILSCRIPT_LANE_COMPILER, default ~/eddocu-work/playcanvaslil/lilc;
// `--no-build` reuses the last one).
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/voxel/voxel-occupancy.js')), ...(await upSrc('core/math/vec3.js')),
  ...(await upSrc('core/shape/ray.js'))
};
const args = process.argv.slice(2);
const lane = await importLaneBuild(args.find((a) => !a.startsWith('--')));
const devDir = join(root, '.tmp/lanes/voxel-dev');
if (!args.includes('--no-build')) {
  const lilc = process.env.LILSCRIPT_LANE_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, ['src/extras/voxel/index.lil', '--config', 'scripts/lanes/extras/dev.toml',
    '--target', 'js-module', '--out-dir', devDir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(2); }
  if ((r.stderr ?? '').trim()) console.error(r.stderr.trim());
}
const laneDev = await import(pathToFileURL(join(devDir, 'extras.lane.js')).href);

// Seeded PRNG (mulberry32).
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

let checks = 0;
const diffs = [];
const note = (what, a, b) => {
  checks++;
  if (!same(a, b) && diffs.length < 1000) diffs.push(`${what}: upstream ${fmt(a)}, lane ${fmt(b)}`);
};
const fmt = (v) => (typeof v === 'number' && Object.is(v, -0) ? '-0' : JSON.stringify(v, (k, x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x)));
const same = (a, b) => {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return a === b;
};
const vec = (v) => [v.x, v.y, v.z];

// The encoder of upstream's test (test/extras/voxel/voxel-occupancy.test.mjs): the sparse octree splat-transform writes.
const SOLID_NODE = 0xff000000;
const encode = ([nx, ny, nz], solid, { min = [0, 0, 0], voxelSize = 1, version = '1.1', rootDepth } = {}) => {
  const [nbx, nby, nbz] = [nx / 4, ny / 4, nz / 4];
  let treeDepth = 0;
  while ((1 << treeDepth) < Math.max(nbx, nby, nbz)) treeDepth++;
  if (rootDepth !== undefined) treeDepth = rootDepth;
  const EMPTY = { type: 'empty' };
  const SOLID = { type: 'solid' };
  const build = (bx, by, bz, span) => {
    if (bx >= nbx || by >= nby || bz >= nbz) return EMPTY;
    if (span === 1) {
      const masks = [0, 0];
      for (let bit = 0; bit < 64; bit++) {
        if (solid(bx * 4 + (bit & 3), by * 4 + ((bit >> 2) & 3), bz * 4 + (bit >> 4))) {
          masks[bit >> 5] = (masks[bit >> 5] | (1 << (bit & 31))) >>> 0;
        }
      }
      if (masks[0] === 0 && masks[1] === 0) return EMPTY;
      if (masks[0] === 0xffffffff && masks[1] === 0xffffffff) return SOLID;
      return { type: 'mixed', masks };
    }
    const half = span / 2;
    const children = [];
    for (let octant = 0; octant < 8; octant++) {
      children.push(build(bx + (octant & 1) * half, by + ((octant >> 1) & 1) * half, bz + ((octant >> 2) & 1) * half, half));
    }
    if (children.every((c) => c === EMPTY)) return EMPTY;
    if (children.every((c) => c === SOLID)) return SOLID;
    return { type: 'interior', children };
  };
  const rootNode = build(0, 0, 0, 1 << treeDepth);
  const nodes = [];
  const leafData = [];
  const queue = rootNode === EMPTY ? [] : [rootNode];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    if (node === SOLID) {
      nodes.push(SOLID_NODE);
    } else if (node.type === 'mixed') {
      nodes.push(leafData.length / 2);
      leafData.push(...node.masks);
    } else {
      let childMask = 0;
      const first = queue.length;
      node.children.forEach((child, octant) => {
        if (child !== EMPTY) { childMask |= 1 << octant; queue.push(child); }
      });
      nodes.push(((childMask << 24) | first) >>> 0);
    }
  }
  const words = new Uint32Array([...nodes, ...leafData]);
  return {
    metadata: {
      version, voxelResolution: voxelSize, leafSize: 4, treeDepth, nodeCount: nodes.length, leafDataCount: leafData.length,
      gridBounds: { min, max: [min[0] + nx * voxelSize, min[1] + ny * voxelSize, min[2] + nz * voxelSize] }
    },
    data: words.buffer
  };
};

// Grids: the occupancy patterns, each a function of a seeded generator.
const patterns = {
  random: (r, d) => () => r() < d,
  clustered: (r) => {
    const boxes = Array.from({ length: 1 + Math.floor(r() * 5) }, () => [r() * 40, r() * 40, r() * 40, 2 + r() * 14]);
    return (x, y, z) => boxes.some(([cx, cy, cz, s]) => Math.abs(x - cx) < s && Math.abs(y - cy) < s && Math.abs(z - cz) < s);
  },
  floorWall: () => (x, y, z) => y === 0 || x === 11 || (x * 7 + y * 13 + z * 29) % 31 === 0,
  sphere: (r) => {
    const R = 4 + r() * 14;
    return (x, y, z) => (x - 16) ** 2 + (y - 12) ** 2 + (z - 16) ** 2 < R * R;
  },
  solid: () => () => true,
  empty: () => () => false
};

const SPECIAL = [0, -0, 0.5, 1, -1, 1e-9, -1e-9, 4, 8, 1e9, -1e9, Infinity, -Infinity, NaN];
const randNum = (r, lo, hi) => (r() < 0.08 ? SPECIAL[Math.floor(r() * SPECIAL.length)] : lo + r() * (hi - lo));

// A normalized direction: random, axis aligned, on a plane, or with special components.
const randDir = (r, V) => {
  const k = r();
  let d;
  if (k < 0.15) {
    const a = Math.floor(r() * 3);
    d = [0, 0, 0];
    d[a] = r() < 0.5 ? 1 : -1;
    if (r() < 0.3) d[(a + 1) % 3] = r() < 0.5 ? 0 : -0;
  } else if (k < 0.3) {
    const a = Math.floor(r() * 3);
    d = [r() - 0.5, r() - 0.5, r() - 0.5];
    d[a] = r() < 0.5 ? 0 : -0;
  } else if (k < 0.36) {
    // grazing a voxel face: tiny components
    d = [r() - 0.5, (r() - 0.5) * 1e-12, r() - 0.5];
  } else if (k < 0.4) {
    // exact diagonals (ties between the faces crossed)
    d = [r() < 0.5 ? 1 : -1, r() < 0.5 ? 1 : -1, r() < 0.5 ? 1 : -1];
  } else {
    d = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1];
  }
  if (d[0] === 0 && d[1] === 0 && d[2] === 0) d[1] = 1;
  const v = new V(d[0], d[1], d[2]).normalize();
  // a NaN component next to a nonzero one (a NaN ray with only zero components loops forever upstream)
  if (r() < 0.01) v.x = NaN;
  if (v.y === 0 && v.z === 0 && Number.isNaN(v.x)) v.y = 1;
  return v;
};

const sentinel = (V) => new V(12345.5, -777.25, 3.125);

// Captures console.warn / console.error output during a call.
const capture = (fn) => {
  const log = [];
  const w = console.warn, e = console.error;
  console.warn = (...a) => log.push(['warn', ...a.map(String)]);
  console.error = (...a) => log.push(['error', ...a.map(String)]);
  try { return { value: fn(), log }; } finally { console.warn = w; console.error = e; }
};

const runGrid = (seed) => {
  const r = rng(seed);
  const names = Object.keys(patterns);
  const pattern = names[Math.floor(r() * names.length)];
  const size = [4 * (1 + Math.floor(r() * 10)), 4 * (1 + Math.floor(r() * 8)), 4 * (1 + Math.floor(r() * 10))];
  const voxelSize = r() < 0.3 ? 1 : r() < 0.5 ? 0.5 : 0.05 + r() * 2;
  const min = r() < 0.3 ? [0, 0, 0] : [(r() - 0.5) * 50, (r() - 0.5) * 50, (r() - 0.5) * 50];
  const solid = patterns[pattern](rng(seed * 7 + 1), r() * 0.4);
  // the root can span fewer blocks than the grid when only its first blocks are occupied
  const shrink = r() < 0.15;
  const fn = shrink ? (x, y, z) => x < 8 && y < 8 && z < 8 && solid(x, y, z) : solid;
  const opts = { min, voxelSize };
  if (shrink) opts.rootDepth = 1;
  const { metadata, data } = encode(size, fn, opts);
  const tag = `grid ${seed} (${pattern} ${size.join('x')} voxel ${voxelSize})`;

  const a = new up.VoxelOccupancy(metadata, data);
  const b = new lane.VoxelOccupancy(metadata, data);

  note(`${tag} voxelSize`, a.voxelSize, b.voxelSize);
  note(`${tag} gridSize`, vec(a.gridSize), vec(b.gridSize));
  note(`${tag} bounds center`, vec(a.bounds.center), vec(b.bounds.center));
  note(`${tag} bounds halfExtents`, vec(a.bounds.halfExtents), vec(b.bounds.halfExtents));
  note(`${tag} bounds min`, vec(a.bounds.getMin()), vec(b.bounds.getMin()));
  note(`${tag} bounds max`, vec(a.bounds.getMax()), vec(b.bounds.getMax()));
  for (const k of Object.keys(a)) {
    const x = a[k], y = b[k];
    if (typeof x === 'number' || x === null) note(`${tag} field ${k}`, x, y);
    else if (x instanceof Uint32Array) note(`${tag} field ${k}`, Array.from(x), y instanceof Uint32Array ? Array.from(y) : String(y));
  }
  note(`${tag} field names`, Object.keys(a).join(), Object.keys(b).join());

  const [nx, ny, nz] = size;
  // every voxel of the grid and a shell around it, plus fractional and special coordinates
  for (let z = -1; z <= nz; z++) {
    for (let y = -1; y <= ny; y++) {
      for (let x = -1; x <= nx; x++) note(`${tag} isVoxelSolid ${x} ${y} ${z}`, a.isVoxelSolid(x, y, z), b.isVoxelSolid(x, y, z));
    }
  }
  for (let i = 0; i < 300; i++) {
    const c = [randNum(r, -2, nx + 2), randNum(r, -2, ny + 2), randNum(r, -2, nz + 2)];
    note(`${tag} isVoxelSolid ${c}`, a.isVoxelSolid(...c), b.isVoxelSolid(...c));
  }
  // every block and a shell, into both kinds of output
  for (let bz = -1; bz <= nz / 4; bz++) {
    for (let by = -1; by <= ny / 4; by++) {
      for (let bx = -1; bx <= nx / 4; bx++) {
        const oa = new Uint32Array(2), ob = new Uint32Array(2);
        note(`${tag} readBlock identity`, a.readBlock(bx, by, bz, oa) === oa, b.readBlock(bx, by, bz, ob) === ob);
        note(`${tag} readBlock ${bx} ${by} ${bz}`, Array.from(oa), Array.from(ob));
        const pa = [7, 7, 7], pb = [7, 7, 7];
        a.readBlock(bx, by, bz, pa);
        b.readBlock(bx, by, bz, pb);
        note(`${tag} readBlock[] ${bx} ${by} ${bz}`, pa, pb);
      }
    }
  }
  for (let i = 0; i < 50; i++) {
    const c = [randNum(r, -1, nx / 4 + 1), randNum(r, -1, ny / 4 + 1), randNum(r, -1, nz / 4 + 1)];
    const pa = [], pb = [];
    a.readBlock(...c, pa);
    b.readBlock(...c, pb);
    note(`${tag} readBlock[] ${c}`, pa, pb);
  }
  const blocks = nx / 4 * ny / 4 * nz / 4 * 2;
  const ba = new Uint32Array(blocks).fill(0x5a5a5a5a), bb = new Uint32Array(blocks).fill(0x5a5a5a5a);
  a._decodeBlocks(ba);
  b._decodeBlocks(bb);
  note(`${tag} _decodeBlocks`, Array.from(ba), Array.from(bb));

  // positions
  for (let i = 0; i < 400; i++) {
    const p = [randNum(r, -1, nx + 1) * voxelSize + min[0], randNum(r, -1, ny + 1) * voxelSize + min[1], randNum(r, -1, nz + 1) * voxelSize + min[2]];
    note(`${tag} isSolid ${p}`, a.isSolid(new up.Vec3(...p)), b.isSolid(new lane.Vec3(...p)));
  }

  // rays
  const ext = Math.max(nx, ny, nz) * voxelSize;
  for (let i = 0; i < 600; i++) {
    const k = r();
    const o = k < 0.5 ?
      [min[0] + r() * nx * voxelSize, min[1] + r() * ny * voxelSize, min[2] + r() * nz * voxelSize] :
      [min[0] + (r() * 3 - 1) * ext, min[1] + (r() * 3 - 1) * ext, min[2] + (r() * 3 - 1) * ext];
    if (r() < 0.1) o[Math.floor(r() * 3)] = min[Math.floor(r() * 3)] + Math.floor(r() * 9) * voxelSize; // on a voxel face
    // a special coordinate (an infinite or NaN one can make upstream's walk loop forever, so only finite ones)
    if (r() < 0.01) o[Math.floor(r() * 3)] = SPECIAL[Math.floor(r() * (SPECIAL.length - 3))];
    const seedDir = Math.floor(r() * 2 ** 31);
    const da = randDir(rng(seedDir), up.Vec3), db = randDir(rng(seedDir), lane.Vec3);
    const mk = r();
    const maxArgs = mk < 0.4 ? [] : mk < 0.5 ? [undefined] : mk < 0.6 ? [NaN] : mk < 0.65 ? [0] : mk < 0.7 ? [-1] : [r() * ext * 1.5];
    const wants = Math.floor(r() * 4);
    const ra = new up.Ray(new up.Vec3(...o), da), rb = new lane.Ray(new lane.Vec3(...o), db);
    const pa = wants & 1 ? sentinel(up.Vec3) : undefined, pb = wants & 1 ? sentinel(lane.Vec3) : undefined;
    const na = wants & 2 ? sentinel(up.Vec3) : undefined, nb = wants & 2 ? sentinel(lane.Vec3) : undefined;
    const ta = maxArgs.length || wants ? [ra, ...(maxArgs.length ? maxArgs : [Infinity]), pa, na] : [ra];
    const tb = maxArgs.length || wants ? [rb, ...(maxArgs.length ? maxArgs : [Infinity]), pb, nb] : [rb];
    const what = `${tag} raycast ${o} -> ${vec(da)} max ${maxArgs}`;
    note(what, a.raycast(...ta), b.raycast(...tb));
    if (pa) note(`${what} point`, vec(pa), vec(pb));
    if (na) note(`${what} normal`, vec(na), vec(nb));
  }
};

for (let seed = 1; seed <= 120; seed++) {
  const t0 = performance.now();
  runGrid(seed);
  if (process.env.VOXEL_DIFF_VERBOSE) console.log(`grid ${seed}: ${(performance.now() - t0).toFixed(0)} ms`);
}

// The hand-built octrees of upstream's test: a solid root past the grid, and a root smaller than the grid.
{
  const md = (nodeCount, leafDataCount, max) => ({ version: '1.1', voxelResolution: 1, leafSize: 4, treeDepth: 1, nodeCount, leafDataCount, gridBounds: { min: [0, 0, 0], max } });
  for (const [meta, words, nb] of [[md(1, 0, [8, 4, 4]), [SOLID_NODE], 2], [md(2, 2, [16, 4, 4]), [0x01000001, 0, 1, 0], 4]]) {
    const a = new up.VoxelOccupancy(meta, new Uint32Array(words).buffer), b = new lane.VoxelOccupancy(meta, new Uint32Array(words).buffer);
    const ba = new Uint32Array(nb * 2), bb = new Uint32Array(nb * 2);
    a._decodeBlocks(ba);
    b._decodeBlocks(bb);
    note(`hand-built ${words} _decodeBlocks`, Array.from(ba), Array.from(bb));
    for (let x = -1; x <= nb * 4; x++) note(`hand-built ${words} isVoxelSolid ${x}`, a.isVoxelSolid(x, 3, 3), b.isVoxelSolid(x, 3, 3));
  }
}

// Debug output of the constructor (the version check and the leaf size assertion), on the development build; the
// package build strips it.
for (const [version, leafSize] of [['1.1', 4], ['1.0', 4], ['1', 4], ['2.0', 4], ['1.2.3', 4], [1.1, 4], [undefined, 4], ['x', 4], ['1.1', 8], ['0.9', 2]]) {
  const { metadata, data } = encode([8, 8, 8], patterns.floorWall(), { version });
  metadata.leafSize = leafSize;
  const ca = capture(() => new up.VoxelOccupancy(metadata, data)), cb = capture(() => new laneDev.VoxelOccupancy(metadata, data));
  note(`debug output version ${version} leafSize ${leafSize}`, JSON.stringify(ca.log), JSON.stringify(cb.log));
}

// Public surface.
const surface = (C) => ({
  length: C.length,
  proto: Object.getOwnPropertyNames(C.prototype).sort().map((n) => {
    const d = Object.getOwnPropertyDescriptor(C.prototype, n);
    return `${n}:${d.get ? 'get' : ''}${d.set ? 'set' : ''}${typeof d.value === 'function' ? `fn${d.value.length}` : ''}:${d.enumerable}`;
  }).join(' '),
  statics: Object.getOwnPropertyNames(C).filter((n) => !['length', 'name', 'prototype'].includes(n)).sort().join(' '),
  name: C.name
});
const sa = surface(up.VoxelOccupancy);
for (const [name, build] of [['package', lane], ['development', laneDev]]) {
  const sb = surface(build.VoxelOccupancy);
  for (const k of Object.keys(sa)) note(`surface (${name} build) ${k}`, sa[k], sb[k]);
}
// The development build's queries, on one grid.
{
  const { metadata, data } = encode([12, 8, 16], patterns.floorWall(), { min: [-1, -2, -3], voxelSize: 0.5 });
  const a = new up.VoxelOccupancy(metadata, data), b = new laneDev.VoxelOccupancy(metadata, data);
  for (let i = 0; i < 2000; i++) {
    const r = rng(i);
    const o = [r() * 8 - 2, r() * 6 - 3, r() * 10 - 4];
    const d = randDir(r, up.Vec3);
    const pa = sentinel(up.Vec3), pb = sentinel(laneDev.Vec3 ?? up.Vec3), na = sentinel(up.Vec3), nb = sentinel(laneDev.Vec3 ?? up.Vec3);
    note(`development build raycast ${i}`, a.raycast(new up.Ray(new up.Vec3(...o), d), Infinity, pa, na), b.raycast(new up.Ray(new up.Vec3(...o), d.clone()), Infinity, pb, nb));
    note(`development build raycast ${i} point`, vec(pa), vec(pb));
    note(`development build raycast ${i} normal`, vec(na), vec(nb));
    note(`development build isSolid ${i}`, a.isSolid(new up.Vec3(...o)), b.isSolid(new up.Vec3(...o)));
  }
}

for (const d of diffs.slice(0, 40)) console.log(d);
console.log(JSON.stringify({ checks, differences: diffs.length }));
process.exitCode = diffs.length ? 1 : 0;
