'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
async function service(){
 const proc=spawn(process.execPath,['cli.mjs','serve','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});let err='';proc.stderr.on('data',b=>{err+=String(b).slice(0,1000)});
 try{const address=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Server not ready: '+err)),12000);const rl=createInterface({input:proc.stdout});
 const done=(fn,x)=>{clearTimeout(timeout);rl.close();fn(x)};rl.on('line',s=>{const m=s.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)done(resolve,m[0]);});proc.once('error',e=>done(reject,e));proc.once('exit',()=>done(reject,Error('Local server closed: '+err)));});return [proc,address];}catch(e){proc.kill();throw e;}
}
(async()=>{
 const [proc,url]=await service();let browser;
 try{
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await ctx.newPage();
  const errs=[],consoleErrors=[],badResponses=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});p.on('response',r=>{if(r.status()>=400)badResponses.push(r.url())});p.on('dialog',d=>d.accept());
  const l=s=>p.locator(s),click=s=>l(s).click(),sel=(s,v)=>l(s).selectOption(v),fill=(s,v)=>l(s).fill(v);
  const msg=t=>p.waitForFunction(s=>document.getElementById('message').textContent.includes(s),t);
  const pick=ref=>l('#ledger button[data-ref="'+ref+'"]').click();
  const upload=(id,name,text)=>l(id).setInputFiles({name,mimeType:name.endsWith('.csv')?'text/csv':'application/json',buffer:Buffer.from(text)});
  const download=async id=>{const [d]=await Promise.all([p.waitForEvent('download'),click(id)]);assert.equal(await d.failure(),null);return fs.readFile(await d.path(),'utf8');};
  const input=JSON.parse(await fs.readFile(path.join(root,'examples','case.json'),'utf8'));
  await p.goto(url);await l('#ledger button').first().waitFor();assert.equal(await l('#ledger tr').count(),12);assert.equal(await l('#overlay svg').count(),2);
  assert.match(await l('#alignment-summary').innerText(),/FID1.*FID2.*FID3/);
  if(process.env.PCB_QA_SCREENSHOT)await p.screenshot({path:process.env.PCB_QA_SCREENSHOT});
  const both=await l('#overlay g[data-ref]').count();await sel('#revision-filter','candidate');assert((await l('#overlay g[data-ref]').count())<both);await sel('#revision-filter','both');
  await l('#overlay svg[data-side="bottom"] g[data-ref="U1"]').click();assert.match(await l('#inspector').innerText(),/U1/);
  await pick('D2');await click('#source-details summary');assert.match(await l('#source-details pre').innerText(),/"rotationDeltaDeg": 90/);
  await sel('#status-filter','blocked');assert.equal(await l('#ledger tr').count(),1);await pick('C9');await click('#review-decision summary');assert.equal(await l('#save-decision').count(),0);
  await sel('#status-filter','');await pick('R1');await click('#review-decision summary');await sel('#decision-state','hold');await fill('#reviewer','QA editor');await fill('#decision-note','Different resistor; await purchasing review.');await click('#save-decision');await msg('Decision recorded');
  await click('#tab-session');const accepted=JSON.parse(await download('#export-json')),file=JSON.parse(await download('#save-session'));assert.equal(Object.keys(file.decisions).length,1);
  const id=accepted.rows.find(r=>r.ref==='R1').id;assert.equal(accepted.decisions[id].state,'hold');assert.deepEqual(accepted.decisions,file.decisions);assert.match(await download('#export-csv'),/Different resistor/);
  console.log('ok - 12 refs, both projected faces and revision layers, rotated reference, blocked scope, BOM substitution and recorded review');
  await click('#tab-inputs');assert.equal(await l('#candidate-unit').inputValue(),'in');assert.equal(await l('#candidate-bottomView').inputValue(),'bottom');
  await upload('#candidate-bom-file','bad.csv','meaningless,columns\nR1,A\n');await msg('bad.csv loaded');await click('#apply-inputs');
  assert(await l('#input-error').isVisible());assert.match(await l('#input-error').innerText(),/not applied/);
  await click('#tab-session');assert.deepEqual(JSON.parse(await download('#export-json')),accepted);
  await click('#tab-inputs');const rawBom='\uFEFF'+input.candidate.bom.replace('RES-2K2','RES-3K3').replaceAll('\n','\r\n');
  await upload('#candidate-bom-file','candidate.csv',rawBom);await msg('candidate.csv loaded');await click('#apply-inputs');await msg('Revision inputs compared');
  await click('#tab-session');const changed=JSON.parse(await download('#export-json'));assert.notEqual(changed.auditId,file.auditId);assert.deepEqual(changed.decisions,{});assert.equal(changed.rows.find(r=>r.ref==='R1').after.part,'RES-3K3');
  assert.equal(changed.fingerprints.candidate.bom,require('node:crypto').createHash('sha256').update(rawBom).digest('hex'));
  assert.equal(JSON.parse(await download('#save-session')).case.candidate.bom,rawBom);
  await click('#tab-inputs');await fill('#checkpoint','FID1');await click('#apply-inputs');await msg('Registration blocked');assert.match(await l('#alignment-summary').innerText(),/blocked/i);
  await sel('#revision-filter','candidate');assert.equal(await l('#overlay g[data-ref]').count(),0);
  await pick('R1');await click('#review-decision summary');assert.equal(await l('#save-decision').count(),0);
  console.log('ok - invalid CSV rollback, valid file import, changed part invalidates prior decision, failed checkpoint suppresses overlay and disposition');
  await click('#tab-session');await upload('#session-file','restored.json',JSON.stringify(file));await msg('Session restored');await pick('R1');assert.match(await l('#review-decision summary').innerText(),/Hold reorder.*QA editor/);
  await click('#tab-session');const tampered=structuredClone(file);tampered.case.candidate.bom=tampered.case.candidate.bom.replace('RES-2K2','RES-3K3');await upload('#session-file','stale.json',JSON.stringify(tampered));await msg('fingerprint differs');
  const blocked=structuredClone(file),blockedRow=accepted.rows.find(r=>r.status==='blocked');blocked.decisions[blockedRow.id]={...file.decisions[id],rowId:blockedRow.id,ref:blockedRow.ref};await upload('#session-file','invalid.json',JSON.stringify(blocked));await msg('eligible reference');
  await upload('#session-file','broken.json','{"bad":');await msg('Invalid session JSON');assert.deepEqual(JSON.parse(await download('#export-json')),accepted);
  await p.setViewportSize({width:375,height:820});for(const k of ['board','inputs','session']){await click('#tab-'+k);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Phone overflow: '+k);}
  assert.deepEqual(errs,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(badResponses,[]);console.log('ok - saved session exact round-trip, blocked/stale/corrupt session rollback, mobile layout and clean console');
 }finally{if(browser)await browser.close();proc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
