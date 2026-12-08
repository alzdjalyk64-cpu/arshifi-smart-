import { useEffect, useRef, useState } from 'react';
import { Sheet } from './common';
import { tr, useObjectUrl } from '../store';
import type { Pt } from '../../core/imaging/imageproc';
import { decodeSmall, detectQuad } from '../../core/imaging/client';

/** تعديل زوايا الورقة يدوياً (عند فشل الاكتشاف التلقائي) */
export default function CropEditor({ src, initial, onDone, onClose }: { src: Blob; initial?: Pt[] | null; onDone: (q: Pt[] | null, rotate: number) => void; onClose: () => void }) {
  const url = useObjectUrl(src);
  const [q, setQ] = useState<Pt[]>(initial || [{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }]);
  const [rot, setRot] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);

  useEffect(() => {
    if (initial) return;
    decodeSmall(src, 420).then(s => detectQuad(s.data, s.width, s.height)).then(d => { if (d) setQ(d); }).catch(() => undefined);
  }, [src]);

  const pos = (e: React.PointerEvent) => {
    const b = wrap.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) };
  };
  return (
    <Sheet title={tr('تعديل حدود المستند', 'Adjust document edges')} onClose={onClose}>
      <p className="muted small" style={{ marginTop: 0 }}>{tr('اسحب الزوايا الذهبية إلى أطراف الورقة.', 'Drag the gold corners to the paper edges.')}</p>
      <div ref={wrap} className="crop-wrap"
        onPointerMove={e => { if (drag.current !== null) { const p = pos(e); setQ(o => o.map((v, i) => (i === drag.current ? p : v))); } }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
        {url && <img src={url} alt="" draggable={false} />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon points={q.map(p => `${p.x * 100},${p.y * 100}`).join(' ')} fill="rgba(212,175,55,.15)" stroke="var(--gold)" strokeWidth=".6" vectorEffect="non-scaling-stroke" />
        </svg>
        {q.map((p, i) => (
          <span key={i} onPointerDown={e => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = i; }}
            style={{ position: 'absolute', left: `calc(${p.x * 100}% - 16px)`, top: `calc(${p.y * 100}% - 16px)`, width: 32, height: 32, borderRadius: '50%', background: 'var(--gold)', border: '3px solid #000', touchAction: 'none' }} />
        ))}
      </div>
      <div className="row wrap" style={{ marginTop: 10 }}>
        <button className="btn small" onClick={() => setRot(r => (r + 3) % 4)}>⟲ 90°</button>
        <button className="btn small" onClick={() => setRot(r => (r + 1) % 4)}>⟳ 90°</button>
        <button className="btn small" onClick={() => onDone(null, rot)}>{tr('بدون قص', 'No crop')}</button>
        <span className="spacer" />
        <button className="btn gold" onClick={() => onDone(q, rot)}>{tr('تطبيق', 'Apply')}</button>
      </div>
    </Sheet>
  );
}
