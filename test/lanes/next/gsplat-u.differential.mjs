// Differential test: the unified gsplat placement, info, frustum culler, interval compaction, params and sorter,
// upstream vs the lane's native ports, same inputs.
//
// GSplatParams (random property sequences, deprecated and removed settings, applySettings with partial settings,
// data-format switches with extra streams, frame end and varyings), GSplatPlacement (LOD settings and dirty
// flags, work-buffer update modes and modifiers, custom bounds, parents, instance streams), GSplatInfo (plain,
// growable and octree resources with random intervals, layouts and sub-draw textures, transform and version
// tracking, bounds spheres), GSplatFrustumCuller (bounds and transform uploads over growing and shrinking groups,
// frustum planes, fisheye), GSplatIntervalCompaction (interval uploads, cull, prefix sum, scatter and indirect
// argument passes against a fake device that logs every buffer, shader and dispatch) and GSplatUnifiedSorter
// (a fake Worker: centers, layouts, sort jobs, results out of order, re-apply, pooling, destroy). Every result
// is logged and compared exactly (floats as bits, typed arrays as bytes); one perturbed input per module must be
// reported.
//
// node test/lanes/next/gsplat-u.differential.mjs [--build <slice build>]   (default test-output/slice-gsplat-u.mjs,
// from node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-gsplat-u.lil --name slice-gsplat-u)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-gsplat-u.mjs');
const lane = await import(pathToFileURL(build).href);

const src = '../../../upstream/engine/src';
const upstream = {
    ...(await import(`${src}/scene/gsplat-unified/gsplat-placement.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-info.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-frustum-culler.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-interval-compaction.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-params.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-unified-sorter.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-hybrid-renderer-scratch.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-alloc-id.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-octree-node.js`)),
    ...(await import(`${src}/scene/graph-node.js`)),
    ...(await import(`${src}/core/math/vec2.js`)),
    ...(await import(`${src}/core/math/vec3.js`)),
    ...(await import(`${src}/core/math/vec4.js`)),
    ...(await import(`${src}/core/math/mat4.js`)),
    ...(await import(`${src}/core/shape/bounding-box.js`)),
    ...(await import(`${src}/core/shape/frustum.js`))
};
for (const k of Object.keys(upstream)) if (!(k in lane)) throw new Error(`lane build lacks ${k}`);
const { ScopeSpace } = await import(`${src}/platform/graphics/scope-space.js`);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (v instanceof ArrayBuffer) return `ArrayBuffer${Buffer.from(v).toString('base64')}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v instanceof Map) return `Map{${[...v].map(([k, x]) => `${enc(k)}=>${enc(x)}`).join(',')}}`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    if (v.__gpuId !== undefined) return `gpu#${v.__gpuId}`;
    return `{${Object.keys(v).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
};
const attempt = (fn) => {
    try {
        return ['ok', fn()];
    } catch (e) {
        return ['threw', e.constructor.name];
    }
};

let failures = 0;
let total = 0;
const compare = (what, a, b, { expectDiff = false } = {}) => {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const ea = enc(a[i]);
        const eb = enc(b[i]);
        if (ea !== eb) {
            if (expectDiff) {
                console.log(`(expected) ${what}: entry ${i} differs`);
                return true;
            }
            failures++;
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 600)}\n  lane:     ${eb.slice(0, 600)}`);
            return true;
        }
    }
    if (expectDiff) {
        failures++;
        console.log(`${what}: perturbed input NOT detected`);
    }
    total += n;
    return false;
};
const pick = (r, ...vs) => vs[Math.floor(r() * vs.length)];

// Console warnings (Debug.warnOnce, removed and deprecated notices) go to the log.
const withConsole = (log, fn) => {
    const saved = [console.warn, console.error, console.log];
    console.warn = (...a) => log.push('warn', a.join(' '));
    console.error = (...a) => log.push('error', a.join(' '));
    console.log = (...a) => log.push('log', a.join(' '));
    try {
        return fn();
    } finally {
        [console.warn, console.error, console.log] = saved;
    }
};

