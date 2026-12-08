import { useEffect, useRef, useState } from 'react';
import { FaImages, FaPause, FaPlay, FaStop, FaCircleInfo, FaFolderOpen, FaWandMagicSparkles } from 'react-icons/fa6';
import { TopBar } from '../components/common';
import { tr, useSettings, navigate, confirmDialog } from '../store';
import { cancelImport, discardJob, importState, onImport, pauseImport, pendingJob, resetImportView, resumeImport, startImport, type ImportState } from '../../core/importer';
import { getOcrState, onOcrState, preloadOcr, type OcrState } from '../../core/ocr';
import { folderName, getFolder } from '../../core/repo';
import type { ImportJob } from '../../core/types';

export default function Import() {
  const s = useSettings();
  const [st, setSt] = useState<ImportState>(importState());
  const [ocr, setOcr] = useState<OcrState>(getOcrState());
  const [pending, setPending] = useState<ImportJob | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => onImport(setSt), []);
  useEffect(() => onOcrState(setOcr), []);
  useEffect(() => { pendingJob().then(setPending); }, [st.finished]);

  const pick = () => { preloadOcr().catch(() => undefined); inputRef.current?.click(); };
  const onFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = Array.from(list);
    await startImport(files);
  };
  const pct = st.total ? Math.round((st.scanned / st.total) * 100) : 0;
  const elapsed = st.startedAt ? (Date.now() - st.startedAt) / 1000 : 0;
  const eta = st.scanned > 1 && st.running ? Math.round((elapsed / st.scanned) * (st.total - st.scanned)) : null;

  const label: Record<string, [string, string, string]> = {
    doc: ['محفوظ', 'Saved', 'ok'], review: ['قيد المراجعة', 'Review', 'warn'], dup: ['مكرر', 'Duplicate', ''], ignored: ['متجاهل', 'Ignored', ''],
    error: ['خطأ', 'Error', 'err'], pending: ['بالانتظار', 'Pending', ''], skipped: ['تمت سابقاً', 'Done before', ''],
  };
  const reasonText: Record<string, [string, string]> = {
    photo: ['صورة شخصية/عامة', 'Personal/general photo'], people: ['صورة أشخاص', 'Photo of people'], 'no-text': ['لا يوجد نص مستند', 'No document text'],
    screenshot: ['لقطة شاشة', 'Screenshot'], duplicate: ['موجود مسبقاً', 'Already archived'], already: ['عولج في جلسة سابقة', 'Processed earlier'],
  };

  return (
    <div className="page">
      <TopBar title={tr('الاستيراد الذكي من الصور', 'Smart import from photos')} />
      {!st.running && !st.finished && (
        <>
          <div className="card stack">
            <div className="row"><FaWandMagicSparkles color="var(--gold)" size={22} /><b>{tr('اختر مجموعة كبيرة من الصور دفعة واحدة', 'Select a large batch of photos at once')}</b></div>
            <p className="muted small" style={{ margin: 0 }}>
              {tr('سيفحص التطبيق كل صورة على جهازك: يتعرف على الفواتير والمستندات والشهادات والعقود والإيصالات، ويتجاهل الصور العائلية والشخصية، ويقرأ النص العربي والإنجليزي، ثم يصنّف كل مستند ويحوّله إلى PDF ويسمّيه ويحفظه تلقائياً دون تأكيد كل مستند على حدة.',
                'The app checks each photo on your device: it recognises bills, documents, certificates, contracts and receipts, skips family/personal photos, reads Arabic and English text, then classifies, converts to PDF, names and saves each document automatically.')}
            </p>
            <button className="btn btn-hero gold" onClick={pick}><span className="ico-box"><FaImages /></span>{tr('اختيار الصور', 'Choose photos')}</button>
            <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf,.heic,.heif" multiple className="hidden-input" onChange={e => { onFiles(e.target.files); e.target.value = ''; }} />
          </div>
          {pending && (
            <div className="card" style={{ borderColor: 'var(--gold)' }}>
              <b>{tr('استيراد سابق لم يكتمل', 'Unfinished previous import')}</b>
              <p className="small muted">{tr(`عولجت ${pending.items.length} صورة سابقاً. اختر الصور نفسها مرة أخرى وسيتخطى التطبيق ما عولج ويكمل من حيث توقف.`, `${pending.items.length} photos were processed. Select the same photos again and the app will skip them and continue.`)}</p>
              <div className="row">
                <button className="btn gold small" onClick={pick}>{tr('متابعة الاستيراد', 'Continue import')}</button>
                <button className="btn ghost small" onClick={async () => { if (await confirmDialog(tr('تجاهل التقدم السابق؟', 'Discard previous progress?'))) { await discardJob(); setPending(null); } }}>{tr('بدء من جديد', 'Start over')}</button>
              </div>
            </div>
          )}
          <div className="card small muted">
            <div className="row" style={{ alignItems: 'flex-start' }}><FaCircleInfo color="var(--gold)" style={{ flex: 'none', marginTop: 4 }} />
              <div>
                <p style={{ marginTop: 0 }}>{tr('لأسباب الخصوصية في المتصفحات، لا يمكن لأي موقع الوصول إلى ألبوم الصور كاملاً تلقائياً؛ يجب أن تختار الصور بنفسك من منتقي الصور (يمكنك تحديد الكل).', 'For privacy, browsers do not let any website read your whole photo album automatically; you choose the photos in the picker (you can select all).')}</p>
                <p>{tr('لا تُحذف الصور الأصلية من ألبومك ولا تُعدّل. تُعالج الصور على دفعات داخل جهازك دون رفعها لأي خادم.', 'Originals in your album are never deleted or modified. Photos are processed in batches on your device without uploading.')}</p>
                <p style={{ marginBottom: 0 }}>{tr('المستندات غير الواضحة أو غير المؤكدة تُحفظ في «المستندات قيد المراجعة».', 'Unclear or uncertain documents go to “Under review”.')}</p>
              </div>
            </div>
          </div>
        </>
      )}

      {(st.running || st.finished) && (
        <div className="card">
          <div className="row between"><b>{st.running ? (st.paused ? tr('متوقف مؤقتاً', 'Paused') : tr('جارٍ الفحص…', 'Scanning…')) : tr('اكتمل الاستيراد', 'Import complete')}</b><span className="pill">{st.scanned} / {st.total}</span></div>
          <div className="progress" style={{ margin: '12px 0' }}><i style={{ width: pct + '%' }} /></div>
          {ocr.status === 'loading' && <p className="small muted">{tr('تحميل محرك قراءة النصوص (مرة واحدة)…', 'Loading OCR engine (once)…')} {Math.round(ocr.progress * 100)}%</p>}
          {eta !== null && <p className="small muted" style={{ margin: '0 0 8px' }}>{tr('الوقت المتبقي التقريبي', 'Approx. time left')}: {eta > 90 ? `${Math.round(eta / 60)} ${tr('دقيقة', 'min')}` : `${eta} ${tr('ثانية', 's')}`}</p>}
          <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat-chip"><b>{st.scanned}</b><span>{tr('صورة فُحصت', 'scanned')}</span></div>
            <div className="stat-chip"><b>{st.docs + st.review}</b><span>{tr('مستند مكتشف', 'documents found')}</span></div>
            <div className="stat-chip"><b>{st.review}</b><span>{tr('قيد المراجعة', 'under review')}</span></div>
            <div className="stat-chip"><b>{st.dups}</b><span>{tr('مكرر', 'duplicates')}</span></div>
            <div className="stat-chip"><b>{st.ignored}</b><span>{tr('متجاهل', 'ignored')}</span></div>
            <div className="stat-chip"><b>{st.errors}</b><span>{tr('أخطاء', 'errors')}</span></div>
          </div>
          {st.running ? (
            <div className="row" style={{ marginTop: 14 }}>
              {st.paused ? <button className="btn gold" style={{ flex: 1 }} onClick={resumeImport}><FaPlay /> {tr('استئناف', 'Resume')}</button>
                : <button className="btn" style={{ flex: 1 }} onClick={pauseImport}><FaPause /> {tr('إيقاف مؤقت', 'Pause')}</button>}
              <button className="btn danger" onClick={async () => { if (await confirmDialog(tr('إيقاف الاستيراد؟', 'Stop import?'), tr('يُحفظ ما تم ويمكنك المتابعة لاحقاً.', 'Progress is saved; you can continue later.'))) cancelImport(); }}><FaStop /> {tr('إيقاف', 'Stop')}</button>
            </div>
          ) : (
            <div className="row" style={{ marginTop: 14 }}>
              {st.review > 0 && <button className="btn gold" style={{ flex: 1 }} onClick={() => navigate(`/folder/sys-review`)}>{tr('مراجعة المستندات غير المؤكدة', 'Review uncertain documents')}</button>}
              <button className="btn" style={{ flex: 1 }} onClick={resetImportView}>{tr('استيراد جديد', 'New import')}</button>
            </div>
          )}
          {st.running && <p className="small muted" style={{ marginBottom: 0 }}>{tr('أبقِ التطبيق مفتوحاً أثناء الاستيراد. التقدم محفوظ إن انقطع.', 'Keep the app open while importing. Progress is saved if interrupted.')}</p>}
        </div>
      )}

      {st.items.some(i => i.status !== 'pending') && (
        <div className="card">
          <h3>{tr('النتائج', 'Results')}</h3>
          {st.items.map((it, i) => it.status === 'pending' ? null : (
            <div key={i} className="setting" style={{ padding: '8px 0' }}>
              <div className="txt"><b style={{ fontSize: '.88rem', direction: 'ltr', textAlign: 'start' }}>{it.name}</b>
                <small>{it.folderId ? folderName(getFolder(it.folderId), s.lang) : it.reason ? (reasonText[it.reason]?.[s.lang === 'en' ? 1 : 0] || it.reason) : ''}</small></div>
              <span className={'pill ' + label[it.status][2]}>{label[it.status][s.lang === 'en' ? 1 : 0]}</span>
              {(it.docId || it.dupOf) && <a className="icon-btn" href={`#/doc/${it.docId || it.dupOf}`} aria-label={tr('فتح', 'Open')}><FaFolderOpen /></a>}
            </div>
          )).reverse()}
        </div>
      )}
    </div>
  );
}
