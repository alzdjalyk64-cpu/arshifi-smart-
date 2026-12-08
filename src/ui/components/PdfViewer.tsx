import { useEffect, useRef, useState } from 'react';
import { FaMagnifyingGlassPlus, FaMagnifyingGlassMinus, FaExpand, FaCompress } from 'react-icons/fa6';
import { closePdf, openPdf, renderPage, type PdfDoc } from '../../core/pdfview';
import { tr } from '../store';

/** عارض PDF: تكبير/تصغير، ملء الشاشة، تكبير بإصبعين */
export default function PdfViewer({ bytes, onDoc }: { bytes: Uint8Array | null; onDoc?: (d: PdfDoc) => void }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const [err, setErr] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pinch = useRef<{ d0: number; z0: number; pts: Map<number, { x: number; y: number }> }>({ d0: 0, z0: 1, pts: new Map() });

  useEffect(() => {
    let alive = true; let d: PdfDoc | null = null;
    setDoc(null); setErr(false);
    if (bytes) openPdf(bytes).then(x => { d = x; if (alive) { setDoc(x); onDoc?.(x); } else closePdf(x); }).catch(() => alive && setErr(true));
    return () => { alive = false; closePdf(d); };
  }, [bytes]);

  useEffect(() => {
    if (!doc || !box.current) return;
    let cancelled = false;
    const host = box.current.querySelector('.pages') as HTMLDivElement;
    host.innerHTML = '';
    const width = Math.min(box.current.clientWidth - 20, 1000);
    (async () => {
      for (let i = 1; i <= doc.numPages; i++) {
        if (cancelled) return;
        const c = document.createElement('canvas');
        c.setAttribute('aria-label', `${tr('صفحة', 'Page')} ${i}`);
        host.appendChild(c);
        try { await renderPage(doc, i, c, width, zoom); } catch { /* */ }
      }
    })();
    return () => { cancelled = true; };
  }, [doc, zoom, full]);

  useEffect(() => {
    if (!full) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [full]);

  const onPointerDown = (e: React.PointerEvent) => {
    pinch.current.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current.pts.size === 2) {
      const [a, b] = [...pinch.current.pts.values()];
      pinch.current.d0 = Math.hypot(a.x - b.x, a.y - b.y); pinch.current.z0 = zoom;
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pinch.current.pts.has(e.pointerId)) return;
    pinch.current.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current.pts.size === 2 && pinch.current.d0) {
      const [a, b] = [...pinch.current.pts.values()];
      const k = Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d0;
      const host = box.current?.querySelector('.pages') as HTMLElement;
      if (host) { host.style.transform = `scale(${k})`; host.style.transformOrigin = 'center top'; }
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const had2 = pinch.current.pts.size === 2;
    let k = 1;
    if (had2) {
      const host = box.current?.querySelector('.pages') as HTMLElement;
      const m = host?.style.transform.match(/scale\(([\d.]+)\)/);
      k = m ? parseFloat(m[1]) : 1;
      if (host) host.style.transform = '';
    }
    pinch.current.pts.delete(e.pointerId);
    if (had2) { pinch.current.d0 = 0; setZoom(z => Math.min(4, Math.max(0.5, +(pinch.current.z0 * k).toFixed(2))));}
  };

  return (
    <div ref={box} className={'viewer' + (full ? ' full' : '')} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onDoubleClick={() => setZoom(z => (z > 1 ? 1 : 2))}>
      <div className="viewer-tools">
        <button className="icon-btn" onClick={() => setZoom(z => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label={tr('تصغير', 'Zoom out')}><FaMagnifyingGlassMinus /></button>
        <button className="icon-btn" style={{ width: 'auto', padding: '0 10px', fontSize: '.8rem' }} onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <button className="icon-btn" onClick={() => setZoom(z => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label={tr('تكبير', 'Zoom in')}><FaMagnifyingGlassPlus /></button>
        <button className="icon-btn" onClick={() => setFull(f => !f)} aria-label={tr('ملء الشاشة', 'Full screen')}>{full ? <FaCompress /> : <FaExpand />}</button>
      </div>
      {err && <div className="empty">{tr('تعذر فتح الملف', 'Could not open the file')}</div>}
      {!doc && !err && <div className="empty"><span className="spinner" /></div>}
      <div className="pages" />
    </div>
  );
}
