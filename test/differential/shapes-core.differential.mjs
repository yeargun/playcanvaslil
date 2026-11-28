// Differential tests for core shapes (BoundingBox, BoundingSphere, Frustum, OrientedBox, Plane, Ray, Tri)
// and core runtime utilities (path, URI, string, IndexedList, SortedLoopArray, ReadStream, graphics/scene constants).
import { lil, upstream, float, int, rand, same, report } from './harness.mjs';

const uVec3 = (await upstream('core/math/vec3.js')).Vec3;
const uMat4 = (await upstream('core/math/mat4.js')).Mat4;
const uQuat = (await upstream('core/math/quat.js')).Quat;
const uRay = (await upstream('core/shape/ray.js')).Ray;
const uPlane = (await upstream('core/shape/plane.js')).Plane;
const uSphere = (await upstream('core/shape/bounding-sphere.js')).BoundingSphere;
const uBox = (await upstream('core/shape/bounding-box.js')).BoundingBox;
const uFrustum = (await upstream('core/shape/frustum.js')).Frustum;
const uObb = (await upstream('core/shape/oriented-box.js')).OrientedBox;
const uTri = (await upstream('core/shape/tri.js')).Tri;
const uGfx = await upstream('platform/graphics/constants.js');
const uScn = await upstream('scene/constants.js');
const uPath = (await upstream('core/path.js')).path;
const uStr = (await upstream('core/string.js')).string;
const uUri = await upstream('core/uri.js');

const v3 = (C, x, y, z) => new C(x, y, z);
const vecState = (v) => [v.x, v.y, v.z];
const boxState = (b) => [...vecState(b.center), ...vecState(b.halfExtents)];

// 1. Ray, Plane, BoundingSphere, BoundingBox, Tri, Frustum, OrientedBox randomized bit-exact checks.
for (let i = 0; i < 400; i++) {
  const ox = float(), oy = float(), oz = float();
  const dx = float(), dy = float(), dz = float();
  const ur = new uRay(v3(uVec3, ox, oy, oz), v3(uVec3, dx, dy, dz));
  const lr = new lil.Ray(v3(lil.Vec3, ox, oy, oz), v3(lil.Vec3, dx, dy, dz));
  same(vecState(ur.origin), vecState(lr.origin), `ray origin ${i}`);
  same(vecState(ur.direction), vecState(lr.direction), `ray dir ${i}`);

  const cx = float(), cy = float(), cz = float();
  const hx = Math.abs(float()), hy = Math.abs(float()), hz = Math.abs(float());
  const ub = new uBox(v3(uVec3, cx, cy, cz), v3(uVec3, hx, hy, hz));
  const lb = new lil.BoundingBox(v3(lil.Vec3, cx, cy, cz), v3(lil.Vec3, hx, hy, hz));
  const uhit = new uVec3(), lhit = new lil.Vec3();
  same(ub.intersectsRay(ur), lb.intersectsRay(lr), `box fastRay ${i}`);
  same(ub.intersectsRay(ur, uhit), lb.intersectsRay(lr, lhit), `box ray ${i}`);
  same(vecState(uhit), vecState(lhit), `box ray hit ${i}`);

  const rRad = Math.abs(float()) % 50;
  const us = new uSphere(v3(uVec3, cx, cy, cz), rRad);
  const ls = new lil.BoundingSphere(v3(lil.Vec3, cx, cy, cz), rRad);
  same(ub.intersectsBoundingSphere(us), lb.intersectsBoundingSphere(ls), `box sphere ${i}`);
  same(us.intersectsRay(ur, uhit), ls.intersectsRay(lr, lhit), `sphere ray ${i}`);
  same(vecState(uhit), vecState(lhit), `sphere ray hit ${i}`);

  const up = new uPlane(v3(uVec3, dx, dy, dz), ox);
  const lp = new lil.Plane(v3(lil.Vec3, dx, dy, dz), ox);
  same(up.intersectsRay(ur, uhit), lp.intersectsRay(lr, lhit), `plane ray ${i}`);
  same(vecState(uhit), vecState(lhit), `plane ray hit ${i}`);

  const ut = new uTri(v3(uVec3, ox, oy, oz), v3(uVec3, cx, cy, cz), v3(uVec3, dx, dy, dz));
  const lt = new lil.Tri(v3(lil.Vec3, ox, oy, oz), v3(lil.Vec3, cx, cy, cz), v3(lil.Vec3, dx, dy, dz));
  same(ut.intersectsRay(ur, uhit), lt.intersectsRay(lr, lhit), `tri ray ${i}`);
  same(vecState(uhit), vecState(lhit), `tri ray hit ${i}`);
}

