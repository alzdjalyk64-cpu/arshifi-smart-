// المحافظ الأساسية، كلماتها المفتاحية، وقاعدة معرفة الجهات (عُمان والخليج)

export interface SystemFolderDef {
  key: string;
  name: string;
  nameEn: string;
  icon: string;
  pinned?: boolean;
  strong: string[];   // وزن 3
  normal: string[];   // وزن 1.5
  weak?: string[];    // وزن 0.5
}

export const GOLD = '#D4AF37';

/** أسماء مختصرة لبطاقات المحافظ (مطابقة للتصميم المعتمد) */
export const SHORT_NAMES: Record<string, [string, string]> = {
  electricity: ['الكهرباء', 'Electricity'], water: ['المياه', 'Water'], cars: ['السيارات', 'Cars'], banks: ['البنوك', 'Banks'],
  realestate: ['العقارات', 'Real estate'], courts: ['المحاكم', 'Courts'], telecom: ['الهاتف والإنترنت', 'Phone & Internet'],
  bills: ['فواتير عامة', 'General bills'],
};

export const SYSTEM_FOLDERS: SystemFolderDef[] = [
  { key: 'electricity', name: 'فواتير الكهرباء', nameEn: 'Electricity Bills', icon: 'bolt', pinned: true,
    strong: ['كهرباء', 'الكهرباء', 'كيلو واط', 'كيلوواط', 'kwh', 'electricity', 'مزون للكهرباء', 'مسقط لتوزيع الكهرباء', 'مجان للكهرباء', 'تنوير', 'tanweer', 'mazoon electricity', 'muscat electricity', 'majan electricity', 'dhofar power'],
    normal: ['استهلاك', 'قراءة العداد', 'العداد', 'رقم الحساب', 'meter reading', 'consumption', 'nama', 'نماء'] },
  { key: 'water', name: 'فواتير المياه', nameEn: 'Water Bills', icon: 'droplet', pinned: true,
    strong: ['مياه', 'المياه', 'الصرف الصحي', 'متر مكعب', 'ديام', 'diam', 'water', 'wastewater', 'نماء لخدمات المياه', 'water services', 'm3'],
    normal: ['استهلاك المياه', 'قراءة العداد', 'العداد', 'meter', 'consumption', 'nama'] },
  { key: 'cars', name: 'السيارات والصيانة', nameEn: 'Cars & Maintenance', icon: 'car', pinned: true,
    strong: ['ملكيه مركبه', 'رخصة المركبه', 'رقم الشاصي', 'رقم الهيكل', 'vehicle registration', 'chassis', 'vin', 'mulkiya', 'تغيير زيت', 'oil change'],
    normal: ['مركبه', 'سياره', 'صيانه', 'ورشه', 'اطارات', 'قطع غيار', 'رقم اللوحه', 'نوع المركبه', 'الموديل', 'vehicle', 'car', 'maintenance', 'garage', 'spare parts', 'tyre', 'tire', 'plate no', 'mileage', 'odometer', 'تويوتا', 'نيسان', 'هيونداي', 'toyota', 'nissan', 'hyundai', 'kia', 'lexus'],
    weak: ['محرك', 'engine', 'model'] },
  { key: 'banks', name: 'البنوك والمعاملات المالية', nameEn: 'Banks & Finance', icon: 'bank', pinned: true,
    strong: ['كشف حساب', 'account statement', 'بنك مسقط', 'bank muscat', 'بنك ظفار', 'bank dhofar', 'البنك الوطني العماني', 'national bank of oman', 'nbo', 'صحار الدولي', 'sohar international', 'بنك نزوى', 'bank nizwa', 'البنك الاهلي', 'ahli bank', 'hsbc', 'iban', 'ايبان', 'بنك العز', 'alizz'],
    normal: ['بنك', 'البنك', 'رصيد', 'حواله', 'تحويل', 'ايداع', 'سحب', 'بطاقة ائتمان', 'bank', 'balance', 'transfer', 'deposit', 'withdrawal', 'credit card', 'debit', 'credit', 'swift', 'cheque', 'شيك'] },
  { key: 'realestate', name: 'العقارات والأملاك', nameEn: 'Real Estate', icon: 'house', pinned: true,
    strong: ['سند ملكيه', 'ملكية ارض', 'قطعة ارض', 'رسم مساحي', 'كروكي', 'وزارة الاسكان', 'وزارة الاسكان والتخطيط العمراني', 'title deed', 'land plot', 'plot no', 'real estate'],
    normal: ['عقار', 'الاراضي', 'مخطط', 'المساحه', 'متر مربع', 'property', 'land', 'villa', 'فيلا', 'شقه', 'apartment', 'building permit', 'رخصة بناء'] },
  { key: 'courts', name: 'المحاكم والقضايا', nameEn: 'Courts & Cases', icon: 'scale', pinned: true,
    strong: ['محكمة', 'المحكمه الابتدائيه', 'محكمه الاستئناف', 'المجلس الاعلى للقضاء', 'دعوى', 'رقم القضيه', 'صحيفة دعوى', 'حكم قضائي', 'اعلان قضائي', 'الادعاء العام', 'مدعى عليه', 'court', 'lawsuit', 'judgment', 'plaintiff', 'defendant'],
    normal: ['قضيه', 'جلسه', 'المدعي', 'محامي', 'محاماه', 'تنفيذ حكم', 'case no', 'hearing', 'attorney at law'] },
  { key: 'telecom', name: 'فواتير الهاتف والإنترنت', nameEn: 'Phone & Internet', icon: 'wifi', pinned: true,
    strong: ['عمانتل', 'omantel', 'اوريدو', 'ooredoo', 'فودافون', 'vodafone', 'اواصر', 'awasr', 'ريدتون', 'redtone', 'فريندي', 'friendi', 'انترنت', 'internet', 'broadband', 'نطاق عريض'],
    normal: ['اتصالات', 'هاتف', 'نقال', 'الخط', 'باقه', 'الياف', 'fiber', 'fibre', 'mobile', 'postpaid', 'roaming', 'تجوال', 'دقائق', 'gb', 'جيجابايت', 'telecom', 'phone bill'] },
  { key: 'bills', name: 'الفواتير العامة', nameEn: 'General Invoices', icon: 'invoice', pinned: true,
    strong: ['فاتورة ضريبيه', 'tax invoice', 'invoice'],
    normal: ['فاتوره', 'الاجمالي', 'المجموع', 'المبلغ الاجمالي', 'الكميه', 'سعر الوحده', 'bill', 'total', 'subtotal', 'qty', 'quantity', 'unit price'],
    weak: ['ضريبة القيمه المضافه', 'vat'] },
  { key: 'contracts', name: 'العقود والاتفاقيات', nameEn: 'Contracts & Agreements', icon: 'handshake',
    strong: ['الطرف الاول', 'الطرف الثاني', 'اتفاقيه', 'contract', 'agreement', 'first party', 'second party', 'يتفق الطرفان'],
    normal: ['عقد', 'بنود', 'البند', 'الطرفين', 'توقيع', 'terms and conditions', 'hereby', 'whereas', 'clause'] },
  { key: 'personal', name: 'المستندات الشخصية', nameEn: 'Personal Documents', icon: 'user',
    strong: ['شهادة ميلاد', 'شهادة وفاه', 'عقد زواج', 'وثيقة زواج', 'شهادة حسن سيره', 'birth certificate', 'marriage certificate', 'death certificate'],
    normal: ['تاريخ الميلاد', 'مكان الميلاد', 'اسم الاب', 'اسم الام', 'الحاله الاجتماعيه', 'date of birth', 'place of birth'] },
  { key: 'government', name: 'المعاملات الحكومية', nameEn: 'Government Transactions', icon: 'landmark',
    strong: ['بلدية مسقط', 'بلديه', 'ديوان', 'معامله', 'رقم المعامله', 'municipality', 'ministry of'],
    normal: ['وزاره', 'وزارة', 'هيئه', 'حكومه', 'خدمه الكترونيه', 'طلب', 'السلطان', 'government', 'ministry', 'authority', 'application'],
    weak: ['سلطنة عمان', 'sultanate of oman'] },
  { key: 'medical', name: 'المستندات والتقارير الطبية', nameEn: 'Medical Reports', icon: 'medical',
    strong: ['مستشفى', 'تقرير طبي', 'وصفه طبيه', 'وزارة الصحه', 'المريض', 'hospital', 'medical report', 'prescription', 'patient', 'diagnosis', 'clinic', 'عياده', 'مختبر', 'laboratory'],
    normal: ['طبيب', 'دكتور', 'صيدليه', 'تحاليل', 'تشخيص', 'علاج', 'جرعه', 'doctor', 'pharmacy', 'lab', 'test result', 'blood', 'dr.', 'medicine'] },
  { key: 'insurance', name: 'التأمين', nameEn: 'Insurance', icon: 'shield',
    strong: ['وثيقة تامين', 'بوليصه', 'insurance policy', 'insurance', 'تامين', 'التامين', 'takaful', 'تكافل', 'ظفار للتامين', 'dhofar insurance', 'العمانيه المتحده للتامين', 'oman united insurance', 'nlgic', 'liva', 'ليفا'],
    normal: ['المؤمن له', 'قسط التامين', 'ضد الغير', 'شامل', 'premium', 'insured', 'coverage', 'policy no', 'claim', 'مطالبه'] },
  { key: 'ids', name: 'جوازات السفر والبطاقات', nameEn: 'Passports & IDs', icon: 'passport',
    strong: ['جواز سفر', 'جواز', 'passport', 'البطاقه الشخصيه', 'البطاقه المدنيه', 'الرقم المدني', 'civil number', 'بطاقة مقيم', 'resident card', 'id card', 'identity card', 'رخصة قياده', 'driving licence', 'driving license'],
    normal: ['الجنسيه', 'nationality', 'تاريخ الانتهاء', 'date of expiry', 'surname', 'given names', 'personal no'] },
  { key: 'salary', name: 'الرواتب وشهادات العمل', nameEn: 'Salaries & Employment', icon: 'briefcase',
    strong: ['كشف راتب', 'شهادة راتب', 'شهادة عمل', 'شهادة خبره', 'تعريف بالراتب', 'payslip', 'pay slip', 'salary certificate', 'employment certificate', 'experience certificate', 'to whom it may concern'],
    normal: ['راتب', 'الراتب الاساسي', 'بدل', 'العلاوه', 'جهة العمل', 'salary', 'basic salary', 'allowance', 'employee', 'employer', 'designation', 'وزارة العمل'] },
  { key: 'commercial', name: 'السجل التجاري والتراخيص', nameEn: 'Commercial Registration & Licenses', icon: 'store',
    strong: ['سجل تجاري', 'السجل التجاري', 'commercial registration', 'وزارة التجاره والصناعه', 'غرفة تجارة وصناعة عمان', 'chamber of commerce', 'رخصه بلديه', 'invest easy', 'استثمر بسهوله'],
    normal: ['ترخيص', 'رخصه', 'license', 'licence', 'النشاط التجاري', 'activity', 'cr no', 'مؤسسه', 'establishment', 'شركه', 'company'] },
  { key: 'taxes', name: 'الضرائب', nameEn: 'Taxes', icon: 'percent',
    strong: ['جهاز الضرائب', 'tax authority', 'اقرار ضريبي', 'tax return', 'الرقم الضريبي', 'tax card', 'البطاقه الضريبيه', 'tin'],
    normal: ['ضريبه', 'ضريبة الدخل', 'income tax', 'تسجيل ضريبة القيمه المضافه', 'vat registration', 'withholding'] },
  { key: 'education', name: 'الشهادات الدراسية', nameEn: 'Academic Certificates', icon: 'graduation',
    strong: ['شهادة دبلوم', 'بكالوريوس', 'ماجستير', 'دكتوراه', 'دبلوم التعليم العام', 'كشف درجات', 'transcript', 'bachelor', 'master', 'diploma', 'degree', 'جامعة السلطان قابوس', 'sultan qaboos university', 'وزارة التربيه والتعليم', 'وزارة التعليم العالي'],
    normal: ['جامعه', 'كليه', 'مدرسه', 'الطالب', 'الطالبه', 'المعدل', 'تقدير', 'university', 'college', 'school', 'student', 'gpa', 'grade', 'semester', 'فصل دراسي'] },
  { key: 'traffic', name: 'المخالفات المرورية', nameEn: 'Traffic Violations', icon: 'traffic',
    strong: ['مخالفه مروريه', 'مخالفات مروريه', 'traffic violation', 'traffic fine', 'تجاوز السرعه', 'speeding', 'رادار'],
    normal: ['مخالفه', 'غرامه', 'المرور', 'fine', 'violation', 'شرطة عمان السلطانيه', 'royal oman police'] },
  { key: 'warranty', name: 'الضمانات والمشتريات', nameEn: 'Warranties & Purchases', icon: 'tag',
    strong: ['شهادة ضمان', 'warranty', 'guarantee', 'كفاله', 'فترة الضمان', 'warranty period'],
    normal: ['ضمان', 'الرقم التسلسلي', 'serial no', 'serial number', 'model no', 'purchase', 'مشتريات', 'lulu', 'لولو', 'carrefour', 'كارفور', 'sharaf dg', 'extra', 'اكسترا'] },
  { key: 'loans', name: 'القروض والأقساط', nameEn: 'Loans & Installments', icon: 'coins',
    strong: ['قرض', 'جدول السداد', 'loan', 'installment', 'instalment', 'repayment schedule', 'مرابحه', 'murabaha', 'تمويل شخصي', 'personal finance'],
    normal: ['قسط', 'اقساط', 'تمويل', 'القسط الشهري', 'monthly installment', 'finance', 'outstanding', 'المبلغ المتبقي', 'principal'] },
  { key: 'travel', name: 'السفر والحجوزات', nameEn: 'Travel & Bookings', icon: 'plane',
    strong: ['بطاقة صعود', 'boarding pass', 'تذكرة طيران', 'e-ticket', 'flight', 'رحله', 'الطيران العماني', 'oman air', 'السلام للطيران', 'salamair', 'pnr', 'booking confirmation', 'hotel reservation', 'حجز فندق'],
    normal: ['تذكره', 'حجز', 'طيران', 'فندق', 'المغادره', 'الوصول', 'booking', 'reservation', 'hotel', 'departure', 'arrival', 'itinerary', 'gate', 'seat'] },
  { key: 'poa', name: 'الوكالات والتوكيلات', nameEn: 'Powers of Attorney', icon: 'stamp',
    strong: ['وكاله', 'توكيل', 'وكالة شرعيه', 'وكالة عامه', 'وكالة خاصه', 'الموكل', 'كاتب العدل', 'power of attorney', 'notary'],
    normal: ['الوكيل', 'موثق', 'التوثيق', 'attorney', 'authorize', 'authorise', 'notarized'] },
  { key: 'rent', name: 'الإيجارات', nameEn: 'Rentals', icon: 'key',
    strong: ['عقد ايجار', 'عقد الايجار', 'المؤجر', 'المستاجر', 'lease agreement', 'tenancy contract', 'tenancy', 'lease', 'landlord', 'tenant'],
    normal: ['ايجار', 'الايجار الشهري', 'القيمه الايجاريه', 'rent', 'monthly rent', 'rental', 'الوحده السكنيه'] },
  { key: 'receipts', name: 'الإيصالات المالية', nameEn: 'Receipts', icon: 'receipt',
    strong: ['سند قبض', 'ايصال استلام', 'ايصال دفع', 'receipt', 'payment receipt', 'payment received', 'اشعار دفع', 'وصل استلام'],
    normal: ['ايصال', 'وصل', 'تم الدفع', 'تم السداد', 'المبلغ المدفوع', 'paid', 'amount paid', 'voucher', 'cash', 'نقدا'] },
  { key: 'other', name: 'المستندات الأخرى', nameEn: 'Other Documents', icon: 'folder', strong: [], normal: [] },
  { key: 'review', name: 'المستندات قيد المراجعة', nameEn: 'Under Review', icon: 'hourglass', pinned: false, strong: [], normal: [] },
];

