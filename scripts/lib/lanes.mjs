// Lane ownership of upstream files (brief "Parallel lanes") and the lanes' status files.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const LANES = ['graphics', 'shaderlib', 'scene', 'components', 'framework', 'extras', 'next'];

// Owner of an upstream path (`src/...`). Shared constants modules are the integrator's (see src/constants/).
export function laneOf(file) {
  const f = file.startsWith('src/') ? file : `src/${file}`;
  if (/\/constants\.js$/.test(f) && f !== 'src/platform/graphics/webgpu/constants.js') return 'integrator';
  if (f.startsWith('src/platform/graphics/webgpu/') || /^src\/scene\/gsplat/.test(f) ||
    f.startsWith('src/framework/gsplat/') || f.startsWith('src/framework/components/gsplat/') ||
    f.startsWith('src/framework/xr/')) return 'next';
  if (f.startsWith('src/platform/graphics/') || f === 'src/core/preprocessor.js') return 'graphics';
  if (f.startsWith('src/scene/shader-lib/') || f.startsWith('src/scene/materials/') ||
    f === 'src/scene/shader-pass.js' || f === 'src/scene/camera-shader-params.js') return 'shaderlib';
  if (f.startsWith('src/scene/')) return 'scene';
  if (f.startsWith('src/framework/components/')) return 'components';
  if (f.startsWith('src/framework/')) return 'framework';
  if (f.startsWith('src/extras/') || f.startsWith('src/platform/input/') || f.startsWith('src/platform/sound/') ||
    f.startsWith('src/platform/net/') || f.startsWith('src/deprecated/')) return 'extras';
  return 'integrator';
}

// docs/lanes/<lane>.status.json: { lane, upstream, files: { "<src/...>" | "<path under src/>": { status, evidence } } }.
// Evidence may be a string or a list. Returns Map<src path, { status, evidence }> for files the lane owns.
export function laneStatus(root, lane) {
  const p = join(root, 'docs/lanes', `${lane}.status.json`);
  const rows = new Map();
  if (!existsSync(p)) return rows;
  const doc = JSON.parse(readFileSync(p, 'utf8'));
  for (const [key, v] of Object.entries(doc.files ?? {})) {
    const f = key.startsWith('src/') ? key : `src/${key}`;
    if (laneOf(f) !== lane) continue;
    const evidence = (Array.isArray(v.evidence) ? v.evidence.join('; ') : v.evidence ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ');
    rows.set(f, { status: ['todo', 'converted', 'verified'].includes(v.status) ? v.status : 'todo', evidence });
  }
  return rows;
}
