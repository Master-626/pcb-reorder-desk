/**
 * Read-only PCB reorder reconciliation. Inputs: CSV text; no I/O or globals.
 * X right, Y up, mathematical CCW angles. A bottom-view bottom component
 * is reflected about the revision's Y axis BEFORE the rigid registration.
 */
const K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr = (x,n) => (x >>> n) | (x << (32-n));

/** Synchronous SHA-256 over UTF-8; used identically in file://, workers & Node. */
export function sha256(text) {
  const src = new TextEncoder().encode(text);
  const bytes = new Uint8Array(Math.ceil((src.length+9)/64)*64);
  bytes.set(src); bytes[src.length]=128;
  const dv=new DataView(bytes.buffer);
  dv.setUint32(bytes.length-8,Math.floor(src.length/2**29));
  dv.setUint32(bytes.length-4,src.length*8);
  const h=Uint32Array.from([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w=new Uint32Array(64);
  for (let offset=0; offset<bytes.length; offset+=64) {
    for(let i=0;i<16;i++) w[i]=dv.getUint32(offset+i*4);
    for(let i=16;i<64;i++){
      const a=w[i-15], b=w[i-2];
      w[i]=(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-16]+(rotr(b,17)^rotr(b,19)^(b>>>10))+w[i-7];
    }
    let [a,b,c,d,e,f,g,q]=h;
    for(let i=0;i<64;i++){
      const t1=q+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^((~e)&g))+K[i]+w[i];
      const t2=(rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c));
      q=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    const v=[a,b,c,d,e,f,g,q];
    for(let i=0;i<8;i++) h[i]+=v[i];
  }
  return Array.from(h,n=>n.toString(16).padStart(8,'0')).join('');
}

const MAX_CHARS = 3*1024*1024, MAX_RECORDS = 25000, MAX_REFS = 30000;
const bomFields=['ref','part','footprint'], cplFields=['ref','x','y','side','angle'];
// Aliases identify columns, never coordinate units or assembly conventions.
const aliases = {
  ref:['ref','designator','refdes','reference'], part:['part','mpn','lcsc'],
  footprint:['footprint','package'], x:['x','mid x','posx'], y:['y','mid y','posy'],
  side:['side','layer'], angle:['angle','rotation','rot']
};
const norm = a => ((a%360)+360)%360;
const rad = a => a*Math.PI/180, deg = a => a*180/Math.PI;
const length = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const moduloDelta = (a,b) => norm(b-a+180)-180;
const EPS=1e-8;
const finite = n => typeof n === 'number' && Number.isFinite(n);

function parseCSV(text,name,keys) {
  if(typeof text !== 'string' || !text.trim() || text.length>MAX_CHARS)
    throw Error(name+': expected CSV text, up to 3 Mi characters');
  const s=text.replace(/^\uFEFF/,'');
  let cols=[],header=null,record=[],value='',state='start',line=1,start=1,records=[];
  const fail = msg => { throw Error(name+':'+line+': '+msg); };
  const field = () => {
    if(record.length>=96 || value.length>32768) fail('too many columns or field exceeds 32768 characters');
    record.push(value); value='';state='start';
  };
  const finish = () => {
    field();
    if(record.length===1 && !record[0].trim()){record=[];return;}
    if(!header) {
      header=record.map(k=>k.trim().toLowerCase());
      if(new Set(header).size!==header.length) fail('duplicate CSV column name');
      cols=keys.map(k=>{
        const exact=header.indexOf(k);
        if(exact!==-1)return exact;
        const hits=aliases[k].map(a=>header.indexOf(a)).filter(i=>i!==-1);
        if(hits.length>1)fail('ambiguous aliases for '+k+'; explicitly rename the intended column to '+k);
        return hits[0]??-1;
      });
      if(cols.includes(-1)) fail('required columns: '+keys.join(','));
    } else {
      if(record.length!==header.length) fail('field count differs from header');
      if(records.length>=MAX_RECORDS) fail('more than 25000 records; split the assembly');
      const row={line:start};
      keys.forEach((k,i)=>{row[k]=record[cols[i]].trim();});
      if(!row.ref) fail('empty ref: cannot associate record with a designator');
      records.push(row);
    }
    record=[];
  };
  for(let i=0;i<s.length;i++){
    const ch=s[i];
    if(state==='quoted'){
      if(ch==='"'){
        if(s[i+1]==='"'){value+='"';i++;}
        else state='closed';
      } else {
        value+=ch;
        if(ch==='\n'||(ch==='\r' && s[i+1]!=='\n'))line++;
      }
      continue;
    }
    if(ch===','){field();continue;}
    if(ch==='\r'||ch==='\n'){
      finish(); if(ch==='\r' && s[i+1]==='\n')i++;
      line++;start=line;continue;
    }
    if(ch==='"' && state==='start'){state='quoted';continue;}
    if(state==='closed' || ch==='"')fail('invalid quote in CSV field');
    state='plain';value+=ch;
  }
  if(state==='quoted')fail('unterminated quoted field');
  if(value || record.length || state==='closed')finish();
  if(!header) fail('missing CSV header');
  return records;
}

function numeric(s) {
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return null;
  const n=Number(s);
  return Number.isFinite(n) && Math.abs(n)<=1e9 ? n : null;
}

function revision(rev,label) {
  if(!rev || typeof rev!=='object')throw Error(label+': expected revision');
  if(!['mm','in'].includes(rev.unit))throw Error(label+': declare unit mm or in');
  if(!['top','bottom'].includes(rev.bottomView))throw Error(label+': declare bottomView top or bottom');
  const lines=new Map();
  function group(ref) {
    if(ref.length>256 || /[\x00-\x1f]/.test(ref))throw Error(label+': invalid designator');
    if(!lines.has(ref)) {
      if(lines.size>=MAX_REFS)throw Error(label+': too many distinct designators');
      lines.set(ref,{bom:[],cpl:[]});
    }
    return lines.get(ref);
  }
  let slots=0, evidenceChars=0;
  for(const row of parseCSV(rev.bom,label+'.bom',bomFields)) {
    const refs=row.ref.split(/[\s,;]+/).filter(Boolean);
    if(!refs.length||refs.length>1024)throw Error(label+'.bom:'+row.line+': empty or excessive grouped ref list');
    if((slots+=refs.length)>MAX_RECORDS*2)throw Error(label+'.bom: expanded BOM has more than 50000 entries');
    evidenceChars+=refs.length*(row.ref.length+row.part.length+row.footprint.length+120);
    if(evidenceChars>12*1024*1024)throw Error(label+'.bom: repeated grouped evidence exceeds the review limit; split the assembly');
    for(const ref of refs)group(ref).bom.push(row);
  }
  for(const row of parseCSV(rev.cpl,label+'.cpl',cplFields)){
    if(/[\s,;]/.test(row.ref))throw Error(label+'.cpl:'+row.line+': each placement must specify exactly one ref');
    group(row.ref).cpl.push(row);
  }
  const parts=new Map();
  for(const [ref,source] of lines){
    const bom=source.bom.length===1 ? source.bom[0] : null;
    const cpl=source.cpl.length===1 ? source.cpl[0] : null;
    const issues=[];
    if(/[?*]/.test(ref))issues.push('Placeholder designator; stable identity is not established');
    for(const k of ['bom','cpl']){
      if(!source[k].length)issues.push('Missing '+k.toUpperCase()+' record');
      else if(source[k].length>1)issues.push('Duplicate '+k.toUpperCase()+' records ('+source[k].length+')');
    }
    if(bom && (!bom.part || !bom.footprint))issues.push('Empty part or footprint');
    if(bom && /^(?:do not (?:place|populate|fit)|dnp|dnf|dnl|not fitted)$/i.test(bom.part))
      issues.push('Non-placement marker in part field; verify assembly scope manually');
    let x=null,y=null,angle=null,side=null,poseOK=false;
    if(cpl){
      x=numeric(cpl.x);y=numeric(cpl.y);angle=numeric(cpl.angle);side=cpl.side.toLowerCase();
      if(x===null || y===null || angle===null)issues.push('Invalid CPL number (finite decimal required)');
      if(!['top','bottom'].includes(side)){issues.push('Unrecognized CPL side');side=null;}
      poseOK=x!==null&&y!==null&&angle!==null&&side!==null;
      const scale=rev.unit==='in'?25.4:1;
      if(x!==null)x*=scale;
      if(y!==null)y*=scale;
      if(side==='bottom'&&rev.bottomView==='bottom'){
        if(x!==null)x=-x;
        if(angle!==null)angle=180-angle;
      }
      if(angle!==null)angle=norm(angle);
    }
    parts.set(ref,{ref,x,y,angle,side,part:bom?.part??null,footprint:bom?.footprint??null,
      bomLine:bom?.line??null,cplLine:cpl?.line??null,alignedX:null,alignedY:null,alignedAngle:null,
      poseOK,issues,source});
  }
  return parts;
}

function transformed(p,m){
  return {x:m.cos*p.x-m.sin*p.y+m.tx,y:m.sin*p.x+m.cos*p.y+m.ty};
}
function registration(base,cand,anchors,checkpoint,tol) {
  const m={ok:false,reason:'',anchors:[...anchors],checkpoint,rotation:null,tx:null,ty:null,
    anchorError:null,checkpointError:null,anchorSpanBefore:null,anchorSpanAfter:null,scale:1};
  const fail = msg => ({...m,reason:msg});
  if(anchors.length!==2 || new Set([...anchors,checkpoint].filter(Boolean)).size!==3 ||
     !checkpoint || anchors.some(v=>!v))return fail('Provide two distinct anchors and a separate checkpoint');
  const bp=[],cp=[];
  for(const ref of [...anchors,checkpoint]){
    if(/[?*]/.test(ref))return fail(ref+': placeholder designator cannot establish registration identity');
    const b=base.get(ref),c=cand.get(ref);
    if(!b?.poseOK || !c?.poseOK)return fail(ref+': missing, duplicated, or invalid placement for registration');
    if(b.side!==c.side)return fail(ref+': registration marker changed side');
    bp.push(b);cp.push(c);
  }
  const [b1,b2,b3]=bp,[c1,c2,c3]=cp;
  const bs=length(b1,b2),cs=length(c1,c2);
  m.anchorSpanBefore=bs;m.anchorSpanAfter=cs;
  if(Math.min(bs,cs)<=Math.max(2*tol,EPS))return fail('Anchor pair is coincident or too close for the tolerance');
  if(Math.abs(bs-cs)>tol+EPS)return fail('Anchor spacing differs beyond tolerance; scaling is not permitted');
  const altitude=(a,b,c)=>Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/length(a,b);
  if(Math.min(altitude(b1,b2,b3),altitude(c1,c2,c3))<=Math.max(2*tol,EPS))
    return fail('Checkpoint is on or too near the anchor line; cannot distinguish a reflection');
  const r=Math.atan2(b2.y-b1.y,b2.x-b1.x)-Math.atan2(c2.y-c1.y,c2.x-c1.x);
  m.cos=Math.cos(r);m.sin=Math.sin(r);m.rotation=moduloDelta(0,deg(r));
  const cx=(c1.x+c2.x)/2,cy=(c1.y+c2.y)/2;
  m.tx=(b1.x+b2.x)/2-(m.cos*cx-m.sin*cy);m.ty=(b1.y+b2.y)/2-(m.sin*cx+m.cos*cy);
  m.anchorError=Math.max(length(b1,transformed(c1,m)),length(b2,transformed(c2,m)));
  m.checkpointError=length(b3,transformed(c3,m));
  if(m.anchorError>tol+EPS||m.checkpointError>tol+EPS)
    return fail('Independent checkpoint or anchor residual exceeds tolerance; no overlay authorized');
  m.ok=true;m.reason='Rigid rotation + translation; independent checkpoint passed';return m;
}

function snapshot(p,baseline,m) {
  if(!p)return null;
  const {poseOK,issues,source,...v}=p;
  if(poseOK && (baseline||m.ok)){
    const v2=baseline?p:transformed(p,m);
    v.alignedX=v2.x;v.alignedY=v2.y;v.alignedAngle=baseline?p.angle:norm(p.angle+m.rotation);
  }
  return v;
}
function sourceFor(p){
  return p ? p.source : {bom:[],cpl:[]};
}

/**
 * A blocked registration deliberately blocks every disposition, including
 * apparent additions/removals. Identity fields remain inspectable; quantities
 * or manufacturing corrections are never inferred.
 */
export function analyze(input) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Expected a PCB reorder case object');
  const {baseline,candidate,tolerance:tol}=input;
  const at=input.angleTolerance??0.1;
  if(!finite(tol)||tol<0||!finite(at)||at<0||at>180)throw Error('Declare tolerance in mm (>=0) and optional angleTolerance in degrees (0–180)');
  const anchors=input.anchors??[], checkpoint=input.checkpoint??'';
  if(!Array.isArray(anchors)||anchors.length>8||anchors.some(v=>typeof v!=='string'||v.length>256)||
     typeof checkpoint!=='string'||checkpoint.length>256)throw Error('anchors must be designators and checkpoint a designator string');
  if(input.title!==undefined&&(typeof input.title!=='string'||input.title.length>2048))throw Error('Invalid case title');
  const base=revision(baseline,'baseline'),cand=revision(candidate,'candidate');
  const alignment=registration(base,cand,anchors,checkpoint,tol);
  const revisionHash=rev=>({bom:sha256(rev.bom),cpl:sha256(rev.cpl),unit:rev.unit,bottomView:rev.bottomView});
  const fingerprints={baseline:revisionHash(baseline),candidate:revisionHash(candidate)};
  const auditId=sha256(JSON.stringify(['pcb-reorder-v1',input.title??'',fingerprints,anchors,checkpoint,tol,at]));
  const rows=[],counts={same:0,changed:0,blocked:0,added:0,removed:0};
  const refs=[...new Set([...base.keys(),...cand.keys()])].sort();
  for(const ref of refs){
    const p=base.get(ref),q=cand.get(ref);
    const before=snapshot(p,true,alignment),after=snapshot(q,false,alignment);
    const changes=[],reasons=[];
    for(const [label,part] of [['baseline',p],['candidate',q]])
      if(part)for(const i of part.issues)reasons.push(label+': '+i);
    if(!alignment.ok)reasons.push('Registration: '+alignment.reason);
    let distanceMm=null,rotationDeltaDeg=null,status;
    if(before&&after){
      for(const key of ['part','footprint','side'])
        if(before[key]!==null && after[key]!==null && before[key]!==after[key])changes.push(key);
      if(before.alignedX!==null && after.alignedX!==null){
        distanceMm=Math.hypot(after.alignedX-before.alignedX,after.alignedY-before.alignedY);
        rotationDeltaDeg=moduloDelta(before.alignedAngle,after.alignedAngle);
        if(distanceMm>tol+EPS)changes.push('position');
        if(Math.abs(rotationDeltaDeg)>at+EPS)changes.push('rotation');
      }
    }
    status=reasons.length?'blocked':!before?'added':!after?'removed':changes.length?'changed':'same';
    counts[status]++;
    const evidence={baseline:sourceFor(p),candidate:sourceFor(q),distanceMm,rotationDeltaDeg,reasons,
      role:anchors.includes(ref)?'anchor':ref===checkpoint?'checkpoint':'component'};
    rows.push({id:sha256(JSON.stringify([auditId,ref])),ref,status,changes,before,after,evidence});
  }
  return {auditId,title:input.title??'',alignment,fingerprints,tolerance:tol,angleTolerance:at,counts,rows};
}
