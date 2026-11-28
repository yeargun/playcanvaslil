// Lane extras: import graph of the lane scope (cross-lane edges by owning lane, depth per file). Run from the repo root.
import fs from 'fs'; import path from 'path';
const root='upstream/engine/src'; const scope=['extras','platform/input','platform/sound','platform/net','deprecated'];
const files=[]; const walk=d=>{for(const f of fs.readdirSync(d)){const p=path.join(d,f); fs.statSync(p).isDirectory()?walk(p):p.endsWith('.js')&&files.push(p)}};
scope.forEach(s=>walk(path.join(root,s)));
const rel=p=>path.relative(root,p); const inScope=r=>scope.some(s=>r.startsWith(s+'/'));
const lane=r=>{ if(inScope(r))return 'extras';
 if(r.startsWith('platform/graphics/webgpu')||r.includes('gsplat')||r.startsWith('framework/xr'))return 'next';
 if(r.startsWith('platform/graphics')||r==='core/preprocessor.js')return 'graphics';
 if(r.startsWith('scene/shader-lib')||r.startsWith('scene/materials')||r==='scene/shader-pass.js'||r==='scene/camera-shader-params.js')return 'shaderlib';
 if(r.startsWith('scene'))return 'scene'; if(r.startsWith('framework/components'))return 'components';
 if(r.startsWith('framework'))return 'framework'; return 'integrator';};
const ext={}; const intra={}; const depth={};
for(const f of files){const src=fs.readFileSync(f,'utf8'); const r=rel(f); intra[r]=[];
 for(const m of src.matchAll(/(?:import|export)\s[^;]*?from\s+['"](\.[^'"]+)['"]/gs)){const t=rel(path.resolve(path.dirname(f),m[1])); if(inScope(t))intra[r].push(t); else {(ext[lane(t)]??=new Set()).add(t)}}}
const d=r=>{ if(r in depth) return depth[r]; depth[r]=0; return depth[r]=1+Math.max(-1,...intra[r].map(d)); };
for(const r in intra)d(r);
for(const [l,s] of Object.entries(ext))console.log(`## ${l} (${s.size})\n  `+[...s].sort().join('\n  '));
const byD={};for(const r in depth)(byD[depth[r]]??=[]).push(r);
for(const k of Object.keys(byD).sort((a,b)=>a-b))console.log(`depth ${k}: ${byD[k].length}`);
console.log('LEAVES non-shader:',byD[0].filter(r=>!/\/(glsl|wgsl)\//.test(r)).join(' '));
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ intra, depth }, null, 1));
