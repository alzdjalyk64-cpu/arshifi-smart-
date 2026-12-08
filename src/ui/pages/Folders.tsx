import { useEffect, useRef, useState } from 'react';
import { FaPlus, FaGripVertical, FaThumbtack, FaEye, FaEyeSlash, FaArrowsUpDown, FaCheck } from 'react-icons/fa6';
import { FolderIcon, FolderTile, TopBar } from '../components/common';
import FolderEditor from '../components/FolderEditor';
import { tr, useDataVersion, useRoute, useSettings, navigate } from '../store';
import { folderName, folderStats, listFolders, reorderFolders, updateFolder } from '../../core/repo';
import { formatBytes } from '../../core/storage';

export default function Folders() {
  useDataVersion();
  const s = useSettings();
  const r = useRoute();
  const [adding, setAdding] = useState(r.query.get('new') === '1');
  const [mode, setMode] = useState<'grid' | 'manage'>(r.query.get('manage') === '1' ? 'manage' : 'grid');
  const [showHidden, setShowHidden] = useState(false);
  const stats = folderStats();
  const all = listFolders().filter(f => !f.parentId);
  const visible = all.filter(f => showHidden || !f.hidden);

  return (
    <div className="page">
      <TopBar title={tr('جميع المحافظ', 'All folders')} actions={
        <>
          <button className={'icon-btn' + (mode === 'manage' ? ' on' : '')} onClick={() => setMode(m => (m === 'grid' ? 'manage' : 'grid'))} aria-label={tr('ترتيب وإدارة', 'Arrange & manage')}>
            {mode === 'manage' ? <FaCheck /> : <FaArrowsUpDown />}
          </button>
          <button className="icon-btn" onClick={() => setAdding(true)} aria-label={tr('إضافة محفظة جديدة', 'Add new folder')}><FaPlus /></button>
        </>
      } />
      <button className="btn gold block" onClick={() => setAdding(true)}><FaPlus /> {tr('إضافة محفظة جديدة', 'Add new folder')}</button>
      <div className="row between" style={{ margin: '12px 2px' }}>
        <span className="muted small">{tr(`${visible.length} محفظة`, `${visible.length} folders`)}</span>
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={showHidden} onChange={e => setShowHidden(e.target.checked)} /> {tr('إظهار المخفية', 'Show hidden')}
        </label>
      </div>
      {mode === 'grid' ? (
        <div className="grid wide">
          {visible.map(f => <FolderTile key={f.id} folder={f} count={stats.get(f.id)?.count || 0} className={f.hidden ? 'muted' : ''} />)}
        </div>
      ) : (
        <ManageList ids={visible.map(f => f.id)} lang={s.lang} stats={stats} />
      )}
      {adding && <FolderEditor onClose={() => { setAdding(false); if (r.query.get('new')) navigate('/folders', true); }} />}
    </div>
  );
}

function ManageList({ ids, lang, stats }: { ids: string[]; lang: 'ar' | 'en'; stats: Map<string, { count: number; size: number }> }) {
  const [order, setOrder] = useState(ids);
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!dragId) setOrder(ids); }, [ids.join(','), dragId]);
  const folders = new Map(listFolders().map(f => [f.id, f]));

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragId(id);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragId || !listRef.current) return;
    const rows = [...listRef.current.querySelectorAll<HTMLElement>('[data-row]')];
    const y = e.clientY;
    let target = rows.findIndex(el => { const b = el.getBoundingClientRect(); return y < b.top + b.height / 2; });
    if (target < 0) target = rows.length - 1;
    const cur = order.indexOf(dragId);
    if (target !== cur) {
      const n = order.slice(); n.splice(cur, 1); n.splice(target, 0, dragId); setOrder(n);
    }
    // تمرير تلقائي قرب الحواف
    if (y < 90) window.scrollBy(0, -12); else if (y > window.innerHeight - 110) window.scrollBy(0, 12);
  };
  const onPointerUp = async () => {
    if (!dragId) return;
    setDragId(null);
    const hiddenOrOthers = listFolders().filter(f => !order.includes(f.id)).map(f => f.id);
    await reorderFolders([...order, ...hiddenOrOthers]);
  };

  return (
    <div className="card" ref={listRef} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <p className="muted small" style={{ marginTop: 0 }}>{tr('اسحب المقبض لإعادة الترتيب. ثبّت المحافظ المفضلة أو أخفِ غير المستخدمة.', 'Drag the handle to reorder. Pin favourites or hide unused folders.')}</p>
      {order.map(id => {
        const f = folders.get(id);
        if (!f) return null;
        const st = stats.get(id);
        return (
          <div key={id} data-row className={'setting' + (dragId === id ? ' tile dragging' : '')} style={{ padding: '8px 2px', minHeight: 0 }}>
            <span className="icon-btn" style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={e => onPointerDown(e, id)} aria-label={tr('سحب', 'Drag')}><FaGripVertical /></span>
            <FolderIcon icon={f.icon} color={f.color} small />
            <div className="txt"><b>{folderName(f, lang)}</b><small>{st?.count || 0} {tr('مستند', 'docs')} · {formatBytes(st?.size || 0, lang)}</small></div>
            <button className={'icon-btn' + (f.pinned ? ' on' : '')} aria-label={tr('تثبيت', 'Pin')} onClick={() => updateFolder(id, { pinned: !f.pinned })}><FaThumbtack /></button>
            <button className="icon-btn" aria-label={tr('إخفاء', 'Hide')} onClick={() => updateFolder(id, { hidden: !f.hidden })}>{f.hidden ? <FaEyeSlash /> : <FaEye />}</button>
          </div>
        );
      })}
    </div>
  );
}
