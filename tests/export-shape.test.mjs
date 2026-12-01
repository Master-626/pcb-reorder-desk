import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {analyze} from '../src/engine.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const makeCase = (bom, cpl, anchors, checkpoint) => {
  const rev={unit:'mm',bottomView:'top',bom,cpl};
  return {title:'Same-source import control',baseline:rev,candidate:{...rev},anchors,checkpoint,tolerance:0.02};
};

test('original grouped BOM, placement aliases and manual scope stay distinct', () => {
  const bom='\uFEFFComment,Designator,Footprint,LCSC\nBlue,"A1,A2,A3",Light:SMD,ITEM-17\nHand,X4,Socket,DO NOT PLACE\nSpare,X5,Socket,ITEM-8\n';
  const cpl='Designator,Val,Package,Mid X,Mid Y,Rotation,Layer\nA1,Blue,SMD,0,0,0,top\nA2,Blue,SMD,8,0,180,top\nA3,Blue,SMD,0,-3,90,top\nX4,Hand,Socket,7,-2,0,top\n';
  const out=analyze(makeCase(bom,cpl,['A1','A2'],'A3'));
  assert.equal(out.alignment.ok,true);
  assert.deepEqual(out.counts,{same:3,changed:0,blocked:2,added:0,removed:0});
  assert.equal(out.rows.find(r=>r.ref==='A3').before.bomLine,2);
  assert.ok(out.rows.find(r=>r.ref==='X4').evidence.reasons.some(x=>/marker|non-placement|manual/i.test(x)));
  assert.equal(out.fingerprints.baseline.bom,digest(Buffer.from(bom)));
});

// No network during tests. To opt in, place the two unchanged, individually
// downloaded CSV files in this directory. Paths/terms are in docs/export-check.md.
const location=process.env.PCB_DESK_TWOMES_DIR;
test('pinned upstream room sensor: same-source parser control, never a build approval', {skip:!location}, () => {
  const files=['BOM-TwomesRoomSensor.csv','CPL-TwomesRoomSensor.csv'].map(n=>join(location,n));
  const bytes=files.map(f=>readFileSync(f));
  const hashes=['246a46422863d66ecd645354e4284653dbbdfca28b0c31e012ef9bc30b254b3e',
                '2d5f929900faff9f4a28644e368402928295b1b1b3ad8d7ce0a2bda65333b6be'];
  assert.deepEqual(bytes.map(digest),hashes);
  const [bom,cpl]=bytes.map(b=>b.toString('utf8'));
  const a=analyze(makeCase(bom,cpl,['C1','C3'],'D2'));
  assert.equal(a.alignment.ok,true);
  assert.equal(a.alignment.checkpointError,0);
  assert.deepEqual(a.counts,{same:22,changed:0,blocked:16,added:0,removed:0});
  assert.equal(a.rows.length,38);
  assert.deepEqual([a.fingerprints.baseline.bom,a.fingerprints.baseline.cpl],hashes);
  assert.deepEqual(files.map(f=>digest(readFileSync(f))),hashes);
});
