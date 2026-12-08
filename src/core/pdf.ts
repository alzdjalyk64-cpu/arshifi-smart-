// إنشاء وتحرير ملفات PDF محلياً (pdf-lib). الصفحات صور بدقتها الأصلية دون تمديد،
// مع طبقة نص غير مرئية (نفس أسلوب Tesseract: خط GlyphLess) لجعل الملف قابلاً للبحث.
import {
  PDFDocument, PDFName, PDFHexString, PDFString, PDFNumber, PDFArray, PDFDict, PDFRef, degrees,
  beginText, endText, setTextRenderingMode, TextRenderingMode, setFontAndSize, setCharacterSqueeze,
  setTextMatrix, showText, pushGraphicsState, popGraphicsState,
} from 'pdf-lib';
import type { PageOcr, PageSize } from './types';

export const A4 = { w: 595.28, h: 841.89 };
export const A3 = { w: 841.89, h: 1190.55 };

export interface PdfPageInput {
  jpeg: Uint8Array;
  w: number; h: number;      // أبعاد الصورة بالبكسل
  ocr?: PageOcr | null;      // إحداثيات الكلمات بالنسبة لأبعاد ocr.width/height
}

export interface PdfMeta { title?: string; subject?: string; keywords?: string[]; lang?: string }

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
let glyphlessBytes: Promise<Uint8Array> | null = null;
function loadGlyphless(): Promise<Uint8Array> {
  if (!glyphlessBytes) glyphlessBytes = fetch(`${BASE}vendor/glyphless.ttf`).then(r => {
    if (!r.ok) throw new Error('glyphless font');
    return r.arrayBuffer();
  }).then(b => new Uint8Array(b)).catch(e => { glyphlessBytes = null; throw e; });
  return glyphlessBytes;
}

/** يحسب حجم الصفحة والدقة الفعلية دون تمديد الصورة */
export function layoutPage(w: number, h: number, size: PageSize): { pw: number; ph: number; x: number; y: number; dw: number; dh: number; dpi: number } {
  const landscape = w > h;
  const ratio = Math.max(w, h) / Math.min(w, h);
  let paper: { w: number; h: number } | null = null;
  if (size === 'a4') paper = A4;
  else if (size === 'a3') paper = A3;
  else if (size === 'auto' && Math.abs(ratio - Math.SQRT2) / Math.SQRT2 < 0.09) paper = A4;
  let pw: number, ph: number;
  if (paper) {
    pw = landscape ? paper.h : paper.w; ph = landscape ? paper.w : paper.h;
  } else {
    // الحجم الأصلي: عرض الورقة القصير = عرض A4 والطول حسب نسبة الصورة (إيصالات طويلة، بطاقات...)
    const short = A4.w;
    if (landscape) { ph = short; pw = (short * w) / h; } else { pw = short; ph = (short * h) / w; }
    // بطاقات صغيرة: لا نكبّرها لأكثر من حجمها الطبيعي إذا كانت الدقة تدل على ذلك
  }
  const s = Math.min(pw / w, ph / h);
  const dw = w * s, dh = h * s;
  const dpi = (w / dw) * 72;
  return { pw, ph, x: (pw - dw) / 2, y: (ph - dh) / 2, dw, dh, dpi };
}

