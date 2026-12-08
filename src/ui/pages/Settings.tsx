import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  FaPalette, FaFolderOpen, FaBrain, FaCamera, FaImages, FaMagnifyingGlass, FaBell, FaUserShield, FaHardDrive, FaDatabase,
  FaLanguage, FaTrash, FaCircleInfo, FaChartColumn, FaChevronLeft, FaFingerprint, FaDownload, FaUpload, FaTriangleExclamation,
} from 'react-icons/fa6';
import { Setting, Switch, TopBar, FolderIcon, PinPad, Sheet, asset } from '../components/common';
import { confirmDialog, promptDialog, toast, tr, useDataVersion, useRoute, useSettings } from '../store';
import { updateSettings } from '../../core/settings';
import { clearRules, deleteRule, folderName, folderStats, getFolder, listFolders, listRules, migrateEncryption, reloadDocs } from '../../core/repo';
import { storageInfo, requestPersistence, formatBytes, type StorageInfo } from '../../core/storage';
import { createBackup, inspectBackup, restoreBackup, type BackupInspection } from '../../core/backup';
import { shareOrDownload } from '../../core/share';
import {
  bioAvailable, commitEncryption, commitDecryption, encryptionOn, hasPin, prepareEncryption, registerBiometric, removeBiometric, removePin,
  securityMeta, setPin, rewrapBiometric,
} from '../../core/security';
import { deleteDatabase } from '../../core/db';
import { getOcrState, onOcrState, preloadOcr, type OcrState } from '../../core/ocr';
import { classify } from '../../core/classifier';
import { extractFields } from '../../core/extract';
import { FONTS, ensureFont } from '../theme';
import { notifyDue, registerPeriodicCheck } from '../../core/reminders';
import type { Quality, PageSize, ColorMode } from '../../core/types';

const SECTIONS: Array<{ key: string; icon: ReactNode; ar: string; en: string; dar: string; den: string }> = [
  { key: 'appearance', icon: <FaPalette />, ar: 'المظهر والتصميم', en: 'Appearance & design', dar: 'استوديو التصميم: الخلفية والألوان والأيقونات والخطوط', den: 'Design studio: background, colours, icons, fonts' },
  { key: 'folders', icon: <FaFolderOpen />, ar: 'إدارة المحافظ', en: 'Folder management', dar: 'الترتيب والتثبيت والإخفاء والكلمات المفتاحية', den: 'Order, pin, hide, keywords' },
  { key: 'ai', icon: <FaBrain />, ar: 'الذكاء والتصنيف', en: 'Intelligence & classification', dar: 'درجة الثقة والقواعد التي تعلمها التطبيق منك', den: 'Confidence and rules learned from you' },
  { key: 'capture', icon: <FaCamera />, ar: 'التصوير وجودة المستندات', en: 'Capture & document quality', dar: 'الجودة وحجم الصفحة والقص التلقائي والنسخة الأصلية', den: 'Quality, page size, auto crop, originals' },
  { key: 'import', icon: <FaImages />, ar: 'الاستيراد الذكي', en: 'Smart import', dar: 'حجم الدفعة وتجاهل لقطات الشاشة', den: 'Batch size, screenshots' },
  { key: 'search', icon: <FaMagnifyingGlass />, ar: 'البحث', en: 'Search', dar: 'البحث الصوتي والخصوصية', den: 'Voice search & privacy' },
  { key: 'notifications', icon: <FaBell />, ar: 'الإشعارات والتذكيرات', en: 'Notifications & reminders', dar: 'الصلاحيات ومدة التنبيه المسبق', den: 'Permissions, advance notice' },
  { key: 'security', icon: <FaUserShield />, ar: 'الخصوصية والأمان', en: 'Privacy & security', dar: 'الرمز السري والتشفير والبصمة وحذف البيانات', den: 'PIN, encryption, biometrics, wipe' },
  { key: 'storage', icon: <FaHardDrive />, ar: 'التخزين', en: 'Storage', dar: 'المساحة المستخدمة والتخزين المستمر والعمل دون إنترنت', den: 'Usage, persistence, offline resources' },
  { key: 'backup', icon: <FaDatabase />, ar: 'النسخ الاحتياطي والاستعادة', en: 'Backup & restore', dar: 'تصدير الأرشيف كاملاً ونقله لجهاز آخر', den: 'Export everything and move to another device' },
  { key: 'language', icon: <FaLanguage />, ar: 'اللغة والخطوط', en: 'Language & fonts', dar: 'العربية / English ونوع الخط', den: 'Arabic / English and font' },
  { key: 'stats', icon: <FaChartColumn />, ar: 'الإحصائيات المالية', en: 'Financial statistics', dar: 'مجاميع الفواتير ومقارنة الأشهر (اختياري)', den: 'Bill totals and monthly comparison (optional)' },
  { key: 'trash', icon: <FaTrash />, ar: 'سلة المحذوفات', en: 'Trash', dar: 'استرجاع المحذوفات ومدة الاحتفاظ', den: 'Restore and retention' },
  { key: 'about', icon: <FaCircleInfo />, ar: 'حول التطبيق', en: 'About', dar: 'الإصدار والتراخيص وسياسة الخصوصية', den: 'Version, licences, privacy' },
];

const LINKS: Record<string, string> = { appearance: '/studio', folders: '/folders?manage=1', stats: '/stats', trash: '/trash' };