// A device that records what reaches the GPU: buffer allocations, writes and destroys, textures and their
// uploads, shaders (name, defines, uniform layout) and compute dispatches with every parameter. GPU objects
// are numbered in creation order and logged by number.
function fakeDevice(log, { webgpu = true, maxDim = 65535, hdr = true } = {}) {
    let next = 0;
    const tag = (o) => { o.__gpuId = next++; return o; };
    const describeShader = (shader) => {
        const d = shader.definition;
        const ubf = d.computeUniformBufferFormats?.uniforms;
        return [d.name, d.shaderLanguage, d.cshader?.length, [...(d.cdefines ?? new Map())].sort(),
            ubf ? [ubf.byteSize, ubf.uniforms.map(u => [u.name, u.type, u.offset, u.count])] : null];
    };
    const device = {
        isWebGPU: webgpu,
        supportsCompute: true,
        textureFloatFilterable: true,
        maxTextureSize: 4096,
        buffers: new Set(),
        shaders: [],
        textures: [],
        targets: new Set(),
        renderTargets: [],
        capsDefines: new Map(),
        limits: { maxComputeWorkgroupsPerDimension: maxDim },
        _vram: { sb: 0, tex: 0, texShadow: 0, texAsset: 0, texLightmap: 0, vb: 0, ib: 0, ub: 0 },
        scope: new ScopeSpace('fake'),
        indirectDrawBuffer: tag({ indirect: 'draw' }),
        indirectDispatchBuffer: tag({ indirect: 'dispatch' }),
        getRenderableHdrFormat(formats) { return hdr ? formats[0] : undefined; },
        createBufferImpl(usage) {
            const impl = tag({
                allocate(d, size) { log.push('allocate', impl.__gpuId, usage, size); },
                write(d, offset, data, dataOffset, size) {
                    const view = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
                    const e = data.BYTES_PER_ELEMENT ?? 1;
                    const from = (dataOffset ?? 0) * e;
                    const to = size === undefined ? view.length : from + size * e;
                    log.push('write', impl.__gpuId, offset, view.slice(from, to));
                },
                destroy() { log.push('destroy buffer', impl.__gpuId); },
                clear() { log.push('clear', impl.__gpuId); }
            });
            return impl;
        },
        createTextureImpl(texture) {
            const impl = tag({
                uploadImmediate() {},
                destroy() { log.push('destroy texture', impl.__gpuId); },
                propertyChanged() {},
                loseContext() {}
            });
            log.push('texture', impl.__gpuId, texture.name, texture.width, texture.height, texture.format);
            return impl;
        },
        createShaderImpl(shader) {
            const impl = tag({ destroy() { log.push('destroy shader', impl.__gpuId); }, loseContext() {} });
            const d = shader.definition;
            if (d.cshader) {
                let code = d.cshader;
                for (const [k, v] of d.cdefines ?? []) if (k.startsWith('{')) code = code.replaceAll(k, String(v));
                const m = /@workgroup_size\(([^)]*)\)/.exec(code);
                const size = m ? m[1].split(',').map(Number) : [];
                if (size.length && size.every(Number.isInteger)) impl.computeWorkgroupSize = [size[0], size[1] ?? 1, size[2] ?? 1];
            }
            log.push('shader', impl.__gpuId, describeShader(shader), impl.computeWorkgroupSize ?? null);
            return impl;
        },
        createBindGroupFormatImpl(format) {
            const impl = tag({ destroy() { log.push('destroy bind group format', impl.__gpuId); }, loseContext() {} });
            log.push('bind group format', impl.__gpuId,
                format.storageBufferFormats?.map(f => [f.name, f.visibility, f.readOnly]) ?? null);
            return impl;
        },
        createUniformBufferImpl() { return tag({ destroy() {}, loseContext() {} }); },
        onDestroyShader() {},
        onTextureDestroyed() {},
        createComputeImpl() { return tag({ destroy() {}, loseContext() {} }); },
        on() {},
        off() {},
        computeDispatch(computes, name) {
            for (const c of computes) {
                const params = [...c.parameters.keys()].sort().map((k) => {
                    const v = c.parameters.get(k).value;
                    return [k, v?.impl?.__gpuId !== undefined ? `buffer#${v.impl.__gpuId}` : v];
                });
                log.push('dispatch', name, c.name, c.shader?.impl?.__gpuId, c.countX, c.countY, c.countZ, params);
            }
        }
    };
    return device;
}

