// The lane's built GSplatBudgetBalancer as a static export for the upstream test redirect.
// PLAYCANVASLIL_LANE_NEXT_BALANCER names the built module (default .tmp/lane-next/budget-balancer.mjs).
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const modulePath = process.env.PLAYCANVASLIL_LANE_NEXT_BALANCER ?? '.tmp/lane-next/budget-balancer.mjs';
const built = await import(pathToFileURL(resolve(modulePath)).href);

export const GSplatBudgetBalancer = built.GSplatBudgetBalancer;
