import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
test('case extraction, relative source tables, no clobber, failure recovery and batch exit',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'reorder-'));const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8'});
 try{assert.equal(run('demo','case.json').status,0);assert.equal(run('demo','case.json').status,2);
 const fixture=readFileSync(path.join(dir,'case.json'),'utf8');const s=JSON.parse(fixture);
 for(const tag of ['baseline','candidate'])for(const kind of ['bom','cpl']){
  const name=tag+'-'+kind+'.csv';writeFileSync(path.join(dir,name),s[tag][kind]);s[tag][kind+'File']=name;delete s[tag][kind];}
 writeFileSync(path.join(dir,'files.json'),JSON.stringify(s));let a=run('audit','files.json','--fail-on-findings','--out','report.json');assert.equal(a.status,3,a.stderr);
 const result=JSON.parse(readFileSync(path.join(dir,'report.json')));assert.ok(result.rows.some(r=>r.changes.includes('rotation')));assert.ok(result.alignment.ok);
 assert.equal(run('audit','case.json','--out','case.json').status,2);assert.equal(readFileSync(path.join(dir,'case.json'),'utf8'),fixture);
 writeFileSync(path.join(dir,'broken.json'),'{');assert.equal(run('audit','broken.json').status,2);assert.equal(run('audit','case.json').status,0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
