import { useEffect, useRef, useState } from 'react';
import { FaXmark, FaBolt, FaLayerGroup, FaImage, FaCheck, FaTrash, FaCropSimple } from 'react-icons/fa6';
import CropEditor from '../components/CropEditor';
import { Sheet } from '../components/common';
import { confirmDialog, goBackSafe, navigate, toast, tr, useRoute, useSettings } from '../store';
import { detectQuad } from '../../core/imaging/client';
import { BLUR_THRESHOLD, preparePage, saveFromPages, type PreparedPage } from '../../core/pipeline';
import { getOcrState, onOcrState, preloadOcr, type OcrState } from '../../core/ocr';
import { folderName, getBlobBytes, getDoc, getFolder, replacePdf, updateDoc } from '../../core/repo';
import { appendImagePages } from '../../core/pdf';
import type { Pt } from '../../core/imaging/imageproc';

interface Shot { src: Blob; page?: PreparedPage; quad?: Pt[] | null; rotate?: number; error?: boolean }

export default function Camera() {
  const s = useSettings();
  const r = useRoute();
  const forceFolder = r.query.get('folder') || undefined;
  const appendTo = r.query.get('append') || undefined;
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [camErr, setCamErr] = useState<string | null>(null);
  const [quad, setQuad] = useState<Pt[] | null>(null);
  const [multi, setMulti] = useState(!!appendTo);
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [ocr, setOcr] = useState<OcrState>(getOcrState());
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [videoBox, setVideoBox] = useState({ w: 1, h: 1, vw: 1, vh: 1 });

  useEffect(() => onOcrState(setOcr), []);
  useEffect(() => { preloadOcr().catch(() => undefined); }, []);

  // تشغيل الكاميرا
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamErr('unsupported'); return; }
      try {
        const st = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
        if (!alive) { st.getTracks().forEach(t => t.stop()); return; }
        stream.current = st;
        const v = video.current!;
        v.srcObject = st;
        await v.play().catch(() => undefined);
        const track = st.getVideoTracks()[0];
        const caps = (track.getCapabilities?.() || {}) as MediaTrackCapabilities & { torch?: boolean };
        if (caps.torch) setTorch(false);
      } catch (e) {
        setCamErr((e as Error).name || 'error');
      }
    })();
    return () => { alive = false; stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; };
  }, []);

  // اكتشاف الحواف مباشرة
  useEffect(() => {
    let stop = false;
    const c = document.createElement('canvas');
    const loop = async () => {
      while (!stop) {
        await new Promise(res => setTimeout(res, 380));
        const v = video.current;
        if (!v || !v.videoWidth || busy) continue;
        const k = 360 / Math.max(v.videoWidth, v.videoHeight);
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, c.width, c.height);
        try {
          const q = await detectQuad(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
          if (!stop) setQuad(q);
        } catch { /* */ }
        const rect = v.getBoundingClientRect();
        setVideoBox({ w: rect.width, h: rect.height, vw: v.videoWidth, vh: v.videoHeight });
      }
    };
    loop();
    return () => { stop = true; };
  }, [busy]);

  const toggleTorch = async () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { /* */ }
  };

  const grab = async (): Promise<Blob | null> => {
    const st = stream.current;
    const track = st?.getVideoTracks()[0];
    const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> } }).ImageCapture;
    if (track && IC) {
      try { return await new IC(track).takePhoto(); } catch { /* نرجع لالتقاط الإطار */ }
    }
    const v = video.current;
    if (!v?.videoWidth) return null;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', 0.95));
  };

  const finishSingle = async (page: PreparedPage) => {
    if (appendTo) return;
    setBusy(tr('جارٍ القراءة والتصنيف والحفظ…', 'Reading, classifying and saving…'));
    const res = await saveFromPages([page], { source: 'camera', forceFolder });
    setBusy(null);
    reportSaved(res);
  };

  const reportSaved = (res: Awaited<ReturnType<typeof saveFromPages>>) => {
    if (res.status === 'dup' && res.dupOf) {
      toast(tr('هذا المستند محفوظ مسبقاً', 'This document is already saved'), { kind: 'warn', action: { label: tr('فتح', 'Open'), run: () => navigate(`/doc/${res.dupOf!.id}`) } });
      return;
    }
    if (!res.doc) { toast(tr('تعذر الحفظ', 'Could not save'), { kind: 'err' }); return; }
    const f = getFolder(res.doc.folderId);
    const msg = res.status === 'review'
      ? tr('حُفظ في «قيد المراجعة» لعدم التأكد من نوعه', 'Saved to “Under review” (uncertain type)')
      : tr(`حُفظ تلقائياً في «${folderName(f, s.lang)}»`, `Saved automatically to “${folderName(f, s.lang)}”`);
    toast(msg, { kind: res.status === 'review' ? 'warn' : 'ok', action: { label: tr('فتح', 'Open'), run: () => navigate(`/doc/${res.doc!.id}`) } });
  };

  const handleBlob = async (blob: Blob) => {
    const idx = shots.length;
    const shot: Shot = { src: blob };
    if (multi) setShots(p => [...p, shot]);
    setBusy(tr('جارٍ تحسين الصورة…', 'Enhancing image…'));
    try {
      const page = await preparePage(blob);
      shot.page = page;
      setBusy(null);
      if (page.sharpness < BLUR_THRESHOLD) {
        const retake = await confirmDialog(tr('الصورة غير واضحة', 'Image looks blurry'),
          tr('يبدو أن الصورة مهزوزة أو ضبابية. يُنصح بإعادة التصوير مع ثبات اليد وإضاءة جيدة.', 'The photo seems shaky or blurry. Retake with a steady hand and good light.'),
          { okText: tr('إعادة التصوير', 'Retake') });
        if (retake) { if (multi) setShots(p => p.filter(x => x !== shot)); return; }
      }
      if (multi) setShots(p => p.map((x, i) => (i === idx || x === shot ? { ...shot } : x)));
      else await finishSingle(page);
    } catch (e) {
      setBusy(null);
      shot.error = true;
      toast(tr('تعذرت معالجة الصورة', 'Could not process the image'), { kind: 'err' });
      console.warn((e as Error)?.name);
    }
  };

  const capture = async () => {
    if (busy) return;
    const b = await grab();
    if (!b) { toast(tr('الكاميرا غير جاهزة', 'Camera not ready'), { kind: 'warn' }); return; }
    navigator.vibrate?.(30);
    await handleBlob(b);
  };

  const finishMulti = async () => {
    const pages = shots.map(x => x.page).filter(Boolean) as PreparedPage[];
    if (!pages.length) return;
    if (appendTo) {
      const d = getDoc(appendTo);
      if (!d) return;
      setBusy(tr('جارٍ إضافة الصفحات…', 'Adding pages…'));
      const bytes = await getBlobBytes(d.pdfBlob);
      const nb = await appendImagePages(bytes, await Promise.all(pages.map(async p => ({ jpeg: new Uint8Array(await p.jpeg.arrayBuffer()), w: p.w, h: p.h, ocr: p.ocr }))), s.pageSize, s.searchablePdf);
      await replacePdf(d.id, nb, d.pageCount + pages.length);
      await updateDoc(d.id, { text: [d.text, ...pages.map(p => p.text)].join('\n\n') });
      setBusy(null);
      toast(tr(`أضيفت ${pages.length} صفحة`, `${pages.length} page(s) added`), { kind: 'ok' });
      navigate(`/doc/${d.id}`, true);
      return;
    }
    setBusy(tr('جارٍ إنشاء ملف PDF واحد…', 'Creating one PDF…'));
    const res = await saveFromPages(pages, { source: 'camera', forceFolder });
    setBusy(null);
    setShots([]);
    reportSaved(res);
  };

  const reprocess = async (i: number, q: Pt[] | null, rotate: number) => {
    setEditIdx(null);
    const sh = shots[i];
    setBusy(tr('جارٍ إعادة المعالجة…', 'Reprocessing…'));
    try {
      const page = await preparePage(sh.src, { quad: q ?? [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], rotate });
      setShots(p => p.map((x, k) => (k === i ? { ...x, page, quad: q, rotate } : x)));
    } finally { setBusy(null); }
  };

  // رسم الرباعي فوق الفيديو (object-fit: cover)
  const scale = Math.max(videoBox.w / videoBox.vw, videoBox.h / videoBox.vh);
  const ox = (videoBox.w - videoBox.vw * scale) / 2, oy = (videoBox.h - videoBox.vh * scale) / 2;
  const pts = quad?.map(p => `${ox + p.x * videoBox.vw * scale},${oy + p.y * videoBox.vh * scale}`).join(' ');

  return (
    <div className="camera">
      <video ref={video} playsInline muted autoPlay />
      {pts && !busy && (
        <svg className="cam-overlay" width="100%" height="100%">
          <polygon points={pts} fill="rgba(212,175,55,.16)" stroke="#D4AF37" strokeWidth="3" strokeLinejoin="round" />
        </svg>
      )}
      <div className="cam-top">
        <button className="icon-btn" style={{ color: '#fff' }} onClick={() => goBackSafe('/')} aria-label={tr('إغلاق', 'Close')}><FaXmark /></button>
        <b style={{ flex: 1 }}>{appendTo ? tr('إضافة صفحات', 'Add pages') : forceFolder ? folderName(getFolder(forceFolder), s.lang) : tr('تصوير مستند', 'Scan document')}</b>
        {torch !== null && <button className={'icon-btn' + (torch ? ' on' : '')} style={{ color: '#fff' }} onClick={toggleTorch} aria-label={tr('الفلاش', 'Torch')}><FaBolt /></button>}
        {!appendTo && <button className={'icon-btn' + (multi ? ' on' : '')} style={{ color: '#fff' }} onClick={() => setMulti(m => !m)} aria-label={tr('تصوير متعدد الصفحات', 'Multi-page')}><FaLayerGroup /></button>}
      </div>
      <div className="cam-hint">
        {busy ? <span><span className="spinner" style={{ width: 14, height: 14, borderWidth: 2, verticalAlign: 'middle' }} /> {busy}</span>
          : camErr ? <span>{tr('تعذر فتح الكاميرا داخل التطبيق — استخدم كاميرا الجهاز', 'In-app camera unavailable — use the device camera')}</span>
            : ocr.status === 'loading' ? <span>{tr('تحميل محرك قراءة النصوص', 'Loading OCR engine')} {Math.round(ocr.progress * 100)}%</span>
              : quad ? <span>{tr('تم اكتشاف المستند ✓', 'Document detected ✓')}</span>
                : <span>{multi ? tr('وضع الصفحات المتعددة: صوّر كل الصفحات ثم اضغط إنهاء', 'Multi-page: capture all pages then tap Done') : tr('ضع المستند داخل الإطار مع إضاءة جيدة', 'Place the document in view with good light')}</span>}
      </div>
      <div className="cam-bottom">
        <div className="cam-thumbs">
          {multi && shots.map((sh, i) => <ShotThumb key={i} shot={sh} onClick={() => setEditIdx(i)} />)}
          {!multi && <button className="btn small" style={{ background: 'transparent', color: '#fff' }} onClick={() => fileRef.current?.click()}><FaImage /> {tr('كاميرا الجهاز', 'Device camera')}</button>}
        </div>
        <button className="shutter" aria-label={tr('التقاط', 'Capture')} onClick={capture} disabled={!!camErr || !!busy} style={camErr ? { opacity: .4 } : undefined} />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          {multi ? (
            <button className="btn gold small" disabled={!shots.some(x => x.page) || !!busy} onClick={finishMulti}><FaCheck /> {tr('إنهاء', 'Done')} ({shots.filter(x => x.page).length})</button>
          ) : camErr ? (
            <button className="btn gold small" onClick={() => fileRef.current?.click()}><FaImage /> {tr('التقاط', 'Capture')}</button>
          ) : null}
          {multi && <button className="btn small" style={{ background: 'transparent', color: '#fff' }} onClick={() => fileRef.current?.click()}><FaImage /></button>}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden-input"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleBlob(f); }} />
      {editIdx !== null && shots[editIdx] && (
        <ShotSheet shot={shots[editIdx]} onClose={() => setEditIdx(null)}
          onCrop={(q, rot) => reprocess(editIdx, q, rot)}
          onDelete={() => { setShots(p => p.filter((_, k) => k !== editIdx)); setEditIdx(null); }} />
      )}
    </div>
  );
}

