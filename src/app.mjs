import {analyze} from './engine.mjs';

const $=id=>document.getElementById(id), plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const create=(tag,text=null,cls='')=>{const n=document.createElement(tag);if(text!==null)n.textContent=String(text);if(cls)n.className=cls;return n};
const button=(label,fn,cls='')=>{const b=create('button',label,cls);b.type='button';b.onclick=fn;return b};
const elem=(tag,id)=>Object.assign(create(tag),{id}), unwrap=k=>k[0].toUpperCase()+k.slice(1);
const fmt=(n,dp=3)=>typeof n==='number'&&Number.isFinite(n)?String(Number(n.toFixed(dp))):'—';
const validText=(s,max=4000)=>typeof s==='string'&&!!s.trim()&&s.length<=max;
const labels={changed:'Changed',same:'Same',blocked:'Blocked',added:'Added',removed:'Removed'};
const dispositions={follow_up:'Follow up',checked:'Reviewed',hold:'Hold reorder'};
const pages={board:['Revision comparison','Review accepted and candidate placements before releasing a repeat assembly.'],inputs:['Revision inputs','Declare the source tables, coordinate conventions and registration references.'],session:['Review handoff','Save your workspace or share the evidence behind the review.']};
let data=null,report=null,decisions=Object.create(null),cur=null,dirty=false,sample=false,page=0,tab='board',busy=false;
const limit=50;
function say(msg='',bad=false){$('message').textContent=msg;$('message').hidden=!msg;$('message').classList.toggle('bad',bad);}
function safe(fn){return async(...args)=>{if(busy)return;busy=true;try{await fn(...args);}catch(e){say(e.message+' Current review retained.',true);}finally{busy=false}};}
function go(k){if(!Object.hasOwn(pages,k))k='board';tab=k;for(const n of Object.keys(pages)){$('panel-'+n).hidden=n!==k;const b=$('tab-'+n);if(k===n)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}[$('page-title').textContent,$('subtitle').textContent]=pages[k];}
for(const k of Object.keys(pages))$('tab-'+k).onclick=()=>go(k);
$('home-link').onclick=e=>{e.preventDefault();go('board')};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
function replaceOK(){return !dirty||confirm('Replace this workspace? Save a session first if you want to keep your current decisions and inputs.');}
function download(name,payload,type){const url=URL.createObjectURL(new Blob([payload],{type})),a=create('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
// Textarea values normalize CR/CRLF to LF. Keep original text until the operator edits it.
const originalTables=new Map();
function setTable(id,text){originalTables.set(id,text);$(id).value=text;}
function setupInputs(){
 const container=$('revision-inputs');
 for(const [key,name] of [['baseline','Accepted revision'],['candidate','Candidate revision']]){
  const section=create('section',null,'rev');section.append(create('h3',name));
  const opts=create('div',null,'opts');
  for(const [field,name,choices] of [['unit','CPL units',[['mm','Millimeters'],['in','Inches']]],['bottomView','Bottom rows viewed from',[['top','Top view'],['bottom','Bottom view (mirrored)']]]]){
   const l=create('label',name),s=elem('select',key+'-'+field);for(const [v,t] of choices)s.add(new Option(t,v));l.append(s);opts.append(l);
  }
  section.append(opts);
  for(const field of ['bom','cpl']){
   const id=key+'-'+field,head=create('div',null,'csv-head'),l=create('label',field.toUpperCase()+' source'),fl=create('label','Import CSV','filemini'),f=elem('input',id+'-file');
   l.htmlFor=id;fl.htmlFor=f.id;f.type='file';f.accept='.csv,text/csv,.txt';f.className='file-input';
   const t=elem('textarea',id);t.spellcheck=false;t.required=true;t.wrap='off';t.addEventListener('input',()=>originalTables.delete(id));t.setAttribute('aria-label',name+' '+field.toUpperCase()+' source');
   f.onchange=safe(async()=>{const file=f.files[0];f.value='';if(!file)return;if(file.size>8*1024*1024)throw Error('CSV import exceeds the 8 MiB limit.');const text=new TextDecoder('utf-8',{ignoreBOM:true,fatal:true}).decode(await file.arrayBuffer());setTable(id,text);say(file.name+' loaded into the draft. Compare revisions to apply.');});
   head.append(l,fl,f);section.append(head,t);
  }
  container.append(section);
 }
}
function fillInputs(){
 if(!data)return;$('input-error').hidden=true;$('input-title').value=data.title||'';$('anchor-a').value=data.anchors?.[0]||'';$('anchor-b').value=data.anchors?.[1]||'';$('checkpoint').value=data.checkpoint||'';$('tolerance').value=String(data.tolerance);$('angle-tolerance').value=String(data.angleTolerance??0.1);
 for(const rev of ['baseline','candidate'])for(const k of ['bom','cpl','unit','bottomView']){const id=rev+'-'+k;if(k==='bom'||k==='cpl')setTable(id,data[rev][k]);else $(id).value=data[rev][k];}
}
function readInputs(){
 const d={title:$('input-title').value.trim(),anchors:[$('anchor-a').value.trim(),$('anchor-b').value.trim()],checkpoint:$('checkpoint').value.trim(),tolerance:Number($('tolerance').value),angleTolerance:Number($('angle-tolerance').value)};
 for(const rev of ['baseline','candidate']){d[rev]={};for(const k of ['unit','bottomView','bom','cpl'])d[rev][k]=originalTables.get(rev+'-'+k)??$(rev+'-'+k).value;}
 return d;
}
$('reset-inputs').onclick=()=>{fillInputs();say('Draft reset to the current workspace inputs.');};
$('inputs-form').onsubmit=e=>{
 e.preventDefault();if(busy)return;
 try{const d=readInputs(),a=analyze(d);const changed=a.auditId!==report?.auditId;
  if(changed&&Object.keys(decisions).length&&!confirm('Different source or registration settings invalidate all current decisions. Compare without carrying them forward?'))return;
  const carry=changed?Object.create(null):decisions;commit(d,a,carry,!changed&&sample);dirty=true;go('board');say(a.alignment.ok?'Revision inputs compared.':'Registration blocked. No candidate overlay or review disposition is available.',!a.alignment.ok);
 }catch(err){const box=$('input-error');box.textContent=err.message+' Draft not applied; the comparison is unchanged.';box.hidden=false;}
};
function commit(d,a,ds,isExample){data=d;report=a;decisions=ds;sample=isExample;cur=(a.rows.find(r=>r.status==='changed'&&r.changes.includes('position'))||a.rows.find(r=>r.status==='changed')||a.rows[0])?.id||null;page=0;$('status-filter').value='';$('revision-filter').value='both';
 $('case-title').textContent=d.title||'Untitled comparison';$('sample-label').hidden=!sample;
 const m=a.alignment;$('alignment-summary').textContent=m.ok?'Registered on '+d.anchors.join(' + ')+' · '+d.checkpoint+' check: '+fmt(m.checkpointError)+' mm residual':'Registration blocked: '+m.reason;
 fillInputs();draw();
}
const loadDemo=safe(async(initial=false)=>{if(!initial&&!replaceOK())return;const res=await fetch('./examples/case.json',{cache:'no-store'});if(!res.ok)throw Error('Bundled example could not be loaded.');const d=await res.json(),a=analyze(d);commit(d,a,Object.create(null),true);dirty=false;go('board');say(initial?'':'Bundled revision pair loaded.');});
$('demo').onclick=()=>loadDemo(false);
function csvCell(v){let s=String(v??'');if(/^[=+@-]/.test(s.trimStart())||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
$('export-csv').onclick=()=>{if(!report)return;
 const out=[['row_id','ref','finding','changes','accepted_part','candidate_part','distance_mm','rotation_delta_deg','reason','decision','reviewer','note','audit_id','evidence_json']];
 for(const r of report.rows){const d=decisions[r.id]||{};out.push([r.id,r.ref,r.status,r.changes.join(';'),r.before?.part,r.after?.part,fmt(r.evidence.distanceMm),fmt(r.evidence.rotationDeltaDeg),r.evidence.reasons.join(';'),d.state,d.reviewer,d.note,report.auditId,JSON.stringify(r.evidence)]);}
 download('pcb-review-evidence.csv','\uFEFF'+out.map(line=>line.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');say('CSV evidence download requested. All references are included.');
};
$('export-json').onclick=()=>{if(!report)return;download('pcb-review-evidence.json',JSON.stringify({format:'pcb-reorder-evidence',version:1,...report,decisions},null,2),'application/json');say('JSON evidence download requested. It is not a programming or placement file.');};
$('save-session').onclick=()=>{if(!report)return;download('pcb-review-session.json',JSON.stringify({format:'pcb-reorder-session',version:1,case:data,auditId:report.auditId,decisions},null,2),'application/json');dirty=false;say('Session download requested. Keep the file to resume this review.');};
function checkSession(s){
 if(!plain(s)||s.format!=='pcb-reorder-session'||s.version!==1||!plain(s.case)||!plain(s.decisions))throw Error('Not a version 1 PCB Reorder Desk session.');
 const a=analyze(s.case);if(s.auditId!==a.auditId)throw Error('Session fingerprint differs from the supplied inputs. Reopen the matching session.');
 const rows=new Map(a.rows.map(r=>[r.id,r])),ds=Object.create(null);
 for(const [k,d] of Object.entries(s.decisions)){const r=rows.get(k);
  if(!r||r.status==='blocked'||!a.alignment.ok||!plain(d)||d.auditId!==a.auditId||d.rowId!==k||d.ref!==r.ref||!Object.hasOwn(dispositions,d.state)||!validText(d.note)||!validText(d.reviewer))throw Error('A decision does not bind to an eligible reference in this audit.');
  ds[k]={rowId:k,auditId:a.auditId,ref:r.ref,state:d.state,reviewer:d.reviewer,note:d.note};
 }
 return [s.case,a,ds];
}
$('session-file').onchange=safe(async()=>{const f=$('session-file').files[0];$('session-file').value='';if(!f||!replaceOK())return;if(f.size>45*1024*1024)throw Error('Session file exceeds 45 MiB.');
 let s;try{s=JSON.parse(await f.text());}catch{throw Error('Invalid session JSON.');}
 const vals=checkSession(s);commit(...vals,false);dirty=false;go('board');say('Session restored; source fingerprints and decision bindings checked.');
});
function choose(id){if(cur===id)return;cur=id;draw(false);}
function draw(forceVisible=true){
 if(!report)return;const st=$('status-filter').value,visible=report.rows.filter(r=>!st||(st==='open'?!decisions[r.id]:r.status===st));
 if(!forceVisible&&!visible.some(r=>r.id===cur)){$('status-filter').value='';return draw(false);}
 if(!forceVisible){const pos=visible.findIndex(r=>r.id===cur);if(pos>=0)page=Math.floor(pos/limit);}
 const pages=Math.max(1,Math.ceil(visible.length/limit));page=Math.min(Math.max(0,page),pages-1);
 const slice=visible.slice(page*limit,(page+1)*limit);if(!slice.some(r=>r.id===cur))cur=slice[0]?.id||null;
 $('ledger-count').textContent=String(report.rows.length);$('no-rows').hidden=!!slice.length;
 const rows=document.createDocumentFragment();for(const r of slice){const tr=create('tr');tr.classList.toggle('selected',cur===r.id);tr.onclick=()=>choose(r.id);
  const td=create('td'),b=button(r.ref,()=>choose(r.id),'ref-button');b.dataset.ref=r.ref;b.setAttribute('aria-pressed',String(cur===r.id));td.append(b);
  const stat=create('td');stat.append(create('span',labels[r.status],'pill '+r.status));
  tr.append(td,stat,create('td',r.changes.join(', ')||'—'),create('td',r.before?.side||'—'),create('td',r.after?.side||'—'),create('td',decisions[r.id]?dispositions[decisions[r.id].state]+' · '+decisions[r.id].reviewer:'Not reviewed'));rows.append(tr);
 }
 $('ledger').replaceChildren(rows);
 const pager=$('paging');pager.hidden=pages===1;
 if(pages>1){const p=button('Previous',()=>{page--;draw()}),n=button('Next',()=>{page++;draw()});p.disabled=page===0;n.disabled=page+1===pages;pager.replaceChildren(p,create('span','Page '+(page+1)+' of '+pages),n);}
 const summary=Object.keys(labels).map(k=>{const b=button('',()=>{$('status-filter').value=st===k?'':k;page=0;draw()},'stat');b.setAttribute('aria-pressed',String(st===k));b.append(create('strong',report.counts[k]),create('span',labels[k]));return b;});$('summary').replaceChildren(...summary);
 renderInspector(report.rows.find(r=>r.id===cur));renderOverlay();
}
$('status-filter').onchange=()=>{page=0;draw()};$('revision-filter').onchange=()=>renderOverlay();
function renderInspector(r){
 const root=$('inspector'),head=create('div',null,'ins-head');head.append(create('span','Reference evidence'),create('b',r?r.evidence.role:'No selection'));root.replaceChildren(head);
 if(!r){root.append(create('p','Select a reference in the ledger to inspect its source records.','empty'));return;}
 const body=create('div',null,'ins-body'),title=create('div',null,'ins-title');title.append(create('h3',r.ref),create('span',labels[r.status],'pill '+r.status));body.append(title);
 const delta=r.evidence;let reason=delta.reasons.join('; ')||r.changes.map(unwrap).join(', ');
 if(!reason)reason=r.status==='same'?'No differences above the configured tolerances.':r.status==='added'?'Only present in the candidate revision.':'Only present in the accepted revision.';
 body.append(create('p',reason,'ins-summary'));const pair=create('div',null,'pair');
 for(const [k,label] of [['before','Accepted'],['after','Candidate']]){const p=r[k],c=create('div');c.append(create('b',label),create('span',p?.part||'—'));
  if(p){c.append(create('small',[p.footprint||'unresolved footprint',p.side||'unresolved side'].join(' / ')));c.append(create('small',Number.isFinite(p.alignedX)?'XY '+fmt(p.alignedX)+', '+fmt(p.alignedY)+' mm':'Position unavailable'));c.append(create('small','Angle '+fmt(p.alignedAngle)+'°'));}
  pair.append(c);
 }body.append(pair);
 const info=create('details');info.id='source-details';info.append(create('summary','Inspect source rows and alignment'));info.ontoggle=()=>{if(info.open&&!info.querySelector('pre'))info.append(create('pre',JSON.stringify({reference:r.ref,accepted:r.before,candidate:r.after,evidence:r.evidence,alignment:report.alignment},null,2)));};body.append(info);
 const d=decisions[r.id],rev=create('details');rev.id='review-decision';rev.append(create('summary',d?'Decision: '+dispositions[d.state]+' · '+d.reviewer:'Record review decision'));
 if(r.status==='blocked'||!report.alignment.ok){rev.append(create('p','This reference cannot be signed off until the source or registration issue is resolved.','ins-summary'));}
 else{
  const f=create('form',null,'review-form'),ls=create('label','Disposition'),sel=elem('select','decision-state');for(const [value,label] of Object.entries(dispositions))sel.add(new Option(label,value));sel.value=d?.state||'follow_up';ls.append(sel);
  const lw=create('label','Reviewer'),who=elem('input','reviewer');who.required=true;who.maxLength=4000;who.placeholder='Name or initials';who.value=d?.reviewer||'';lw.append(who);
  const ln=create('label','Review note','wide'),note=elem('textarea','decision-note');note.rows=2;note.required=true;note.maxLength=4000;note.value=d?.note||'';ln.append(note);
  const save=elem('button','save-decision');save.type='submit';save.className='primary';save.textContent='Save decision';f.append(ls,lw,ln,save);f.onsubmit=e=>{e.preventDefault();if(!validText(who.value)||!validText(note.value)){say('Enter a reviewer and note.',true);return;}decisions[r.id]={rowId:r.id,auditId:report.auditId,ref:r.ref,state:sel.value,reviewer:who.value.trim(),note:note.value.trim()};dirty=true;draw();say('Decision recorded. Save the session to keep it.');};rev.append(f);
 }
 body.append(rev);root.append(body);
}
function svgNode(tag,attrs={},value=null){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(value!==null)n.textContent=value;return n;}
function renderOverlay(){
 if(!report)return;const wrap=$('overlay'),layer=$('revision-filter').value,all=[];
 for(const r of report.rows)for(const [kind,p] of [['baseline',r.before],['candidate',r.after]]){if(p&&Number.isFinite(p.alignedX)&&Number.isFinite(p.alignedY)&&(kind==='baseline'||report.alignment.ok))all.push({r,p,kind});}
 const focus=report.rows.find(r=>r.id===cur),W=420,H=283,mx=34,minY=53,maxY=H-30,innerW=W-2*mx,innerH=maxY-minY;
 let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;for(const {p} of all){loX=Math.min(loX,p.alignedX);hiX=Math.max(hiX,p.alignedX);loY=Math.min(loY,p.alignedY);hiY=Math.max(hiY,p.alignedY);}
 if(!all.length){loX=loY=0;hiX=hiY=1;}
 const cx=loX/2+hiX/2,cy=loY/2+hiY/2,scale=Math.min(innerW/(Math.max(hiX-loX,1)*1.18),innerH/(Math.max(hiY-loY,1)*1.18));
 const sx=x=>W/2+(x-cx)*scale,sy=y=>(minY+maxY)/2-(y-cy)*scale;
 const dx=innerW/scale/5,nice=Math.pow(10,Math.floor(Math.log10(dx))),q=dx/nice,step=(q<=1?1:q<=2?2:q<=5?5:10)*nice;
 wrap.replaceChildren();wrap.className='projection';
 for(const side of ['top','bottom']){
  const svg=svgNode('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':unwrap(side)+' face placement centers in the accepted board coordinate frame','data-side':side});
  const append=(tag,attrs={},text=null,target=svg)=>{const n=svgNode(tag,attrs,text);target.append(n);return n;};
  const text=(x,y,s,options={})=>append('text',{x,y,fill:'#b5cdb5','font-size':10,'font-family':'Consolas, monospace',...options},s);
  const ink='#70947d';append('rect',{x:0,y:0,width:W,height:H,fill:'#143a30'});
  text(15,25,unwrap(side)+' face',{'font-family':'Segoe UI, Arial, sans-serif','font-weight':650,'font-size':16,fill:'#e4efd8'});
  const filtered=all.filter(p=>p.p.side===side&&(layer==='both'||layer===p.kind)),number=new Set(filtered.map(p=>p.r.id)).size;
  text(W-14,24,number+(number===1?' ref':' refs'),{'text-anchor':'end'});append('path',{d:'M0 38H'+W,stroke:'#3a5e4a'});
  if(Number.isFinite(step)&&step>0&&Number.isFinite(scale)&&scale>0){
   const axis=(start,end,make)=>{const idx=Math.ceil(start/step);for(let i=0;i<20;i++){const val=(idx+i)*step;if(val>end)break;make(val);}};
   axis(cx-innerW/(2*scale),cx+innerW/(2*scale),v=>{const x=sx(v);append('line',{x1:x,x2:x,y1:minY,y2:maxY,stroke:'#365a46','stroke-width':.7});text(x,maxY+16,fmt(v,2),{'text-anchor':'middle',fill:ink});});
   axis(cy-innerH/(2*scale),cy+innerH/(2*scale),v=>{const y=sy(v);append('line',{x1:mx,x2:W-mx,y1:y,y2:y,stroke:'#365a46','stroke-width':.7});text(mx-5,y+3,fmt(v,2),{'text-anchor':'end',fill:ink});});
  }
  append('path',{d:'M'+mx+' '+minY+'V'+maxY+'H'+(W-mx),fill:'none',stroke:'#658471','stroke-width':.8});
  const sampled=filtered.filter(p=>p.r.id!==cur).slice(0,1400).concat(filtered.filter(p=>p.r.id===cur));
  const selected=sampled.filter(p=>p.r.id===cur);
  if(focus&&selected.length){const z=selected[selected.length-1].p,x=sx(z.alignedX),y=sy(z.alignedY);
    append('path',{d:'M'+mx+' '+y+'H'+(W-mx)+' M'+x+' '+minY+'V'+maxY,stroke:'#b8ca7b','stroke-opacity':.44,'stroke-width':.7,'stroke-dasharray':'3 4'});
    append('circle',{cx:x,cy:y,r:13,fill:'none',stroke:'#e7cc72','stroke-width':1.4});
  }
  for(const m of sampled){const p=m.p,r=m.r,base=m.kind==='baseline',x=sx(p.alignedX),y=sy(p.alignedY),isCur=r.id===cur,stroke=base?'#f0ac7e':'#c0ef8e';
   if(!base&&layer==='both'&&r.before?.side===side&&Number.isFinite(r.before.alignedX)&&r.changes.includes('position'))append('line',{x1:sx(r.before.alignedX),y1:sy(r.before.alignedY),x2:x,y2:y,stroke:'#e0c16d','stroke-width':2});
   const g=append('g',{'data-ref':r.ref});g.addEventListener('click',()=>choose(r.id));append('title',{},r.ref+' · '+m.kind+' · '+fmt(p.alignedX)+', '+fmt(p.alignedY)+' mm',g);
   append('circle',{cx:x,cy:y,r:9,fill:'transparent'},null,g);
   if(base)append('circle',{cx:x,cy:y,r:6,fill:'none',stroke,'stroke-width':1.65},null,g);
   else append('rect',{x:x-3.6,y:y-3.6,width:7.2,height:7.2,fill:'#244e37',stroke,'stroke-width':1.5},null,g);
   if(Number.isFinite(p.alignedAngle)){const a=p.alignedAngle*Math.PI/180,len=base?12:10;append('line',{x1:x,y1:y,x2:x+Math.cos(a)*len,y2:y-Math.sin(a)*len,stroke,'stroke-width':1.4},null,g);}
  }
  const ids=new Map();for(const m of sampled)ids.set(m.r.id,m);
  const visibleLabels=[...ids.values()].sort((a,b)=>(b.r.id===cur?1:0)-(a.r.id===cur?1:0)),used=[];
  for(const {r,p} of visibleLabels){if(used.length>=40)break;const x=sx(p.alignedX),y=sy(p.alignedY),s=r.ref.length>16?r.ref.slice(0,15)+'…':r.ref,tw=s.length*6.2,tx=x+12+tw>W-7?x-11-tw:x+11;
   const ty=y<minY+12?y+15:y-8;if(used.some(o=>Math.abs(o[1]-ty)<12&&tx<o[0]+o[2]+3&&tx+tw>o[0]-3))continue;
   const elem=text(tx,ty,s,{fill:r.id===cur?'#fff3bb':'#d3e1c5','font-size':10.4,'paint-order':'stroke',stroke:'#143a30','stroke-width':2.5,'font-weight':r.id===cur?700:500});elem.onclick=()=>choose(r.id);elem.style.cursor='pointer';used.push([tx,ty,tw]);}
  if(!number)text(W/2,(minY+maxY)/2,'No registered points in this layer',{'text-anchor':'middle'});
  if(filtered.length>sampled.length)text(W-12,H-5,'Plot sampled; full ledger below',{'text-anchor':'end',fill:'#f0ce85'});
  wrap.append(svg);
 }
}
setupInputs();go('board');await loadDemo(true);

