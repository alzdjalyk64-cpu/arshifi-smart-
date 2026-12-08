// خط المعالجة: صورة/ملف ← معالجة ← قراءة النص ← استخراج ← تصنيف ← PDF ← حفظ تلقائي
import { sha256Hex, uid } from './crypto';
import { decodeImage, decodeSmall, detectQuad, encodeJpeg, makeThumb, measureDocness, processImage } from './imaging/client';
import type { Pt } from './imaging/imageproc';
import { recognize } from './ocr';
import { extractFields, buildTitle } from './extract';
import { normalize } from './textnorm';
import { classify, type ClassifyResult } from './classifier';
import { buildPdf, type PdfPageInput } from './pdf';
import {
  docTextKey, findDuplicate, folderName, getFolder, insertDoc, listFolders, listRules, reviewFolder,
} from './repo';
import { QUALITY_PRESETS, settings } from './settings';
import { autoRemindersFor } from './reminders';
import type { DocRecord, ExtractedFields, PageOcr } from './types';

export type ResultStatus = 'doc' | 'dup' | 'ignored' | 'review' | 'error';
export interface PipelineResult {
  status: ResultStatus;
  doc?: DocRecord;
  dupOf?: DocRecord;
  reason?: string;
  blurry?: boolean;
  classification?: ClassifyResult;
}

export interface PreparedPage {
  sha: string;
  jpeg: Blob; w: number; h: number;
  ocr: PageOcr; text: string; meanConf: number;
  dhash: string; sharpness: number; quadFound: boolean;
  original?: Blob;
  docness: { colorfulness: number; paper: number; skin: number; edges: number; score: number };
  downscaled: boolean;
}

export const BLUR_THRESHOLD = 22;
const OCR_MAX_SIDE = 2400;

/** تحضير صفحة واحدة من صورة */
export async function preparePage(src: Blob, opts: { quad?: Pt[] | null; rotate?: number; sha?: string } = {}): Promise<PreparedPage> {
  const s = settings();
  const sha = opts.sha || await sha256Hex(await src.arrayBuffer());
  const raw = await decodeImage(src);
  const res = await processImage(raw, { autoCrop: s.autoCrop, enhance: s.enhance, colorMode: s.colorMode, quad: opts.quad, rotate: opts.rotate });
  const q = QUALITY_PRESETS[s.quality] || QUALITY_PRESETS.high;
  const data = new Uint8ClampedArray(res.buf);
  const enc = await encodeJpeg(data, res.w, res.h, q.jpeg, q.maxSide);
  const ocrImg = Math.max(res.w, res.h) > OCR_MAX_SIDE ? await encodeJpeg(data, res.w, res.h, 0.92, OCR_MAX_SIDE) : enc;
  let o = await recognize(ocrImg.blob, ocrImg.w, ocrImg.h);
  let text = o.text;
  let rowSource: { blob: Blob; w: number; h: number } = ocrImg;
  // وجود جداول: قراءة ثانية لنسخة بدون خطوط الجداول ودمج الأسطر الجديدة فقط
  if (res.ocr.tableLines > 3 && extractFields(text).amount === undefined) {
    const clean = await encodeJpeg(new Uint8ClampedArray(res.ocr.buf), res.ocr.w, res.ocr.h, 0.92);
    const o2 = await recognize(clean.blob, clean.w, clean.h);
    text = mergeText(text, o2.text);
    rowSource = clean;
    if (goodWordCount(o2.page) > goodWordCount(o.page)) o = o2;
  }
  const extra = await rereadAmountRows(rowSource.blob, o.page, text);
  if (extra) text = `${text}\n${extra}`;
  return {
    sha, jpeg: enc.blob, w: enc.w, h: enc.h, ocr: o.page, text, meanConf: o.meanConf,
    dhash: res.dhash, sharpness: res.sharpness, quadFound: !!res.quad,
    original: s.keepOriginal ? src : undefined, docness: res.docness, downscaled: raw.downscaled,
  };
}

function mergeText(a: string, b: string): string {
  const have = new Set(a.split('\n').map(l => normalize(l)).filter(Boolean));
  const add = b.split('\n').filter(l => { const n = normalize(l); return n && !have.has(n); });
  return add.length ? `${a}\n${add.join('\n')}` : a;
}
const AMOUNT_LABELS = ['المستحق', 'الاجمالي', 'المجموع', 'الصافي', 'المدفوع', 'المبلغ', 'total', 'due', 'payable', 'balance', 'amount'];

/** قراءة ثانية لصفوف المبالغ فقط: محرك OCR يخطئ أحياناً في الأرقام المجاورة لعملة عربية (مثل «ر.ع»)
 *  ضمن تخطيط الصفحة، بينما تُقرأ بدقة عند معالجة الصف منفرداً. لا يُضاف أي رقم غير مقروء فعلاً. */