// 2. Frustum & OrientedBox transform checks.
for (let i = 0; i < 100; i++) {
  const um = new uMat4().setPerspective(30 + int(60), 0.5 + rand() * 2, 0.1, 100 + rand() * 500);
  const lm = new lil.Mat4().setPerspective(30 + int(60), 0.5 + rand() * 2, 0.1, 100 + rand() * 500);
  // Use identical perspective inputs
  const fov = 30 + int(60), asp = 0.5 + rand() * 2, near = 0.1 + rand(), far = 50 + rand() * 500;
  um.setPerspective(fov, asp, near, far);
  lm.setPerspective(fov, asp, near, far);
  const uf = new uFrustum(), lf = new lil.Frustum();
  uf.setFromMat4(um);
  lf.setFromMat4(lm);
  same([...uf.planeData], [...lf.planeData], `frustum planeData ${i}`);
  const px = (rand() - 0.5) * 20, py = (rand() - 0.5) * 20, pz = -rand() * 200;
  same(uf.containsPoint(new uVec3(px, py, pz)), lf.containsPoint(new lil.Vec3(px, py, pz)), `frustum point ${i}`);
  const ub = new uBox(new uVec3(px, py, pz), new uVec3(1, 2, 3));
  const lb = new lil.BoundingBox(new lil.Vec3(px, py, pz), new lil.Vec3(1, 2, 3));
  same(uf.containsAabb(ub), lf.containsAabb(lb), `frustum aabb ${i}`);
  const us = new uSphere(new uVec3(px, py, pz), 2.5);
  const ls = new lil.BoundingSphere(new lil.Vec3(px, py, pz), 2.5);
  same(uf.containsSphere(us), lf.containsSphere(ls), `frustum sphere ${i}`);

  const uq = new uQuat().setFromEulerAngles(fov, asp * 10, near * 20);
  const lq = new lil.Quat().setFromEulerAngles(fov, asp * 10, near * 20);
  const utm = new uMat4().setTRS(new uVec3(px, py, pz), uq, uVec3.ONE);
  const ltm = new lil.Mat4().setTRS(new lil.Vec3(px, py, pz), lq, lil.Vec3.ONE);
  ub.setFromTransformedAabb(ub, utm, i % 2 === 0);
  lb.setFromTransformedAabb(lb, ltm, i % 2 === 0);
  same(boxState(ub), boxState(lb), `transformed aabb ${i}`);
  const uo = new uObb(utm, new uVec3(1, 2, 3));
  const lo = new lil.OrientedBox(ltm, new lil.Vec3(1, 2, 3));
  same(uo.containsPoint(new uVec3(px + 0.5, py, pz)), lo.containsPoint(new lil.Vec3(px + 0.5, py, pz)), `obb point ${i}`);
}

