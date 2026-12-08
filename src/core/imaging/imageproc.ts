// خوارزميات معالجة الصور (TypeScript نقي، تعمل داخل Web Worker)
// اكتشاف حواف الورقة، تصحيح المنظور، تصحيح الميلان، توحيد الإضاءة وتقليل الظلال،
// تحسين وضوح الكتابة مع الحفاظ على ألوان الأختام والتوقيعات، قياس الضبابية، البصمة الإدراكية.

export interface Img { data: Uint8ClampedArray; width: number; height: number }
export interface Gray { data: Float32Array; width: number; height: number }
export type Pt = { x: number; y: number };

export function resizeRGBA(src: Img, maxSide: number): { img: Img; scale: number } {
  const { width: w, height: h } = src;
  const s = Math.min(1, maxSide / Math.max(w, h));
  if (s >= 1) return { img: src, scale: 1 };
  const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s));
  const out = new Uint8ClampedArray(W * H * 4);
  // تصغير بمتوسط المساحة (box filter) للحفاظ على التفاصيل
  const fx = w / W, fy = h / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        let i = (yy * w + x0) * 4;
        for (let xx = x0; xx < x1; xx++, i += 4) { r += src.data[i]; g += src.data[i + 1]; b += src.data[i + 2]; n++; }
      }
      const o = (y * W + x) * 4;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
    }
  }
  return { img: { data: out, width: W, height: H }, scale: s };
}

export function toGray(img: Img): Gray {
  const n = img.width * img.height;
  const g = new Float32Array(n);
  const d = img.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { data: g, width: img.width, height: img.height };
}

export function boxBlur(g: Gray, r: number): Gray {
  const { width: w, height: h } = g;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const win = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let acc = 0; const row = y * w;
    for (let x = -r; x <= r; x++) acc += g.data[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / win;
      acc += g.data[row + Math.min(w - 1, x + r + 1)] - g.data[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / win;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return { data: out, width: w, height: h };
}

export function sobelMag(g: Gray): Float32Array {
  const { width: w, height: h, data: d } = g;
  const m = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -d[i - w - 1] - 2 * d[i - 1] - d[i + w - 1] + d[i - w + 1] + 2 * d[i + 1] + d[i + w + 1];
    const gy = -d[i - w - 1] - 2 * d[i - w] - d[i - w + 1] + d[i + w - 1] + 2 * d[i + w] + d[i + w + 1];
    m[i] = Math.sqrt(gx * gx + gy * gy);
  }
  return m;
}

export function otsu(values: Float32Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < values.length; i++) hist[Math.max(0, Math.min(255, values[i] | 0))]++;
  const total = values.length;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; th = t; }
  }
  return th;
}

/** أكبر مكوّن متصل من قناع ثنائي */
function largestComponent(mask: Uint8Array, w: number, h: number): { pts: number[]; area: number } {
  const lab = new Int32Array(w * h);
  let bestArea = 0, bestLabel = 0, cur = 0;
  const stack = new Int32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || lab[i]) continue;
    cur++; let sp = 0, area = 0;
    stack[sp++] = i; lab[i] = cur;
    while (sp) {
      const p = stack[--sp]; area++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; stack[sp++] = p - 1; }
      if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; stack[sp++] = p + 1; }
      if (y > 0 && mask[p - w] && !lab[p - w]) { lab[p - w] = cur; stack[sp++] = p - w; }
      if (y < h - 1 && mask[p + w] && !lab[p + w]) { lab[p + w] = cur; stack[sp++] = p + w; }
    }
    if (area > bestArea) { bestArea = area; bestLabel = cur; }
  }
  // نقاط الحدود (أقصى يسار/يمين لكل صف وأعلى/أسفل لكل عمود)
  const pts: number[] = [];
  if (!bestLabel) return { pts, area: 0 };
  for (let y = 0; y < h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (lab[y * w + x] === bestLabel) { if (l < 0) l = x; r = x; }
    if (l >= 0) { pts.push(l, y, r, y); }
  }
  for (let x = 0; x < w; x++) {
    let t = -1, b = -1;
    for (let y = 0; y < h; y++) if (lab[y * w + x] === bestLabel) { if (t < 0) t = y; b = y; }
    if (t >= 0) pts.push(x, t, x, b);
  }
  return { pts, area: bestArea };
}

