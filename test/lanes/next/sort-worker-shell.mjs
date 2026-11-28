// Serves upstream's `SortWorker` export (scene/gsplat/gsplat-sort-worker.js) from the lane's compiled
// worker entry, src/next/gsplat/sort-worker.lil built as a bare script whose one free name is `myself`.
// `new Function('myself', script)` is a real function of the port, and its toString() is source that
// GSplatSorter's `(${SortWorker.toString()})(port)` delivery runs unchanged in a web or Node worker.
// Temporary until the package build has worker delivery entries (lane doc, request 1).
//
// PLAYCANVASLIL_LANE_NEXT_WORKER names the built script (default .tmp/lane-next/sort-worker.js).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const scriptPath = process.env.PLAYCANVASLIL_LANE_NEXT_WORKER ?? '.tmp/lane-next/sort-worker.js';
const script = readFileSync(resolve(scriptPath), 'utf8');

export const SortWorker = new Function('myself', script);
