import { Fragment, useEffect, useRef, useState } from 'react';
import {
  FaShareNodes, FaPrint, FaDownload, FaStar, FaRegStar, FaArrowRightArrowLeft, FaPen, FaTrash, FaRotateLeft, FaRotateRight,
  FaScissors, FaPlus, FaArrowUp, FaArrowDown, FaCamera, FaImage, FaBell, FaTriangleExclamation, FaCheck, FaWandMagicSparkles,
} from 'react-icons/fa6';
import PdfViewer from '../components/PdfViewer';
import { Empty, TopBar, PinPad, Sheet } from '../components/common';
import { confirmDialog, navigate, promptDialog, toast, tr, useDataVersion, useRoute, useSettings } from '../store';
import {
  allDocs, docTextKey, folderName, folderPath, getBlob, getBlobBytes, getDoc, getFolder, insertDoc, isFolderLocked,
  replacePdf, trashDoc, unlockFolder, updateDoc,
} from '../../core/repo';
import { appendImagePages, deletePages, reorderPages, rotatePages, setPdfTitle, splitPdf, type PdfPageInput } from '../../core/pdf';
import { pageToBlob, renderPage, type PdfDoc } from '../../core/pdfview';
import { printPdf, safeFileName, shareOrDownload, download } from '../../core/share';
import { buildTitle } from '../../core/extract';
import { formatMoney } from '../../core/stats';
import { formatBytes } from '../../core/storage';
import { KIND_LABELS, deleteReminder, listReminders, saveReminder, daysUntil } from '../../core/reminders';
import { makeThumb } from '../../core/imaging/client';
import { preparePage } from '../../core/pipeline';
import { settings } from '../../core/settings';
import { uid } from '../../core/crypto';
import { moveDocs } from '../docOps';
import type { DocRecord, ExtractedFields, ReminderKind } from '../../core/types';

type Tab = 'info' | 'pages' | 'text' | 'notes' | 'reminders';

