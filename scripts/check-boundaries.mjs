/**
 * Enforce monorepo dependency direction:
 * - packages/radio-* must never import apps/*, services/*, LiveKit, HC modules
 * - apps/free must never import HC / commercial / services / LiveKit
 * - packages/hc-* must not import radio-core faceplate/mesh
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const violations = [];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === '.next' ||
      entry.name === 'out' ||
      entry.name === 'vendor'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs|go)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function rel(p) {
  return path.relative(root, p).replace(/\\/g, '/');
}

function checkFile(file, rules) {
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/\bfrom\s+['"]|import\s*\(|require\s*\(|^\s*import\s+"/.test(line)) continue;
    for (const rule of rules) {
      if (rule.pattern.test(line)) {
        violations.push(`${rel(file)}:${i + 1}: ${rule.message} :: ${line.trim()}`);
      }
    }
  }
}

const radioPkgRoots = ['radio-types', 'radio-core', 'policy-ports'].map((n) =>
  path.join(root, 'packages', n)
);
for (const pkgRoot of radioPkgRoots) {
  for (const file of walk(pkgRoot)) {
    checkFile(file, [
      {
        pattern: /apps\/(free|commercial|hc)|@axycode\/(commercial|hc)|services\//,
        message: 'radio packages must not import HC/commercial apps or services',
      },
      {
        pattern: /livekit|moderatedPolicy|createModeratedPolicy|@axycode\/hc-/,
        message: 'radio packages must not reference LiveKit or HC modules',
      },
    ]);
  }
}

for (const file of walk(path.join(root, 'apps', 'free'))) {
  checkFile(file, [
    {
      pattern:
        /apps\/(commercial|hc)|@axycode\/(commercial|hc|hc-ui|hc-contracts)|services\/|livekit|moderatedPolicy|createModeratedPolicy/,
      message: 'apps/free must not import HC/commercial/services/LiveKit',
    },
  ]);
}

const hcUi = path.join(root, 'packages', 'hc-ui');
const hcContracts = path.join(root, 'packages', 'hc-contracts');
for (const pkgRoot of [hcUi, hcContracts]) {
  for (const file of walk(pkgRoot)) {
    checkFile(file, [
      {
        pattern: /@axycode\/radio-core|RadioApp|DecentralizedRadioMesh|radioAudioEngine/,
        message: 'HC packages must not import Free radio faceplate/mesh',
      },
    ]);
  }
}

if (violations.length) {
  console.error('Boundary check failed:\n' + violations.map((v) => `  - ${v}`).join('\n'));
  process.exit(1);
}

console.log('Boundary check passed (free ↛ HC; radio ↛ services; HC ↛ RadioApp).');
