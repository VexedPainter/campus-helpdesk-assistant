import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(appDir, '..');
const packDir = path.join(appDir, '.pack');

fs.mkdirSync(packDir, { recursive: true });

for (const entry of fs.readdirSync(packDir)) {
  if (entry.endsWith('.tgz')) {
    fs.unlinkSync(path.join(packDir, entry));
  }
}

execSync(`npm pack --pack-destination "${packDir}"`, { cwd: rootDir, stdio: 'pipe' });

const tgz = fs.readdirSync(packDir).find((f) => f.startsWith('jks-engine-') && f.endsWith('.tgz'));
if (!tgz) {
  throw new Error('Failed to pack jks-engine tarball into .pack/');
}

const target = path.join(packDir, 'jks-engine.tgz');
fs.renameSync(path.join(packDir, tgz), target);
console.log(`Packed ${target}`);
