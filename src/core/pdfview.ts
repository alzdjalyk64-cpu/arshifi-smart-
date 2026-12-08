// عرض صفحات PDF محلياً عبر pdf.js، واستخراج نص ملفات PDF المستوردة
import * as pdfjs from 'pdfjs-dist';

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
pdfjs.GlobalWorkerOptions.workerSrc = `${BASE}vendor/pdfjs/pdf.worker.min.mjs`;

export type PdfDoc = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;

export async function openPdf(bytes: Uint8Array): Promise<PdfDoc> {
  // نسخة من البايتات لأن pdf.js ينقل المخزن إلى العامل
  return pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: true } as Parameters<typeof pdfjs.getDocument>[0]).promise;
}

/** تحرير موارد المستند والعامل */
export function closePdf(doc: PdfDoc | null | undefined): void {
  try { void doc?.loadingTask.destroy(); } catch { /* */ }
}

export async function renderPage(doc: PdfDoc, pageNo: number, canvas: HTMLCanvasElement, cssWidth: number, zoom = 1): Promise<void> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const scale = (cssWidth / base.width) * zoom;
  const vp = page.getViewport({ scale: scale * dpr });
  // حماية من تجاوز حدود Canvas في iOS
  const maxPx = 16_000_000;
  let k = 1;
  if (vp.width * vp.height > maxPx) k = Math.sqrt(maxPx / (vp.width * vp.height));
  const v2 = page.getViewport({ scale: scale * dpr * k });
  canvas.width = Math.floor(v2.width); canvas.height = Math.floor(v2.height);
  canvas.style.width = `${Math.floor(v2.width / dpr / k)}px`;
  canvas.style.height = `${Math.floor(v2.height / dpr / k)}px`;
  const ctx = canvas.getContext('2d')!;
  await page.render({ canvasContext: ctx, viewport: v2, canvas } as Parameters<typeof page.render>[0]).promise;
}

/** صفحة كصورة (لقراءة ملفات PDF الممسوحة ضوئياً) */
export async function pageToBlob(doc: PdfDoc, pageNo: number, maxSide = 2400): Promise<{ blob: Blob; w: number; h: number }> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(4, maxSide / Math.max(base.width, base.height));
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp, canvas: c } as Parameters<typeof page.render>[0]).promise;
  const blob = await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('render'))), 'image/jpeg', 0.9));
  return { blob, w: c.width, h: c.height };
}

export async function extractPdfText(doc: PdfDoc, maxPages = 10): Promise<string> {
  const parts: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let line = '';
    let lastY: number | null = null;
    for (const it of tc.items as Array<{ str: string; transform: number[]; hasEOL?: boolean }>) {
      const y = it.transform?.[5];
      if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 3) { parts.push(line); line = ''; }
      line += (line ? ' ' : '') + it.str;
      lastY = y ?? lastY;
      if (it.hasEOL) { parts.push(line); line = ''; }
    }
    if (line) parts.push(line);
  }
  return parts.join('\n');
}