function ShotThumb({ shot, onClick }: { shot: Shot; onClick: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const b = shot.page?.jpeg || shot.src;
    const u = URL.createObjectURL(b); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [shot.page, shot.src]);
  return (
    <button onClick={onClick} style={{ border: 0, padding: 0, background: 'none', position: 'relative' }}>
      {url && <img src={url} alt="" />}
      {!shot.page && !shot.error && <span className="spinner" style={{ position: 'absolute', inset: 0, margin: 'auto', width: 16, height: 16, borderWidth: 2 }} />}
    </button>
  );
}

function ShotSheet({ shot, onClose, onCrop, onDelete }: { shot: Shot; onClose: () => void; onCrop: (q: Pt[] | null, r: number) => void; onDelete: () => void }) {
  const [crop, setCrop] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { const b = shot.page?.jpeg || shot.src; const u = URL.createObjectURL(b); setUrl(u); return () => URL.revokeObjectURL(u); }, [shot]);
  if (crop) return <CropEditor src={shot.src} initial={shot.quad} onClose={() => setCrop(false)} onDone={onCrop} />;
  return (
    <Sheet title={tr('الصفحة', 'Page')} onClose={onClose}>
      {url && <img src={url} alt="" style={{ width: '100%', borderRadius: 10, background: '#fff' }} />}
      {shot.page && <p className="muted small">{shot.page.w}×{shot.page.h}px {shot.page.quadFound ? '· ' + tr('قُصّت الحواف تلقائياً', 'auto-cropped') : ''}</p>}
      <div className="actions">
        <button className="btn" onClick={() => setCrop(true)}><FaCropSimple /> {tr('تعديل القص', 'Adjust crop')}</button>
        <button className="btn danger" onClick={onDelete}><FaTrash /> {tr('حذف', 'Delete')}</button>
      </div>
    </Sheet>
  );
}
