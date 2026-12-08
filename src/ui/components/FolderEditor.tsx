import { useState } from 'react';
import { FolderIcon, Sheet } from './common';
import { tr, toast } from '../store';
import { ICON_KEYS, FOLDER_COLORS } from '../../core/defaults';
import { createFolder, folderName, listFolders, updateFolder } from '../../core/repo';
import type { Folder } from '../../core/types';
import { settings } from '../../core/settings';

export default function FolderEditor({ folder, parentId, onClose, onSaved }: { folder?: Folder; parentId?: string | null; onClose: () => void; onSaved?: (f: Folder) => void }) {
  const lang = settings().lang;
  const [name, setName] = useState(folder?.name || '');
  const [nameEn, setNameEn] = useState(folder?.nameEn || '');
  const [icon, setIcon] = useState(folder?.icon || 'folder');
  const [color, setColor] = useState(folder?.color || FOLDER_COLORS[0]);
  const [parent, setParent] = useState<string>(folder ? folder.parentId || '' : parentId || '');
  const [keywords, setKeywords] = useState((folder?.keywords || []).join('، '));
  const [pinned, setPinned] = useState(folder ? folder.pinned : true);
  const candidates = listFolders().filter(f => f.id !== folder?.id && f.system !== 'review' && f.parentId !== folder?.id);

  const save = async () => {
    if (!name.trim()) { toast(tr('اكتب اسم المحفظة', 'Enter a folder name'), { kind: 'warn' }); return; }
    const kws = keywords.split(/[,،\n]+/).map(k => k.trim()).filter(Boolean);
    let f: Folder;
    if (folder) {
      await updateFolder(folder.id, { name: name.trim(), nameEn: nameEn.trim() || name.trim(), icon, color, parentId: parent || null, keywords: kws, pinned });
      f = { ...folder, name, icon, color, keywords: kws };
    } else {
      f = await createFolder({ name, nameEn, icon, color, parentId: parent || null, keywords: kws, pinned });
    }
    toast(tr('تم حفظ المحفظة', 'Folder saved'), { kind: 'ok' });
    onSaved?.(f);
    onClose();
  };

  return (
    <Sheet title={folder ? tr('تعديل المحفظة', 'Edit folder') : tr('إضافة محفظة جديدة', 'Add new folder')} onClose={onClose}>
      <div className="row" style={{ justifyContent: 'center', marginBottom: 10 }}>
        <FolderIcon icon={icon} color={color} />
      </div>
      <label className="field"><span>{tr('اسم المحفظة', 'Folder name')}</span>
        <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder={tr('مثال: مستندات المزرعة', 'e.g. Farm documents')} autoFocus />
      </label>
      <label className="field"><span>{tr('الاسم بالإنجليزية (اختياري)', 'English name (optional)')}</span>
        <input className="input" dir="ltr" value={nameEn} onChange={e => setNameEn(e.target.value)} />
      </label>
      <label className="field"><span>{tr('الكلمات المفتاحية للتصنيف التلقائي (افصل بفاصلة)', 'Keywords for auto-classification (comma separated)')}</span>
        <textarea className="input" value={keywords} onChange={e => setKeywords(e.target.value)} placeholder={tr('مثال: مزرعة، أعلاف، بيطري، Farm', 'e.g. farm, feed, veterinary')} />
        <small className="muted">{tr('يستخدم نظام التصنيف اسم المحفظة وهذه الكلمات لتوجيه المستندات الجديدة إليها.', 'The classifier uses the folder name and these words to route new documents here.')}</small>
      </label>
      <label className="field"><span>{tr('محفظة رئيسية (لإنشاء محفظة فرعية)', 'Parent folder (to create a sub-folder)')}</span>
        <select className="input" value={parent} onChange={e => setParent(e.target.value)}>
          <option value="">{tr('— بدون (محفظة رئيسية) —', '— none (top level) —')}</option>
          {candidates.map(c => <option key={c.id} value={c.id}>{folderName(c, lang)}</option>)}
        </select>
      </label>
      <div className="field"><span>{tr('اللون', 'Color')}</span>
        <div className="row wrap">
          {FOLDER_COLORS.map(c => (
            <button key={c} aria-label={c} onClick={() => setColor(c)} style={{ width: 34, height: 34, borderRadius: 10, background: c, border: color === c ? '3px solid #fff' : '1px solid #0006' }} />
          ))}
          <input type="color" value={color} onChange={e => setColor(e.target.value)} aria-label={tr('لون مخصص', 'Custom color')} />
        </div>
      </div>
      <div className="field"><span>{tr('الأيقونة', 'Icon')}</span>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
          {ICON_KEYS.map(k => (
            <button key={k} className={'icon-btn' + (icon === k ? ' on' : '')} style={{ width: '100%', height: 46 }} onClick={() => setIcon(k)} aria-label={k}>
              <FolderIcon icon={k} color={color} small />
            </button>
          ))}
        </div>
      </div>
      <label className="row" style={{ gap: 8 }}>
        <input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} /> {tr('تثبيت في الصفحة الرئيسية', 'Pin to home')}
      </label>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        <button className="btn gold" onClick={save}>{tr('حفظ', 'Save')}</button>
      </div>
    </Sheet>
  );
}
