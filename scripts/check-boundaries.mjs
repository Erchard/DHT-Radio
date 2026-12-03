/**
 * Enforce monorepo dependency direction:
 * - packages/* must never import from apps/*
 * - apps/free must never import from apps/commercial
 * - packages/radio-core must stay policy-implementation free (no moderatedPolicy)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const violations = [];

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'dist-commercial') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) files.push(full);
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
    if (!/\bfrom\s+['"]|import\s*\(|require\s*\(/.test(line)) continue;
    for (const rule of rules) {
      if (rule.pattern.test(line)) {
        violations.push(`${rel(file)}:${i + 1}: ${rule.message} :: ${line.trim()}`);
      }
    }
  }
}

const packageFiles = walk(path.join(root, 'packages'));
for (const file of packageFiles) {
  checkFile(file, [
    {
      pattern: /apps\/(free|commercial)/,
      message: 'packages must not import apps/*',
    },
    {
      pattern: /moderatedPolicy|createModeratedPolicy/,
      message: 'packages must not reference commercial moderation adapters',
    },
  ]);
}

const freeFiles = walk(path.join(root, 'apps', 'free'));
for (const file of freeFiles) {
  checkFile(file, [
    {
      pattern: /apps\/commercial|@axycode\/commercial|createModeratedPolicy|moderatedPolicy/,
      message: 'apps/free must not import commercial policy',
    },
  ]);
}

if (violations.length) {
  console.error('Boundary check failed:\n' + violations.map((v) => `  - ${v}`).join('\n'));
  process.exit(1);
}

console.log('Boundary check passed (packages ↛ apps; free ↛ commercial).');