async function rereadAmountRows(img: Blob, page: PageOcr, text: string): Promise<string> {
  const f = extractFields(text);
  if (f.amount !== undefined) return '';
  const labels = page.words.filter(w => AMOUNT_LABELS.some(l => normalize(w.text).includes(l)));
  const rows: Array<{ y0: number; y1: number }> = [];
  for (const w of labels) {
    if (rows.some(r => w.y0 < r.y1 && w.y1 > r.y0)) continue;
    rows.push({ y0: w.y0, y1: w.y1 });
    if (rows.length >= 3) break;
  }
  const out: string[] = [];
  for (const r of rows) {
    const h = r.y1 - r.y0;
    const top = Math.max(0, Math.round(r.y0 - h * 0.6));
    const height = Math.min(page.height - top, Math.round(h * 2.2));
    try {
      const res = await recognize(img, page.width, page.height, { rect: { left: 0, top, width: page.width, height }, singleLine: true });
      const line = res.text.replace(/\s+/g, ' ').trim();
      if (line) out.push(line);
    } catch { /* */ }
  }
  return out.join('\n');
}

export function goodWordCount(p: PageOcr): number {
  return p.words.filter(w => w.conf >= 55 && /\p{L}{2,}/u.test(w.text)).length;
}

export interface SaveOptions {
  source: DocRecord['source'];
  sourceName?: string;
  forceFolder?: string;     // حفظ في محفظة محددة (مثلاً من داخل محفظة)
  strictDocCheck?: boolean; // للاستيراد: تجاهل الصور غير المستندية
}

/** إنشاء مستند من صفحات محضرة وحفظه تلقائياً */
export async function saveFromPages(pages: PreparedPage[], o: SaveOptions): Promise<PipelineResult> {
  const s = settings();
  const text = pages.map(p => p.text).join('\n\n');
  const words = pages.reduce((n, p) => n + goodWordCount(p.ocr), 0);
  const first = pages[0];

  // صورة بلا نص مستند: تُتجاهل إن لم تكن ورقة؛ أما الورقة غير الواضحة فتذهب للمراجعة
  const looksLikePaper = first.quadFound || first.docness.paper > 0.5;
  if (o.strictDocCheck && words < 6 && !looksLikePaper) return { status: 'ignored', reason: 'no-text' };
  const fields = extractFields(text);
  const folders = listFolders();
  const cls = classify(text, fields, folders, listRules());

  // التكرار
  const dup = findDuplicate(pages.length === 1 ? first.sha : null, pages.map(p => p.dhash), docTextKey({ fields }));
  if (dup) return { status: 'dup', dupOf: dup, reason: 'duplicate' };

  const blurry = pages.some(p => p.sharpness < BLUR_THRESHOLD);
  let folderId = o.forceFolder || cls.folderId;
  let reviewReason: string | undefined;
  let status: ResultStatus = 'doc';
  if (!o.forceFolder) {
    if (cls.confidence < s.reviewThreshold) { reviewReason = words < 6 ? 'low-text' : 'low-confidence'; }
    else if (blurry && cls.confidence < 0.7) reviewReason = 'blurry';
    if (reviewReason) { folderId = reviewFolder().id; status = 'review'; }
  }
  const folder = getFolder(folderId)!;
  const predicted = getFolder(cls.folderId);
  const title = buildTitle(fields, status === 'review' && predicted ? folderName(predicted, s.lang) : folderName(folder, s.lang), s.lang);

  const pdfPages: PdfPageInput[] = [];
  for (const p of pages) pdfPages.push({ jpeg: new Uint8Array(await p.jpeg.arrayBuffer()), w: p.w, h: p.h, ocr: p.ocr });
  const pdf = await buildPdf(pdfPages, s.pageSize, { title, subject: text.slice(0, 4000), keywords: keywordList(fields), lang: s.lang }, s.searchablePdf);
  const thumb = await makeThumb(first.jpeg, 360);

  const pdfId = uid(), thumbId = uid();
  const blobs = [{ id: pdfId, blob: new Blob([pdf.bytes as BlobPart], { type: 'application/pdf' }) }, { id: thumbId, blob: thumb }];
  const originals: string[] = [];
  for (const p of pages) if (p.original) { const id = uid(); originals.push(id); blobs.push({ id, blob: p.original }); }

  const now = Date.now();
  const doc: DocRecord = {
    id: uid(), folderId, title, createdAt: now, updatedAt: now, fields, text, tags: [], notes: '', favorite: false,
    pageCount: pages.length, size: pdf.bytes.length, pdfBlob: pdfId, thumbBlob: thumbId, originalBlobs: originals,
    sha: pages.map(p => p.sha), phash: pages.map(p => p.dhash), confidence: cls.confidence,
    classifiedBy: o.forceFolder ? 'user' : status === 'review' ? 'review' : 'auto', source: o.source, sourceName: o.sourceName,
    dpi: pdf.dpi, quality: s.quality, deletedAt: null, reviewReason, sharpness: Math.round(Math.min(...pages.map(p => p.sharpness))),
  };
  await insertDoc(doc, blobs);
  if (s.autoReminders) await autoRemindersFor(doc).catch(() => undefined);
  return { status, doc, blurry, classification: cls };
}

