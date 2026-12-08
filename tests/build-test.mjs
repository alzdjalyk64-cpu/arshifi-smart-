// بناء تجريبي محلي بـ esbuild (vite غير متاح دون إنترنت في بيئة الاختبار).
// الاختلافات عن بناء الإنتاج: tesseract.js ← جسر الاختبار، وخطوط fontsource ← بدائل فارغة.
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const require = createRequire('/opt/npm-tools/node_modules/');
const esbuild = require('esbuild');
const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'test-build');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
cpSync(join(root, 'public'), out, { recursive: true });
mkdirSync(join(out, 'vendor/pdfjs'), { recursive: true });
cpSync('/opt/npm-tools/node_modules/pdfjs-dist/build/pdf.worker.min.mjs', join(out, 'vendor/pdfjs/pdf.worker.min.mjs'));

const shims = {
  name: 'shims',
  setup(b) {
    b.onResolve({ filter: /^tesseract\.js$/ }, () => ({ path: join(root, 'tests/shims/tesseract-bridge.ts') }));
    b.onResolve({ filter: /^@fontsource\// }, a => ({ path: a.path, namespace: 'empty' }));
    b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: '', loader: 'css' }));
    b.onLoad({ filter: /imaging[\/\\]client\.ts$/ }, a => ({
      contents: readFileSync(a.path, 'utf8').replace("new URL('./worker.ts', import.meta.url)", "'/assets/imaging-worker.js'"), loader: 'ts',
    }));
  },
};
const common = { bundle: true, format: 'esm', target: ['es2020'], nodePaths: ['/opt/npm-tools/node_modules'], define: { 'import.meta.env.BASE_URL': '"/"' }, logLevel: 'warning', plugins: [shims], jsx: 'automatic' };
await esbuild.build({ ...common, entryPoints: [join(root, 'src/main.tsx')], outdir: join(out, 'assets'), splitting: true, chunkNames: 'chunk-[hash]', entryNames: 'main', loader: { '.png': 'file' } });
await esbuild.build({ ...common, entryPoints: [join(root, 'src/core/imaging/worker.ts')], outfile: join(out, 'assets/imaging-worker.js'), plugins: [] });
const html = readFileSync(join(root, 'index.html'), 'utf8')
  .replace('<script type="module" src="/src/main.tsx"></script>', '<link rel="stylesheet" href="/assets/main.css"><script type="module" src="/assets/main.js"></script>');
writeFileSync(join(out, 'index.html'), html);
const files = [];
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(relative(out, p)); } };
walk(out);
writeFileSync(join(out, 'precache-manifest.json'), JSON.stringify({ version: 'test', files: files.filter(f => !f.startsWith('tessdata') && f !== 'sw.js'), ocr: files.filter(f => f.startsWith('tessdata')) }));
console.log('test build ok:', files.length, 'files');