export default function Settings() {
  const r = useRoute();
  const s = useSettings();
  const sec = r.parts[1];
  const def = SECTIONS.find(x => x.key === sec);
  if (!def) {
    return (
      <div className="page">
        <TopBar title={tr('الإعدادات', 'Settings')} />
        <div className="card settings-list" style={{ padding: 4 }}>
          {SECTIONS.map(x => (
            <a key={x.key} href={'#' + (LINKS[x.key] || `/settings/${x.key}`)}>
              <span className="si">{x.icon}</span>
              <span style={{ flex: 1 }}><b>{s.lang === 'en' ? x.en : x.ar}</b><small>{s.lang === 'en' ? x.den : x.dar}</small></span>
              <FaChevronLeft className="flip-rtl" color="var(--gold)" style={{ transform: s.lang === 'en' ? 'scaleX(-1)' : undefined }} />
            </a>
          ))}
        </div>
      </div>
    );
  }
  const body: Record<string, ReactNode> = {
    ai: <AiSection />, capture: <CaptureSection />, import: <ImportSection />, search: <SearchSection />, notifications: <NotifSection />,
    security: <SecuritySection />, storage: <StorageSection />, backup: <BackupSection />, language: <LanguageSection />, about: <AboutSection />,
  };
  return (
    <div className="page">
      <TopBar title={s.lang === 'en' ? def.en : def.ar} back="/settings" />
      {body[def.key]}
    </div>
  );
}