export default function DocView() {
  useDataVersion();
  const s = useSettings();
  const r = useRoute();
  const id = r.parts[1];
  const doc = getDoc(id);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [tab, setTab] = useState<Tab>('info');
  const [pdfDoc, setPdfDoc] = useState<PdfDoc | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState(0);

  useEffect(() => {
    let alive = true;
    setBytes(null);
    if (doc && !isFolderLocked(doc.folderId)) getBlobBytes(doc.pdfBlob).then(b => alive && setBytes(b)).catch(() => toast(tr('تعذر قراءة الملف', 'Could not read file'), { kind: 'err' }));
    return () => { alive = false; };
  }, [doc?.pdfBlob, doc && isFolderLocked(doc.folderId)]);

  if (!doc) return <div className="page"><TopBar title={tr('المستند', 'Document')} /><Empty text={tr('المستند غير موجود', 'Document not found')} /></div>;
  const folder = getFolder(doc.folderId);
  if (isFolderLocked(doc.folderId)) {
    return (
      <div className="page"><TopBar title={tr('محفظة مقفلة', 'Locked folder')} />
        <div className="card"><PinPad error={pinErr} onDone={async p => { if (!(await unlockFolder(doc.folderId, p))) setPinErr(e => e + 1); }} /></div>
      </div>
    );
  }
  const fileName = safeFileName(doc.title, 'pdf');
  const pdfBlob = () => new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const dupOf = (() => { const k = docTextKey(doc); return k ? allDocs().find(d => d.id !== doc.id && docTextKey(d) === k) : undefined; })();

  const rename = async () => {
    const t = await promptDialog(tr('إعادة تسمية المستند', 'Rename document'), { value: doc.title });
    if (!t || t === doc.title) return;
    await updateDoc(doc.id, { title: t.trim() });
    if (bytes) await replacePdf(doc.id, await setPdfTitle(bytes, t.trim()), doc.pageCount);
  };

  const withBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try { await fn(); } catch (e) { toast(tr('تعذر تنفيذ العملية', 'Operation failed'), { kind: 'err' }); console.warn((e as Error)?.name); }
    setBusy(null);
  };

  const thumbFromPdf = async (b: Uint8Array): Promise<Blob | undefined> => {
    try {
      const { openPdf, closePdf } = await import('../../core/pdfview');
      const d = await openPdf(b);
      const p = await pageToBlob(d, 1, 700);
      closePdf(d);
      return await makeThumb(p.blob, 360);
    } catch { return undefined; }
  };

  const applyPdf = async (nb: Uint8Array, count: number, thumb = true) => {
    await replacePdf(doc.id, nb, count, thumb ? await thumbFromPdf(nb) : undefined);
  };

  return (
    <div className="page wide">
      <TopBar title={doc.title} back={`/folder/${doc.folderId}`} actions={
        <button className="icon-btn" onClick={() => updateDoc(doc.id, { favorite: !doc.favorite })} aria-label={tr('المفضلة', 'Favourite')}>{doc.favorite ? <FaStar /> : <FaRegStar />}</button>
      } />
      {folder?.system === 'review' && <ReviewBanner doc={doc} />}
      {dupOf && (
        <div className="card row" style={{ borderColor: '#f2c46d' }}>
          <FaTriangleExclamation color="#f2c46d" />
          <span className="small">{tr('قد يكون هذا المستند مكرراً لـ', 'This may duplicate')} <a href={`#/doc/${dupOf.id}`}>{dupOf.title}</a></span>
        </div>
      )}
      <div className="home-cols" style={{ marginTop: 10 }}>
        <div>
          <PdfViewer bytes={bytes} onDoc={setPdfDoc} />
          <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
            <button className="btn gold small" disabled={!bytes} onClick={() => shareOrDownload(pdfBlob(), fileName, doc.title)}><FaShareNodes /> {tr('مشاركة / حفظ في الملفات', 'Share / Save to Files')}</button>
            <button className="btn small" disabled={!bytes} onClick={() => printPdf(pdfBlob(), fileName)}><FaPrint /> {tr('طباعة', 'Print')}</button>
            <button className="btn small" disabled={!bytes} onClick={() => download(pdfBlob(), fileName)}><FaDownload /> {tr('تصدير PDF', 'Export PDF')}</button>
            <button className="btn small" onClick={() => moveDocs([doc.id], doc.folderId)}><FaArrowRightArrowLeft /> {tr('نقل', 'Move')}</button>
            <button className="btn small" onClick={rename}><FaPen /> {tr('إعادة تسمية', 'Rename')}</button>
            <button className="btn small danger" onClick={async () => {
              if (!(await confirmDialog(tr('حذف المستند؟', 'Delete document?'), tr('سيُنقل إلى سلة المحذوفات ويمكن استرجاعه.', 'It will move to the trash and can be restored.'), { danger: true, okText: tr('حذف', 'Delete') }))) return;
              await trashDoc(doc.id);
              toast(tr('نُقل إلى سلة المحذوفات', 'Moved to trash'), { kind: 'ok', action: { label: tr('تراجع', 'Undo'), run: () => updateDoc(doc.id, { deletedAt: null }) } });
              navigate(`/folder/${doc.folderId}`, true);
            }}><FaTrash /></button>
          </div>
          {busy && <div className="card row" style={{ marginTop: 10 }}><span className="spinner" /> {busy}</div>}
        </div>
        <div>
          <div className="tabs" role="tablist">
            {([['info', tr('المعلومات', 'Info')], ['pages', tr('الصفحات', 'Pages')], ['text', tr('النص', 'Text')], ['notes', tr('ملاحظات ووسوم', 'Notes & tags')], ['reminders', tr('التذكيرات', 'Reminders')]] as [Tab, string][]).map(([k, l]) => (
              <button key={k} role="tab" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          {tab === 'info' && <InfoTab doc={doc} lang={s.lang} />}
          {tab === 'text' && (
            <div className="card">
              <h3>{tr('النص المقروء من المستند', 'Text read from the document')}</h3>
              {doc.text.trim() ? <div className="ocr-text">{doc.text}</div> : <p className="muted">{tr('لم يُعثر على نص مقروء.', 'No readable text found.')}</p>}
              <p className="muted small">{tr('القراءة تمت محلياً على جهازك. قد تحتوي على أخطاء قراءة؛ صحّح الحقول من تبويب المعلومات.', 'Read locally on your device. It may contain recognition errors; correct fields in the Info tab.')}</p>
            </div>
          )}
          {tab === 'notes' && <NotesTab doc={doc} />}
          {tab === 'reminders' && <RemindersTab doc={doc} />}
          {tab === 'pages' && pdfDoc && bytes && (
            <PagesTab pdf={pdfDoc} doc={doc} busy={!!busy}
              onRotate={(idx, d) => withBusy(tr('جارٍ التدوير…', 'Rotating…'), async () => { await applyPdf(await rotatePages(bytes, idx, d), doc.pageCount); })}
              onDelete={idx => withBusy(tr('جارٍ الحذف…', 'Deleting…'), async () => {
                if (idx.length >= doc.pageCount) { toast(tr('لا يمكن حذف كل الصفحات', 'Cannot delete all pages'), { kind: 'warn' }); return; }
                if (!(await confirmDialog(tr(`حذف ${idx.length} صفحة؟`, `Delete ${idx.length} page(s)?`), undefined, { danger: true }))) return;
                await applyPdf(await deletePages(bytes, idx), doc.pageCount - idx.length);
              })}
              onReorder={order => withBusy(tr('جارٍ إعادة الترتيب…', 'Reordering…'), async () => { await applyPdf(await reorderPages(bytes, order), order.length); })}
              onSplit={async idx => withBusy(tr('جارٍ التقسيم…', 'Splitting…'), async () => {
                const mode = idx.length ? 'selected' : 'each';
                const ranges = mode === 'selected' ? [idx] : [...Array(doc.pageCount).keys()].map(i => [i]);
                const parts = await splitPdf(bytes, ranges);
                let n = 1;
                for (const p of parts) {
                  const pdfId = uid(); const th = await thumbFromPdf(p); const thId = th ? uid() : null;
                  const nd: DocRecord = { ...doc, id: uid(), title: `${doc.title} - ${tr('جزء', 'part')} ${n++}`, pdfBlob: pdfId, thumbBlob: thId, originalBlobs: [], sha: [], phash: [],
                    pageCount: ranges[n - 2].length, size: p.length, createdAt: Date.now(), updatedAt: Date.now(), source: 'split', favorite: false };
                  const blobs = [{ id: pdfId, blob: new Blob([p as BlobPart], { type: 'application/pdf' }) }];
                  if (th && thId) blobs.push({ id: thId, blob: th });
                  await insertDoc(nd, blobs);
                }
                if (mode === 'selected' && idx.length < doc.pageCount && await confirmDialog(tr('حذف الصفحات المنقولة من المستند الأصلي؟', 'Remove the extracted pages from the original?'))) {
                  await applyPdf(await deletePages(bytes, idx), doc.pageCount - idx.length);
                }
                toast(tr(`تم إنشاء ${parts.length} مستند جديد`, `${parts.length} new document(s) created`), { kind: 'ok' });
              })}
              onAddFiles={files => withBusy(tr('جارٍ إضافة الصفحات…', 'Adding pages…'), async () => {
                const pages: PdfPageInput[] = [];
                const texts: string[] = [];
                for (const f of Array.from(files)) {
                  const p = await preparePage(f);
                  pages.push({ jpeg: new Uint8Array(await p.jpeg.arrayBuffer()), w: p.w, h: p.h, ocr: p.ocr });
                  texts.push(p.text);
                }
                const nb = await appendImagePages(bytes, pages, settings().pageSize, settings().searchablePdf);
                await applyPdf(nb, doc.pageCount + pages.length, false);
                await updateDoc(doc.id, { text: [doc.text, ...texts].join('\n\n') });
              })}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewBanner({ doc }: { doc: DocRecord }) {
  const lang = settings().lang;
  const reasons: Record<string, [string, string]> = {
    'low-confidence': ['لم يتأكد التطبيق من نوع المستند', 'The app was not sure about the document type'],
    'low-text': ['النص المقروء قليل أو غير واضح', 'Little or unclear text was read'],
    blurry: ['الصورة غير واضحة (اهتزاز أو ضبابية)', 'The image is blurry'],
  };
  const r = reasons[doc.reviewReason || 'low-confidence'];
  return (
    <div className="card" style={{ borderColor: '#f2c46d' }}>
      <div className="row"><FaTriangleExclamation color="#f2c46d" /><b>{tr('قيد المراجعة', 'Under review')}</b></div>
      <p className="small muted" style={{ margin: '6px 0' }}>{r ? r[lang === 'en' ? 1 : 0] : ''}. {tr('اختر المحفظة الصحيحة وسيتعلم التطبيق من اختيارك.', 'Pick the right folder and the app will learn from your choice.')}</p>
      <button className="btn gold small" onClick={() => moveDocs([doc.id], doc.folderId)}><FaCheck /> {tr('تأكيد التصنيف', 'Confirm category')}</button>
    </div>
  );
}

const FIELD_DEFS: Array<[keyof ExtractedFields, string, string, string?]> = [
  ['issuer', 'اسم الجهة', 'Issuer'],
  ['company', 'اسم الشركة', 'Company'],
  ['docType', 'نوع المستند', 'Document type'],
  ['issueDate', 'تاريخ الإصدار', 'Issue date', 'date'],
  ['expiryDate', 'تاريخ الانتهاء', 'Expiry date', 'date'],
  ['dueDate', 'تاريخ السداد', 'Payment due', 'date'],
  ['invoiceNo', 'رقم الفاتورة', 'Invoice no.'],
  ['transactionNo', 'رقم المعاملة', 'Transaction no.'],
  ['caseNo', 'رقم القضية', 'Case no.'],
  ['amount', 'المبلغ المستحق', 'Amount due', 'number'],
  ['currency', 'العملة', 'Currency'],
  ['vehiclePlate', 'رقم اللوحة', 'Plate no.'],
  ['vehicleInfo', 'بيانات السيارة', 'Vehicle info'],
];

function InfoTab({ doc, lang }: { doc: DocRecord; lang: 'ar' | 'en' }) {
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState<ExtractedFields>(doc.fields);
  useEffect(() => setF(doc.fields), [doc.id, doc.updatedAt]);
  const folder = getFolder(doc.folderId);
  const save = async (retitle: boolean) => {
    const fields: ExtractedFields = {};
    for (const [k] of FIELD_DEFS) {
      const v = f[k];
      if (v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))) continue;
      (fields as Record<string, unknown>)[k] = k === 'amount' ? Number(v) : typeof v === 'string' ? v.trim() : v;
    }
    const patch: Partial<DocRecord> = { fields };
    if (retitle) patch.title = buildTitle(fields, folderName(folder, lang), lang);
    await updateDoc(doc.id, patch);
    setEditing(false);
    toast(tr('تم حفظ البيانات', 'Saved'), { kind: 'ok' });
  };
  const src: Record<string, [string, string]> = { camera: ['تصوير', 'Camera'], import: ['استيراد ذكي', 'Smart import'], file: ['ملف', 'File'], merge: ['دمج', 'Merge'], split: ['تقسيم', 'Split'] };
  return (
    <div className="card">
      <div className="row between"><h3>{tr('البيانات المستخرجة', 'Extracted data')}</h3>
        {!editing ? <button className="btn small" onClick={() => setEditing(true)}><FaPen /> {tr('تصحيح', 'Correct')}</button> : null}
      </div>
      {!editing ? (
        <dl className="kv">
          {FIELD_DEFS.filter(([k]) => doc.fields[k] !== undefined).map(([k, ar, en]) => (
            <Fragment key={k}><dt>{lang === 'en' ? en : ar}</dt><dd>{k === 'amount' && doc.fields.currency ? formatMoney(doc.fields.amount!, doc.fields.currency, lang) : String(doc.fields[k])}</dd></Fragment>
          ))}
          {!Object.keys(doc.fields).length && <dd className="muted" style={{ gridColumn: '1 / -1' }}>{tr('لم تُستخرج بيانات. يمكنك إضافتها يدوياً.', 'No data extracted. You can add it manually.')}</dd>}
        </dl>
      ) : (
        <div>
          {FIELD_DEFS.map(([k, ar, en, type]) => (
            <label className="field" key={k}><span>{lang === 'en' ? en : ar}</span>
              {k === 'currency' ? (
                <select className="input" value={f.currency || ''} onChange={e => setF({ ...f, currency: e.target.value || undefined })}>
                  <option value="">—</option>
                  {['OMR', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'USD', 'EUR', 'GBP', 'INR'].map(c => <option key={c}>{c}</option>)}
                </select>
              ) : (
                <input className="input" type={type || 'text'} step={k === 'amount' ? '0.001' : undefined} value={(f[k] as string | number | undefined) ?? ''}
                  onChange={e => setF({ ...f, [k]: type === 'number' ? (e.target.value === '' ? undefined : parseFloat(e.target.value)) : e.target.value })} />
              )}
            </label>
          ))}
          <div className="row wrap">
            <button className="btn gold small" onClick={() => save(false)}>{tr('حفظ', 'Save')}</button>
            <button className="btn small" onClick={() => save(true)}><FaWandMagicSparkles /> {tr('حفظ وإعادة التسمية تلقائياً', 'Save & auto-rename')}</button>
            <button className="btn ghost small" onClick={() => { setF(doc.fields); setEditing(false); }}>{tr('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      )}
      <h3 style={{ marginTop: 16 }}>{tr('تفاصيل الملف', 'File details')}</h3>
      <dl className="kv small">
        <dt>{tr('المحفظة', 'Folder')}</dt><dd>{folderPath(doc.folderId, lang)}</dd>
        <dt>{tr('ثقة التصنيف', 'Classification confidence')}</dt><dd>{Math.round(doc.confidence * 100)}% ({doc.classifiedBy === 'user' ? tr('يدوي', 'manual') : tr('تلقائي', 'auto')})</dd>
        <dt>{tr('الصفحات', 'Pages')}</dt><dd>{doc.pageCount}</dd>
        <dt>{tr('الحجم', 'Size')}</dt><dd>{formatBytes(doc.size, lang)}</dd>
        {doc.dpi && <><dt>{tr('الدقة الفعلية', 'Effective resolution')}</dt><dd>{doc.dpi} DPI {doc.dpi >= 300 ? '✓' : tr('(أقل من 300 بسبب دقة الصورة الأصلية)', '(below 300 due to source resolution)')}</dd></>}
        <dt>{tr('المصدر', 'Source')}</dt><dd>{src[doc.source]?.[lang === 'en' ? 1 : 0]}{doc.sourceName ? ` — ${doc.sourceName}` : ''}</dd>
        <dt>{tr('تاريخ الإضافة', 'Added')}</dt><dd>{new Date(doc.createdAt).toLocaleString(lang === 'ar' ? 'ar-OM' : 'en-GB')}</dd>
      </dl>
      <label className="row small" style={{ marginTop: 10, gap: 8 }}>
        <input type="checkbox" checked={!doc.excludeFromStats} onChange={e => updateDoc(doc.id, { excludeFromStats: !e.target.checked })} /> {tr('احتساب المبلغ في الإحصائيات', 'Include amount in statistics')}
      </label>
      {doc.originalBlobs.length > 0 && (
        <button className="btn small" style={{ marginTop: 10 }} onClick={async () => {
          for (let i = 0; i < doc.originalBlobs.length; i++) { const b = await getBlob(doc.originalBlobs[i]); if (b) download(b, safeFileName(`${doc.title} - original ${i + 1}`, 'jpg')); }
        }}><FaImage /> {tr('تنزيل الصورة الأصلية', 'Download original image')}</button>
      )}
    </div>
  );
}

function NotesTab({ doc }: { doc: DocRecord }) {
  const [notes, setNotes] = useState(doc.notes);
  const [tag, setTag] = useState('');
  useEffect(() => setNotes(doc.notes), [doc.id]);
  return (
    <div className="card">
      <h3>{tr('ملاحظات', 'Notes')}</h3>
      <textarea className="input" value={notes} onChange={e => setNotes(e.target.value)} onBlur={() => notes !== doc.notes && updateDoc(doc.id, { notes })} placeholder={tr('أضف ملاحظة…', 'Add a note…')} />
      <h3 style={{ marginTop: 14 }}>{tr('العلامات والتصنيفات', 'Tags')}</h3>
      <div className="row wrap">
        {doc.tags.map(t => <button key={t} className="pill" onClick={() => updateDoc(doc.id, { tags: doc.tags.filter(x => x !== t) })}>{t} ×</button>)}
      </div>
      <form className="row" style={{ marginTop: 8 }} onSubmit={e => { e.preventDefault(); const t = tag.trim(); if (t && !doc.tags.includes(t)) updateDoc(doc.id, { tags: [...doc.tags, t] }); setTag(''); }}>
        <input className="input" value={tag} onChange={e => setTag(e.target.value)} placeholder={tr('علامة جديدة', 'New tag')} />
        <button className="btn small" type="submit"><FaPlus /></button>
      </form>
    </div>
  );
}

function RemindersTab({ doc }: { doc: DocRecord }) {
  const lang = settings().lang;
  const list = listReminders().filter(r => r.docId === doc.id);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<ReminderKind>('other');
  const [due, setDue] = useState(doc.fields.expiryDate || doc.fields.dueDate || '');
  const [lead, setLead] = useState(settings().reminderLeadDays);
  return (
    <div className="card">
      <h3>{tr('تذكيرات هذا المستند', 'Reminders for this document')}</h3>
      {list.length === 0 && <p className="muted small">{tr('لا توجد تذكيرات.', 'No reminders.')}</p>}
      {list.map(r => (
        <div key={r.id} className="setting">
          <FaBell color="var(--gold)" />
          <div className="txt"><b>{r.title}</b><small>{r.due} · {tr(`تنبيه قبل ${r.leadDays} يوم`, `alert ${r.leadDays}d before`)} · {daysUntil(r.due)} {tr('يوم متبقٍ', 'days left')}</small></div>
          <button className="icon-btn" aria-label={tr('حذف', 'Delete')} onClick={() => deleteReminder(r.id)}><FaTrash /></button>
        </div>
      ))}
      {!adding ? <button className="btn small" onClick={() => setAdding(true)}><FaPlus /> {tr('إضافة تذكير', 'Add reminder')}</button> : (
        <div style={{ marginTop: 10 }}>
          <label className="field"><span>{tr('النوع', 'Type')}</span>
            <select className="input" value={kind} onChange={e => setKind(e.target.value as ReminderKind)}>
              {(Object.keys(KIND_LABELS) as ReminderKind[]).map(k => <option key={k} value={k}>{KIND_LABELS[k][lang === 'en' ? 1 : 0]}</option>)}
            </select>
          </label>
          <label className="field"><span>{tr('الموعد', 'Date')}</span><input className="input" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
          <label className="field"><span>{tr('التنبيه المسبق (أيام)', 'Alert in advance (days)')}</span><input className="input" type="number" min={0} max={365} value={lead} onChange={e => setLead(+e.target.value)} /></label>
          <div className="row">
            <button className="btn gold small" onClick={async () => {
              if (!due) { toast(tr('حدد الموعد', 'Pick a date'), { kind: 'warn' }); return; }
              await saveReminder({ docId: doc.id, kind, due, leadDays: lead, title: `${KIND_LABELS[kind][lang === 'en' ? 1 : 0]} — ${doc.title}` });
              setAdding(false); toast(tr('تمت إضافة التذكير', 'Reminder added'), { kind: 'ok' });
            }}>{tr('حفظ', 'Save')}</button>
            <button className="btn ghost small" onClick={() => setAdding(false)}>{tr('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function PagesTab({ pdf, doc, busy, onRotate, onDelete, onReorder, onSplit, onAddFiles }: {
  pdf: PdfDoc; doc: DocRecord; busy: boolean;
  onRotate: (idx: number[], d: number) => void; onDelete: (idx: number[]) => void; onReorder: (o: number[]) => void;
  onSplit: (idx: number[]) => void; onAddFiles: (f: FileList) => void;
}) {
  const [sel, setSel] = useState<number[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [addSheet, setAddSheet] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setOrder([...Array(pdf.numPages).keys()]); setSel([]); }, [pdf]);
  useEffect(() => {
    let cancel = false;
    (async () => {
      const cs = strip.current?.querySelectorAll('canvas');
      if (!cs) return;
      for (let i = 0; i < cs.length && !cancel; i++) {
        const pi = Number(cs[i].dataset.page);
        try { await renderPage(pdf, pi + 1, cs[i] as HTMLCanvasElement, 70); } catch { /* */ }
      }
    })();
    return () => { cancel = true; };
  }, [pdf]);
  const toggle = (i: number) => setSel(s => (s.includes(i) ? s.filter(x => x !== i) : [...s, i]));
  const move = (dir: -1 | 1) => {
    if (sel.length !== 1) { toast(tr('حدد صفحة واحدة لتحريكها', 'Select one page to move'), { kind: 'warn' }); return; }
    const pos = order.indexOf(sel[0]); const np = pos + dir;
    if (np < 0 || np >= order.length) return;
    const o = order.slice(); [o[pos], o[np]] = [o[np], o[pos]]; setOrder(o);
  };
  const changed = order.some((v, i) => v !== i);
  const target = sel.length ? sel : [...Array(pdf.numPages).keys()];
  return (
    <div className="card">
      <h3>{tr('إدارة الصفحات', 'Manage pages')}</h3>
      <p className="muted small" style={{ marginTop: 0 }}>{tr('اضغط على الصفحات لتحديدها. بدون تحديد تُطبّق العملية على كل الصفحات.', 'Tap pages to select. Without a selection, actions apply to all pages.')}</p>
      <div className="page-strip" ref={strip}>
        {order.map((p, i) => (
          <div key={p} className={'pg' + (sel.includes(p) ? ' sel' : '')} onClick={() => toggle(p)}>
            <canvas data-page={p} /><b>{i + 1}</b>
          </div>
        ))}
      </div>
      <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
        <button className="btn small" disabled={busy} onClick={() => onRotate(target, -90)}><FaRotateLeft /></button>
        <button className="btn small" disabled={busy} onClick={() => onRotate(target, 90)}><FaRotateRight /></button>
        <button className="btn small" disabled={busy} onClick={() => move(-1)}><FaArrowUp /> {tr('للأمام', 'Earlier')}</button>
        <button className="btn small" disabled={busy} onClick={() => move(1)}><FaArrowDown /> {tr('للخلف', 'Later')}</button>
        {changed && <button className="btn gold small" disabled={busy} onClick={() => onReorder(order)}><FaCheck /> {tr('حفظ الترتيب', 'Save order')}</button>}
        <button className="btn small" disabled={busy || doc.pageCount < 2} onClick={() => onSplit(sel)}><FaScissors /> {sel.length ? tr('فصل المحدد', 'Split selected') : tr('تقسيم كل صفحة', 'Split every page')}</button>
        <button className="btn small danger" disabled={busy || !sel.length} onClick={() => onDelete(sel)}><FaTrash /> {tr('حذف المحدد', 'Delete selected')}</button>
        <button className="btn small" disabled={busy} onClick={() => setAddSheet(true)}><FaPlus /> {tr('إضافة صفحات', 'Add pages')}</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden-input" onChange={e => { if (e.target.files?.length) onAddFiles(e.target.files); e.target.value = ''; }} />
      {addSheet && (
        <Sheet title={tr('إضافة صفحات', 'Add pages')} onClose={() => setAddSheet(false)}>
          <div className="menu-list">
            <button onClick={() => { setAddSheet(false); navigate(`/camera?append=${doc.id}`); }}><FaCamera /> {tr('تصوير صفحات جديدة', 'Scan new pages')}</button>
            <button onClick={() => { setAddSheet(false); fileRef.current?.click(); }}><FaImage /> {tr('اختيار صور من الجهاز', 'Choose images from device')}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