/** الجهات المعروفة: تُستخدم لاستخراج اسم الجهة وتعزيز التصنيف */
export const KNOWN_ISSUERS: Array<{ names: string[]; label: string; labelEn: string; folder: string }> = [
  { names: ['عمانتل', 'omantel', 'الشركه العمانيه للاتصالات'], label: 'عمانتل', labelEn: 'Omantel', folder: 'telecom' },
  { names: ['اوريدو', 'ooredoo', 'النورس'], label: 'أوريدو', labelEn: 'Ooredoo', folder: 'telecom' },
  { names: ['فودافون', 'vodafone'], label: 'فودافون', labelEn: 'Vodafone', folder: 'telecom' },
  { names: ['اواصر', 'awasr'], label: 'أواصر', labelEn: 'Awasr', folder: 'telecom' },
  { names: ['ريدتون', 'redtone'], label: 'ريدتون', labelEn: 'Redtone', folder: 'telecom' },
  { names: ['مزون للكهرباء', 'mazoon electricity'], label: 'مزون للكهرباء', labelEn: 'Mazoon Electricity', folder: 'electricity' },
  { names: ['مسقط لتوزيع الكهرباء', 'muscat electricity distribution'], label: 'مسقط لتوزيع الكهرباء', labelEn: 'Muscat Electricity Distribution', folder: 'electricity' },
  { names: ['مجان للكهرباء', 'majan electricity'], label: 'مجان للكهرباء', labelEn: 'Majan Electricity', folder: 'electricity' },
  { names: ['تنوير', 'tanweer'], label: 'تنوير', labelEn: 'Tanweer', folder: 'electricity' },
  { names: ['ظفار لتوليد الكهرباء', 'dhofar power'], label: 'ظفار للكهرباء', labelEn: 'Dhofar Power', folder: 'electricity' },
  { names: ['ديام', 'diam', 'نماء لخدمات المياه', 'nama water services', 'oman water and wastewater'], label: 'نماء لخدمات المياه', labelEn: 'Nama Water Services', folder: 'water' },
  { names: ['بنك مسقط', 'bank muscat'], label: 'بنك مسقط', labelEn: 'Bank Muscat', folder: 'banks' },
  { names: ['بنك ظفار', 'bank dhofar'], label: 'بنك ظفار', labelEn: 'Bank Dhofar', folder: 'banks' },
  { names: ['البنك الوطني العماني', 'national bank of oman'], label: 'البنك الوطني العماني', labelEn: 'National Bank of Oman', folder: 'banks' },
  { names: ['صحار الدولي', 'sohar international'], label: 'صحار الدولي', labelEn: 'Sohar International', folder: 'banks' },
  { names: ['بنك نزوى', 'bank nizwa'], label: 'بنك نزوى', labelEn: 'Bank Nizwa', folder: 'banks' },
  { names: ['البنك الاهلي', 'ahli bank'], label: 'البنك الأهلي', labelEn: 'Ahli Bank', folder: 'banks' },
  { names: ['شرطة عمان السلطانيه', 'royal oman police'], label: 'شرطة عمان السلطانية', labelEn: 'Royal Oman Police', folder: '' },
  { names: ['المجلس الاعلى للقضاء', 'supreme judicial council'], label: 'المجلس الأعلى للقضاء', labelEn: 'Supreme Judicial Council', folder: 'courts' },
  { names: ['وزارة الصحه', 'ministry of health'], label: 'وزارة الصحة', labelEn: 'Ministry of Health', folder: 'medical' },
  { names: ['وزارة الاسكان', 'ministry of housing'], label: 'وزارة الإسكان والتخطيط العمراني', labelEn: 'Ministry of Housing', folder: 'realestate' },
  { names: ['وزارة التجاره والصناعه', 'ministry of commerce'], label: 'وزارة التجارة والصناعة وترويج الاستثمار', labelEn: 'Ministry of Commerce', folder: 'commercial' },
  { names: ['جهاز الضرائب', 'tax authority'], label: 'جهاز الضرائب', labelEn: 'Tax Authority', folder: 'taxes' },
  { names: ['بلدية مسقط', 'muscat municipality'], label: 'بلدية مسقط', labelEn: 'Muscat Municipality', folder: 'government' },
  { names: ['الطيران العماني', 'oman air'], label: 'الطيران العماني', labelEn: 'Oman Air', folder: 'travel' },
  { names: ['السلام للطيران', 'salamair', 'salam air'], label: 'طيران السلام', labelEn: 'SalamAir', folder: 'travel' },
  { names: ['ظفار للتامين', 'dhofar insurance'], label: 'ظفار للتأمين', labelEn: 'Dhofar Insurance', folder: 'insurance' },
  { names: ['العمانيه المتحده للتامين', 'oman united insurance'], label: 'العمانية المتحدة للتأمين', labelEn: 'Oman United Insurance', folder: 'insurance' },
  { names: ['المدينه تكافل', 'al madina takaful'], label: 'المدينة تكافل', labelEn: 'Al Madina Takaful', folder: 'insurance' },
  { names: ['لولو', 'lulu hypermarket', 'lulu'], label: 'لولو', labelEn: 'Lulu', folder: '' },
  { names: ['جامعة السلطان قابوس', 'sultan qaboos university'], label: 'جامعة السلطان قابوس', labelEn: 'Sultan Qaboos University', folder: 'education' },
];

