import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

test('loopback server serves the shared CSV module and keeps unrelated files private', { timeout: 15000 }, async t => {
  const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
  const proc = spawn(process.execPath, [cli, 'serve', '--port', '0'], {
    cwd: tmpdir(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true
  });
  t.after(async () => {
    if (proc.exitCode !== null || proc.signalCode !== null) return;
    const stopped = once(proc, 'exit');
    proc.kill();
    await stopped;
  });
  let errors = '';
  proc.stderr.on('data', bytes => { errors += bytes.toString(); });
  const lines = createInterface({ input: proc.stdout });
  let timer;
  const address = await new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('Server startup timed out: ' + errors)), 5000);
    proc.once('error', reject);
    proc.once('exit', () => reject(Error('Server exited before startup: ' + errors)));
    lines.on('line', line => {
      const found = line.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (found) resolve(found[0]);
    });
  }).finally(() => { clearTimeout(timer); lines.close(); });
  const response = await fetch(new URL('src/export.mjs', address), { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/javascript/);
  assert.equal(await response.text(), await readFile(new URL('../src/export.mjs', import.meta.url), 'utf8'));
  const blocked = await fetch(new URL('package.json', address), { signal: AbortSignal.timeout(5000) });
  assert.equal(blocked.status, 404);
});
