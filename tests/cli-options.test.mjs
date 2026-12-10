import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { csvEvidence } from '../src/export.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const example = readFileSync(new URL('../examples/case.json', import.meta.url), 'utf8');
function workspace(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pcb CLI '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'case.json'), example);
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {
    cwd: dir, encoding: 'utf8', timeout: 10000, windowsHide: true
  });
  return { dir, run };
}

test('missing --out values cannot swallow flags or silently fall back to stdout', t => {
  const { dir, run } = workspace(t);
  for (const values of [[], [''], ['--fail-on-findings'], ['--format', 'csv'], ['--out', 'second.json']]) {
    const result = run('audit', 'case.json', '--out', ...values);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Missing output path for --out/);
    assert.deepEqual(readdirSync(dir), ['case.json'], 'invalid arguments must not create files');
  }
  assert.equal(readFileSync(path.join(dir, 'case.json'), 'utf8'), example);
  assert.equal(run('audit', 'case.json', '--fail-on-findings').status, 3);
});

test('JSON stays the default and CSV stdout includes every reference with blank decisions', t => {
  const { run } = workspace(t);
  const json = run('audit', 'case.json');
  const explicit = run('audit', 'case.json', '--format', 'json');
  assert.equal(json.status, 0, json.stderr);
  assert.equal(explicit.status, 0, explicit.stderr);
  assert.equal(explicit.stdout, json.stdout);
  const report = JSON.parse(json.stdout);
  assert.deepEqual(report.counts, { same: 5, changed: 4, blocked: 1, added: 1, removed: 1 });
  const csv = run('audit', 'case.json', '--format', 'csv');
  assert.equal(csv.status, 0, csv.stderr);
  assert.equal(csv.stdout, csvEvidence(report));
  assert.equal(csv.stdout.split('\r\n').length, 13);
  for (const row of report.rows) assert.ok(csv.stdout.includes('"' + row.id + '","' + row.ref + '"'));
  assert.ok(csv.stdout.includes(',"","","","' + report.auditId + '"'), 'no CLI reviewer decisions');
  assert.match(run('--help').stdout, /--format json\|csv/);
});

test('CSV output preserves findings exit codes and exclusive file creation', t => {
  const { dir, run } = workspace(t);
  const output = 'ledger with spaces.csv';
  const result = run('audit', 'case.json', '--fail-on-findings', '--format', 'csv', '--out', output);
  assert.equal(result.status, 3, result.stderr);
  assert.equal(result.stdout, '');
  const bytes = readFileSync(path.join(dir, output));
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.match(bytes.toString('utf8'), /"C9","blocked"/);
  assert.equal(run('audit', 'case.json', '--format', 'csv', '--out', output).status, 2);
  assert.deepEqual(readFileSync(path.join(dir, output)), bytes);
  const optionLikePath = run('audit', 'case.json', '--format', 'csv', '--out', '--ledger.csv');
  assert.equal(optionLikePath.status, 0, optionLikePath.stderr);
  assert.deepEqual(readFileSync(path.join(dir, '--ledger.csv')), bytes);

  const same = JSON.parse(example);
  same.candidate = structuredClone(same.baseline);
  writeFileSync(path.join(dir, 'same.json'), JSON.stringify(same));
  const clean = run('audit', 'same.json', '--format', 'csv', '--fail-on-findings');
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /"FID1","same"/);
  same.checkpoint = same.anchors[0];
  writeFileSync(path.join(dir, 'blocked.json'), JSON.stringify(same));
  const blocked = run('audit', 'blocked.json', '--format', 'csv', '--fail-on-findings');
  assert.equal(blocked.status, 3, blocked.stderr);
  assert.match(blocked.stdout, /"FID1","blocked"/);
});

test('invalid output formats fail before writing a report', t => {
  const { dir, run } = workspace(t);
  for (const options of [['--format'], ['--format', ''], ['--format', 'xml'],
    ['--format', '--fail-on-findings'], ['--format', 'csv', '--format', 'json']]) {
    const result = run('audit', 'case.json', '--out', 'ledger.csv', ...options);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.deepEqual(readdirSync(dir), ['case.json']);
  }
});
