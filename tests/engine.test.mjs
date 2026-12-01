import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {analyze,sha256} from '../src/engine.mjs';

const file=new URL('../examples/case.json',import.meta.url);
const sample=()=>JSON.parse(readFileSync(file,'utf8'));
const by=(r,ref)=>r.rows.find(x=>x.ref===ref);
function identical() {
  const rev={unit:'mm',bottomView:'top',
    bom:'ref,part,footprint\n"F1,F2,F3",Mark,Pad\nR1,R-1K,0603\nU1,Driver,QFN\n',
    cpl:'ref,x,y,side,angle\nF1,0,0,top,0\nF2,10,0,top,0\nF3,2,10,top,0\nR1,6,4,top,0\nU1,-5,7,bottom,30\n'};
  return {title:'Comparator control',baseline:rev,candidate:{...rev},anchors:['F1','F2'],checkpoint:'F3',tolerance:0.1};
}

test('SHA-256 agrees with independent implementation, including block boundaries and Unicode',()=>{
  for(const s of ['', 'abc', 'A'.repeat(55), 'B'.repeat(56),'C'.repeat(64),'🙂'.repeat(35000)])
    assert.equal(sha256(s),createHash('sha256').update(s).digest('hex'));
});

test('published synthetic case: all expected dispositions and independent transform',()=>{
  const r=analyze(sample());
  assert.deepEqual(r.counts,{same:5,changed:4,blocked:1,added:1,removed:1});
  assert.ok(r.alignment.ok);
  assert.equal(r.alignment.scale,1);
  assert.equal(r.alignment.rotation,90);
  assert.ok(r.alignment.checkpointError<1e-6);
  assert.deepEqual(by(r,'C1').changes,['footprint','position']);
  assert.deepEqual(by(r,'D2').changes,['rotation']);
  assert.deepEqual(by(r,'R1').changes,['part']);
  assert.deepEqual(by(r,'U1').changes,['side']);
  assert.equal(by(r,'R8').after,null);
  assert.equal(by(r,'TP2').before,null);
  assert.equal(by(r,'C9').status,'blocked');
  assert.match(by(r,'C9').evidence.reasons.join('/'),/Missing CPL/);
});

test('both views: explicit bottom mirror and coherent angle transform, top rows unchanged',()=>{
  const d=identical();
  d.candidate.bottomView='bottom';
  d.candidate.cpl=d.candidate.cpl.replace('U1,-5,7,bottom,30','U1,5,7,bottom,150');
  let r=analyze(d);
  assert.equal(r.counts.same,5);
  const obj=by(r,'U1');
  assert.equal(obj.after.x,-5);
  assert.equal(obj.after.alignedX,-5);
  assert.equal(obj.evidence.candidate.cpl[0].x,'5');
  assert.equal(obj.evidence.candidate.cpl[0].angle,'150');
  d.candidate.bottomView='top';
  r=analyze(d);
  assert.deepEqual(by(r,'U1').changes,['position','rotation']);
});

test('0/360 equal, shortest angle across wrap, independent angular tolerance',()=>{
  const d=identical();d.baseline.cpl=d.baseline.cpl.replace('R1,6,4,top,0','R1,6,4,top,360');
  assert.equal(by(analyze(d),'R1').status,'same');
  d.baseline.cpl=d.baseline.cpl.replace('top,360','top,359.8');
  d.candidate.cpl=d.candidate.cpl.replace('R1,6,4,top,0','R1,6,4,top,0.1');
  assert.ok(Math.abs(by(analyze(d),'R1').evidence.rotationDeltaDeg-0.3)<1e-6);
  d.angleTolerance=0.31;
  assert.equal(by(analyze(d),'R1').status,'same');
});

test('declared inch values are converted before fit; wrong declaration cannot be fitted by scaling',()=>{
  const d=sample();
  let r=analyze(d);
  const reference=by(r,'D1');
  assert.equal(reference.status,'same');
  assert.ok(Math.hypot(reference.after.alignedX-11,reference.after.alignedY-9)<1e-6);
  d.candidate.unit='mm';r=analyze(d);
  assert.equal(r.alignment.ok,false);
  assert.match(r.alignment.reason,/scaling/);
  assert.ok(r.rows.every(x=>x.status==='blocked'));
});

test('translation-only and rotated transform criteria reject a wrong checkpoint, withhold candidate overlay',()=>{
  const d=identical();d.candidate.cpl=d.candidate.cpl.replace('F3,2,10','F3,2,-10');
  const r=analyze(d);
  assert.equal(r.alignment.ok,false);
  assert.equal(r.alignment.anchorError,0);
  assert.equal(r.alignment.checkpointError,20);
  assert.equal(by(r,'R1').after.alignedX,null);
  assert.equal(by(r,'R1').before.alignedX,6);
});

