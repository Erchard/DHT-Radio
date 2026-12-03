import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@axycode/radio-types': path.resolve(repoRoot, 'packages/radio-types/src/index.ts'),
      '@axycode/policy-ports': path.resolve(repoRoot, 'packages/policy-ports/src/index.ts'),
      '@axycode/radio-core/styles.css': path.resolve(
        repoRoot,
        'packages/radio-core/src/styles/index.css'
      ),
      '@axycode/radio-core': path.resolve(repoRoot, 'packages/radio-core/src/index.ts'),
    },
  },
  optimizeDeps: {
    exclude: ['@axycode/radio-core', '@axycode/radio-types', '@axycode/policy-ports'],
  },
  server: {
    fs: { allow: [repoRoot] },
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
  build: {
    // Site root = commercial RadioApp (axygate.com/)
    outDir: path.resolve(repoRoot, 'dist'),
    emptyOutDir: true,
  },
});