function keywordList(f: ExtractedFields): string[] {
  return [f.issuer, f.docType, f.invoiceNo, f.transactionNo, f.caseNo].filter(Boolean) as string[];
}

/** فحص مبدئي سريع: يتخطى فقط الصور التي لا تحتوي ورقة واضحة ولا مساحات ورقية (صور عائلية، مناظر).
 *  أي صورة يُحتمل أنها مستند تُقرأ نصوصها، والقرار النهائي يعتمد على النص المقروء. */
export async function quickScreen(file: Blob, name: string): Promise<{ skip: boolean; reason?: string }> {
  const s = settings();
  if (s.ignoreScreenshots && /screenshot|screen shot|لقطة/i.test(name)) return { skip: true, reason: 'screenshot' };
  const small = await decodeSmall(file, 420);
  const quad = await detectQuad(small.data, small.width, small.height);
  if (quad) return { skip: false };
  const d = await measureDocness(small);
  if (d.paper < 0.12 && d.colorfulness > 45) return { skip: true, reason: d.skin > 0.2 ? 'people' : 'photo' };
  if (d.paper < 0.05 && d.edges < 0.02) return { skip: true, reason: 'photo' };
  return { skip: false };
}

/** استيراد ملف PDF موجود: يُحفظ كما هو (دون إعادة ضغط) مع قراءة نصه للتصنيف */
export async function importPdfFile(file: File, o: SaveOptions): Promise<PipelineResult> {
  const s = settings();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha = await sha256Hex(bytes);
  const dupSha = findDuplicate(sha, []);
  if (dupSha) return { status: 'dup', dupOf: dupSha };
  const { openPdf, extractPdfText, pageToBlob, closePdf } = await import('./pdfview');
  const pdf = await openPdf(bytes);
  let text = await extractPdfText(pdf);
  if (text.replace(/\s/g, '').length < 40) {
    const parts: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const pg = await pageToBlob(pdf, i, 2200);
      parts.push((await recognize(pg.blob, pg.w, pg.h)).text);
    }
    text = parts.join('\n\n');
  }
  const first = await pageToBlob(pdf, 1, 900);
  const thumb = await makeThumb(first.blob, 360);
  const fields = extractFields(text);
  const dup = findDuplicate(null, [], docTextKey({ fields }));
  if (dup) return { status: 'dup', dupOf: dup };
  const cls = classify(text, fields, listFolders(), listRules());
  let folderId = o.forceFolder || cls.folderId;
  let status: ResultStatus = 'doc';
  let reviewReason: string | undefined;
  if (!o.forceFolder && cls.confidence < s.reviewThreshold) { folderId = reviewFolder().id; status = 'review'; reviewReason = 'low-confidence'; }
  const folder = getFolder(folderId)!;
  const baseName = file.name.replace(/\.pdf$/i, '');
  const title = fields.docType || fields.issuer ? buildTitle(fields, folderName(folder, s.lang), s.lang) : baseName;
  const now = Date.now();
  const pdfId = uid(), thumbId = uid();
  const doc: DocRecord = {
    id: uid(), folderId, title, createdAt: now, updatedAt: now, fields, text, tags: [], notes: '', favorite: false,
    pageCount: pdf.numPages, size: bytes.length, pdfBlob: pdfId, thumbBlob: thumbId, originalBlobs: [], sha: [sha], phash: [],
    confidence: cls.confidence, classifiedBy: o.forceFolder ? 'user' : status === 'review' ? 'review' : 'auto', source: 'file', sourceName: file.name,
    deletedAt: null, reviewReason,
  };
  closePdf(pdf);
  await insertDoc(doc, [{ id: pdfId, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) }, { id: thumbId, blob: thumb }]);
  if (s.autoReminders) await autoRemindersFor(doc).catch(() => undefined);
  return { status, doc, classification: cls };
}

/** معالجة ملف واحد من الاستيراد (صورة أو PDF) */
export async function importOne(file: File, o: SaveOptions): Promise<PipelineResult> {
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return await importPdfFile(file, o);
    const sha = await sha256Hex(await file.arrayBuffer());
    const dup = findDuplicate(sha, []);
    if (dup) return { status: 'dup', dupOf: dup };
    if (o.strictDocCheck) {
      const sc = await quickScreen(file, file.name);
      if (sc.skip) return { status: 'ignored', reason: sc.reason };
    }
    const page = await preparePage(file, { sha });
    return await saveFromPages([page], o);
  } catch (e) {
    console.warn('import error', (e as Error)?.name);
    return { status: 'error', reason: String((e as Error)?.message || e) };
  }
}