function AiSection() {
  useDataVersion();
  const s = useSettings();
  const [test, setTest] = useState('');
  const rules = listRules().filter(r => r.weight > 0).sort((a, b) => b.weight - a.weight);
  const res = test.trim() ? classify(test, extractFields(test), listFolders(), listRules()) : null;
  return (
    <>
      <div className="card">
        <Setting title={tr('حد الثقة للتصنيف التلقائي', 'Auto-classification confidence threshold')}
          desc={tr(`المستندات التي تقل ثقة تصنيفها عن ${Math.round(s.reviewThreshold * 100)}% تُحفظ في «قيد المراجعة» بدلاً من تصنيفها خطأً. رفع القيمة = دقة أعلى ومراجعة أكثر.`, `Documents below ${Math.round(s.reviewThreshold * 100)}% confidence go to “Under review” instead of being misfiled.`)} />
        <input type="range" min={0.2} max={0.8} step={0.02} value={s.reviewThreshold} onChange={e => updateSettings({ reviewThreshold: +e.target.value })} aria-label="threshold" />
        <p className="muted small">{tr('يعمل التصنيف محلياً بالكامل: قراءة النص، تحليل الكلمات المفتاحية، التعرف على الجهات وأنواع المستندات، استخراج التواريخ والمبالغ، وحساب درجة الثقة، مع التعلم من تصحيحاتك.', 'Classification runs fully on-device: text reading, keyword analysis, issuer and document-type recognition, date/amount extraction, confidence scoring, and learning from your corrections.')}</p>
      </div>
      <div className="card">
        <h3>{tr('جرّب المصنّف', 'Try the classifier')}</h3>
        <textarea className="input" value={test} onChange={e => setTest(e.target.value)} placeholder={tr('الصق نصاً من مستند…', 'Paste text from a document…')} />
        {res && (
          <div className="small" style={{ marginTop: 8 }}>
            {res.ranking.slice(0, 3).map(r => <div key={r.folderId} className="legend-row"><span>{folderName(getFolder(r.folderId), s.lang)}</span><b>{r.score.toFixed(1)}</b></div>)}
            <p>{tr('الثقة', 'Confidence')}: <b>{Math.round(res.confidence * 100)}%</b> {res.confidence < s.reviewThreshold && <span className="pill warn">{tr('سيذهب للمراجعة', 'would go to review')}</span>}</p>
            {res.reasons.length > 0 && <p className="muted">{tr('السبب', 'Why')}: {res.reasons.join('، ')}</p>}
          </div>
        )}
      </div>
      <div className="card">
        <div className="row between"><h3>{tr('قواعد تعلّمها التطبيق منك', 'Rules learned from you')} ({rules.length})</h3>
          {rules.length > 0 && <button className="btn small danger" onClick={async () => { if (await confirmDialog(tr('مسح كل القواعد المتعلمة؟', 'Clear all learned rules?'), undefined, { danger: true })) await clearRules(); }}>{tr('مسح الكل', 'Clear all')}</button>}
        </div>
        <p className="muted small">{tr('عند نقل مستند إلى محفظة أخرى يحفظ التطبيق كلماته المميزة داخل جهازك لتحسين التصنيف القادم.', 'When you move a document, its distinctive words are saved on your device to improve future classification.')}</p>
        {rules.slice(0, 60).map(r => (
          <div key={r.id} className="legend-row small">
            <span>{r.token.replace('issuer:', tr('الجهة: ', 'Issuer: '))} ← {folderName(getFolder(r.folderId), s.lang)}</span>
            <span className="row"><b>{r.weight}</b><button className="icon-btn" onClick={() => deleteRule(r.id)} aria-label={tr('حذف', 'Delete')}><FaTrash /></button></span>
          </div>
        ))}
      </div>
    </>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return <div className="seg">{options.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
}

function CaptureSection() {
  const s = useSettings();
  return (
    <div className="card">
      <Setting title={tr('جودة ملفات PDF', 'PDF quality')} desc={tr('العالية (الافتراضية): الدقة الأصلية بضغط خفيف. الأصلية: أقل ضغط ممكن وحجم أكبر. المتوسطة: أصغر حجماً (حد 2200 بكسل).', 'High (default): original resolution, light compression. Original: minimal compression. Medium: smaller (2200 px max).')} />
      <Seg<Quality> value={s.quality} onChange={v => updateSettings({ quality: v })} options={[['original', tr('الأصلية', 'Original')], ['high', tr('العالية', 'High')], ['medium', tr('المتوسطة', 'Medium')]]} />
      <Setting title={tr('حجم الصفحة', 'Page size')} desc={tr('تلقائي: A4 للمستندات بنسبة A4 والحجم الأصلي لغيرها (إيصالات وبطاقات). لا تُمدد الصور أبداً.', 'Auto: A4 for A4-shaped documents, original proportions otherwise. Images are never stretched.')} />
      <Seg<PageSize> value={s.pageSize} onChange={v => updateSettings({ pageSize: v })} options={[['auto', tr('تلقائي', 'Auto')], ['a4', 'A4'], ['a3', 'A3'], ['original', tr('أصلي', 'Original')]]} />
      <Setting title={tr('الألوان', 'Colour mode')} desc={tr('الملون يحافظ على ألوان الأختام والتوقيعات.', 'Colour keeps stamps and signatures in colour.')} />
      <Seg<ColorMode> value={s.colorMode} onChange={v => updateSettings({ colorMode: v })} options={[['color', tr('ملون', 'Colour')], ['gray', tr('رمادي', 'Grey')], ['bw', tr('أبيض وأسود', 'B&W')]]} />
      <Setting title={tr('اكتشاف الحواف والقص وتصحيح المنظور تلقائياً', 'Auto edge detection, crop & perspective')} desc={tr('يكتشف حدود الورقة ويقص الخلفية ويصحح الميلان.', 'Finds paper edges, crops background, fixes skew.')}><Switch checked={s.autoCrop} onChange={v => updateSettings({ autoCrop: v })} /></Setting>
      <Setting title={tr('تحسين الإضاءة وتقليل الظلال ووضوح الكتابة', 'Lighting, shadow and text enhancement')} desc={tr('يوحّد إضاءة الورقة ويزيل الظلال ويزيد حدة النص دون تغيير ألوان الأختام.', 'Evens lighting, removes shadows and sharpens text without altering stamp colours.')}><Switch checked={s.enhance} onChange={v => updateSettings({ enhance: v })} /></Setting>
      <Setting title={tr('الاحتفاظ بنسخة أصلية من الصورة', 'Keep the original photo')} desc={tr('تُحفظ الصورة الأصلية بجانب ملف PDF (تستهلك مساحة إضافية).', 'Stores the untouched photo next to the PDF (uses more space).')}><Switch checked={s.keepOriginal} onChange={v => updateSettings({ keepOriginal: v })} /></Setting>
      <Setting title={tr('PDF قابل للبحث', 'Searchable PDF')} desc={tr('يضيف طبقة نص غير مرئية فوق الصورة ليمكن البحث والنسخ داخل ملف PDF في التطبيقات الأخرى.', 'Adds an invisible text layer so the PDF is searchable in other apps.')}><Switch checked={s.searchablePdf} onChange={v => updateSettings({ searchablePdf: v })} /></Setting>
      <p className="muted small">{tr('الدقة: يحفظ التطبيق الصورة بدقتها الأصلية (حتى 16 ميغابكسل بسبب حدود المتصفح) دون رفعها اصطناعياً. صورة هاتف 12 ميغابكسل لصفحة A4 تعادل نحو 290–350 DPI. تُعرض الدقة الفعلية لكل مستند في صفحة معلوماته.', 'Resolution: images keep their original resolution (up to 16 MP due to browser limits) and are never artificially upscaled. A 12 MP phone photo of an A4 page ≈ 290–350 DPI. The effective DPI is shown on each document.')}</p>
    </div>
  );
}

function ImportSection() {
  const s = useSettings();
  return (
    <div className="card">
      <Setting title={tr('حجم الدفعة', 'Batch size')} desc={tr('عدد الصور قبل استراحة قصيرة لتحرير الذاكرة. القيمة الأقل أكثر أماناً للأجهزة القديمة.', 'Images per batch before a short pause to free memory. Lower is safer for older devices.')}>
        <select className="input" style={{ width: 90 }} value={s.importBatch} onChange={e => updateSettings({ importBatch: +e.target.value })}>{[1, 2, 4, 8, 12].map(n => <option key={n}>{n}</option>)}</select>
      </Setting>
      <Setting title={tr('تجاهل لقطات الشاشة', 'Ignore screenshots')} desc={tr('تخطي الملفات التي يدل اسمها على أنها لقطة شاشة.', 'Skip files whose name indicates a screenshot.')}><Switch checked={s.ignoreScreenshots} onChange={v => updateSettings({ ignoreScreenshots: v })} /></Setting>
      <p className="muted small">{tr('آلية التمييز: فحص سريع للألوان ونسبة الورق ولون البشرة لتجاهل الصور العائلية، ثم قراءة النص؛ الصورة التي لا تحتوي نص مستند تُتجاهل، والمستند غير المؤكد يذهب إلى «قيد المراجعة». تُمنع المكررات عبر بصمة الملف والبصمة البصرية ورقم الفاتورة/المعاملة.', 'Screening: a quick colour/paper/skin check skips family photos, then OCR; images without document text are ignored and uncertain ones go to review. Duplicates are blocked by file hash, visual hash and invoice/transaction numbers.')}</p>
    </div>
  );
}

function SearchSection() {
  const s = useSettings();
  return (
    <div className="card">
      <Setting title={tr('الموافقة على البحث الصوتي', 'Voice search consent')} desc={tr('البحث الصوتي يعتمد على خدمة الكلام في المتصفح وقد تُعالج على خوادم مزوده. لا تُرسل المستندات. البحث الكتابي متاح دائماً ومحلي بالكامل.', 'Voice search relies on the browser speech service, which may process audio on its servers. Documents are never sent. Typed search is always available and fully local.')}>
        <Switch checked={s.voiceConsent} onChange={v => updateSettings({ voiceConsent: v })} />
      </Setting>
      <p className="muted small">{tr('يمكن البحث باسم المستند، والنص داخله، واسم الجهة، والتاريخ (مثل 2025-03 أو 12/03/2025)، والمبلغ، ورقم الفاتورة أو المعاملة أو القضية، والعلامات.', 'Search by name, inner text, issuer, date (e.g. 2025-03), amount, invoice/transaction/case number and tags.')}</p>
    </div>
  );
}

function NotifSection() {
  const s = useSettings();
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  return (
    <div className="card">
      <Setting title={tr('إشعارات النظام', 'System notifications')} desc={perm === 'granted' ? tr('مفعّلة', 'Enabled') : perm === 'unsupported' ? tr('غير مدعومة في هذا المتصفح', 'Not supported in this browser') : tr('غير مفعّلة', 'Not enabled')}>
        {perm !== 'granted' && perm !== 'unsupported' && <button className="btn small gold" onClick={async () => { const p = await Notification.requestPermission(); setPerm(p); if (p === 'granted') { await registerPeriodicCheck(); await notifyDue(); } }}>{tr('تفعيل', 'Enable')}</button>}
      </Setting>
      <Setting title={tr('إنشاء التذكيرات تلقائياً', 'Create reminders automatically')} desc={tr('من تواريخ الانتهاء والسداد المكتشفة في المستندات.', 'From expiry and due dates detected in documents.')}><Switch checked={s.autoReminders} onChange={v => updateSettings({ autoReminders: v })} /></Setting>
      <Setting title={tr('مدة التنبيه المسبق الافتراضية (أيام)', 'Default advance notice (days)')}>
        <input className="input" style={{ width: 90 }} type="number" min={0} max={365} value={s.reminderLeadDays} onChange={e => updateSettings({ reminderLeadDays: +e.target.value })} />
      </Setting>
      <p className="muted small">{tr('القيد التقني: لا تستطيع المتصفحات جدولة تنبيهات في الخلفية على كل الأجهزة. يظهر التنبيه عند فتح التطبيق، وفي Chrome أندرويد (عند تثبيت التطبيق) يحاول فحصاً دورياً في الخلفية. للحصول على تنبيهات مضمونة في وقتها يلزم تحويله لتطبيق أصلي (Capacitor).', 'Limitation: browsers cannot schedule background alerts on every device. Alerts appear when you open the app; installed Chrome-Android apps also try periodic background checks. Guaranteed timed alerts need the native (Capacitor) version.')}</p>
    </div>
  );
}

function SecuritySection() {
  useDataVersion();
  const s = useSettings();
  const [pinSheet, setPinSheet] = useState<null | 'set' | 'change1' | 'change2' | 'confirm'>(null);
  const [first, setFirst] = useState('');
  const [old, setOld] = useState('');
  const [err, setErr] = useState(0);
  const [bio, setBio] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  useEffect(() => { bioAvailable().then(setBio); }, []);
  const meta = securityMeta();

  const askPin = (title: string) => promptDialog(title, { type: 'password', inputMode: 'numeric' });

  const toggleEncryption = async (on: boolean) => {
    const pin = await askPin(tr('أدخل الرمز السري للتأكيد', 'Enter your PIN to confirm'));
    if (!pin) return;
    try {
      if (on) {
        const dek = await prepareEncryption(pin);
        await migrateEncryption(dek, (d, t) => setProgress(`${d}/${t}`));
        await commitEncryption(dek);
        if (meta.bioCredId) await rewrapBiometric().catch(() => undefined);
        toast(tr('تم تشفير الأرشيف', 'Archive encrypted'), { kind: 'ok' });
      } else {
        const { unlockWithPin } = await import('../../core/security');
        if (!(await unlockWithPin(pin))) throw new Error('bad-pin');
        await migrateEncryption(null, (d, t) => setProgress(`${d}/${t}`));
        await commitDecryption();
        toast(tr('أُلغي التشفير', 'Encryption disabled'), { kind: 'ok' });
      }
      await reloadDocs();
    } catch (e) {
      toast((e as Error).message === 'bad-pin' ? tr('الرمز غير صحيح', 'Wrong PIN') : tr('تعذر إكمال العملية', 'Operation failed'), { kind: 'err' });
    }
    setProgress(null);
  };

  return (
    <>
      <div className="card">
        <h3>{tr('قفل التطبيق', 'App lock')}</h3>
        <Setting title={tr('رمز سري للتطبيق', 'App PIN')} desc={hasPin() ? tr('مفعّل — يُطلب عند فتح التطبيق وبعد الخمول', 'On — required at launch and after inactivity') : tr('غير مفعّل', 'Off')}>
          {!hasPin() ? <button className="btn small gold" onClick={() => { setFirst(''); setPinSheet('set'); }}>{tr('تعيين', 'Set')}</button>
            : <div className="row"><button className="btn small" onClick={() => setPinSheet('change1')}>{tr('تغيير', 'Change')}</button>
              <button className="btn small danger" onClick={async () => { const p = await askPin(tr('أدخل الرمز الحالي', 'Current PIN')); if (!p) return; try { await removePin(p); toast(tr('أزيل الرمز', 'PIN removed'), { kind: 'ok' }); } catch (e) { toast((e as Error).message === 'disable-encryption-first' ? tr('ألغِ التشفير أولاً', 'Disable encryption first') : tr('الرمز غير صحيح', 'Wrong PIN'), { kind: 'err' }); } }}>{tr('إزالة', 'Remove')}</button></div>}
        </Setting>
        <Setting title={tr('القفل التلقائي بعد الخمول', 'Auto-lock after inactivity')}>
          <select className="input" style={{ width: 120 }} value={s.autoLockMin} onChange={e => updateSettings({ autoLockMin: +e.target.value })}>
            {[1, 2, 5, 10, 30, 0].map(m => <option key={m} value={m}>{m ? tr(`${m} دقيقة`, `${m} min`) : tr('أبداً', 'Never')}</option>)}
          </select>
        </Setting>
        <Setting title={tr('بصمة الوجه / الإصبع', 'Face / fingerprint')} desc={!bio ? tr('غير متاحة على هذا الجهاز أو المتصفح', 'Not available on this device/browser') : meta.bioCredId ? (meta.bioGateOnly ? tr('مفعّلة (للفتح فقط)', 'On (unlock gate)') : tr('مفعّلة ومرتبطة بمفتاح التشفير', 'On, bound to encryption key')) : tr('تتطلب تعيين رمز سري أولاً', 'Requires a PIN first')}>
          {bio && hasPin() && (meta.bioCredId
            ? <button className="btn small danger" onClick={removeBiometric}>{tr('إلغاء', 'Remove')}</button>
            : <button className="btn small gold" onClick={async () => { try { await registerBiometric(); toast(tr('تم تفعيل البصمة', 'Biometric enabled'), { kind: 'ok' }); } catch (e) { toast((e as Error).message === 'prf-unsupported' ? tr('هذا الجهاز لا يدعم ربط البصمة بالتشفير؛ استخدم الرمز السري', 'This device cannot bind biometrics to encryption; use your PIN') : tr('لم يتم التفعيل', 'Not enabled'), { kind: 'warn' }); } }}><FaFingerprint /> {tr('تفعيل', 'Enable')}</button>)}
        </Setting>
      </div>
      <div className="card">
        <h3>{tr('تشفير البيانات', 'Data encryption')}</h3>
        <Setting title={tr('تشفير الأرشيف (AES-256)', 'Encrypt archive (AES-256)')} desc={tr('يشفّر ملفات PDF والصور والنصوص والبيانات المستخرجة بمفتاح مشتق من رمزك السري (PBKDF2، 310 ألف تكرار). بدون الرمز لا يمكن قراءة الأرشيف، ولا يمكن استرجاعه إن نسيت الرمز.', 'Encrypts PDFs, images, text and extracted data with a key derived from your PIN (PBKDF2, 310k iterations). Without the PIN the archive cannot be read or recovered.')}>
          <Switch checked={encryptionOn()} onChange={v => { if (!hasPin()) { toast(tr('عيّن رمزاً سرياً أولاً', 'Set a PIN first'), { kind: 'warn' }); return; } toggleEncryption(v); }} />
        </Setting>
        {progress && <div className="row small"><span className="spinner" /> {tr('جارٍ المعالجة', 'Processing')} {progress}</div>}
        <p className="muted small">{tr('قفل المحافظ: من داخل أي محفظة ← الخيارات ← «قفل المحفظة برمز سري» (رمز مستقل لكل محفظة).', 'Folder locks: inside any folder → options → “Lock folder with PIN” (separate PIN per folder).')}</p>
      </div>
      <div className="card">
        <h3>{tr('الخصوصية', 'Privacy')}</h3>
        <ul className="small muted" style={{ paddingInlineStart: 18, margin: 0 }}>
          <li>{tr('لا تسجيل حساب، ولا رقم هاتف ولا بريد إلكتروني.', 'No account, phone number or email.')}</li>
          <li>{tr('لا تُرسل المستندات أو الصور إلى أي خادم؛ كل المعالجة على جهازك.', 'Documents and photos are never uploaded; all processing is on your device.')}</li>
          <li>{tr('لا أدوات تتبع ولا تحليلات ولا إعلانات. مالك التطبيق لا يرى أي مستند.', 'No trackers, analytics or ads. The app owner cannot see any document.')}</li>
          <li>{tr('كل مستخدم يملك أرشيفه الخاص داخل متصفحه حتى لو استخدم الجميع الرابط نفسه.', 'Each user has a private archive in their own browser, even on the same link.')}</li>
          <li>{tr('لا يُسجَّل محتوى المستندات في سجلات الأخطاء.', 'Document content is never written to error logs.')}</li>
        </ul>
      </div>
      <div className="card" style={{ borderColor: 'var(--danger)' }}>
        <h3 style={{ color: 'var(--danger)' }}><FaTriangleExclamation /> {tr('حذف جميع البيانات المحلية', 'Delete all local data')}</h3>
        <p className="small muted">{tr('يحذف كل المستندات والمحافظ والإعدادات من هذا الجهاز نهائياً. أنشئ نسخة احتياطية أولاً.', 'Permanently deletes all documents, folders and settings on this device. Make a backup first.')}</p>
        <button className="btn danger" onClick={async () => {
          if (!(await confirmDialog(tr('حذف كل البيانات؟', 'Delete everything?'), tr('لا يمكن التراجع عن هذا الإجراء مطلقاً.', 'This can never be undone.'), { danger: true, okText: tr('متابعة', 'Continue') }))) return;
          const w = await promptDialog(tr('للتأكيد اكتب: حذف', 'To confirm type: DELETE'), { placeholder: tr('حذف', 'DELETE') });
          if (!w || !['حذف', 'delete'].includes(w.trim().toLowerCase())) { toast(tr('أُلغي الحذف', 'Cancelled'), { kind: 'warn' }); return; }
          await deleteDatabase();
          try { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); } catch { /* */ }
          try { indexedDB.deleteDatabase('keyval-store'); } catch { /* */ }
          location.replace(location.pathname);
        }}>{tr('حذف جميع البيانات', 'Delete all data')}</button>
      </div>
      {pinSheet && (
        <Sheet title={pinSheet === 'set' || pinSheet === 'change2' ? tr('رمز سري جديد (4 أرقام)', 'New PIN (4 digits)') : pinSheet === 'confirm' ? tr('أعد إدخال الرمز', 'Repeat PIN') : tr('الرمز الحالي', 'Current PIN')} onClose={() => setPinSheet(null)}>
          <PinPad key={pinSheet} error={err} onDone={async p => {
            if (pinSheet === 'change1') { setOld(p); setPinSheet('change2'); return; }
            if (pinSheet === 'set' || pinSheet === 'change2') { setFirst(p); setPinSheet('confirm'); return; }
            if (p !== first) { setErr(e => e + 1); toast(tr('الرمزان غير متطابقين', 'PINs do not match'), { kind: 'err' }); setPinSheet(old ? 'change2' : 'set'); return; }
            try { await setPin(p, old || undefined); toast(tr('تم حفظ الرمز السري', 'PIN saved'), { kind: 'ok' }); setPinSheet(null); setOld(''); }
            catch { setErr(e => e + 1); toast(tr('الرمز الحالي غير صحيح', 'Current PIN is wrong'), { kind: 'err' }); setOld(''); setPinSheet('change1'); }
          }} />
        </Sheet>
      )}
    </>
  );
}

function StorageSection() {
  useDataVersion();
  const s = useSettings();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [ocr, setOcr] = useState<OcrState>(getOcrState());
  useEffect(() => { storageInfo().then(setInfo); }, []);
  useEffect(() => onOcrState(setOcr), []);
  const fs = folderStats();
  const total = [...fs.values()].reduce((a, b) => a + b.count, 0);
  const pct = info?.quota ? Math.min(100, (info.usage / info.quota) * 100) : 0;
  return (
    <>
      <div className="card">
        <h3>{tr('المساحة المستخدمة', 'Space used')}</h3>
        {info?.supported ? (
          <>
            <div className="progress"><i style={{ width: pct + '%', background: pct > 85 ? 'var(--danger)' : undefined }} /></div>
            <p className="small">{formatBytes(info.usage, s.lang)} / {formatBytes(info.quota, s.lang)} ({pct.toFixed(1)}%) · {total} {tr('مستند', 'documents')}</p>
            {pct > 85 && <p className="pill err">{tr('المساحة على وشك النفاد — صدّر نسخة احتياطية واحذف غير الضروري', 'Storage almost full — back up and remove unneeded items')}</p>}
          </>
        ) : <p className="muted small">{tr('المتصفح لا يوفر تقدير المساحة.', 'Browser does not report storage.')}</p>}
        <Setting title={tr('التخزين المستمر', 'Persistent storage')} desc={info?.persisted ? tr('مفعّل: لن يحذف المتصفح الأرشيف تلقائياً عند امتلاء الجهاز', 'On: the browser will not evict the archive automatically') : tr('غير مفعّل: قد يحذف المتصفح البيانات عند ضيق المساحة', 'Off: the browser may evict data under storage pressure')}>
          {!info?.persisted && <button className="btn small gold" onClick={async () => { const ok = await requestPersistence(); toast(ok ? tr('تم التفعيل', 'Enabled') : tr('رفض المتصفح الطلب — ثبّت التطبيق على الشاشة الرئيسية ثم أعد المحاولة', 'Browser declined — install to Home Screen and retry'), { kind: ok ? 'ok' : 'warn' }); setInfo(await storageInfo()); }}>{tr('طلب', 'Request')}</button>}
        </Setting>
        <p className="small" style={{ color: '#f2c46d' }}><FaTriangleExclamation /> {tr('الأرشيف محفوظ داخل هذا المتصفح على هذا الجهاز فقط. حذف بيانات المتصفح أو الموقع، أو فقدان الجهاز، يؤدي إلى فقدان الأرشيف. احرص على النسخ الاحتياطي الدوري.', 'The archive lives only in this browser on this device. Clearing site data or losing the device loses the archive. Back up regularly.')}</p>
      </div>
      <div className="card">
        <h3>{tr('حجم كل محفظة', 'Size per folder')}</h3>
        {listFolders().filter(f => fs.get(f.id)).sort((a, b) => (fs.get(b.id)!.size - fs.get(a.id)!.size)).map(f => (
          <div key={f.id} className="legend-row small"><span className="row"><FolderIcon icon={f.icon} color={f.color} small />{folderName(f, s.lang)}</span><b>{formatBytes(fs.get(f.id)!.size, s.lang)} · {fs.get(f.id)!.count}</b></div>
        ))}
      </div>
      <div className="card">
        <h3>{tr('موارد العمل دون إنترنت', 'Offline resources')}</h3>
        <p className="small muted">{tr('محرك قراءة النصوص (العربية والإنجليزية ≈ 6 م.ب) يُحمّل مرة واحدة ويُخزن محلياً، بعدها يعمل التصوير والتحويل إلى PDF والتصنيف والبحث دون إنترنت.', 'The OCR engine (Arabic + English ≈ 6 MB) downloads once and is stored locally; then scanning, PDF, classification and search work offline.')}</p>
        <div className="row">
          <span className={'pill ' + (ocr.status === 'ready' ? 'ok' : ocr.status === 'error' ? 'err' : '')}>
            {ocr.status === 'ready' ? tr('جاهز للعمل دون إنترنت', 'Ready offline') : ocr.status === 'loading' ? `${tr('جارٍ التحميل', 'Loading')} ${Math.round(ocr.progress * 100)}%` : ocr.status === 'error' ? tr('فشل التحميل', 'Failed') : tr('غير محمّل بعد', 'Not loaded yet')}
          </span>
          {ocr.status !== 'ready' && <button className="btn small gold" onClick={() => { preloadOcr().then(() => cacheVendor()).catch(() => toast(tr('تعذر التحميل — تحقق من الاتصال', 'Download failed — check connection'), { kind: 'err' })); }}>{tr('تحميل الآن', 'Download now')}</button>}
        </div>
      </div>
    </>
  );
}

/** تخزين ملفات المحرك ضمن ذاكرة Service Worker */
async function cacheVendor() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    reg?.active?.postMessage({ type: 'precache-ocr' });
  } catch { /* */ }
}

