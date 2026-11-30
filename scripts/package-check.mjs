// Validates the package as it now sits in dist/ and records what was checked, so the site build
// (scripts/package-download.mjs) can refuse a tarball whose files changed after validation.
//   node scripts/package-check.mjs   -> site/package-build.json + comparison/package-validation/*.log
// Gates: the upstream mocha suite against the test build (same pass/fail list as upstream), the differential
// suite, and `npm pack --dry-run`. Every advertised entry and every dist/*.mjs is hashed.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const sha=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const logs=join(root,'comparison/package-validation');mkdirSync(logs,{recursive:true});

const gates=[
 {suite:'upstream',command:['node','scripts/test-upstream.mjs']},
 {suite:'differential',command:['node','scripts/test-differential.mjs']},
 {suite:'pack',command:['npm','pack','--dry-run','--json','--ignore-scripts']},
];
const checks=[];
for(const gate of gates){
 const r=spawnSync(gate.command[0],gate.command.slice(1),{cwd:root,encoding:'utf8',maxBuffer:1<<28});
 const log=`${r.stdout??''}${r.stderr??''}`;const file=`${gate.suite}.log`;
 writeFileSync(join(logs,file),log);
 checks.push({suite:gate.suite,command:gate.command,returncode:r.status??1,log:`./comparison/package-validation/${file}`,logSha256:sha(log)});
 console.log(`${gate.suite}: exit ${r.status}`);
}

const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8'));
const targets=new Set();
const visit=(v)=>{if(typeof v==='string'&&v.startsWith('./')&&!v.includes('*'))targets.add(v.slice(2));else if(v&&typeof v==='object')Object.values(v).forEach(visit);};
visit(pkg.exports);
// the published builds (the internal test build is not shipped)
for(const f of readdirSync(join(root,'dist')))if(f.endsWith('.mjs')&&!f.includes('-internal'))targets.add(`dist/${f}`);
const artifacts=[...targets].filter((p)=>existsSync(join(root,p))).sort().map((path)=>{const b=readFileSync(join(root,path));return {path,bytes:b.length,sha256:sha(b)};});
const compiler=process.env.LILSCRIPT_COMPILER??resolve(root,'../lilscript/target/release/lilscript');
const revision=existsSync(join(root,'LILSCRIPT_REVISION'))?readFileSync(join(root,'LILSCRIPT_REVISION'),'utf8').trim():null;
const facts={
 schemaVersion:2,package:pkg.name,version:pkg.version,checkedAt:new Date().toISOString(),
 compilerRevision:revision,compilerSha256:existsSync(compiler)?sha(readFileSync(compiler)):null,
 buildReport:'./comparison/package-build-report.json',
 validation:{ok:checks.every((c)=>c.returncode===0),checks},
 artifacts,
 scope:'The repository package as built on this machine; npm publication is independent.',
};
writeFileSync(join(root,'site/package-build.json'),JSON.stringify(facts,null,2)+'\n');
console.log(`validation ${facts.validation.ok?'ok':'FAILED'}; ${artifacts.length} artifacts hashed`);
process.exit(facts.validation.ok?0:1);