function convexHull(flat: number[]): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i < flat.length; i += 2) p.push({ x: flat[i], y: flat[i + 1] });
  p.sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [], upper: Pt[] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

function polyArea(q: Pt[]): number {
  let a = 0;
  for (let i = 0; i < q.length; i++) { const j = (i + 1) % q.length; a += q[i].x * q[j].y - q[j].x * q[i].y; }
  return Math.abs(a) / 2;
}

/** أكبر رباعي داخل مضلع محدب (بحث محلي) */
function maxQuad(hull: Pt[]): Pt[] {
  const n = hull.length;
  if (n <= 4) return hull.slice();
  let idx = [0, Math.floor(n / 4), Math.floor(n / 2), Math.floor((3 * n) / 4)];
  // بداية جيدة: النقاط القصوى
  const ext = (f: (p: Pt) => number) => { let bi = 0; for (let i = 1; i < n; i++) if (f(hull[i]) > f(hull[bi])) bi = i; return bi; };
  const cand = [ext(p => -p.x - p.y), ext(p => p.x - p.y), ext(p => p.x + p.y), ext(p => -p.x + p.y)].sort((a, b) => a - b);
  if (new Set(cand).size === 4) idx = cand;
  let best = polyArea(idx.map(i => hull[i]));
  let improved = true, iter = 0;
  while (improved && iter++ < 50) {
    improved = false;
    for (let k = 0; k < 4; k++) {
      const lo = idx[(k + 3) % 4], hi = idx[(k + 1) % 4];
      for (let c = (lo + 1) % n; c !== hi; c = (c + 1) % n) {
        const t = idx.slice(); t[k] = c;
        const a = polyArea(t.map(i => hull[i]));
        if (a > best + 1e-6) { best = a; idx = t; improved = true; }
      }
    }
  }
  return idx.map(i => hull[i]);
}

/** ترتيب الزوايا: أعلى-يسار، أعلى-يمين، أسفل-يمين، أسفل-يسار */
export function orderQuad(q: Pt[]): Pt[] {
  const c = { x: q.reduce((s, p) => s + p.x, 0) / 4, y: q.reduce((s, p) => s + p.y, 0) / 4 };
  const s = q.slice().sort((a, b) => Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x));
  // البداية من أقرب نقطة لأعلى-يسار
  let start = 0, bestD = Infinity;
  s.forEach((p, i) => { const d = p.x + p.y; if (d < bestD) { bestD = d; start = i; } });
  return [0, 1, 2, 3].map(i => s[(start + i) % 4]);
}

function quadValid(q: Pt[], w: number, h: number, compArea: number): boolean {
  const a = polyArea(q);
  const frac = a / (w * h);
  if (frac < 0.12 || frac > 0.985) return false;
  if (compArea && a > 0 && compArea / a < 0.82) return false; // المكوّن ليس مستطيلاً
  const o = orderQuad(q);
  // زوايا داخلية معقولة
  for (let i = 0; i < 4; i++) {
    const p0 = o[(i + 3) % 4], p1 = o[i], p2 = o[(i + 1) % 4];
    const v1 = { x: p0.x - p1.x, y: p0.y - p1.y }, v2 = { x: p2.x - p1.x, y: p2.y - p1.y };
    const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) + 1e-9);
    if (Math.abs(cos) > 0.6) return false;
  }
  // ليس مجرد إطار الصورة كاملاً
  const nearBorder = o.filter(p => p.x < 3 || p.y < 3 || p.x > w - 4 || p.y > h - 4).length;
  if (nearBorder >= 4) return false;
  return true;
}

