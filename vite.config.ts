import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** يولّد قائمة الملفات للتخزين دون إنترنت ويحدّث إصدار عامل الخدمة بعد كل بناء */
function precacheManifest(): Plugin {
  let outDir = 'dist';
  return {
    name: 'arshifi-precache',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const files: string[] = [];
      const walk = (d: string) => {
        for (const f of readdirSync(d)) {
          const p = join(d, f);
          if (statSync(p).isDirectory()) walk(p); else files.push(relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      const isOcr = (f: string) => f.startsWith('vendor/tesseract') || f.startsWith('tessdata/');
      const skip = (f: string) => f === 'sw.js' || f === 'precache-manifest.json' || f.endsWith('.map');
      const app = files.filter(f => !isOcr(f) && !skip(f));
      // نواة OCR: نسختا SIMD/بدون SIMD للنموذج LSTM فقط (المستخدم في التطبيق)
      const ocr = files.filter(f => isOcr(f) && (!f.startsWith('vendor/tesseract-core/') || /lstm\.wasm\.js$/.test(f)));
      const version = Date.now().toString(36);
      writeFileSync(join(outDir, 'precache-manifest.json'), JSON.stringify({ version, files: app, ocr }, null, 1));
      const swPath = join(outDir, 'sw.js');
      writeFileSync(swPath, readFileSync(swPath, 'utf8').replace("const VERSION = 'arshifi-v1';", `const VERSION = 'arshifi-${version}';`));
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE || '/',
  plugins: [react(), precacheManifest()],
  build: {
    target: ['es2022', 'safari15.4', 'chrome100'],
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  server: { host: true },
});
