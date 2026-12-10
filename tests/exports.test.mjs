import test from 'node:test';
import assert from 'node:assert/strict';
import { csvEvidence } from '../src/export.mjs';

const header = '\uFEFF"row_id","ref","finding","changes","accepted_part","candidate_part","distance_mm","rotation_delta_deg","reason","decision","reviewer","note","audit_id","evidence_json"';
const fixture = () => ({
  auditId: 'audit',
  rows: [{
    id: 'row', ref: 'R1', status: 'changed', changes: ['part', 'rotation'],
    before: { part: 'Old, "part"' }, after: { part: '=SUM(1,2)' },
    evidence: { distanceMm: 0.12345, rotationDeltaDeg: -90.12345, reasons: [] }
  }]
});

test('CSV retains the browser schema, quoting, decisions, BOM and full evidence precision', () => {
  const report = fixture();
  const decisions = { row: { state: 'hold', reviewer: 'Lin, "QA"', note: 'First line\r\n第二行' } };
  const original = structuredClone({ report, decisions });
  const expected = header + '\r\n' +
    '"row","R1","changed","part;rotation","Old, ""part""","\'=SUM(1,2)","0.123","\'-90.123","","hold","Lin, ""QA""","First line\r\n第二行","audit","{""distanceMm"":0.12345,""rotationDeltaDeg"":-90.12345,""reasons"":[]}"';
  assert.equal(csvEvidence(report, decisions), expected);
  assert.deepEqual({ report, decisions }, original);
});

test('CSV handles absent revision fields, blocked reasons, and missing metrics', () => {
  const report = {
    auditId: 'audit',
    rows: [{ id: 'row', ref: 'C9', status: 'blocked', changes: [], before: null, after: null,
      evidence: { distanceMm: null, rotationDeltaDeg: null, reasons: ['Missing CPL', 'Manual check'] } }]
  };
  const expected = header + '\r\n' +
    '"row","C9","blocked","","","","—","—","Missing CPL;Manual check","","","","audit","{""distanceMm"":null,""rotationDeltaDeg"":null,""reasons"":[""Missing CPL"",""Manual check""]}"';
  assert.equal(csvEvidence(report), expected);
  assert.equal(csvEvidence({ auditId: 'empty', rows: [] }), header);
});

test('CSV neutralizes spreadsheet formula prefixes, including whitespace and line controls', () => {
  for (const text of ['=1+1', '+1', '-1', '@SUM(A1)', '  =1', '\tplain', '\rplain', '\nplain', '\uFEFF=1']) {
    const report = fixture();
    report.rows[0].after.part = text;
    const csv = csvEvidence(report, { row: { note: text } });
    assert.ok(csv.includes('"\'' + text + '"'), JSON.stringify(text));
    assert.equal(csv.split('"\'' + text + '"').length - 1, 2, 'both part and note are guarded');
  }
});
