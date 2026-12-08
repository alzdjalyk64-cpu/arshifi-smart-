// خادم اختبار محلي: يخدم البناء التجريبي + جسر OCR إلى Tesseract الأصلي
import http from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';

const ROOT = process.argv[2];
const PORT = +(process.argv[3] || 8765);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.traineddata': 'application/octet-stream', '.woff2': 'font/woff2' };

function tsvToData(tsv) {
  const rows = tsv.trim().split('\n').slice(1).map(l => l.split('\t'));
  const blocks = new Map();
  const lines = [];
  for (const r of rows) {
    if (r.length < 12) continue;
    const [level, , block, par, line, , left, top, width, height, conf, ...t] = r;
    if (level !== '5') continue;
    const text = t.join('\t').trim();
    if (!text) continue;
    const key = `${block}.${par}.${line}`;
    let L = lines.find(x => x.key === key);
    if (!L) { L = { key, block, par, words: [] }; lines.push(L); }
    L.words.push({ text, confidence: parseFloat(conf), bbox: { x0: +left, y0: +top, x1: +left + +width, y1: +top + +height } });
  }
  for (const L of lines) {
    if (!blocks.has(L.block)) blocks.set(L.block, new Map());
    const b = blocks.get(L.block);
    if (!b.has(L.par)) b.set(L.par, []);
    b.get(L.par).push({ words: L.words });
  }
  const out = [...blocks.values()].map(b => ({ paragraphs: [...b.values()].map(ls => ({ lines: ls })) }));
  const text = lines.map(L => L.words.map(w => w.text).join(' ')).join('\n');
  return { text, blocks: out };
}

http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url.startsWith('/__ocr')) {
      const qs = new URL(req.url, 'http://x').searchParams;
      const chunks = []; for await (const c of req) chunks.push(c);
      const dir = await mkdtemp(join(tmpdir(), 'ocr-'));
      let f = join(dir, 'img'); await writeFile(f, Buffer.concat(chunks));
      if (qs.get('rect')) {
        const [x, y, w, h] = qs.get('rect').split(',');
        const g = join(dir, 'crop.png');
        await new Promise((ok, ko) => execFile('python3', ['-c', `import cv2,sys;im=cv2.imread(sys.argv[1]);cv2.imwrite(sys.argv[2],im[${+y}:${+y + +h},${+x}:${+x + +w}])`, f, g], e => e ? ko(e) : ok()));
        f = g;
      }
      const tsv = await new Promise((ok, ko) => execFile('tesseract', [f, 'stdout', '-l', 'ara+eng', '--oem', '1', '--psm', qs.get('psm') || '4', 'tsv'], { maxBuffer: 1 << 26 }, (e, so) => e ? ko(e) : ok(so)));
      await rm(dir, { recursive: true });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(tsvToData(tsv)));
      return;
    }
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = join(ROOT, p);
    if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(PORT, () => console.log('serving', ROOT, 'on', PORT));
