// المشاركة والتصدير والطباعة بالطرق التي يسمح بها النظام
// (في الآيفون: قائمة المشاركة ← «حفظ في الملفات»، وفي الأندرويد: مدير الملفات/التنزيلات)

export function safeFileName(name: string, ext: string): string {
  const base = name.replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'document';
  return `${base}.${ext}`;
}

export function canShareFiles(files: File[]): boolean {
  try { return !!navigator.canShare && navigator.canShare({ files }); } catch { return false; }
}

export async function shareOrDownload(blob: Blob, filename: string, title?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type });
  if (canShareFiles([file])) {
    try { await navigator.share({ files: [file], title: title || filename }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  download(blob, filename);
  return 'downloaded';
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function isIOS(): boolean {
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** طباعة PDF: إطار مخفي على الحاسوب والأندرويد، وقائمة المشاركة ← طباعة في iOS */
export async function printPdf(blob: Blob, filename: string): Promise<void> {
  if (isIOS()) { await shareOrDownload(blob, filename); return; }
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  iframe.src = url;
  document.body.appendChild(iframe);
  await new Promise<void>(res => { iframe.onload = () => res(); setTimeout(res, 4000); });
  try { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); }
  catch { window.open(url, '_blank', 'noopener'); }
  setTimeout(() => { iframe.remove(); URL.revokeObjectURL(url); }, 120_000);
}