async function ensureGlyphlessFont(doc: PDFDocument): Promise<PDFRef> {
  const bytes = await loadGlyphless();
  const ctx = doc.context;
  const fontFile = ctx.flateStream(bytes, { Length1: bytes.length });
  const fontFileRef = ctx.register(fontFile);
  const desc = ctx.obj({
    Type: 'FontDescriptor', FontName: 'GlyphLessFont', FontBBox: [0, 0, 500, 1000], Flags: 5, ItalicAngle: 0,
    Ascent: 1000, Descent: 0, CapHeight: 1000, StemV: 80, FontFile2: fontFileRef,
  });
  const descRef = ctx.register(desc);
  const map = new Uint8Array(2 * 65536);
  for (let i = 0; i < 65536; i++) { map[2 * i] = 0; map[2 * i + 1] = 1; }
  const mapRef = ctx.register(ctx.flateStream(map));
  const cid = ctx.obj({
    Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont', CIDToGIDMap: mapRef,
    CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
    FontDescriptor: descRef, DW: 500,
  });
  const cidRef = ctx.register(cid);
  const cmap = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
1 beginbfrange
<0000> <FFFF> <0000>
endbfrange
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;
  const tuRef = ctx.register(ctx.flateStream(new TextEncoder().encode(cmap)));
  const type0 = ctx.obj({
    Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H',
    DescendantFonts: [cidRef], ToUnicode: tuRef,
  });
  return ctx.register(type0);
}

function fixCidSystemInfo(doc: PDFDocument, fontRef: PDFRef) {
  // pdf-lib يحول السلاسل في obj() إلى أسماء؛ نضبطها كسلاسل حرفية صحيحة
  const ctx = doc.context;
  const type0 = ctx.lookup(fontRef) as PDFDict;
  const desc = (type0.get(PDFName.of('DescendantFonts')) as PDFArray).get(0) as PDFRef;
  const cid = ctx.lookup(desc) as PDFDict;
  const info = ctx.obj({}) as PDFDict;
  info.set(PDFName.of('Registry'), PDFString.of('Adobe'));
  info.set(PDFName.of('Ordering'), PDFString.of('Identity'));
  info.set(PDFName.of('Supplement'), PDFNumber.of(0));
  cid.set(PDFName.of('CIDSystemInfo'), info);
}

/** ملفات PDF تخزن النص العربي بالترتيب البصري (من اليسار لليمين)؛ برامج الاستخراج تعيده للترتيب المنطقي */
export function visualOrder(word: string): string {
  if (!/[\u0590-\u08FF\uFB50-\uFEFF]/.test(word)) return word;
  const parts = word.match(/[0-9A-Za-z.,:\/\-]+|[^0-9A-Za-z.,:\/\-]/g) || [];
  return parts.reverse().join('');
}

function utf16Hex(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdfff) continue; // خارج BMP
    out += c.toString(16).padStart(4, '0');
  }
  return out;
}

export async function addImagePages(doc: PDFDocument, pages: PdfPageInput[], size: PageSize, searchable: boolean): Promise<number[]> {
  let fontRef: PDFRef | null = null;
  const dpis: number[] = [];
  for (const p of pages) {
    const img = await doc.embedJpg(p.jpeg);
    const L = layoutPage(p.w, p.h, size);
    dpis.push(L.dpi);
    const page = doc.addPage([L.pw, L.ph]);
    page.drawImage(img, { x: L.x, y: L.y, width: L.dw, height: L.dh });
    if (searchable && p.ocr && p.ocr.words.length) {
      try {
        if (!fontRef) { fontRef = await ensureGlyphlessFont(doc); fixCidSystemInfo(doc, fontRef); }
        page.node.setFontDictionary(PDFName.of('FGL'), fontRef);
        const sx = L.dw / p.ocr.width, sy = L.dh / p.ocr.height;
        const ops = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)];
        for (const w of p.ocr.words) {
          if (w.conf < 20) continue;
          const hex = utf16Hex(visualOrder(w.text));
          if (!hex) continue;
          const bw = Math.max(1, (w.x1 - w.x0) * sx), bh = Math.max(1, (w.y1 - w.y0) * sy);
          const fs = Math.max(2, bh);
          const n = hex.length / 4;
          const tz = Math.max(1, Math.min(1000, (100 * bw) / (n * 0.5 * fs)));
          const x = L.x + w.x0 * sx;
          const y = L.y + L.dh - w.y1 * sy;
          ops.push(setFontAndSize('FGL', fs), setCharacterSqueeze(tz), setTextMatrix(1, 0, 0, 1, x, y), showText(PDFHexString.of(hex)));
        }
        ops.push(endText(), popGraphicsState());
        page.pushOperators(...ops);
      } catch (e) {
        // الخط غير متوفر (مثلاً بدون إنترنت قبل التخزين): نكمل بدون طبقة نص
        console.warn('text layer skipped');
      }
    }
  }
  return dpis;
}