// ---- params -------------------------------------------------------------------------------------------------

const PARAM_NUMBERS = ['lodUpdateDistance', 'lodUpdateAngle', 'lodBehindPenalty', 'lodUnderfillLimit', 'splatBudget',
    'colorRampIntensity', 'colorUpdateAngle', 'fisheye', 'cooldownTicks', 'alphaClip', 'alphaClipForward',
    'minPixelSize', 'minContribution', 'foveationStrength', 'foveationCenter', 'antiAliasFilterSize'];
const PARAM_BOOLS = ['radialSorting', 'stochastic', 'useFog', 'useTonemap', 'sceneDepthWrite', 'enableIds',
    'twoDimensional', 'colorizeLod', 'debugAabbs', 'debugNodeAabbs', 'colorizeColorUpdate'];
const PARAM_READS = [...PARAM_NUMBERS, ...PARAM_BOOLS, 'renderer', 'currentRenderer', 'debug', 'dither',
    'splatBudgetMode', 'dataFormat', 'antiAlias', 'dirty'];
const DEPRECATED = ['lodRangeMin', 'lodRangeMax', 'lodMode', 'colorUpdateDistance', 'colorUpdateDistanceLodScale',
    'colorUpdateAngleLodScale'];
const SETTINGS = {
    gsplatRadialSorting: r => r() < 0.5, gsplatLodUpdateDistance: r => r() * 4, gsplatLodUpdateAngle: r => r() * 180,
    gsplatLodBehindPenalty: r => pick(r, 1, 1.5, 3), gsplatLodUnderfillLimit: r => pick(r, 0, 0.25),
    gsplatSplatBudget: r => pick(r, 0, 1000000, 3000000), gsplatSplatBudgetMode: r => pick(r, 'target', 'limit', 'bad'),
    gsplatAlphaClip: r => r(), gsplatAlphaClipForward: r => r() * 0.01, gsplatMinPixelSize: r => r() * 4,
    gsplatMinContribution: r => r() * 4, gsplatFoveationStrength: r => r(), gsplatFoveationCenter: r => r(),
    gsplatAntiAlias: r => pick(r, true, false, null), gsplatUseFog: r => r() < 0.5, gsplatUseTonemap: r => r() < 0.5,
    gsplatColorUpdateAngle: r => r() * 30, gsplatCooldownTicks: r => pick(r, 0, 50, 100),
    gsplatDataFormat: r => pick(r, 'compact', 'large'), gsplatEnableIds: r => r() < 0.5
};

function paramsSnapshot(params) {
    const format = params.format;
    return [PARAM_READS.map(k => params[k]), params.colorRamp === null ? null : 'ramp', format.dataFormat,
        format.extraStreams.map(s => [s.name, s.format, s.storage]), format.extraStreamsVersion > 0,
        format.streams.map(s => [s.name, s.format]), params.material.getDefine('GSPLAT_FISHEYE'),
        params.material.getDefine('GSPLAT_2DGS'), params.debugLodColors.length];
}

function paramsScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    return withConsole(log, () => {
        const device = fakeDevice([], { webgpu: r() < 0.5, hdr: r() < 0.5 });
        const params = new m.GSplatParams(device);
        const ramp = {};
        log.push(params instanceof m.GSplatParams, params.varyings !== undefined, paramsSnapshot(params));
        for (let i = 0; i < 60; i++) {
            const k = r();
            if (k < 0.3) {
                const name = pick(r, ...PARAM_NUMBERS);
                params[name] = name === 'splatBudget' || name === 'cooldownTicks' ? Math.floor(r() * 4) * 1000 :
                    pick(r, 0, 1, r() * 3);
            } else if (k < 0.5) {
                params[pick(r, ...PARAM_BOOLS)] = r() < 0.5;
            } else if (k < 0.55) {
                params.renderer = Math.floor(r() * 4);
            } else if (k < 0.6) {
                params.debug = Math.floor(r() * 6);
            } else if (k < 0.65) {
                params.splatBudgetMode = pick(r, 'target', 'limit', 'neither');
            } else if (k < 0.7) {
                params.dataFormat = pick(r, 'compact', 'large');
            } else if (k < 0.74) {
                params.antiAlias = pick(r, true, false, undefined);
            } else if (k < 0.78) {
                params.colorRamp = pick(r, null, ramp, {});
            } else if (k < 0.82) {
                params.dither = pick(r, 'none', 'bayer8', 'bluenoise', 'ignnoise');
            } else if (k < 0.86) {
                const name = pick(r, ...DEPRECATED);
                if (r() < 0.5) log.push(name, params[name]);
                else params[name] = 1;
            } else if (k < 0.92) {
                const settings = {};
                for (const key of Object.keys(SETTINGS)) if (r() < 0.3) settings[key] = SETTINGS[key](r);
                params.applySettings(settings);
            } else if (k < 0.96) {
                params.frameEnd();
            } else {
                params.frameUpdate();
            }
            log.push(paramsSnapshot(params));
        }
        if (perturb) params.lodBehindPenalty = 7;
        log.push(paramsSnapshot(params));
        return log;
    });
}
for (let s = 1; s <= 120; s++) compare(`params seed ${s}`, paramsScenario(upstream, s), paramsScenario(lane, s));

// ---- placement ----------------------------------------------------------------------------------------------

function box(m, r) {
    return new m.BoundingBox(new m.Vec3(r() * 10 - 5, r() * 10 - 5, r() * 10 - 5), new m.Vec3(r() * 3, r() * 3, r() * 3));
}

function placementSnapshot(p) {
    const aabb = attempt(() => p.aabb);
    const a = aabb[1];
    return [p.id, p.lodIndex, p.lodDirty, p.dirtyVersion, p.workBufferUpdate, p.workBufferModifier, p.lodRangeMin,
        p.lodRangeMax, p.lodBaseDistance, p.lodMultiplier, a ? [a.center.x, a.center.y, a.center.z, a.halfExtents.x] : aabb,
        [...p.intervals].map(([k, v]) => [k, v.x, v.y]), p.parameters, p.streams === null ? null : 'streams'];
}

function placementScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    return withConsole(log, () => {
        const resource = { aabb: box(m, r) };
        const node = new m.GraphNode('splat');
        const parent = new m.GSplatPlacement(resource, node, 0, r() < 0.5 ? new Map([['p', 1]]) : null, null,
            r() < 0.5 ? 7 : null);
        const child = new m.GSplatPlacement(r() < 0.8 ? { aabb: box(m, r) } : null, node, 1 + Math.floor(r() * 3), null,
            parent);
        const placements = [parent, child];
        log.push(child.id === parent.id, child.parameters === parent.parameters, child.allocId - parent.allocId > 0);
        const modifier = { code: 'x', hash: 3 };
        for (let i = 0; i < 80; i++) {
            const p = pick(r, ...placements);
            const k = r();
            if (k < 0.3) {
                const name = pick(r, 'lodRangeMin', 'lodRangeMax', 'lodBaseDistance', 'lodMultiplier');
                p[name] = pick(r, p[name], Math.floor(r() * 5), r() * 10);
            } else if (k < 0.4) {
                p.lodDirty = false;
            } else if (k < 0.5) {
                p.markDirty();
            } else if (k < 0.6) {
                p.workBufferUpdate = Math.floor(r() * 3);
            } else if (k < 0.7) {
                p.workBufferModifier = pick(r, null, modifier, { code: 'y', hash: 1 });
            } else if (k < 0.8) {
                p.aabb = box(m, r);
            } else if (k < 0.9) {
                if (r() < 0.3) p.intervals.clear();
                else p.intervals.set(Math.floor(r() * 10), new m.Vec2(Math.floor(r() * 100), Math.floor(r() * 100) + 100));
            } else {
                log.push(p.getInstanceTexture('x', null) ?? null);
            }
            log.push(placementSnapshot(p));
        }
        if (perturb) parent.lodMultiplier = 11;
        log.push(placementSnapshot(parent), placementSnapshot(child));
        parent.destroy();
        child.destroy();
        log.push(parent.resource, child.resource, [...parent.intervals]);
        return log;
    });
}
for (let s = 1; s <= 120; s++) compare(`placement seed ${s}`, placementScenario(upstream, s), placementScenario(lane, s));