/** اكتشاف رباعي الورقة على صورة مصغرة */
export function detectDocumentQuad(small: Img): Pt[] | null {
  const { width: w, height: h } = small;
  const g = boxBlur(boxBlur(toGray(small), 2), 1);
  // 1) طريقة الحواف: الحواف المغلقة تحيط بالمستند
  const mag = sobelMag(g);
  let sumM = 0; for (let i = 0; i < mag.length; i++) sumM += mag[i];
  const meanM = sumM / mag.length;
  const edgeTh = Math.max(18, meanM * 2.2);
  const edge = new Uint8Array(w * h);
  for (let i = 0; i < mag.length; i++) if (mag[i] > edgeTh) edge[i] = 1;
  // تمدد بسيط لسد الفجوات
  const dil = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (edge[i] || edge[i - 1] || edge[i + 1] || edge[i - w] || edge[i + w]) dil[i] = 1;
  }
  // تعبئة الخلفية من الأطراف
  const outside = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    if (outside[p] || dil[p]) continue;
    outside[p] = 1;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w); if (y < h - 1) stack.push(p + w);
  }
  const inside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) inside[i] = outside[i] ? 0 : 1;
  const tryMask = (mask: Uint8Array): Pt[] | null => {
    const comp = largestComponent(mask, w, h);
    if (comp.area < w * h * 0.1) return null;
    const hull = convexHull(comp.pts);
    if (hull.length < 4) return null;
    const q = maxQuad(hull);
    return quadValid(q, w, h, comp.area) ? orderQuad(q) : null;
  };
  let q = tryMask(inside);
  if (q) return q;
  // 2) طريقة السطوع: الورقة أفتح من الخلفية
  const th = otsu(g.data);
  const bright = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (g.data[i] > th) bright[i] = 1;
  q = tryMask(bright);
  return q;
}

// ---- تصحيح المنظور ----
function solve8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-12;
    for (let k = c; k <= n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map(r => r[n]);
}

/** مصفوفة تحويل من (مستطيل الإخراج) إلى (رباعي المصدر) */
export function homography(dst: Pt[], src: Pt[]): number[] {
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i], { x: u, y: v } = src[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  return [...solve8(A, b), 1];
}

export function warpSize(q: Pt[]): { W: number; H: number } {
  const d = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
  const W = Math.round(Math.max(d(q[0], q[1]), d(q[3], q[2])));
  const H = Math.round(Math.max(d(q[0], q[3]), d(q[1], q[2])));
  return { W, H };
}

export function warpPerspective(src: Img, quad: Pt[]): Img {
  const { W, H } = warpSize(quad);
  const h = homography([{ x: 0, y: 0 }, { x: W - 1, y: 0 }, { x: W - 1, y: H - 1 }, { x: 0, y: H - 1 }], quad);
  const out = new Uint8ClampedArray(W * H * 4);
  const sw = src.width, sh = src.height, sd = src.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const den = h[6] * x + h[7] * y + h[8];
      let u = (h[0] * x + h[1] * y + h[2]) / den;
      let v = (h[3] * x + h[4] * y + h[5]) / den;
      if (u < 0) u = 0; if (v < 0) v = 0; if (u > sw - 1.001) u = sw - 1.001; if (v > sh - 1.001) v = sh - 1.001;
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = sd[i00 + c] + (sd[i10 + c] - sd[i00 + c]) * fx;
        const bb = sd[i01 + c] + (sd[i11 + c] - sd[i01 + c]) * fx;
        out[o + c] = a + (bb - a) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return { data: out, width: W, height: H };
}

