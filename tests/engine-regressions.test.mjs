import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../src/engine.mjs';

function markerCase(refs = ['F1', 'F2', 'F3'], component = 'R1') {
  const revision = {
    unit: 'mm',
    bottomView: 'top',
    bom: `ref,part,footprint\n"${refs.join(',')}",Mark,Pad\n${component},R-1K,0603\n`,
    cpl: `ref,x,y,side,angle\n${refs[0]},0,0,top,0\n${refs[1]},10,0,top,0\n${refs[2]},2,10,top,0\n${component},6,4,top,0\n`
  };
  return {
    baseline: revision,
    candidate: {...revision},
    anchors: refs.slice(0, 2),
    checkpoint: refs[2],
    tolerance: 0.1
  };
}

for (const wildcard of ['?', '*']) {
  for (const [index, role] of ['first anchor', 'second anchor', 'checkpoint'].entries()) {
    test(`a ${wildcard} placeholder cannot establish identity for the ${role}`, () => {
      const refs = ['F1', 'F2', 'F3'];
      refs[index] = `F${wildcard}`;
      const report = analyze(markerCase(refs));

      assert.equal(report.alignment.ok, false);
      assert.match(report.alignment.reason, /placeholder.*registration/i);
      assert.ok(report.rows.every(row => row.status === 'blocked'));
      assert.ok(report.rows.every(row => row.after.alignedX === null));
      const component = report.rows.find(row => row.ref === 'R1');
      assert.equal(component.before.alignedX, 6);
      assert.match(component.evidence.reasons.join(' '), /Registration:/);
    });
  }
}

test('a placeholder component outside the registration markers blocks only its own row', () => {
  const report = analyze(markerCase(undefined, 'R?'));

  assert.equal(report.alignment.ok, true);
  assert.deepEqual(report.counts, {same: 3, changed: 0, blocked: 1, added: 0, removed: 0});
  const component = report.rows.find(row => row.ref === 'R?');
  assert.equal(component.status, 'blocked');
  assert.match(component.evidence.reasons.join(' '), /Placeholder designator/);
});
