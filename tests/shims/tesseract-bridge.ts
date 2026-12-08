// للاختبار المحلي فقط: يستبدل tesseract.js (غير المتاح في بيئة الاختبار دون إنترنت)
// بجسر إلى محرك Tesseract 5 الأصلي على خادم الاختبار المحلي (نفس المحرك ونفس بيانات ara/eng).
export async function createWorker(_langs: string[], _oem: number, opts: { logger?: (m: { status: string; progress: number }) => void }) {
  opts?.logger?.({ status: 'loading', progress: 0.5 });
  await new Promise(r => setTimeout(r, 50));
  let psm = '4';
  return {
    async setParameters(p: Record<string, string>) { if (p.tessedit_pageseg_mode) psm = p.tessedit_pageseg_mode; },
    async recognize(image: Blob, o: { rectangle?: { left: number; top: number; width: number; height: number } } = {}) {
      const q = new URLSearchParams({ psm });
      if (o.rectangle) q.set('rect', [o.rectangle.left, o.rectangle.top, o.rectangle.width, o.rectangle.height].join(','));
      const r = await fetch('/__ocr?' + q, { method: 'POST', body: image });
      if (!r.ok) throw new Error('ocr bridge failed');
      return { data: await r.json() };
    },
    async terminate() { /* */ },
  };
}
export default { createWorker };
