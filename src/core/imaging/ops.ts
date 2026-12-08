// عمليات المعالجة (تُستدعى من العامل أو من الخيط الرئيسي كبديل)
import {
  detectDocumentQuad, docness, dHash, enhanceDocument, estimateSkew, orderQuad, resizeRGBA, rotate90, rotateImg,
  sharpness, warpPerspective, ocrImage, type Img, type Pt, type DocnessMetrics,
} from './imageproc';

export interface ProcessOptions {
  autoCrop: boolean;
  enhance: boolean;
  colorMode: 'color' | 'gray' | 'bw';
  quad?: Pt[] | null;      // زوايا يدوية (نسبية 0..1)
  rotate?: number;         // تدوير بمضاعفات 90
}

export type ImagingRequest =
  | { op: 'process'; buf: ArrayBuffer; w: number; h: number; opts: ProcessOptions }
  | { op: 'docness'; buf: ArrayBuffer; w: number; h: number }
  | { op: 'detect'; buf: ArrayBuffer; w: number; h: number };

export interface ProcessResult {
  buf: ArrayBuffer; w: number; h: number;
  quad: Pt[] | null;       // نسبية
  skew: number;
  sharpness: number;
  dhash: string;
  docness: DocnessMetrics;
  ocr: { buf: ArrayBuffer; w: number; h: number; tableLines: number };
}

export function runImagingOp(req: ImagingRequest): { result: unknown; transfer: Transferable[] } {
  const img: Img = { data: new Uint8ClampedArray(req.buf), width: req.w, height: req.h };
  if (req.op === 'docness') return { result: docness(img), transfer: [] };
  if (req.op === 'detect') {
    const { img: small } = resizeRGBA(img, 420);
    const q = detectDocumentQuad(small);
    return { result: q ? q.map(p => ({ x: p.x / small.width, y: p.y / small.height })) : null, transfer: [] };
  }
  const o = req.opts;
  const dn = docness(img);
  const sharp = sharpness(img);
  let cur = img;
  let quadRel: Pt[] | null = null;
  const { img: small } = resizeRGBA(cur, 640);
  if (o.quad && o.quad.length === 4) quadRel = orderQuad(o.quad);
  else if (o.autoCrop) {
    const q = detectDocumentQuad(small);
    if (q) quadRel = q.map(p => ({ x: p.x / small.width, y: p.y / small.height }));
  }
  let skew = 0;
  if (quadRel) {
    cur = warpPerspective(cur, quadRel.map(p => ({ x: p.x * (cur.width - 1), y: p.y * (cur.height - 1) })));
  } else if (o.autoCrop) {
    skew = estimateSkew(resizeRGBA(cur, 600).img);
    if (skew) cur = rotateImg(cur, -skew);
  }
  if (o.rotate) cur = rotate90(cur, o.rotate);
  if (o.enhance) cur = enhanceDocument(cur, o.colorMode);
  else if (o.colorMode !== 'color') cur = enhanceDocument(cur, o.colorMode);
  const oi = ocrImage(cur, 2400);
  const result: ProcessResult = {
    buf: cur.data.buffer as ArrayBuffer, w: cur.width, h: cur.height,
    quad: quadRel, skew, sharpness: sharp, dhash: dHash(cur), docness: docness(cur),
    ocr: { buf: oi.img.data.buffer as ArrayBuffer, w: oi.img.width, h: oi.img.height, tableLines: oi.removed },
  };
  void dn;
  return { result, transfer: [result.buf, result.ocr.buf] };
}
