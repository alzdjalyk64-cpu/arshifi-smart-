// ينسخ ملفات المحركات (OCR و PDF.js) من node_modules إلى public/vendor
// لتُخدَّم من نفس الموقع دون الاعتماد على أي CDN خارجي (خصوصية + عمل دون إنترنت).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const out = join(root, 'public', 'vendor');
const pkgDir = name => dirname(require.resolve(`${name}/package.json`));

function copyFile(src, dst) { mkdirSync(dirname(dst), { recursive: true }); cpSync(src, dst); }

// Tesseract.js worker
const tjs = pkgDir('tesseract.js');
copyFile(join(tjs, 'dist', 'worker.min.js'), join(out, 'tesseract', 'worker.min.js'));
// Tesseract core (WASM)
const core = pkgDir('tesseract.js-core');
const coreOut = join(out, 'tesseract-core');
if (existsSync(coreOut)) rmSync(coreOut, { recursive: true });
mkdirSync(coreOut, { recursive: true });
for (const f of readdirSync(core)) if (/^tesseract-core.*\.(js|wasm)$/.test(f)) cpSync(join(core, f), join(coreOut, f));
// PDF.js worker
const pdfjs = pkgDir('pdfjs-dist');
copyFile(join(pdfjs, 'build', 'pdf.worker.min.mjs'), join(out, 'pdfjs', 'pdf.worker.min.mjs'));
console.log('vendor files copied to public/vendor');
