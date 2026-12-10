import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('offline lint discovers nested scripts and rejects invalid JavaScript and JSON', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pcb lint '));
  const lint = path.join(root, 'tools', 'lint.mjs');
  try {
    mkdirSync(path.dirname(lint));
    mkdirSync(path.join(root, 'tests', 'nested'), { recursive: true });
    copyFileSync(fileURLToPath(new URL('../tools/lint.mjs', import.meta.url)), lint);
    const script = path.join(root, 'tests', 'nested', 'fixture.cjs');
    const config = path.join(root, 'package.json');
    const run = () => spawnSync(process.execPath, [lint], { cwd: tmpdir(), encoding: 'utf8' });

    writeFileSync(script, 'const value = 1;\n');
    writeFileSync(config, '{}\n');
    const valid = run();
    assert.equal(valid.status, 0, valid.stderr);

    writeFileSync(script, 'const value = ;\n');
    const invalidScript = run();
    assert.equal(invalidScript.status, 1, invalidScript.stderr);
    assert.match(invalidScript.stderr, /fixture\.cjs/);

    writeFileSync(script, 'const value = 1;\n');
    writeFileSync(config, '{ invalid }\n');
    const invalidJSON = run();
    assert.equal(invalidJSON.status, 1, invalidJSON.stderr);
    assert.match(invalidJSON.stderr, /package\.json/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