function BackupSection() {
  const [busy, setBusy] = useState<string | null>(null);
  const [ins, setIns] = useState<BackupInspection | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const make = async (withPwd: boolean) => {
    let password: string | undefined;
    if (withPwd) {
      const p1 = await promptDialog(tr('كلمة مرور النسخة', 'Backup password'), { type: 'password', label: tr('8 أحرف على الأقل — لا يمكن استعادة النسخة بدونها', 'At least 8 characters — required to restore') });
      if (!p1) return;
      if (p1.length < 8) { toast(tr('كلمة المرور قصيرة', 'Password too short'), { kind: 'warn' }); return; }
      const p2 = await promptDialog(tr('أعد كتابة كلمة المرور', 'Repeat password'), { type: 'password' });
      if (p1 !== p2) { toast(tr('غير متطابقة', 'Does not match'), { kind: 'err' }); return; }
      password = p1;
    }
    setBusy(tr('جارٍ تجهيز النسخة…', 'Preparing backup…'));
    try {
      const b = await createBackup({ password }, (ph, d, t) => setBusy(`${tr('جارٍ التجهيز', 'Preparing')} ${ph === 'files' ? `${d}/${t}` : ''}`));
      await shareOrDownload(b.blob, b.name, tr('نسخة احتياطية — أرشيفي الذكي', 'Backup — Smart Archive'));
      toast(tr(`تم إنشاء نسخة تضم ${b.count} مستند`, `Backup with ${b.count} documents created`), { kind: 'ok' });
    } catch { toast(tr('تعذر إنشاء النسخة (قد تكون المساحة غير كافية)', 'Backup failed (maybe low memory)'), { kind: 'err' }); }
    setBusy(null);
  };

  const check = async (f: File, password?: string) => {
    setBusy(tr('جارٍ التحقق من سلامة النسخة…', 'Verifying backup integrity…'));
    const r = await inspectBackup(f, password);
    setBusy(null);
    if (r.needsPassword) {
      if (r.error) toast(tr('كلمة المرور غير صحيحة', 'Wrong password'), { kind: 'err' });
      const p = await promptDialog(tr('النسخة مشفرة — أدخل كلمة المرور', 'Encrypted backup — enter password'), { type: 'password' });
      if (p) return check(f, p);
      return;
    }
    setIns(r);
  };

  const restore = async (mode: 'merge' | 'replace') => {
    if (!ins) return;
    if (mode === 'replace' && !(await confirmDialog(tr('استبدال الأرشيف الحالي؟', 'Replace current archive?'), tr('سيُحذف كل ما في هذا الجهاز ويُستبدل بمحتوى النسخة.', 'Everything on this device will be replaced with the backup.'), { danger: true, okText: tr('استبدال', 'Replace') }))) return;
    setBusy(tr('جارٍ الاستعادة…', 'Restoring…'));
    try {
      const r = await restoreBackup(ins, mode, (_p, d, t) => setBusy(`${tr('جارٍ الاستعادة', 'Restoring')} ${d}/${t}`));
      toast(tr(`تمت الاستعادة: ${r.added} مستند جديد، ${r.skipped} موجود مسبقاً`, `Restored: ${r.added} new, ${r.skipped} already present`), { kind: 'ok' });
      setIns(null); setFile(null);
    } catch { toast(tr('فشلت الاستعادة', 'Restore failed'), { kind: 'err' }); }
    setBusy(null);
  };

  return (
    <>
      <div className="card">
        <h3>{tr('إنشاء نسخة احتياطية', 'Create backup')}</h3>
        <p className="small muted">{tr('تشمل جميع المستندات والمحافظ وإعدادات التصميم وقواعد التصنيف والمفضلة والملاحظات والتذكيرات، مع بصمة سلامة لكل ملف. احفظها في تطبيق «الملفات» أو أي مكان آمن.', 'Includes all documents, folders, design settings, classification rules, favourites, notes and reminders, with an integrity hash per file. Save it to Files or anywhere safe.')}</p>
        <div className="row wrap">
          <button className="btn gold" disabled={!!busy} onClick={() => make(true)}><FaDownload /> {tr('نسخة مشفرة بكلمة مرور', 'Password-encrypted backup')}</button>
          <button className="btn" disabled={!!busy} onClick={() => make(false)}><FaDownload /> {tr('نسخة غير مشفرة (ZIP)', 'Unencrypted (ZIP)')}</button>
        </div>
      </div>
      <div className="card">
        <h3>{tr('استعادة نسخة', 'Restore backup')}</h3>
        <p className="small muted">{tr('يتم التحقق من سلامة كل ملف قبل الاستعادة. الدمج لا يحذف أي شيء من الأرشيف الحالي.', 'Every file is verified before restoring. Merge never deletes anything from the current archive.')}</p>
        <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}><FaUpload /> {tr('اختيار ملف النسخة', 'Choose backup file')}</button>
        <input ref={fileRef} type="file" accept=".zip,.arshifi,application/zip,application/octet-stream" className="hidden-input" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFile(f); check(f); } }} />
        {ins && file && (
          <div style={{ marginTop: 12 }}>
            {ins.ok ? (
              <>
                <p className="pill ok">{tr('النسخة سليمة', 'Backup verified')} ✓</p>
                <p className="small">{tr('التاريخ', 'Date')}: {ins.createdAt?.slice(0, 10)} · {ins.counts?.docs} {tr('مستند', 'docs')} · {ins.counts?.folders} {tr('محفظة', 'folders')} · {ins.counts?.reminders} {tr('تذكير', 'reminders')}</p>
                <div className="row wrap">
                  <button className="btn gold" onClick={() => restore('merge')}>{tr('دمج مع الأرشيف الحالي', 'Merge with current archive')}</button>
                  <button className="btn danger" onClick={() => restore('replace')}>{tr('استبدال الأرشيف', 'Replace archive')}</button>
                </div>
              </>
            ) : (
              <p className="pill err">{ins.error === 'not-a-backup' ? tr('الملف ليس نسخة احتياطية صالحة', 'Not a valid backup') : tr(`النسخة تالفة (${ins.corrupt.length} ملف) — لن تتم الاستعادة`, `Backup is corrupt (${ins.corrupt.length} files) — not restoring`)}</p>
            )}
          </div>
        )}
      </div>
      {busy && <div className="card row"><span className="spinner" /> {busy}</div>}
    </>
  );
}

