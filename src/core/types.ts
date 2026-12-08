// أنواع البيانات الأساسية — مستقلة عن واجهة المستخدم (قابلة لإعادة الاستخدام في نسخة Capacitor)

export type ID = string;

export interface Folder {
  id: ID;
  name: string;          // الاسم العربي
  nameEn: string;        // الاسم الإنجليزي
  icon: string;          // مفتاح الأيقونة
  color: string;         // لون المحفظة
  parentId: ID | null;   // للمحافظ الفرعية
  order: number;
  pinned: boolean;       // مثبتة في الرئيسية
  hidden: boolean;
  lockHash: string | null; // تجزئة PBKDF2 لرمز قفل المحفظة (لا يُحفظ الرمز نفسه)
  keywords: string[];    // كلمات مفتاحية للتصنيف
  system: string | null; // مفتاح المحفظة الأساسية أو null للمحافظ التي ينشئها المستخدم
  createdAt: number;
}

export interface ExtractedFields {
  issuer?: string;        // اسم الجهة
  company?: string;       // اسم الشركة
  docType?: string;       // نوع المستند
  issueDate?: string;     // YYYY-MM-DD
  expiryDate?: string;
  dueDate?: string;       // تاريخ السداد
  invoiceNo?: string;
  transactionNo?: string;
  caseNo?: string;
  amount?: number;        // المبلغ المستحق
  currency?: string;      // ISO: OMR, USD...
  vehiclePlate?: string;
  vehicleInfo?: string;
}

export interface OcrWord {
  text: string;
  conf: number;
  x0: number; y0: number; x1: number; y1: number; // بكسل داخل صورة الصفحة
}

export interface PageOcr {
  width: number;
  height: number;
  words: OcrWord[];
}

export interface DocRecord {
  id: ID;
  folderId: ID;
  title: string;
  createdAt: number;
  updatedAt: number;
  fields: ExtractedFields;
  text: string;            // النص المقروء (يُشفّر عند تفعيل التشفير)
  tags: string[];
  notes: string;
  favorite: boolean;
  pageCount: number;
  size: number;            // حجم PDF بالبايت
  pdfBlob: ID;
  thumbBlob: ID | null;
  originalBlobs: ID[];     // الصور الأصلية (اختياري حسب الإعداد)
  sha: string[];           // بصمات SHA-256 للملفات المصدر
  phash: string[];         // بصمات إدراكية للصفحات
  confidence: number;      // ثقة التصنيف 0..1
  classifiedBy: 'auto' | 'user' | 'rule' | 'review';
  source: 'camera' | 'import' | 'file' | 'merge' | 'split';
  sourceName?: string;
  dpi?: number;            // الدقة الفعلية المحسوبة للصفحة الأولى
  quality?: string;
  excludeFromStats?: boolean;
  reviewReason?: string;   // سبب الإحالة إلى قيد المراجعة
  sharpness?: number;
  deletedAt: number | null;
  enc?: boolean;           // هل الحقول النصية مشفرة
}

export interface Reminder {
  id: ID;
  docId: ID | null;
  title: string;
  kind: ReminderKind;
  due: string;          // YYYY-MM-DD
  leadDays: number;     // التنبيه المسبق بالأيام
  done: boolean;
  notifiedAt: number | null;
  createdAt: number;
}

export type ReminderKind =
  | 'vehicle' | 'insurance' | 'passport' | 'idcard' | 'contract' | 'rent'
  | 'bill' | 'loan' | 'case' | 'other';

export interface LearnedRule {
  id: ID;
  token: string;      // كلمة/عبارة مطبعة
  folderId: ID;
  weight: number;     // يزداد مع تكرار التصحيح
  updatedAt: number;
}

export interface ImportJobItem {
  sig: string;        // name|size|lastModified
  status: 'pending' | 'doc' | 'dup' | 'ignored' | 'review' | 'error';
  docId?: ID;
  note?: string;
}

export interface ImportJob {
  id: ID;
  createdAt: number;
  updatedAt: number;
  state: 'running' | 'paused' | 'done' | 'interrupted';
  items: ImportJobItem[];
}

export type Quality = 'original' | 'high' | 'medium';
export type PageSize = 'auto' | 'a4' | 'a3' | 'original';
export type ColorMode = 'color' | 'gray' | 'bw';

export interface ThemeSettings {
  mode: 'dark' | 'light';
  bg: string;
  bgImage: ID | null;       // صورة خلفية مخزنة محلياً
  bgBrightness: number;     // 0.3..1.5
  bgDim: number;            // 0..0.9
  bgBlur: number;           // 0..20 px
  bgZoom: number;           // 1..3
  bgPosX: number;           // 0..100 %
  bgPosY: number;
  primary: string;          // الذهبي
  secondary: string;
  border: string;
  iconColor: string;        // لون رمز الأيقونة داخل المحفظة
  iconShape: 'folder' | 'circle' | 'square';
  iconSize: number;         // 0.8..1.4
  fontScale: number;        // 0.85..1.3
  font: string;             // مفتاح الخط
}

export interface AppSettings {
  lang: 'ar' | 'en';
  theme: ThemeSettings;
  quality: Quality;
  pageSize: PageSize;
  colorMode: ColorMode;
  autoCrop: boolean;
  enhance: boolean;
  keepOriginal: boolean;
  searchablePdf: boolean;
  reviewThreshold: number;   // أقل ثقة مقبولة للتصنيف التلقائي
  importBatch: number;       // عدد الصور في الدفعة الواحدة
  ignoreScreenshots: boolean;
  trashDays: number;
  autoLockMin: number;
  reminderLeadDays: number;
  voiceConsent: boolean;
  statsEnabled: boolean;
  autoReminders: boolean;
  showDecor: boolean;
}

export interface SecurityMeta {
  pinHash: string | null;          // PBKDF2 تحقق من رمز التطبيق
  pinSalt: string | null;
  encEnabled: boolean;
  wrappedKey: string | null;       // مفتاح البيانات مغلفاً بمفتاح مشتق من الرمز
  wrapSalt: string | null;
  bioCredId: string | null;        // WebAuthn
  bioWrappedKey: string | null;    // مفتاح البيانات مغلفاً بمفتاح PRF
  bioPrfSalt: string | null;
  bioGateOnly: boolean;            // الجهاز لا يدعم PRF: البصمة بوابة دخول فقط
}