// ---- الميلان ----
export function estimateSkew(small: Img): number {
  const g = toGray(small);
  const th = otsu(g.data) * 0.85;
  const pts: number[] = [];
  const { width: w, height: h } = g;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g.data[y * w + x] < th) pts.push(x, y);
  if (pts.length < 200 || pts.length > w * h * 0.5) return 0;
  const score = (deg: number) => {
    const t = (deg * Math.PI) / 180, s = Math.sin(t), c = Math.cos(t);
    const bins = new Float64Array(h * 2 + w);
    for (let i = 0; i < pts.length; i += 2) {
      const yy = Math.round(-pts[i] * s + pts[i + 1] * c) + w;
      if (yy >= 0 && yy < bins.length) bins[yy]++;
    }
    let sum = 0, sq = 0; for (const v of bins) { sum += v; sq += v * v; }
    return sq / bins.length - (sum / bins.length) ** 2;
  };
  let best = 0, bestS = score(0);
  for (let a = -10; a <= 10; a += 0.5) { const sc = score(a); if (sc > bestS) { bestS = sc; best = a; } }
  for (let a = best - 0.4; a <= best + 0.4; a += 0.1) { const sc = score(a); if (sc > bestS) { bestS = sc; best = a; } }
  return Math.abs(best) < 0.25 ? 0 : best;
}

export function rotateImg(src: Img, deg: number, bg = 255): Img {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const w = src.width, h = src.height;
  const W = Math.round(Math.abs(w * c) + Math.abs(h * s)), H = Math.round(Math.abs(w * s) + Math.abs(h * c));
  const out = new Uint8ClampedArray(W * H * 4);
  const cx = w / 2, cy = h / 2, CX = W / 2, CY = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - CX, dy = y - CY;
    const u = c * dx - s * dy + cx, v = s * dx + c * dy + cy;
    const o = (y * W + x) * 4;
    if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) { out[o] = out[o + 1] = out[o + 2] = bg; out[o + 3] = 255; continue; }
    const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
    const i00 = (y0 * w + x0) * 4, i10 = i00 + 4, i01 = i00 + w * 4, i11 = i01 + 4;
    for (let k = 0; k < 3; k++) {
      const a = src.data[i00 + k] + (src.data[i10 + k] - src.data[i00 + k]) * fx;
      const b = src.data[i01 + k] + (src.data[i11 + k] - src.data[i01 + k]) * fx;
      out[o + k] = a + (b - a) * fy;
    }
    out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}

export function rotate90(src: Img, times: number): Img {
  times = ((times % 4) + 4) % 4;
  if (!times) return src;
  const w = src.width, h = src.height;
  const W = times % 2 ? h : w, H = times % 2 ? w : h;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let X = x, Y = y;
    if (times === 1) { X = h - 1 - y; Y = x; } else if (times === 2) { X = w - 1 - x; Y = h - 1 - y; } else { X = y; Y = w - 1 - x; }
    const i = (y * w + x) * 4, o = (Y * W + X) * 4;
    out[o] = src.data[i]; out[o + 1] = src.data[i + 1]; out[o + 2] = src.data[i + 2]; out[o + 3] = 255;
  }
  return { data: out, width: W, height: H };
}

