// عمليات على عدة مستندات: دمج، تصدير، نقل
import JSZip from 'jszip';
import { uid } from '../core/crypto';
import { mergePdfs } from '../core/pdf';
import { allDocs, folderName, getBlob, getBlobBytes, getFolder, insertDoc, listFolders, moveDoc, trashDoc } from '../core/repo';
import { safeFileName, shareOrDownload } from '../core/share';
import { settings } from '../core/settings';
import type { DocRecord } from '../core/types';
import { chooseDialog, confirmDialog, toast, tr } from './store';

export async function mergeDocs(ids: string[]): Promise<DocRecord | null> {
  const docs = ids.map(id => allDocs().find(d => d.id === id)).filter(Boolean) as DocRecord[];
  if (docs.length < 2) { toast(tr('اختر مستندين أو أكثر', 'Select two or more documents'), { kind: 'warn' }); return null; }
  const bytes = await Promise.all(docs.map(d => getBlobBytes(d.pdfBlob)));
  const first = docs[0];
  const title = `${first.title} (${tr('مدمج', 'merged')})`;
  const merged = await mergePdfs(bytes, { title, subject: docs.map(d => d.text).join('\n\n').slice(0, 4000) });
  const thumb = first.thumbBlob ? await getBlob(first.thumbBlob) : null;
  const pdfId = uid(), thumbId = thumb ? uid() : null;
  const now = Date.now();
  const doc: DocRecord = {
    ...first, id: uid(), title, createdAt: now, updatedAt: now, text: docs.map(d => d.text).join('\n\n'),
    tags: Array.from(new Set(docs.flatMap(d => d.tags))), notes: docs.map(d => d.notes).filter(Boolean).join('\n'),
    pageCount: docs.reduce((n, d) => n + d.pageCount, 0), size: merged.length, pdfBlob: pdfId, thumbBlob: thumbId, originalBlobs: [],
    sha: [], phash: [], source: 'merge', favorite: false, deletedAt: null,
  };
  const blobs = [{ id: pdfId, blob: new Blob([merged as BlobPart], { type: 'application/pdf' }) }];
  if (thumb && thumbId) blobs.push({ id: thumbId, blob: thumb });
  await insertDoc(doc, blobs);
  if (await confirmDialog(tr('تم الدمج', 'Merged'), tr('نقل المستندات الأصلية إلى سلة المحذوفات؟', 'Move the original documents to the trash?'), { okText: tr('نعم، انقلها', 'Yes, move') })) {
    for (const d of docs) await trashDoc(d.id);
  }
  toast(tr('تم إنشاء مستند مدمج', 'Merged document created'), { kind: 'ok' });
  return doc;
}

export async function exportDocsZip(docs: DocRecord[], name: string) {
  if (!docs.length) { toast(tr('لا توجد مستندات للتصدير', 'Nothing to export'), { kind: 'warn' }); return; }
  toast(tr('جارٍ تجهيز الملف…', 'Preparing file…'));
  const zip = new JSZip();
  const used = new Set<string>();
  for (const d of docs) {
    const b = await getBlob(d.pdfBlob);
    if (!b) continue;
    let fn = safeFileName(d.title, 'pdf');
    let k = 2;
    while (used.has(fn)) fn = safeFileName(`${d.title} (${k++})`, 'pdf');
    used.add(fn);
    zip.file(fn, b);
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  await shareOrDownload(blob, safeFileName(name, 'zip'));
}

export async function pickFolder(title: string, excludeId?: string): Promise<string | null> {
  const lang = settings().lang;
  const opts = listFolders().filter(f => f.id !== excludeId && !f.hidden).map(f => ({ value: f.id, label: (f.parentId ? '↳ ' : '') + folderName(f, lang) }));
  return chooseDialog(title, opts);
}

export async function moveDocs(ids: string[], excludeId?: string) {
  const to = await pickFolder(tr('نقل إلى محفظة', 'Move to folder'), excludeId);
  if (!to) return;
  for (const id of ids) await moveDoc(id, to, true);
  toast(tr(`تم النقل إلى «${folderName(getFolder(to), settings().lang)}» وسيتعلم التصنيف من ذلك`, `Moved to “${folderName(getFolder(to), settings().lang)}”; the classifier will learn from it`), { kind: 'ok' });
}