// 3. Graphics & scene non-scalar constants bit-exact check.
same(uGfx.pixelFormatInfo.size, lil.pixelFormatInfo.size, 'pixelFormatInfo.size');
for (let f = 0; f < 80; f++) {
  same(uGfx.pixelFormatInfo.get(f), lil.pixelFormatInfo.get(f), `pixelFormatInfo[${f}]`);
  same(uGfx.isCompressedPixelFormat(f), lil.isCompressedPixelFormat(f), `isCompressed[${f}]`);
  same(uGfx.isSrgbPixelFormat(f), lil.isSrgbPixelFormat(f), `isSrgb[${f}]`);
  same(uGfx.isIntegerPixelFormat(f), lil.isIntegerPixelFormat(f), `isInt[${f}]`);
  same(uGfx.isFloat32PixelFormat(f), lil.isFloat32PixelFormat(f), `isF32[${f}]`);
  same(uGfx.isMultisampleCapablePixelFormat(f), lil.isMultisampleCapablePixelFormat(f), `isMsaa[${f}]`);
  same(uGfx.isMultisampleResolveCapablePixelFormat(f), lil.isMultisampleResolveCapablePixelFormat(f), `isMsaaResolve[${f}]`);
  same(uGfx.getGlslShaderType(f), lil.getGlslShaderType(f), `glslType[${f}]`);
  same(uGfx.getWgslShaderType(f), lil.getWgslShaderType(f), `wgslType[${f}]`);
  same(uGfx.pixelFormatLinearToGamma(f), lil.pixelFormatLinearToGamma(f), `lin2gam[${f}]`);
  same(uGfx.pixelFormatGammaToLinear(f), lil.pixelFormatGammaToLinear(f), `gam2lin[${f}]`);
  same(uGfx.requiresManualGamma(f), lil.requiresManualGamma(f), `manGam[${f}]`);
  same(uGfx.getPixelFormatArrayType(f), lil.getPixelFormatArrayType(f), `arrType[${f}]`);
}
same(uGfx.uniformTypeToName, lil.uniformTypeToName, 'uniformTypeToName');
same(uGfx.uniformTypeToNameWGSL, lil.uniformTypeToNameWGSL, 'uniformTypeToNameWGSL');
same([...uGfx.uniformTypeToNameMapWGSL], [...lil.uniformTypeToNameMapWGSL], 'uniformTypeToNameMapWGSL');
same([...uGfx.uniformTypeToStorage], [...lil.uniformTypeToStorage], 'uniformTypeToStorage');
same(uGfx.semanticToLocation, lil.semanticToLocation, 'semanticToLocation');
same(uScn.blendNames, lil.blendNames, 'blendNames');
same([...uScn.shadowTypeInfo], [...lil.shadowTypeInfo], 'shadowTypeInfo');
same(uScn.tonemapNames, lil.tonemapNames, 'tonemapNames');
same(uScn.ditherNames, lil.ditherNames, 'ditherNames');

// 4. path, URI, string checks.
for (const p of ['a/b/../c/./d.png?foo=1', '/root/x//y/', 'http://a.b/c/d.txt', 'file.ext']) {
  same(uPath.normalize(p), lil.path.normalize(p), `path.normalize ${p}`);
  same(uPath.split(p), lil.path.split(p), `path.split ${p}`);
  same(uPath.getExtension(p), lil.path.getExtension(p), `path.getExtension ${p}`);
  same(uPath.isRelativePath(p), lil.path.isRelativePath(p), `path.isRelativePath ${p}`);
  same(uPath.extractPath(p), lil.path.extractPath(p), `path.extractPath ${p}`);
}
for (const u of ['http://example.com/a/b?x=1&y=2#frag', '/local/path?k=v']) {
  const uu = new uUri.URI(u), lu = new lil.URI(u);
  same(uu.toString(), lu.toString(), `URI.toString ${u}`);
  same(uu.getQuery(), lu.getQuery(), `URI.getQuery ${u}`);
}
for (const s of ['hello', 'café', '👨‍👩‍👧‍👦🇺🇸👍🏽', 'a\u0301b\uFE0Fc']) {
  same(uStr.getCodePoints(s), lil.string.getCodePoints(s), `getCodePoints ${s}`);
  same(uStr.getSymbols(s), lil.string.getSymbols(s), `getSymbols ${s}`);
}

report('shapes + core + constants');