// ---- توحيد الإضاءة وتحسين الوضوح ----
export function enhanceDocument(src: Img, mode: 'color' | 'gray' | 'bw'): Img {
  const { width: w, height: h, data } = src;
  // خريطة الخلفية (الورق) بدقة منخفضة: أقصى قناة -> تمدد -> تنعيم
  const k = Math.max(4, Math.round(Math.max(w, h) / 160));
  const bw = Math.ceil(w / k), bh = Math.ceil(h / k);
  const bg = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    // نسبة مئوية عالية داخل الخلية بدلاً من القيمة القصوى (مقاومة للضوضاء)
    let mx = 0, second = 0;
    const y1 = Math.min(h, (by + 1) * k), x1 = Math.min(w, (bx + 1) * k);
    for (let y = by * k; y < y1; y += 2) for (let x = bx * k; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      const v = Math.max(data[i], data[i + 1], data[i + 2]);
      if (v > mx) { second = mx; mx = v; } else if (v > second) second = v;
    }
    bg[by * bw + bx] = second || mx;
  }
  // تمدد (لإزالة النص من خريطة الخلفية) ثم تنعيم
  let cur: Gray = { data: bg, width: bw, height: bh };
  for (let it = 0; it < 3; it++) {
    const o = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = Math.min(bh - 1, Math.max(0, y + dy)), xx = Math.min(bw - 1, Math.max(0, x + dx));
        const v = cur.data[yy * bw + xx]; if (v > m) m = v;
      }
      o[y * bw + x] = m;
    }
    cur = { data: o, width: bw, height: bh };
  }
  cur = boxBlur(boxBlur(cur, 2), 2);
  const out = new Uint8ClampedArray(w * h * 4);
  // تحديد النقطة السوداء (1%)
  const hist = new Uint32Array(256);
  for (let i = 0; i < w * h * 4; i += 64) hist[Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])]++;
  let tot = 0; for (const v of hist) tot += v;
  let acc = 0, black = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > tot * 0.01) { black = i; break; } }
  black = Math.min(black, 90);
  const target = 248;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(bh - 1.001, Math.max(0, y / k - 0.5)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(bw - 1.001, Math.max(0, x / k - 0.5)), x0 = fx | 0, tx = fx - x0;
      const a = cur.data[y0 * bw + x0], b = cur.data[y0 * bw + x0 + 1], c = cur.data[(y0 + 1) * bw + x0], d = cur.data[(y0 + 1) * bw + x0 + 1];
      const bgv = Math.max(60, (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      const s = target / bgv;
      const i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        let v = data[i + ch] * s;
        v = ((v - black) * 255) / (255 - black);
        out[i + ch] = v;
      }
      out[i + 3] = 255;
    }
  }
  let res: Img = { data: out, width: w, height: h };
  res = unsharp(res, 0.55);
  if (mode === 'gray' || mode === 'bw') {
    const g = res.data;
    for (let i = 0; i < g.length; i += 4) {
      let l = 0.299 * g[i] + 0.587 * g[i + 1] + 0.114 * g[i + 2];
      if (mode === 'bw') l = l > 175 ? 255 : l < 120 ? 0 : (l - 120) * (255 / 55);
      g[i] = g[i + 1] = g[i + 2] = l;
    }
  }
  return res;
}

/** تحسين الحدة (unsharp mask) على كل القنوات بنصف قطر 1 */
export function unsharp(src: Img, amount: number): Img {
  const { width: w, height: h, data } = src;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { out[i] = data[i]; out[i + 1] = data[i + 1]; out[i + 2] = data[i + 2]; out[i + 3] = 255; continue; }
    for (let c = 0; c < 3; c++) {
      const blur = (data[i - 4 + c] + data[i + 4 + c] + data[i - w * 4 + c] + data[i + w * 4 + c] + data[i + c] * 4) / 8;
      out[i + c] = data[i + c] + (data[i + c] - blur) * amount * 2;
    }
    out[i + 3] = 255;
  }
  return { data: out, width: w, height: h };
}

/** حدة الصورة: تباين لابلاس (قيمة منخفضة = ضبابية/اهتزاز) */
export function sharpness(img: Img): number {
  const { img: s } = resizeRGBA(img, 1000);
  const g = toGray(s);
  const { width: w, height: h, data: d } = g;
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const l = d[i - 1] + d[i + 1] + d[i - w] + d[i + w] - 4 * d[i];
    sum += l; sq += l * l; n++;
  }
  const mean = sum / n;
  return sq / n - mean * mean;
}