/** أنواع المستندات القابلة للتعرف (تُعرض كنوع المستند) */
export const DOC_TYPES: Array<{ phrases: string[]; label: string; labelEn: string; folder?: string }> = [
  { phrases: ['فاتورة ضريبيه', 'tax invoice'], label: 'فاتورة ضريبية', labelEn: 'Tax invoice' },
  { phrases: ['كشف حساب', 'account statement', 'bank statement'], label: 'كشف حساب', labelEn: 'Account statement', folder: 'banks' },
  { phrases: ['عقد ايجار', 'tenancy contract', 'lease agreement'], label: 'عقد إيجار', labelEn: 'Lease contract', folder: 'rent' },
  { phrases: ['تقرير طبي', 'medical report'], label: 'تقرير طبي', labelEn: 'Medical report', folder: 'medical' },
  { phrases: ['وصفه طبيه', 'prescription'], label: 'وصفة طبية', labelEn: 'Prescription', folder: 'medical' },
  { phrases: ['ملكيه مركبه', 'vehicle registration', 'mulkiya'], label: 'ملكية مركبة', labelEn: 'Vehicle registration', folder: 'cars' },
  { phrases: ['حكم', 'judgment'], label: 'حكم قضائي', labelEn: 'Court judgment', folder: 'courts' },
  { phrases: ['اعلان', 'summons', 'notice of hearing'], label: 'إعلان', labelEn: 'Notice' },
  { phrases: ['صحيفة دعوى', 'statement of claim'], label: 'صحيفة دعوى', labelEn: 'Statement of claim', folder: 'courts' },
  { phrases: ['جواز سفر', 'passport'], label: 'جواز سفر', labelEn: 'Passport', folder: 'ids' },
  { phrases: ['البطاقه الشخصيه', 'البطاقه المدنيه', 'id card', 'identity card', 'resident card'], label: 'بطاقة شخصية', labelEn: 'ID card', folder: 'ids' },
  { phrases: ['رخصة قياده', 'driving licence', 'driving license'], label: 'رخصة قيادة', labelEn: 'Driving licence', folder: 'ids' },
  { phrases: ['سجل تجاري', 'commercial registration'], label: 'سجل تجاري', labelEn: 'Commercial registration', folder: 'commercial' },
  { phrases: ['شهادة راتب', 'salary certificate'], label: 'شهادة راتب', labelEn: 'Salary certificate', folder: 'salary' },
  { phrases: ['كشف راتب', 'payslip', 'pay slip'], label: 'كشف راتب', labelEn: 'Payslip', folder: 'salary' },
  { phrases: ['وثيقة تامين', 'insurance policy', 'بوليصه'], label: 'وثيقة تأمين', labelEn: 'Insurance policy', folder: 'insurance' },
  { phrases: ['سند قبض', 'receipt', 'ايصال'], label: 'إيصال', labelEn: 'Receipt', folder: 'receipts' },
  { phrases: ['بطاقة صعود', 'boarding pass'], label: 'بطاقة صعود', labelEn: 'Boarding pass', folder: 'travel' },
  { phrases: ['وكاله', 'power of attorney'], label: 'وكالة', labelEn: 'Power of attorney', folder: 'poa' },
  { phrases: ['مخالفه مروريه', 'traffic violation'], label: 'مخالفة مرورية', labelEn: 'Traffic violation', folder: 'traffic' },
  { phrases: ['شهادة ضمان', 'warranty card', 'warranty'], label: 'شهادة ضمان', labelEn: 'Warranty', folder: 'warranty' },
  { phrases: ['فاتوره', 'invoice', 'bill'], label: 'فاتورة', labelEn: 'Invoice' },
  { phrases: ['عقد', 'contract', 'agreement'], label: 'عقد', labelEn: 'Contract', folder: 'contracts' },
  { phrases: ['شهاده', 'certificate'], label: 'شهادة', labelEn: 'Certificate' },
];

