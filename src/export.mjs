// Spreadsheet-oriented evidence export shared by the browser and CLI.
// JSON remains the lossless format for full precision and unescaped text.
const number = n => typeof n === 'number' && Number.isFinite(n) ? String(Number(n.toFixed(3))) : '—';

function cell(value) {
  let text = String(value ?? '');
  if (/^[=+@-]/.test(text.trimStart()) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

/** Export every reference; optional browser decisions retain the existing schema. */
export function csvEvidence(report, decisions = {}) {
  const rows = [['row_id', 'ref', 'finding', 'changes', 'accepted_part', 'candidate_part',
    'distance_mm', 'rotation_delta_deg', 'reason', 'decision', 'reviewer', 'note', 'audit_id', 'evidence_json']];
  for (const row of report.rows) {
    const decision = decisions[row.id] || {};
    rows.push([row.id, row.ref, row.status, row.changes.join(';'), row.before?.part, row.after?.part,
      number(row.evidence.distanceMm), number(row.evidence.rotationDeltaDeg), row.evidence.reasons.join(';'),
      decision.state, decision.reviewer, decision.note, report.auditId, JSON.stringify(row.evidence)]);
  }
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}