/** بصمة إدراكية dHash (64 بت) */
export function dHash(img: Img): string {
  const { img: s } = resizeRGBA(img, 64);
  const g = toGray(s);
  const W = 9, H = 8;
  const cells = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = Math.floor((x * g.width) / W), sy = Math.floor((y * g.height) / H);
    const ex = Math.max(sx + 1, Math.floor(((x + 1) * g.width) / W)), ey = Math.max(sy + 1, Math.floor(((y + 1) * g.height) / H));
    let acc = 0, n = 0;
    for (let yy = sy; yy < ey; yy++) for (let xx = sx; xx < ex; xx++) { acc += g.data[yy * g.width + xx]; n++; }
    cells[y * W + x] = acc / n;
  }
  let bits = '';
  for (let y = 0; y < H; y++) for (let x = 0; x < 8; x++) bits += cells[y * W + x] > cells[y * W + x + 1] ? '1' : '0';
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}

/** مؤشرات "هل هذه صورة مستند؟" لتجاهل الصور العائلية قبل OCR */
export interface DocnessMetrics { colorfulness: number; paper: number; skin: number; edges: number; score: number }

export function docness(img: Img): DocnessMetrics {
  const { img: s } = resizeRGBA(img, 256);
  const d = s.data, n = s.width * s.height;
  let srg = 0, syb = 0, srg2 = 0, syb2 = 0, paper = 0, skin = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const rg = r - g, yb = 0.5 * (r + g) - b;
    srg += rg; syb += yb; srg2 += rg * rg; syb2 += yb * yb;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    if (mx > 140 && sat < 0.22) paper++;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    if (cb >= 77 && cb <= 127 && cr >= 137 && cr <= 173 && mx > 60 && sat > 0.18) skin++;
  }
  const mrg = srg / n, myb = syb / n;
  const colorfulness = Math.sqrt(Math.max(0, srg2 / n - mrg * mrg) + Math.max(0, syb2 / n - myb * myb)) + 0.3 * Math.sqrt(mrg * mrg + myb * myb);
  const g = toGray(s);
  const m = sobelMag(g);
  let e = 0; for (let i = 0; i < m.length; i++) if (m[i] > 120) e++;
  const res = { colorfulness, paper: paper / n, skin: skin / n, edges: e / n, score: 0 };
  // درجة تقريبية: ورق كثير + ألوان قليلة + حواف دقيقة (نص)
  res.score = res.paper * 1.2 + Math.min(res.edges * 4, 0.6) - Math.max(0, (colorfulness - 25) / 60) - res.skin * 1.5;
  return res;
}

/** نسخة مخصصة لقراءة النص فقط: رمادية ومصغرة وبدون خطوط الجداول الطويلة
 *  (خطوط الجداول تربك تحليل تخطيط الصفحة في محرك OCR). لا تُستخدم في ملف PDF. */
export function ocrImage(src: Img, maxSide: number): { img: Img; removed: number } {
  const { img } = resizeRGBA(src, maxSide);
  const { width: w, height: h, data } = img;
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; i < w * h; i++, j += 4) g[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
  const dark = (v: number) => v < 140;
  const mask = new Uint8Array(w * h);
  const minH = Math.round(w / 6), minV = Math.round(h / 20);
  let removed = 0;
  for (let y = 0; y < h; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const d = x < w && dark(g[y * w + x]);
      if (d && start < 0) start = x;
      else if (!d && start >= 0) { if (x - start >= minH) { for (let k = start; k < x; k++) mask[y * w + k] = 1; removed++; } start = -1; }
    }
  }
  for (let x = 0; x < w; x++) {
    let start = -1;
    for (let y = 0; y <= h; y++) {
      const d = y < h && dark(g[y * w + x]);
      if (d && start < 0) start = y;
      else if (!d && start >= 0) { if (y - start >= minV) { for (let k = start; k < y; k++) mask[k * w + x] = 1; removed++; } start = -1; }
    }
  }
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let m = mask[i];
    if (!m) for (let dy = -1; dy <= 1 && !m; dy++) for (let dx = -1; dx <= 1 && !m; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < h && xx >= 0 && xx < w && mask[yy * w + xx]) m = 1;
    }
    const v = m ? 255 : g[i];
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255;
  }
  return { img: { data: out, width: w, height: h }, removed };
}
