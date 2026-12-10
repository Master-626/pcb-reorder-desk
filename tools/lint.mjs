import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep the offline check independent of npm installation and browser tooling.
const root = fileURLToPath(new URL('../', import.meta.url));
const ignored = new Set(['.git', 'node_modules', 'dist', 'test-results', 'coverage', '__pycache__']);
const extensions = new Set(['.js', '.mjs', '.cjs', '.json']);

async function sourceFiles(directory) {
  const files = [];
  const entries = (await readdir(directory, { withFileTypes: true }))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory() && !ignored.has(entry.name)) files.push(...await sourceFiles(file));
    else if (entry.isFile() && extensions.has(path.extname(entry.name))) files.push(file);
  }
  return files;
}

let failures = 0;
const files = await sourceFiles(root);
for (const file of files) {
  if (path.extname(file) === '.json') {
    try {
      JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      console.error(`${path.relative(root, file)}: ${error.message}`);
      failures++;
    }
    continue;
  }
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    console.error(`${path.relative(root, file)}: syntax check failed`);
    console.error(result.error?.message || result.stderr || result.stdout || `Node exited with ${result.signal ?? result.status}`);
    failures++;
  }
}
console.log(`Checked ${files.length} JavaScript/JSON files; ${failures} failure(s).`);
if (failures) process.exitCode = 1;