test('missing, coincident, collinear, duplicated and non-independent markers stop all dispositions',()=>{
  for(const edit of [
    d=>{d.anchors=[];},d=>{d.checkpoint='F1';},d=>{d.anchors=['F1','noSuch'];},
    d=>{d.candidate.cpl=d.candidate.cpl.replace('F2,10,0','F2,0,0');},
    d=>{d.candidate.cpl=d.candidate.cpl.replace('F3,2,10','F3,2,0');},
    d=>{d.candidate.cpl+='F3,2,10,top,0\n';},
    d=>{d.candidate.cpl=d.candidate.cpl.replace('F1,0,0,top','F1,0,0,bottom');}
  ]){
    const d=identical();edit(d);const r=analyze(d);
    assert.ok(!r.alignment.ok);assert.equal(r.rows.filter(x=>x.status==='blocked').length,r.rows.length);
  }
});

test('registration uses explicit unique CPL coordinates, not BOM guesses or footprint centroids',()=>{
  const d=identical();
  for(const r of [d.baseline,d.candidate])r.bom=r.bom.replace('"F1,F2,F3",Mark,Pad\n','');
  const out=analyze(d);
  assert.ok(out.alignment.ok);
  assert.equal(by(out,'F2').status,'blocked');
  assert.equal(by(out,'U1').status,'same');
});

test('join keeps grouped BOM source line and physical CSV line including embedded quotes/newlines',()=>{
  const d=identical();
  d.baseline.bom='\ufeffref,part,footprint\r\n"F1,F2; F3",Mark,Pad\r\nR1,"Part ""A""\nsection",0603\r\nU1,Driver,QFN\r\n';
  const r=analyze(d);
  assert.equal(by(r,'F3').before.bomLine,2);
  assert.equal(by(r,'R1').before.part,'Part "A"\nsection');
  assert.equal(by(r,'U1').before.bomLine,5);
  assert.equal(by(r,'F2').evidence.baseline.bom[0].ref,'F1,F2; F3');
});

test('ambiguous duplicates preserved by reference, not last-wins; other rows still independent',()=>{
  const d=identical();d.candidate.bom+='R1,R-4K7,0402\n';
  d.candidate.cpl+='U1,0,0,bottom,0\n';
  const r=analyze(d);
  for(const id of ['R1','U1'])assert.equal(by(r,id).status,'blocked');
  assert.deepEqual(by(r,'R1').evidence.candidate.bom.map(x=>x.line),[3,5]);
  assert.equal(by(r,'U1').after.x,null);
  assert.equal(by(r,'F1').status,'same');
});

test('manual or missing part and malformed pose do not appear unchanged',()=>{
  const d=identical();d.candidate.bom=d.candidate.bom.replace('R1,R-1K','R1,DO NOT PLACE');
  d.candidate.cpl=d.candidate.cpl.replace('U1,-5,7,bottom,30','U1,NaN,7,mystery,30');
  const r=analyze(d);assert.equal(by(r,'R1').status,'blocked');assert.equal(by(r,'U1').status,'blocked');
  assert.match(by(r,'R1').evidence.reasons.join(' '),/Non-placement/);
  assert.match(by(r,'U1').evidence.reasons.join(' '),/Invalid CPL number/);
});

test('recognized exact vendor headers and UTF8 BOM do not imply units or viewing convention',()=>{
  const d=identical();
  d.candidate.bom=d.candidate.bom.replace('ref,part,footprint','\ufeffDesignator,LCSC,Footprint');
  d.candidate.cpl=d.candidate.cpl.replace('ref,x,y,side,angle','Designator,Mid X,Mid Y,Layer,Rotation');
  assert.equal(analyze(d).counts.same,5);
  delete d.candidate.unit;
  assert.throws(()=>analyze(d),/declare unit/);
});

test('safely fail malformed CSV; allow re-run with the unmodified good pair',()=>{
  for(const bad of ['ref,x,y,side,x\n','ref,x,y,side\n','ref,x,y,side,angle\n"R1,1,2,top,0\n',
    'ref,x,y,side,angle\nR1,1,2,top,0,excess','ref,x,y,side,angle\n,1,2,top,0']) {
    const d=identical();d.candidate.cpl=bad;
    assert.throws(()=>analyze(d),/candidate.cpl/);
  }
  assert.equal(analyze(identical()).counts.same,5);
});

test('part replacement invalidates every old row key; inputs never mutated',()=>{
  const d=identical(),copy=JSON.stringify(d),old=analyze(d);
  assert.equal(JSON.stringify(d),copy);
  assert.deepEqual(analyze(d),old);
  d.candidate.bom=d.candidate.bom.replace('R-1K','R-2K');
  const fresh=analyze(d);
  assert.notEqual(fresh.auditId, old.auditId);
  assert.ok(fresh.rows.every(r=>r.id!==by(old,r.ref).id));
  assert.deepEqual(by(fresh,'R1').changes,['part']);
});

test('case rejects invalid conventions or tolerances instead of guessing inputs',()=>{
  for(const mutate of [d=>d.baseline.unit='mil',d=>d.candidate.bottomView='auto',d=>d.anchors=1,
    d=>d.tolerance=-1,d=>d.angleTolerance=NaN]){
    const d=identical();mutate(d);assert.throws(()=>analyze(d));
  }
});