// ---- info ---------------------------------------------------------------------------------------------------

function infoSnapshot(info) {
    return [info.lodIndex, info.placementId, info.numSplats, info.activeSplats, [...info.intervals],
        [...info.intervalOffsets], [...info.intervalAllocIds], [...info.intervalNodeIndices], info.numBoundsEntries,
        info.boundsBaseIndex, info.subDrawCount, info.subDrawTexture === null ? null : 'texture',
        info.hasSphericalHarmonics, [info.aabb.center.x, info.aabb.halfExtents.y], info.parameters,
        info.getWorkBufferModifier(), info.getInstanceStreams()];
}

function infoScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const device = fakeDevice(log);
    const octree = r() < 0.4;
    const numSplats = 1 + Math.floor(r() * 4000);
    const format = { extraStreamsVersion: 1 };
    const resource = { numSplats, aabb: box(m, r), format: r() < 0.8 ? format : undefined,
        maxSplats: r() < 0.3 ? numSplats + Math.floor(r() * 500) : undefined,
        gsplatData: r() < 0.5 ? { shBands: Math.floor(r() * 4) } : null };
    const node = new m.GraphNode('splat');
    const placement = new m.GSplatPlacement(resource, node, 0);
    const parentAllocIds = [];
    let octreeNodes = null;
    let nodeInfos = null;
    if (octree) {
        const count = 1 + Math.floor(r() * 6);
        octreeNodes = [];
        nodeInfos = [];
        for (let i = 0; i < count; i++) {
            const min = [r() * 5, r() * 5, r() * 5];
            octreeNodes.push(new m.GSplatOctreeNode([], { min, max: min.map(v => v + r() * 4) }));
            nodeInfos.push({ allocId: 100 + i * 3 });
        }
    }
    const fill = () => {
        placement.intervals.clear();
        if (r() < 0.2 && !octree) return;
        let cursor = 0;
        const n = octree ? octreeNodes.length : 1 + Math.floor(r() * 4);
        for (let i = 0; i < n && cursor < numSplats; i++) {
            const first = Math.min(numSplats - 1, cursor + Math.floor(r() * 50));
            const last = Math.min(numSplats - 1, first + Math.floor(r() * numSplats / n));
            if (r() < 0.1 && !octree) placement.intervals.set(i, new m.Vec2(0, numSplats - 1));
            else placement.intervals.set(i, new m.Vec2(first, last));
            cursor = last + 1;
        }
    };
    fill();
    const info = new m.GSplatInfo(device, resource, placement, octreeNodes, nodeInfos);
    parentAllocIds.push(info.parentPlacementId === info.allocId);
    log.push(infoSnapshot(info), parentAllocIds);
    for (let i = 0; i < 30; i++) {
        const k = r();
        if (k < 0.2) {
            fill();
            info.updateIntervals(placement.intervals);
        } else if (k < 0.45) {
            const count = Math.max(1, info.intervals.length / 2);
            let offset = Math.floor(r() * 300);
            const offsets = [];
            for (let j = 0; j < count; j++) {
                offsets.push(offset);
                offset += 1 + Math.floor(r() * 2000);
            }
            info.setLayout(offsets);
            info.ensureSubDrawTexture(pick(r, 0, 1, 7, 64, 256, 1000));
            const texture = info.subDrawTexture;
            if (texture) log.push(texture.width, texture.height, texture.format, texture.name,
                new Uint32Array(texture._levels[0].buffer, 0, info.subDrawCount * 4));
        } else if (k < 0.6) {
            node.setLocalPosition(r(), r(), r());
            if (r() < 0.3) node.setLocalEulerAngles(r() * 90, 0, 0);
            log.push('update', info.update());
        } else if (k < 0.7) {
            placement.markDirty();
            log.push('update', info.update(), info.update());
        } else if (k < 0.75) {
            placement.workBufferUpdate = Math.floor(r() * 3);
            log.push('update', info.update());
        } else if (k < 0.8) {
            format.extraStreamsVersion += Math.floor(r() * 2);
            log.push('update', info.update());
        } else if (k < 0.9) {
            const spheres = new Float32Array(4 * (info.numBoundsEntries + 2));
            info.writeBoundsSpheres(spheres, 4);
            log.push(spheres);
        } else {
            info.boundsBaseIndex = Math.floor(r() * 10);
        }
        log.push(infoSnapshot(info));
    }
    if (perturb) info.activeSplats++;
    log.push(infoSnapshot(info));
    info.destroy();
    log.push(infoSnapshot(info));
    return log;
}
for (let s = 1; s <= 150; s++) compare(`info seed ${s}`, infoScenario(upstream, s), infoScenario(lane, s));