function LanguageSection() {
  const s = useSettings();
  return (
    <div className="card">
      <Setting title={tr('اللغة', 'Language')}>
        <Seg value={s.lang} onChange={v => { updateSettings({ lang: v }); document.documentElement.lang = v; document.documentElement.dir = v === 'ar' ? 'rtl' : 'ltr'; }} options={[['ar', 'العربية'], ['en', 'English']]} />
      </Setting>
      <h3 style={{ marginTop: 10 }}>{tr('الخط', 'Font')}</h3>
      {FONTS.map(f => (
        <button key={f.key} className="setting" style={{ width: '100%', background: 'none', border: 0, textAlign: 'start', fontFamily: f.family }} onMouseEnter={() => ensureFont(f.key)}
          onClick={async () => { await ensureFont(f.key); updateSettings({ theme: { ...s.theme, font: f.key } }); }}>
          <span className="txt"><b>{f.label}</b><small className="font-sample">أرشيفي الذكي — فاتورة كهرباء ١٢٣</small></span>
          {s.theme.font === f.key && <span className="pill ok">✓</span>}
        </button>
      ))}
      <p className="muted small">{tr('الخطوط مجانية ومرخصة (SIL Open Font License) وتُخزن محلياً بعد أول استخدام. تُطبّق على كامل التطبيق.', 'Fonts are free (SIL OFL) and cached locally after first use. Applied across the whole app.')}</p>
    </div>
  );
}

