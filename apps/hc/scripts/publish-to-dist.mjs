import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const outDir = path.resolve(__dirname, '../out');
const distDir = path.resolve(repoRoot, 'dist');
const freeBackup = path.resolve(repoRoot, '.free-dist-backup');

if (!fs.existsSync(outDir)) {
  console.error('Next export output missing:', outDir);
  process.exit(1);
}

const freeDir = path.join(distDir, 'free');
if (fs.existsSync(freeDir)) {
  fs.rmSync(freeBackup, { recursive: true, force: true });
  fs.cpSync(freeDir, freeBackup, { recursive: true });
}

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });
fs.cpSync(outDir, distDir, { recursive: true });

if (fs.existsSync(freeBackup)) {
  fs.cpSync(freeBackup, path.join(distDir, 'free'), { recursive: true });
  fs.rmSync(freeBackup, { recursive: true, force: true });
}

console.log('Published HC export to dist/ (preserved dist/free if present).');
