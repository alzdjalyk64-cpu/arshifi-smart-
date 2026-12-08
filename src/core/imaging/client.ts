// واجهة الخيط الرئيسي لمعالجة الصور: فك الترميز، إرسال العمل للعامل، الترميز إلى JPEG
import type { ImagingRequest, ProcessOptions, ProcessResult } from './ops';
import type { DocnessMetrics, Pt } from './imageproc';

/** حد أقصى لعدد البكسلات (قيود Canvas في iOS ≈ 16.7 مليون بكسل) */
export const MAX_PIXELS = 16_000_000;

let worker: Worker | null = null;
let workerFailed = false;
let seq = 0;
const pending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerFailed) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
      const p = pending.get(ev.data.id);
      if (!p) return;
      pending.delete(ev.data.id);
      if (ev.data.error) p.rej(new Error(ev.data.error)); else p.res(ev.data.result);
    };
    worker.onerror = () => { workerFailed = true; for (const p of pending.values()) p.rej(new Error('worker failed')); pending.clear(); worker = null; };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

async function run<T>(req: ImagingRequest): Promise<T> {
  const w = getWorker();
  if (w) {
    try {
      return await new Promise<T>((res, rej) => {
        const id = ++seq;
        pending.set(id, { res: res as (v: unknown) => void, rej });
        w.postMessage({ id, req }, [req.buf]);
      });
    } catch (e) {
      if (!workerFailed) throw e;
    }
  }
  const { runImagingOp } = await import('./ops');
  return runImagingOp(req).result as T;
}

export interface RawImage { data: Uint8ClampedArray; width: number; height: number; downscaled: boolean; origW: number; origH: number }

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

async function decodeToSource(blob: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  try {
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
      await im.decode();
      return { src: im, w: im.naturalWidth, h: im.naturalHeight, close: () => URL.revokeObjectURL(url) };
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
  }
}

/** فك ترميز صورة (يحترم اتجاه EXIF) مع الحفاظ على الدقة الأصلية ضمن حدود المتصفح */
export async function decodeImage(blob: Blob, maxPixels = MAX_PIXELS): Promise<RawImage> {
  const { src, w, h, close } = await decodeToSource(blob);
  try {
    const s = Math.min(1, Math.sqrt(maxPixels / (w * h)));
    const W = Math.max(1, Math.floor(w * s)), H = Math.max(1, Math.floor(h * s));
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, W, H);
    const id = ctx.getImageData(0, 0, W, H);
    return { data: id.data, width: W, height: H, downscaled: s < 1, origW: w, origH: h };
  } finally { close(); }
}

/** نسخة مصغرة سريعة للفحص المبدئي */
export async function decodeSmall(blob: Blob, maxSide: number): Promise<RawImage> {
  const { src, w, h, close } = await decodeToSource(blob);
  try {
    const s = Math.min(1, maxSide / Math.max(w, h));
    const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s));
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    ctx.drawImage(src, 0, 0, W, H);
    const id = ctx.getImageData(0, 0, W, H);
    return { data: id.data, width: W, height: H, downscaled: s < 1, origW: w, origH: h };
  } finally { close(); }
}

export async function encodeJpeg(data: Uint8ClampedArray, w: number, h: number, quality: number, maxSide = 0): Promise<{ blob: Blob; w: number; h: number }> {
  let W = w, H = h;
  const c0 = makeCanvas(w, h);
  const ctx0 = c0.getContext('2d') as CanvasRenderingContext2D;
  ctx0.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  let c = c0;
  if (maxSide && Math.max(w, h) > maxSide) {
    const s = maxSide / Math.max(w, h);
    W = Math.round(w * s); H = Math.round(h * s);
    c = makeCanvas(W, H);
    const ctx = c.getContext('2d') as CanvasRenderingContext2D;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(c0 as CanvasImageSource, 0, 0, W, H);
  }
  let blob: Blob;
  if ('convertToBlob' in c) blob = await (c as OffscreenCanvas).convertToBlob({ type: 'image/jpeg', quality });
  else blob = await new Promise<Blob>((res, rej) => (c as HTMLCanvasElement).toBlob(b => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', quality));
  return { blob, w: W, h: H };
}

export async function processImage(raw: RawImage, opts: ProcessOptions): Promise<ProcessResult> {
  const buf = raw.data.buffer.slice(0) as ArrayBuffer;
  return run<ProcessResult>({ op: 'process', buf, w: raw.width, h: raw.height, opts });
}

export async function measureDocness(small: RawImage): Promise<DocnessMetrics> {
  const buf = small.data.buffer.slice(0) as ArrayBuffer;
  return run<DocnessMetrics>({ op: 'docness', buf, w: small.width, h: small.height });
}

export async function detectQuad(data: Uint8ClampedArray, w: number, h: number): Promise<Pt[] | null> {
  const buf = data.buffer.slice(0) as ArrayBuffer;
  return run<Pt[] | null>({ op: 'detect', buf, w, h });
}

export async function makeThumb(blob: Blob, maxSide = 360): Promise<Blob> {
  const s = await decodeSmall(blob, maxSide);
  return (await encodeJpeg(s.data, s.width, s.height, 0.78)).blob;
}
