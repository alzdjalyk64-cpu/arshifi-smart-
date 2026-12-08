import { useRef, useState } from 'react';
import {
  FaEllipsisVertical, FaCamera, FaFileImport, FaCheck, FaTrash, FaFolderOpen, FaObjectGroup, FaDownload, FaLock, FaLockOpen,
  FaPen, FaFolderPlus, FaEye, FaEyeSlash, FaThumbtack, FaLayerGroup, FaXmark, FaArrowRightArrowLeft,
} from 'react-icons/fa6';
import { DocCard, Empty, FolderIcon, FolderTile, PinPad, Sheet, TopBar } from '../components/common';
import FolderEditor from '../components/FolderEditor';
import { confirmDialog, navigate, promptDialog, toast, tr, useDataVersion, useSettings, useRoute } from '../store';
import {
  deleteFolder, docsIn, folderName, folderStats, getFolder, isFolderLocked, listFolders, mergeFolders, otherFolder, setFolderLock,
  trashDoc, unlockFolder, updateFolder,
} from '../../core/repo';
import { formatBytes } from '../../core/storage';
import { importOne } from '../../core/pipeline';
import { exportDocsZip, mergeDocs, moveDocs, pickFolder } from '../docOps';

type SortKey = 'new' | 'old' | 'name' | 'amount';

