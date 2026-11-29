// Publishes the live example gallery: the example apps, both engine builds, and the upstream source
// files that the playcanvaslil build still imports by relative path.
import {existsSync,readFileSync} from 'node:fs';
import {cp,mkdir} from 'node:fs/promises';
import {dirname,join,relative,resolve,sep} from 'node:path';

const IMPORT=/(?:^|[;}\s])(?:import|export)\s*(?:[\w$*{}\s,]+from\s*)?["'](\.{1,2}\/[^"']+)["']|import\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g;

function relativeImports(source){
 const code=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');
 return [...code.matchAll(IMPORT)].map(match=>match[1]??match[2]);
}

// copies `entry` to `destination` plus every file it reaches through relative imports, keeping the
// same relative layout, so each import resolves the same way under the published root
async function copyModuleGraph(root,output,entry,destination){
 const queue=[[entry,destination]];const seen=new Set();
 while(queue.length){
  const [from,to]=queue.pop();
  if(seen.has(from))continue;seen.add(from);
  if(!existsSync(from))throw Error(`Missing module ${relative(root,from)}`);
  if(!resolve(to).startsWith(output+sep))throw Error(`Module ${relative(root,from)} would publish outside the site`);
  await mkdir(dirname(to),{recursive:true});await cp(from,to);
  for(const spec of relativeImports(readFileSync(from,'utf8')))queue.push([resolve(dirname(from),spec),resolve(dirname(to),spec)]);
 }
 return seen.size;
}

// The few upstream example assets the apps load, copied from the submodule (published path -> upstream path).
const ASSETS={
 'textures/spark.png':'textures/spark.png',
 'bitmoji/bitmoji.glb':'models/bitmoji.glb',
 'bitmoji/idle.glb':'animations/bitmoji/idle.glb',
 'bitmoji/jump-flip.glb':'animations/bitmoji/jump-flip.glb',
 'fonts/roboto-extralight.json':'fonts/roboto-extralight.json',
 'fonts/roboto-extralight.png':'fonts/roboto-extralight.png',
 'fonts/roboto-extralight-license.txt':'fonts/roboto-extralight-license.txt'
};

export async function writeExamples(root,output){
 await cp(join(root,'examples'),join(output,'examples'),{recursive:true});
 for(const [to,from] of Object.entries(ASSETS)){
  const target=join(output,'examples-assets',to);await mkdir(dirname(target),{recursive:true});
  await cp(join(root,'upstream/engine/examples/assets',from),target);
 }
 const engines=join(output,'engines');await mkdir(engines,{recursive:true});
 // engines/ sits at the same depth as dist/, so ../upstream/... resolves to output/upstream/...
 await cp(join(root,'node_modules/playcanvas/build/playcanvas.mjs'),join(engines,'playcanvas.mjs'));
 const files=await copyModuleGraph(root,output,join(root,'dist/playcanvaslil.mjs'),join(engines,'playcanvaslil.mjs'));
 const upstreamVersion=JSON.parse(readFileSync(join(root,'node_modules/playcanvas/package.json'),'utf8')).version;
 console.log(`Built example gallery: playcanvas ${upstreamVersion}, playcanvaslil plus ${files-1} upstream modules`);
}