function AboutSection() {
  return (
    <>
      <div className="card" style={{ textAlign: 'center' }}>
        <img src={asset('brand/logo-abunaif.png')} alt="" style={{ width: 120 }} />
        <h3>{tr('أرشيفي الذكي', 'My Smart Archive')}</h3>
        <p className="muted small">{tr('الإصدار', 'Version')} 1.0.0 · {tr('مجاني بالكامل — بلا اشتراكات ولا إعلانات', 'Completely free — no subscriptions, no ads')}</p>
        <p className="small">© 2026 أبو نايف - جميع الحقوق محفوظة</p>
      </div>
      <div className="card small">
        <h3>{tr('المكتبات مفتوحة المصدر', 'Open-source libraries')}</h3>
        <ul className="muted" style={{ paddingInlineStart: 18 }}>
          <li>React — MIT</li>
          <li>Tesseract.js / Tesseract OCR {tr('وبيانات اللغة العربية والإنجليزية', '+ Arabic/English data')} — Apache-2.0</li>
          <li>pdf-lib — MIT</li>
          <li>PDF.js (pdfjs-dist) — Apache-2.0</li>
          <li>JSZip — MIT / GPLv3 ({tr('مستخدمة بترخيص MIT', 'used under MIT')})</li>
          <li>React Icons (Font Awesome Free) — MIT / CC BY 4.0</li>
          <li>{tr('خطوط', 'Fonts')}: Cairo, Tajawal, Almarai, IBM Plex Sans Arabic, Noto Sans Arabic, Readex Pro, Alexandria — SIL OFL 1.1 (Fontsource)</li>
        </ul>
        <p className="muted">{tr('معالجة الصور (اكتشاف الحواف، تصحيح المنظور، الإضاءة) مكتوبة خصيصاً للتطبيق بدون مكتبات خارجية.', 'Image processing (edges, perspective, lighting) is custom code with no external library.')}</p>
      </div>
    </>
  );
}