export default function FolderView() {
  useDataVersion();
  const s = useSettings();
  const r = useRoute();
  const id = r.parts[1];
  const folder = getFolder(id);
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<'edit' | 'sub' | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<SortKey>('new');
  const [pinErr, setPinErr] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!folder) return <div className="page"><TopBar title={tr('غير موجودة', 'Not found')} back="/folders" /><Empty text={tr('المحفظة غير موجودة', 'Folder not found')} /></div>;
  const name = folderName(folder, s.lang);

  if (isFolderLocked(folder.id)) {
    return (
      <div className="page">
        <TopBar title={name} back="/folders" />
        <div className="card" style={{ textAlign: 'center' }}>
          <FolderIcon icon={folder.icon} color={folder.color} />
          <p><FaLock /> {tr('هذه المحفظة مقفلة. أدخل رمزها السري.', 'This folder is locked. Enter its PIN.')}</p>
          <PinPad error={pinErr} onDone={async pin => { if (!(await unlockFolder(folder.id, pin))) setPinErr(e => e + 1); }} />
        </div>
      </div>
    );
  }

  const stats = folderStats();
  const subs = listFolders().filter(f => f.parentId === folder.id && !f.hidden);
  let docs = docsIn(folder.id);
  docs = docs.slice().sort((a, b) => {
    if (sort === 'old') return a.createdAt - b.createdAt;
    if (sort === 'name') return a.title.localeCompare(b.title, 'ar');
    if (sort === 'amount') return (b.fields.amount || 0) - (a.fields.amount || 0);
    return b.createdAt - a.createdAt;
  });
  const st = stats.get(folder.id);
  const toggle = (did: string) => { setSelecting(true); setSel(p => { const n = new Set(p); if (n.has(did)) n.delete(did); else n.add(did); return n; }); };
  const endSel = () => { setSelecting(false); setSel(new Set()); };

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    let ok = 0, dup = 0;
    for (let i = 0; i < files.length; i++) {
      setBusy(tr(`جارٍ معالجة ${i + 1} من ${files.length}…`, `Processing ${i + 1} of ${files.length}…`));
      const res = await importOne(files[i], { source: 'file', sourceName: files[i].name, forceFolder: folder.id });
      if (res.status === 'dup') dup++; else if (res.doc) ok++;
    }
    setBusy(null);
    toast(tr(`تمت إضافة ${ok} مستند${dup ? `، وتجاهل ${dup} مكرر` : ''}`, `Added ${ok}${dup ? `, ${dup} duplicates skipped` : ''}`), { kind: 'ok' });
  };

  const menuItems = [
    { icon: <FaPen />, label: tr('تعديل الاسم واللون والأيقونة والكلمات المفتاحية', 'Edit name, color, icon, keywords'), run: () => setEdit('edit') },
    { icon: <FaFolderPlus />, label: tr('إنشاء محفظة فرعية', 'Create sub-folder'), run: () => setEdit('sub') },
    { icon: <FaThumbtack />, label: folder.pinned ? tr('إلغاء التثبيت من الرئيسية', 'Unpin from home') : tr('تثبيت في الرئيسية', 'Pin to home'), run: () => updateFolder(folder.id, { pinned: !folder.pinned }) },
    { icon: folder.hidden ? <FaEye /> : <FaEyeSlash />, label: folder.hidden ? tr('إظهار المحفظة', 'Unhide folder') : tr('إخفاء المحفظة', 'Hide folder'), run: () => updateFolder(folder.id, { hidden: !folder.hidden }) },
    {
      icon: folder.lockHash ? <FaLockOpen /> : <FaLock />, label: folder.lockHash ? tr('إزالة قفل المحفظة', 'Remove folder lock') : tr('قفل المحفظة برمز سري', 'Lock folder with PIN'),
      run: async () => {
        if (folder.lockHash) { await setFolderLock(folder.id, null); toast(tr('أزيل القفل', 'Lock removed'), { kind: 'ok' }); return; }
        const p1 = await promptDialog(tr('رمز قفل المحفظة', 'Folder PIN'), { type: 'password', inputMode: 'numeric', label: tr('4 أرقام', '4 digits') });
        if (!p1) return;
        if (!/^\d{4}$/.test(p1)) { toast(tr('الرمز يجب أن يكون 4 أرقام', 'PIN must be 4 digits'), { kind: 'warn' }); return; }
        const p2 = await promptDialog(tr('أعد إدخال الرمز', 'Repeat PIN'), { type: 'password', inputMode: 'numeric' });
        if (p1 !== p2) { toast(tr('الرمزان غير متطابقين', 'PINs do not match'), { kind: 'err' }); return; }
        await setFolderLock(folder.id, p1);
        toast(tr('تم قفل المحفظة', 'Folder locked'), { kind: 'ok' });
      },
    },
    {
      icon: <FaLayerGroup />, label: tr('دمج هذه المحفظة في محفظة أخرى', 'Merge this folder into another'),
      run: async () => {
        const to = await pickFolder(tr('دمج في…', 'Merge into…'), folder.id);
        if (!to) return;
        if (!(await confirmDialog(tr('دمج المحافظ', 'Merge folders'), tr(`ستنتقل كل المستندات والكلمات المفتاحية إلى «${folderName(getFolder(to), s.lang)}».`, `All documents and keywords will move to “${folderName(getFolder(to), s.lang)}”.`)))) return;
        await mergeFolders(folder.id, to); navigate(`/folder/${to}`, true);
      },
    },
    { icon: <FaDownload />, label: tr('تصدير المحفظة كاملة (ZIP من ملفات PDF)', 'Export whole folder (ZIP of PDFs)'), run: () => exportDocsZip(docs, name) },
  ];
  if (!folder.system) menuItems.push({
    icon: <FaTrash />, label: tr('حذف المحفظة (تُنقل مستنداتها إلى «المستندات الأخرى»)', 'Delete folder (documents move to “Other”)'),
    run: async () => {
      if (!(await confirmDialog(tr('حذف المحفظة؟', 'Delete folder?'), tr('لن تُحذف المستندات، بل تُنقل إلى «المستندات الأخرى».', 'Documents are kept and moved to “Other”.'), { danger: true, okText: tr('حذف', 'Delete') }))) return;
      await deleteFolder(folder.id, folder.parentId || otherFolder().id); navigate('/folders', true);
    },
  });

  return (
    <div className="page">
      <TopBar title={name} back={folder.parentId ? `/folder/${folder.parentId}` : '/folders'} actions={
        <>
          <button className={'icon-btn' + (selecting ? ' on' : '')} onClick={() => (selecting ? endSel() : setSelecting(true))} aria-label={tr('تحديد', 'Select')}>{selecting ? <FaXmark /> : <FaCheck />}</button>
          <button className="icon-btn" onClick={() => setMenu(true)} aria-label={tr('خيارات المحفظة', 'Folder options')}><FaEllipsisVertical /></button>
        </>
      } />
      <div className="card row" style={{ gap: 14 }}>
        <FolderIcon icon={folder.icon} color={folder.color} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: '1.05rem' }}>{name}</b>
          <div className="muted small">{st?.count || 0} {tr('مستند', 'documents')} · {formatBytes(st?.size || 0, s.lang)}</div>
          {folder.keywords.length > 0 && <div className="muted small">{tr('الكلمات المفتاحية', 'Keywords')}: {folder.keywords.join('، ')}</div>}
        </div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn gold" style={{ flex: 1 }} onClick={() => navigate(`/camera?folder=${folder.id}`)}><FaCamera /> {tr('تصوير هنا', 'Scan here')}</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => fileRef.current?.click()}><FaFileImport /> {tr('إضافة من الملفات', 'Add from Files')}</button>
        <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf,.heic,.heif" multiple className="hidden-input" onChange={e => { importFiles(e.target.files); e.target.value = ''; }} />
      </div>
      {busy && <div className="card row" style={{ marginTop: 10 }}><span className="spinner" /> {busy}</div>}

      {subs.length > 0 && (
        <>
          <div className="section-head"><h2>{tr('المحافظ الفرعية', 'Sub-folders')}</h2></div>
          <div className="grid">{subs.map(f => <FolderTile key={f.id} folder={f} count={stats.get(f.id)?.count || 0} />)}</div>
        </>
      )}

      <div className="section-head">
        <h2>{tr('المستندات', 'Documents')}</h2>
        <select className="input" style={{ width: 'auto', minHeight: 36, padding: '4px 10px' }} value={sort} onChange={e => setSort(e.target.value as SortKey)} aria-label={tr('ترتيب', 'Sort')}>
          <option value="new">{tr('الأحدث', 'Newest')}</option>
          <option value="old">{tr('الأقدم', 'Oldest')}</option>
          <option value="name">{tr('الاسم', 'Name')}</option>
          <option value="amount">{tr('المبلغ', 'Amount')}</option>
        </select>
      </div>
      {docs.length ? (
        <div className="doc-list">{docs.map(d => <DocCard key={d.id} doc={d} selecting={selecting} selected={sel.has(d.id)} onSelect={toggle} />)}</div>
      ) : <Empty icon={<FaFolderOpen />} text={tr('لا توجد مستندات في هذه المحفظة بعد', 'No documents in this folder yet')} />}

      {selecting && sel.size > 0 && (
        <div className="card row wrap" style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + 12px)', marginTop: 12, zIndex: 5 }}>
          <b>{sel.size} {tr('محدد', 'selected')}</b><span className="spacer" />
          <button className="btn small" onClick={async () => { await moveDocs([...sel], folder.id); endSel(); }}><FaArrowRightArrowLeft /> {tr('نقل', 'Move')}</button>
          <button className="btn small" onClick={async () => { await mergeDocs([...sel]); endSel(); }}><FaObjectGroup /> {tr('دمج PDF', 'Merge PDF')}</button>
          <button className="btn small" onClick={() => exportDocsZip(docs.filter(d => sel.has(d.id)), name)}><FaDownload /> {tr('تصدير', 'Export')}</button>
          <button className="btn small danger" onClick={async () => {
            if (!(await confirmDialog(tr('نقل إلى سلة المحذوفات؟', 'Move to trash?'), undefined, { danger: true }))) return;
            for (const d of sel) await trashDoc(d); endSel(); toast(tr('نُقلت إلى سلة المحذوفات', 'Moved to trash'), { kind: 'ok' });
          }}><FaTrash /></button>
        </div>
      )}

      {menu && (
        <Sheet title={name} onClose={() => setMenu(false)}>
          <div className="menu-list">
            {menuItems.map((m, i) => <button key={i} className={m.label.includes('حذف') || m.label.includes('Delete') ? 'danger' : ''} onClick={() => { setMenu(false); m.run(); }}>{m.icon}{m.label}</button>)}
          </div>
        </Sheet>
      )}
      {edit === 'edit' && <FolderEditor folder={folder} onClose={() => setEdit(null)} />}
      {edit === 'sub' && <FolderEditor parentId={folder.id} onClose={() => setEdit(null)} />}
    </div>
  );
}
