// قراءة النصوص محلياً عبر Tesseract.js (WebAssembly) — العربية والإنجليزية.
// جميع الملفات (العامل، النواة، بيانات اللغات) تُخدَّم من نفس الموقع ولا تُرسل الصور لأي خادم.
import { createWorker } from 'tesseract.js';
import type { OcrWord, PageOcr } from './types';

export type OcrState = { status: 'idle' | 'loading' | 'ready' | 'error'; progress: number; message?: string };

let state: OcrState = { status: 'idle', progress: 0 };
const listeners = new Set<(s: OcrState) => void>();
export function onOcrState(fn: (s: OcrState) => void): () => void { listeners.add(fn); fn(state); return () => listeners.delete(fn); }
function setState(s: Partial<OcrState>) { state = { ...state, ...s }; listeners.forEach(f => f(state)); }
export function getOcrState() { return state; }

type TWorker = Awaited<ReturnType<typeof createWorker>>;
let workerP: Promise<TWorker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';

export function getOcrWorker(): Promise<TWorker> {
  if (workerP) return workerP;
  setState({ status: 'loading', progress: 0 });
  workerP = createWorker(['ara', 'eng'], 1, {
    workerPath: `${BASE}vendor/tesseract/worker.min.js`,
    corePath: `${BASE}vendor/tesseract-core`,
    langPath: `${BASE}tessdata`,
    gzip: false,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (state.status === 'loading') setState({ progress: m.progress, message: m.status });
    },
  } as Parameters<typeof createWorker>[2]).then(async w => {
    // PSM 4: قراءة الصفوف كاملة (أفضل للفواتير والجداول حيث تكون التسمية والقيمة في صف واحد)
    await w.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '4' } as Record<string, string>);
    setState({ status: 'ready', progress: 1 });
    return w;
  }).catch(e => {
    workerP = null;
    setState({ status: 'error', message: String(e?.message || e) });
    throw e;
  });
  return workerP;
}

interface TWord { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
interface TBlock { paragraphs?: Array<{ lines?: Array<{ words?: TWord[] }> }> }

export interface OcrRect { left: number; top: number; width: number; height: number }

/** قراءة صورة؛ يتم تسلسل الطلبات لتجنب استهلاك الذاكرة.
 *  rect + singleLine: إعادة قراءة صف واحد (لتصحيح المبالغ التي يخطئ فيها التخطيط العام) */
export function recognize(image: Blob | HTMLCanvasElement, width: number, height: number, opt: { rect?: OcrRect; singleLine?: boolean } = {}): Promise<{ text: string; page: PageOcr; meanConf: number }> {
  const job = queue.then(async () => {
    const w = await getOcrWorker();
    if (opt.singleLine) await w.setParameters({ tessedit_pageseg_mode: '7' } as Record<string, string>);
    let r;
    try {
      r = await w.recognize(image as Blob, (opt.rect ? { rectangle: opt.rect } : {}) as Record<string, unknown>, { text: true, blocks: true } as Record<string, boolean>);
    } finally {
      if (opt.singleLine) await w.setParameters({ tessedit_pageseg_mode: '4' } as Record<string, string>);
    }
    const data = r.data as unknown as { text: string; blocks?: TBlock[] | null; confidence?: number };
    const words: OcrWord[] = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const wd of l.words || []) {
      const t = (wd.text || '').trim();
      if (!t) continue;
      words.push({ text: t, conf: wd.confidence, x0: wd.bbox.x0, y0: wd.bbox.y0, x1: wd.bbox.x1, y1: wd.bbox.y1 });
    }
    const good = words.filter(x => x.conf > 0);
    const meanConf = good.length ? good.reduce((s, x) => s + x.conf, 0) / good.length : 0;
    return { text: data.text || '', page: { width, height, words }, meanConf };
  });
  queue = job.catch(() => undefined);
  return job;
}

/** تحميل المحرك مسبقاً للعمل دون إنترنت */
export async function preloadOcr(): Promise<void> { await getOcrWorker(); }