// ---- frustum culler -----------------------------------------------------------------------------------------

function cullerGroups(m, r, nodes) {
    const groups = [];
    let base = 0;
    const count = Math.floor(r() * 8);
    for (let i = 0; i < count; i++) {
        const entries = 1 + Math.floor(r() * 5);
        const seed = r();
        const splat = {
            node: pick(r, ...nodes),
            writeBoundsSpheres(data, offset) {
                for (let e = 0; e < entries * 4; e++) data[offset + e] = seed * (e + 1) - 0.5;
            }
        };
        groups.push({ splat, boundsBaseIndex: base, numBoundsEntries: entries });
        base += entries;
    }
    return groups;
}

function cullerScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const device = fakeDevice(log);
    const culler = new m.GSplatFrustumCuller(device);
    const nodes = [0, 1, 2].map(() => {
        const n = new m.GraphNode();
        n.setLocalPosition(r() * 10, r() * 10, r() * 10);
        n.setLocalEulerAngles(r() * 360, r() * 360, r() * 360);
        n.setLocalScale(1 + r(), 1 + r(), 1 + r());
        return n;
    });
    const proj = new m.Mat4();
    const view = new m.Mat4();
    for (let i = 0; i < 25; i++) {
        const k = r();
        if (k < 0.35) {
            const groups = cullerGroups(m, r, nodes);
            culler.updateBoundsData(groups);
            culler.updateTransformsData(groups);
        } else if (k < 0.55) {
            proj.setPerspective(30 + r() * 60, 0.5 + r(), 0.1 + r(), 100 + r() * 100);
            view.setLookAt(new m.Vec3(r(), r(), r() + 5), new m.Vec3(r(), r(), r()), m.Vec3.UP).invert();
            culler.computeFrustumPlanes(proj, view);
        } else if (k < 0.7) {
            const frustum = new m.Frustum();
            proj.setOrtho(-r() * 5, r() * 5, -r() * 5, r() * 5, 0.1, 50);
            frustum.setFromMat4(proj);
            culler.setFrustumPlanes(frustum);
        } else if (k < 0.85) {
            culler.setFisheyeData(new m.Vec3(r(), r(), r()), new m.Vec3(r(), r(), r()), r() * Math.PI);
        } else {
            nodes[Math.floor(r() * 3)].setLocalPosition(r(), r(), r());
        }
        log.push(culler.totalBoundsEntries, culler.frustumPlanes, culler.fisheyeCameraPos, culler.fisheyeCameraForward,
            culler.fisheyeMaxTheta, culler.boundsBuffer?.byteSize ?? null, culler.transformsBuffer?.byteSize ?? null);
    }
    if (perturb) culler.fisheyeMaxTheta = 0.25;
    log.push(culler.fisheyeMaxTheta);
    culler.destroy();
    return log;
}
for (let s = 1; s <= 120; s++) compare(`frustum culler seed ${s}`, cullerScenario(upstream, s), cullerScenario(lane, s));