export async function buildPdf(pages: PdfPageInput[], size: PageSize, meta: PdfMeta, searchable = true): Promise<{ bytes: Uint8Array; dpi: number }> {
  const doc = await PDFDocument.create();
  const dpis = await addImagePages(doc, pages, size, searchable);
  applyMeta(doc, meta);
  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, dpi: Math.round(Math.min(...dpis)) };
}

export function applyMeta(doc: PDFDocument, meta: PdfMeta) {
  if (meta.title) doc.setTitle(meta.title, { showInWindowTitleBar: true });
  if (meta.subject) doc.setSubject(meta.subject.slice(0, 4000));
  if (meta.keywords?.length) doc.setKeywords(meta.keywords.slice(0, 30));
  doc.setCreator('أرشيفي الذكي');
  doc.setProducer('Arshifi Smart (pdf-lib)');
  doc.setLanguage(meta.lang || 'ar');
  doc.setCreationDate(new Date());
  doc.setModificationDate(new Date());
}

async function load(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
}

export async function pageCount(bytes: Uint8Array): Promise<number> {
  return (await load(bytes)).getPageCount();
}

export async function rotatePages(bytes: Uint8Array, indices: number[], delta: number): Promise<Uint8Array> {
  const doc = await load(bytes);
  for (const i of indices) {
    const p = doc.getPage(i);
    p.setRotation(degrees((((p.getRotation().angle + delta) % 360) + 360) % 360));
  }
  return doc.save({ useObjectStreams: true });
}

export async function reorderPages(bytes: Uint8Array, order: number[]): Promise<Uint8Array> {
  const src = await load(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, order);
  pages.forEach(p => out.addPage(p));
  copyInfo(src, out);
  return out.save({ useObjectStreams: true });
}

export async function deletePages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array> {
  const n = await pageCount(bytes);
  const keep = [...Array(n).keys()].filter(i => !indices.includes(i));
  if (!keep.length) throw new Error('cannot delete all pages');
  return reorderPages(bytes, keep);
}

export async function mergePdfs(list: Uint8Array[], meta: PdfMeta): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const b of list) {
    const src = await load(b);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach(p => out.addPage(p));
  }
  applyMeta(out, meta);
  return out.save({ useObjectStreams: true });
}

export async function splitPdf(bytes: Uint8Array, ranges: number[][]): Promise<Uint8Array[]> {
  const src = await load(bytes);
  const res: Uint8Array[] = [];
  for (const r of ranges) {
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, r);
    pages.forEach(p => out.addPage(p));
    copyInfo(src, out);
    res.push(await out.save({ useObjectStreams: true }));
  }
  return res;
}

export async function appendImagePages(bytes: Uint8Array, pages: PdfPageInput[], size: PageSize, searchable: boolean): Promise<Uint8Array> {
  const doc = await load(bytes);
  await addImagePages(doc, pages, size, searchable);
  return doc.save({ useObjectStreams: true });
}

export async function setPdfTitle(bytes: Uint8Array, title: string): Promise<Uint8Array> {
  const doc = await load(bytes);
  doc.setTitle(title);
  return doc.save({ useObjectStreams: true });
}

function copyInfo(src: PDFDocument, out: PDFDocument) {
  const t = src.getTitle(); if (t) out.setTitle(t);
  const s = src.getSubject(); if (s) out.setSubject(s);
  out.setCreator('أرشيفي الذكي');
  out.setProducer('Arshifi Smart (pdf-lib)');
}
