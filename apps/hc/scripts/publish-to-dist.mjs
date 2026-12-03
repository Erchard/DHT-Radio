import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const outDir = path.resolve(__dirname, '../out');
const distHcDir = path.resolve(repoRoot, 'dist/hc');

if (!fs.existsSync(outDir)) {
  console.error('Next export output missing:', outDir);
  process.exit(1);
}

fs.rmSync(distHcDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(distHcDir), { recursive: true });
fs.cpSync(outDir, distHcDir, { recursive: true });

console.log('Published HC export to dist/hc/ (left commercial root + dist/free intact).');
