// التذكيرات: مركز داخل التطبيق + إشعارات النظام عند توفر الصلاحية
import { del, getAll, put } from './db';
import { uid } from './crypto';
import { REMINDER_KIND_BY_FOLDER } from './defaults';
import type { DocRecord, Reminder, ReminderKind } from './types';

let cache: Reminder[] = [];
const listeners = new Set<() => void>();
export const onReminders = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach(f => f());

export const KIND_LABELS: Record<ReminderKind, [string, string]> = {
  vehicle: ['انتهاء ملكية السيارة', 'Vehicle registration expiry'],
  insurance: ['انتهاء التأمين', 'Insurance expiry'],
  passport: ['انتهاء جواز السفر', 'Passport expiry'],
  idcard: ['انتهاء البطاقة الشخصية', 'ID card expiry'],
  contract: ['انتهاء العقد', 'Contract expiry'],
  rent: ['انتهاء/سداد الإيجار', 'Rent due/expiry'],
  bill: ['سداد فاتورة', 'Bill payment'],
  loan: ['قسط / قرض', 'Loan installment'],
  case: ['موعد قضية / معاملة', 'Case / transaction date'],
  other: ['تذكير', 'Reminder'],
};

export async function loadReminders(): Promise<Reminder[]> {
  cache = (await getAll<Reminder>('reminders')).sort((a, b) => a.due.localeCompare(b.due));
  emit();
  return cache;
}
export const listReminders = () => cache.slice();

export async function saveReminder(r: Partial<Reminder> & { title: string; due: string }): Promise<Reminder> {
  const full: Reminder = {
    id: r.id || uid(), docId: r.docId ?? null, title: r.title, kind: r.kind || 'other', due: r.due,
    leadDays: r.leadDays ?? 7, done: r.done ?? false, notifiedAt: r.notifiedAt ?? null, createdAt: r.createdAt || Date.now(),
  };
  await put('reminders', full);
  await loadReminders();
  return full;
}
export async function deleteReminder(id: string) { await del('reminders', id); await loadReminders(); }

export function daysUntil(iso: string): number {
  const d = new Date(iso + 'T00:00:00');
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}

/** التذكيرات المستحقة ضمن فترة التنبيه المسبق */
export function activeReminders(): Reminder[] {
  return cache.filter(r => !r.done && daysUntil(r.due) <= r.leadDays);
}

export async function autoRemindersFor(doc: DocRecord): Promise<void> {
  const { settings } = await import('./settings');
  const { getFolder } = await import('./repo');
  const s = settings();
  const f = getFolder(doc.folderId);
  const sys = f?.system || '';
  const lang = s.lang === 'en' ? 1 : 0;
  const add = async (kind: ReminderKind, due: string) => {
    if (daysUntil(due) < 0) return;
    if (cache.some(r => r.docId === doc.id && r.kind === kind && r.due === due)) return;
    await saveReminder({ docId: doc.id, kind, due, title: `${KIND_LABELS[kind][lang]} — ${doc.title}`, leadDays: kind === 'bill' ? 5 : s.reminderLeadDays });
  };
  if (doc.fields.expiryDate) {
    let kind = (REMINDER_KIND_BY_FOLDER[sys] as ReminderKind) || 'other';
    if (sys === 'ids' && /بطاقه|بطاقة|id card|identity/i.test(doc.text)) kind = /passport|جواز/i.test(doc.text) ? 'passport' : 'idcard';
    if (kind === 'bill') kind = 'other';
    await add(kind, doc.fields.expiryDate);
  }
  if (doc.fields.dueDate) {
    const kind: ReminderKind = sys === 'loans' ? 'loan' : sys === 'courts' ? 'case' : sys === 'rent' ? 'rent' : 'bill';
    await add(kind, doc.fields.dueDate);
  }
}

/** إظهار إشعارات النظام للتذكيرات المستحقة (عند فتح التطبيق) */
export async function notifyDue(): Promise<number> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return 0;
  const today = new Date().toISOString().slice(0, 10);
  let n = 0;
  for (const r of activeReminders()) {
    if (r.notifiedAt && new Date(r.notifiedAt).toISOString().slice(0, 10) === today) continue;
    const d = daysUntil(r.due);
    const body = d < 0 ? `متأخر ${-d} يوم` : d === 0 ? 'اليوم' : `بعد ${d} يوم`;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(r.title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-96.png', tag: r.id, dir: 'rtl', lang: 'ar' });
      else new Notification(r.title, { body, tag: r.id });
      r.notifiedAt = Date.now();
      await put('reminders', r);
      n++;
    } catch { /* لا شيء */ }
  }
  return n;
}

/** تسجيل فحص دوري في الخلفية حيث يدعمه المتصفح (Chrome أندرويد لتطبيق مثبت فقط) */
export async function registerPeriodicCheck(): Promise<boolean> {
  try {
    const reg = await navigator.serviceWorker?.ready;
    const ps = (reg as unknown as { periodicSync?: { register: (t: string, o: { minInterval: number }) => Promise<void> } })?.periodicSync;
    if (!ps) return false;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    if (st.state !== 'granted') return false;
    await ps.register('arshifi-reminders', { minInterval: 12 * 3600 * 1000 });
    return true;
  } catch { return false; }
}
