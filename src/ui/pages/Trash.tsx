import { FaTrashArrowUp, FaTrash, FaTrashCan } from 'react-icons/fa6';
import { DocCard, Empty, TopBar } from '../components/common';
import { confirmDialog, toast, tr, useDataVersion, useSettings } from '../store';
import { purgeDoc, restoreDoc, trashDocs } from '../../core/repo';
import { updateSettings } from '../../core/settings';

export default function Trash() {
  useDataVersion();
  const s = useSettings();
  const list = trashDocs();
  return (
    <div className="page">
      <TopBar title={tr('سلة المحذوفات', 'Trash')} back="/settings" />
      <div className="card">
        <label className="field"><span>{tr('مدة الاحتفاظ بالمحذوفات قبل الحذف النهائي التلقائي', 'Keep deleted items before automatic permanent deletion')}</span>
          <select className="input" value={s.trashDays} onChange={e => updateSettings({ trashDays: +e.target.value })}>
            {[7, 14, 30, 60, 90, 365, 36500].map(d => <option key={d} value={d}>{d === 36500 ? tr('دائماً (بدون حذف تلقائي)', 'Forever (no auto delete)') : tr(`${d} يوم`, `${d} days`)}</option>)}
          </select>
        </label>
        {list.length > 0 && (
          <button className="btn danger small" onClick={async () => {
            if (!(await confirmDialog(tr('حذف نهائي لكل المحذوفات؟', 'Permanently delete everything in trash?'), tr('لا يمكن التراجع عن هذا الإجراء.', 'This cannot be undone.'), { danger: true, okText: tr('حذف نهائي', 'Delete permanently') }))) return;
            for (const d of list) await purgeDoc(d.id);
            toast(tr('تم إفراغ السلة', 'Trash emptied'), { kind: 'ok' });
          }}><FaTrashCan /> {tr('إفراغ السلة', 'Empty trash')}</button>
        )}
      </div>
      {list.length ? (
        <div className="doc-list" style={{ marginTop: 12 }}>
          {list.map(d => (
            <div key={d.id}>
              <DocCard doc={d} showFolder />
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 6, gap: 6 }}>
                <span className="muted small" style={{ marginInlineEnd: 'auto' }}>{tr('حُذف', 'Deleted')} {new Date(d.deletedAt!).toLocaleDateString(s.lang === 'ar' ? 'ar-OM' : 'en-GB')}</span>
                <button className="btn small" onClick={async () => { await restoreDoc(d.id); toast(tr('تم الاسترجاع', 'Restored'), { kind: 'ok' }); }}><FaTrashArrowUp /> {tr('استرجاع', 'Restore')}</button>
                <button className="btn small danger" onClick={async () => {
                  if (await confirmDialog(tr('حذف نهائي؟', 'Delete permanently?'), tr('لا يمكن التراجع.', 'Cannot be undone.'), { danger: true })) await purgeDoc(d.id);
                }}><FaTrash /></button>
              </div>
            </div>
          ))}
        </div>
      ) : <Empty icon={<FaTrash />} text={tr('سلة المحذوفات فارغة', 'Trash is empty')} />}
    </div>
  );
}