// ---- interval compaction ------------------------------------------------------------------------------------

function worldState(r, version) {
    const splats = [];
    let total = 0;
    let bounds = 0;
    let offset = 0;
    const n = Math.floor(r() * 5);
    for (let i = 0; i < n; i++) {
        const intervals = [];
        const nodeIndices = [];
        const offsets = [];
        let active = 0;
        if (r() < 0.6) {
            const count = 1 + Math.floor(r() * 4);
            let cursor = 0;
            for (let j = 0; j < count; j++) {
                const start = cursor + Math.floor(r() * 20);
                const end = start + 1 + Math.floor(r() * 300);
                intervals.push(start, end);
                nodeIndices.push(j);
                offsets.push(offset);
                offset += end - start;
                active += end - start;
                cursor = end;
            }
            total += count;
        } else {
            active = 1 + Math.floor(r() * 500);
            offsets.push(offset);
            offset += active;
            total += 1;
        }
        splats.push({ intervals, intervalOffsets: offsets, intervalNodeIndices: nodeIndices, activeSplats: active,
            boundsBaseIndex: bounds });
        bounds += Math.max(1, nodeIndices.length);
    }
    return { version, splats, totalIntervals: total, totalActiveSplats: offset };
}

function compactionScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const device = fakeDevice(log, { maxDim: pick(r, 2, 3, 65535) });
    const scratch = new m.GSplatHybridRendererScratch(device);
    const compaction = new m.GSplatIntervalCompaction(device, scratch);
    const culler = new m.GSplatFrustumCuller(device);
    let version = 0;
    let state = worldState(r, version);
    for (let i = 0; i < 20; i++) {
        const k = r();
        if (k < 0.3) {
            if (r() < 0.7) version++;
            state = worldState(r, version);
            if (perturb && i > 3) state.splats.forEach(s => s.boundsBaseIndex++);
            compaction.uploadIntervals(state);
        } else if (k < 0.4) {
            compaction.invalidateUpload();
            compaction.uploadIntervals(state);
        } else if (k < 0.85) {
            const fisheye = r() < 0.3;
            const groups = cullerGroups(m, r, [new m.GraphNode()]);
            culler.updateBoundsData(groups);
            culler.updateTransformsData(groups);
            compaction.dispatchCompact(culler, state.totalIntervals, state.totalActiveSplats, fisheye,
                Math.floor(r() * 3));
        } else {
            compaction.writeIndirectArgs(Math.floor(r() * 4), Math.floor(r() * 8), state.totalIntervals,
                new Uint32Array([1, 2, 3, 4]));
        }
        log.push(compaction.allocatedIntervalCount, compaction.allocatedCountBufferSize,
            compaction.compactedSplatIds?.byteSize ?? null);
    }
    compaction.destroy();
    culler.destroy();
    scratch.destroy();
    return log;
}
for (let s = 1; s <= 80; s++) compare(`interval compaction seed ${s}`, compactionScenario(upstream, s), compactionScenario(lane, s));

// ---- unified sorter -----------------------------------------------------------------------------------------

