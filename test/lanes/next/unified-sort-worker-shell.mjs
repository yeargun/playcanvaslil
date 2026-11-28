// Message shell over the lane's UnifiedSplatSorter kernel with upstream's `UnifiedSortWorker(myself)`
// contract: the same commands in, the same `{ order, count, version, sortTime }` out, and the same
// one-time overflow warning. The message objects are flattened here, once per message, so the kernel
// sees typed arrays only. Used by the differential test, the benchmark and the upstream test redirect
// until the worker delivery entry exists (lane doc, request 1).
//
// PLAYCANVASLIL_LANE_NEXT_KERNEL names the built kernel module (default .tmp/lane-next/unified-splat-sorter.mjs).
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const kernelPath = process.env.PLAYCANVASLIL_LANE_NEXT_KERNEL ?? '.tmp/lane-next/unified-splat-sorter.mjs';
const { UnifiedSplatSorter } = await import(pathToFileURL(resolve(kernelPath)).href);

const STRIDE = 14;

export function packSortParams(sortParams, out) {
    const n = sortParams.length * STRIDE;
    const params = out && out.length === n ? out : new Float64Array(n);
    for (let p = 0; p < sortParams.length; p++) {
        const { transformedDirection: d, transformedPosition: c, offset, scale, aabbMin, aabbMax } = sortParams[p];
        const o = p * STRIDE;
        params[o] = d.x; params[o + 1] = d.y; params[o + 2] = d.z;
        params[o + 3] = c.x; params[o + 4] = c.y; params[o + 5] = c.z;
        params[o + 6] = offset; params[o + 7] = scale;
        params[o + 8] = aabbMin[0]; params[o + 9] = aabbMin[1]; params[o + 10] = aabbMin[2];
        params[o + 11] = aabbMax[0]; params[o + 12] = aabbMax[1]; params[o + 13] = aabbMax[2];
    }
    return params;
}

export function setLayout(sorter, data) {
    const { ids, pixelOffsets, intervals, totalActiveSplats, version } = data;
    const n = ids.length;
    const intervalStart = new Int32Array(n + 1);
    const pixelStart = new Int32Array(n + 1);
    for (let p = 0; p < n; p++) {
        intervalStart[p + 1] = intervalStart[p] + (intervals[p].length >> 1);
        pixelStart[p + 1] = pixelStart[p] + Math.max(1, intervals[p].length >> 1);
    }
    const flatIntervals = new Uint32Array(intervalStart[n] * 2);
    const flatPixels = new Uint32Array(pixelStart[n]);
    for (let p = 0; p < n; p++) {
        flatIntervals.set(intervals[p], intervalStart[p] * 2);
        const count = pixelStart[p + 1] - pixelStart[p];
        for (let k = 0; k < count; k++) flatPixels[pixelStart[p] + k] = pixelOffsets[p][k];
    }
    sorter.setLayout(Int32Array.from(ids), intervalStart, flatIntervals, pixelStart, flatPixels, totalActiveSplats, version);
}

export function UnifiedSortWorker(myself) {
    const sorter = new UnifiedSplatSorter();
    let params = null;
    let warned = false;

    myself.addEventListener('message', (message) => {
        const msg = message.data ?? message;
        switch (msg.command) {
            case 'addCenters':
                sorter.addCenters(msg.id, new Float32Array(msg.centers));
                break;
            case 'removeCenters':
                sorter.removeCenters(msg.id);
                break;
            case 'intervals':
                setLayout(sorter, msg);
                break;
            case 'sort': {
                const start = performance.now();
                params = packSortParams(msg.sortParams, params);
                const order = new Uint32Array(msg.order);
                const nearClip = msg.nearClip > 0 ? msg.nearClip : 0;
                const lost = sorter.sort(params, !!msg.radialSorting, nearClip, !!msg.logDepthKeys, order);
                if (lost !== 0 && !warned) {
                    warned = true;
                    console.warn(`[SortWorker] ${lost} splats lost due to sortKey overflow. Check resource AABB bounds contain all the splats.`);
                }
                myself.postMessage({
                    order: order.buffer,
                    count: sorter.totalActiveSplats,
                    version: sorter.version,
                    sortTime: performance.now() - start
                }, [order.buffer]);
                break;
            }
        }
    });
}
