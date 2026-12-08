import { useState } from 'react';
import { FaBell, FaCheck, FaTrash, FaPen, FaPlus, FaRotateLeft } from 'react-icons/fa6';
import { Empty, Sheet, TopBar } from '../components/common';
import { toast, tr, useDataVersion, useSettings } from '../store';
import { KIND_LABELS, daysUntil, deleteReminder, listReminders, notifyDue, registerPeriodicCheck, saveReminder } from '../../core/reminders';
import { getDoc } from '../../core/repo';
import type { Reminder, ReminderKind } from '../../core/types';

export default function Reminders() {
  useDataVersion();
  const s = useSettings();
  const [edit, setEdit] = useState<Partial<Reminder> | null>(null);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const all = listReminders();
  const open = all.filter(r => !r.done);
  const overdue = open.filter(r => daysUntil(r.due) < 0);
  const soon = open.filter(r => { const d = daysUntil(r.due); return d >= 0 && d <= r.leadDays; });
  const later = open.filter(r => daysUntil(r.due) > r.leadDays);
  const done = all.filter(r => r.done);

  const askPerm = async () => {
    if (typeof Notification === 'undefined') return;
    const p = await Notification.requestPermission();
    setPerm(p);
    if (p === 'granted') { await registerPeriodicCheck(); const n = await notifyDue(); toast(tr(`تم التفعيل${n ? ` — أُرسل ${n} تنبيه` : ''}`, `Enabled${n ? ` — ${n} sent` : ''}`), { kind: 'ok' }); }
  };

  const Row = ({ r }: { r: Reminder }) => {
    const d = daysUntil(r.due);
    const doc = r.docId ? getDoc(r.docId) : undefined;
    return (
      <div className="setting">
        <FaBell color={d < 0 ? 'var(--danger)' : 'var(--gold)'} />
        <div className="txt">
          <b>{r.title}</b>
          <small>{r.due} · {r.done ? tr('منجز', 'done') : d < 0 ? tr(`متأخر ${-d} يوم`, `${-d}d overdue`) : d === 0 ? tr('اليوم', 'today') : tr(`بعد ${d} يوم`, `in ${d}d`)} · {tr(`تنبيه قبل ${r.leadDays} يوم`, `${r.leadDays}d notice`)}</small>
          {doc && <small><a href={`#/doc/${doc.id}`}>{doc.title}</a></small>}
        </div>
        <button className="icon-btn" aria-label={r.done ? tr('إعادة فتح', 'Reopen') : tr('تم', 'Done')} onClick={() => saveReminder({ ...r, done: !r.done })}>{r.done ? <FaRotateLeft /> : <FaCheck />}</button>
        <button className="icon-btn" aria-label={tr('تعديل', 'Edit')} onClick={() => setEdit(r)}><FaPen /></button>
        <button className="icon-btn" aria-label={tr('حذف', 'Delete')} onClick={() => deleteReminder(r.id)}><FaTrash /></button>
      </div>
    );
  };
  const Section = ({ title, list }: { title: string; list: Reminder[] }) => list.length ? (
    <div className="card"><h3>{title} ({list.length})</h3>{list.map(r => <Row key={r.id} r={r} />)}</div>
  ) : null;

  return (
    <div className="page">
      <TopBar title={tr('مركز التذكيرات والإشعارات', 'Reminders & notifications')} actions={<button className="icon-btn" onClick={() => setEdit({ kind: 'other', leadDays: s.reminderLeadDays })} aria-label={tr('إضافة', 'Add')}><FaPlus /></button>} />
      {perm !== 'granted' && perm !== 'unsupported' && (
        <div className="card">
          <b>{tr('إشعارات النظام', 'System notifications')}</b>
          <p className="small muted">{tr('فعّل الإشعارات ليعرض الجهاز تنبيهاً عند فتح التطبيق بالمواعيد المستحقة. ملاحظة: المتصفحات لا تسمح بتشغيل التنبيهات في الخلفية على كل الأجهزة (في iPhone تعمل الإشعارات للتطبيق المضاف إلى الشاشة الرئيسية فقط، والفحص الدوري في الخلفية متاح في Chrome أندرويد فقط). مركز التذكيرات هنا يعمل دائماً.',
            'Enable notifications so your device shows due reminders when you open the app. Browsers cannot run background alerts on every device (on iPhone, notifications work only for the Home-Screen app; periodic background checks only on Chrome Android). This reminder centre always works.')}</p>
          <button className="btn gold small" onClick={askPerm}>{tr('تفعيل الإشعارات', 'Enable notifications')}</button>
        </div>
      )}
      {!open.length && !done.length && <Empty icon={<FaBell />} text={tr('لا توجد تذكيرات. تُنشأ تلقائياً عند اكتشاف تواريخ انتهاء أو سداد في المستندات، ويمكنك إضافتها يدوياً.', 'No reminders. They are created automatically from expiry/due dates, or add one manually.')} />}
      <Section title={tr('متأخرة', 'Overdue')} list={overdue} />
      <Section title={tr('مستحقة قريباً', 'Due soon')} list={soon} />
      <Section title={tr('قادمة', 'Upcoming')} list={later} />
      <Section title={tr('منجزة', 'Done')} list={done} />
      {edit && <ReminderSheet r={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function ReminderSheet({ r, onClose }: { r: Partial<Reminder>; onClose: () => void }) {
  const s = useSettings();
  const [title, setTitle] = useState(r.title || '');
  const [kind, setKind] = useState<ReminderKind>(r.kind || 'other');
  const [due, setDue] = useState(r.due || '');
  const [lead, setLead] = useState(r.leadDays ?? 7);
  return (
    <Sheet title={r.id ? tr('تعديل التذكير', 'Edit reminder') : tr('تذكير جديد', 'New reminder')} onClose={onClose}>
      <label className="field"><span>{tr('النوع', 'Type')}</span>
        <select className="input" value={kind} onChange={e => setKind(e.target.value as ReminderKind)}>
          {(Object.keys(KIND_LABELS) as ReminderKind[]).map(k => <option key={k} value={k}>{KIND_LABELS[k][s.lang === 'en' ? 1 : 0]}</option>)}
        </select>
      </label>
      <label className="field"><span>{tr('العنوان', 'Title')}</span><input className="input" value={title} onChange={e => setTitle(e.target.value)} placeholder={KIND_LABELS[kind][s.lang === 'en' ? 1 : 0]} /></label>
      <label className="field"><span>{tr('الموعد', 'Date')}</span><input className="input" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      <label className="field"><span>{tr('مدة التنبيه المسبق (أيام)', 'Advance notice (days)')}</span><input className="input" type="number" min={0} max={365} value={lead} onChange={e => setLead(+e.target.value)} /></label>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>{tr('إلغاء', 'Cancel')}</button>
        <button className="btn gold" onClick={async () => {
          if (!due) { toast(tr('حدد الموعد', 'Pick a date'), { kind: 'warn' }); return; }
          await saveReminder({ ...r, title: title.trim() || KIND_LABELS[kind][s.lang === 'en' ? 1 : 0], kind, due, leadDays: lead, notifiedAt: null });
          onClose();
        }}>{tr('حفظ', 'Save')}</button>
      </div>
    </Sheet>
  );
}