export const ICON_KEYS = [
  'scale', 'car', 'bolt', 'droplet', 'wifi', 'bank', 'house', 'handshake', 'user', 'landmark', 'invoice',
  'medical', 'shield', 'passport', 'briefcase', 'store', 'percent', 'graduation', 'traffic', 'tag', 'coins',
  'plane', 'stamp', 'key', 'receipt', 'folder', 'hourglass', 'star', 'heart', 'family', 'tools', 'phone',
  'camera', 'book', 'gift', 'globe', 'lock', 'cart', 'building', 'truck', 'ship', 'palm',
];

export const FOLDER_COLORS = ['#D4AF37', '#E6C46A', '#B8860B', '#C0C0C0', '#CD7F32', '#7FB77E', '#5FA8D3', '#B784A7', '#E07A5F', '#F2CC8F', '#81B29A', '#9C89B8'];

/** نوع التذكير المقترح لكل محفظة */
export const REMINDER_KIND_BY_FOLDER: Record<string, string> = {
  cars: 'vehicle', insurance: 'insurance', ids: 'passport', contracts: 'contract', rent: 'rent',
  electricity: 'bill', water: 'bill', telecom: 'bill', loans: 'loan', courts: 'case', bills: 'bill',
};

/** المحافظ المحتسبة في الإحصائيات المالية */
export const STATS_GROUPS: Record<string, string[]> = {
  cars: ['cars', 'traffic'],
  electricity: ['electricity'],
  water: ['water'],
  telecom: ['telecom'],
  general: ['bills', 'receipts', 'warranty', 'other', 'medical', 'rent', 'loans', 'insurance', 'travel'],
};