async function sorterScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const original = globalThis.Worker;
    let worker = null;
    globalThis.Worker = class {
        constructor(source, options) {
            worker = this;
            log.push('worker', source.length, options);
        }
        on(event) { log.push('on', event); this.handler = arguments[1]; }
        postMessage(message, transfer) { log.push('post', message, transfer?.length ?? null); this.posted.push(message); }
        terminate() { log.push('terminate'); }
    };
    globalThis.Worker.prototype.posted = null;
    try {
        const scene = { fire: (name, value) => log.push('scene', name, value) };
        const sorter = new m.GSplatUnifiedSorter(r() < 0.8 ? scene : undefined);
        worker.posted = [];
        sorter.on('sorted', (count, version, order) => log.push('sorted', count, version, order));
        const resources = [0, 1, 2, 3, 4].map(id => ({ id, centers: r() < 0.9 ? Float32Array.from({ length: 6 }, r) : null }));
        let textureSize = 4;
        const jobs = [];
        for (let i = 0; i < 60; i++) {
            const k = r();
            if (k < 0.15) {
                const splats = resources.filter(() => r() < 0.5).map(resource => ({ resource }));
                sorter.updateCentersForSplats(splats);
            } else if (k < 0.25) {
                textureSize = pick(r, textureSize, 2, 4, 8);
                sorter.setSortParameters({ command: 'intervals', textureSize, version: i });
            } else if (k < 0.45) {
                log.push('job', sorter.setSortParams({ i }, r() < 0.5, r(), r() < 0.5));
                const posted = worker.posted.at(-1);
                if (posted?.command === 'sort' && !jobs.includes(posted)) jobs.push(posted);
            } else if (k < 0.65 && jobs.length) {
                const job = jobs.splice(Math.floor(r() * jobs.length), 1)[0];
                const order = job.order;
                const count = Math.floor(r() * (order.byteLength / 4 + 1));
                const message = { order, count: perturb ? count + 1 : count, version: Math.floor(r() * 5),
                    sortTime: r() < 0.5 ? r() : undefined };
                worker.handler(r() < 0.5 ? { data: message } : message);
            } else if (k < 0.8) {
                sorter.applyPendingSorted();
            } else if (k < 0.9) {
                sorter.reapplyLastSorted();
            } else {
                sorter.setCenters(Math.floor(r() * 5), r() < 0.5 ? null : resources[0].centers);
            }
            log.push(sorter.jobsInFlight, sorter.hasNewVersion, sorter.bufferLength, sorter.availableOrderData.length,
                !!sorter.pendingSorted, sorter.centersSet.size);
        }
        sorter.destroy();
        if (jobs.length) worker.handler({ order: jobs[0].order, count: 1, version: 1, sortTime: 1 });
        log.push(sorter.worker, !!sorter.pendingSorted);

        // The manager's test drives a sorter made without its constructor.
        const bare = Object.create(m.GSplatUnifiedSorter.prototype);
        bare.worker = { postMessage: (msg, transfer) => log.push('bare post', msg, transfer.length) };
        bare.bufferLength = 4;
        bare.availableOrderData = [];
        bare.jobsInFlight = 0;
        bare.hasNewVersion = false;
        log.push(bare.setSortParams([], false, 0.1, true), bare.setSortParams([], false, 0.1, true), bare.jobsInFlight);
    } finally {
        globalThis.Worker = original;
    }
    return log;
}
for (let s = 1; s <= 150; s++) compare(`unified sorter seed ${s}`, await sorterScenario(upstream, s), await sorterScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed params', paramsScenario(upstream, 3), paramsScenario(lane, 3, true), { expectDiff: true });
compare('perturbed placement', placementScenario(upstream, 3), placementScenario(lane, 3, true), { expectDiff: true });
compare('perturbed info', infoScenario(upstream, 3), infoScenario(lane, 3, true), { expectDiff: true });
compare('perturbed frustum culler', cullerScenario(upstream, 3), cullerScenario(lane, 3, true), { expectDiff: true });
compare('perturbed interval compaction', [1, 2, 3, 4].map(s => compactionScenario(upstream, s)),
    [1, 2, 3, 4].map(s => compactionScenario(lane, s, true)), { expectDiff: true });
compare('perturbed unified sorter', await sorterScenario(upstream, 4), await sorterScenario(lane, 4, true), { expectDiff: true });

if (failures) {
    console.log(`gsplat unified: ${failures} FAILED`);
    process.exit(1);
}
console.log(`gsplat unified: upstream and lane agree (${total} entries)`);
