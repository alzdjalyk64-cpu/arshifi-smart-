# تقرير الاختبار — أرشيفي الذكي 1.0.0

**النتيجة: 57/57 اختباراً ناجحاً** — تم التشغيل فعلياً في متصفح Google Chrome حقيقي (Playwright) بتاريخ 2026-12-08 بمقاس هاتف 390×844، ثم بمقاسات iPhone SE و iPhone 15 Pro Max و Android و iPad (طولي/أفقي) والحاسوب.

## بيانات الاختبار
مستندات واقعية مولّدة ثم «مصوّرة» برمجياً: ورقة على طاولة خشبية، تصوير بزاوية (منظور)، ميلان، ظل يد، إضاءة غير متساوية، ضوضاء، JPEG بدقة 4032×3024 (مثل كاميرا الهاتف):
فاتورة كهرباء عربية (مزون)، فاتورة إنترنت إنجليزية (Omantel)، ملكية مركبة عربية، كشف حساب بنكي إنجليزي، فاتورة أعلاف لمحفظة جديدة، نسخة مكررة، نسخة مهزوزة/ضبابية، وصورتان غير مستنديتين (منظر طبيعي وصورة أشخاص اصطناعية). مولّد البيانات: `tests/make_fixtures.py`.

## النتائج
| | الاختبار | التفاصيل |
|---|---|---|
| ✅ | camera: live edge detection | تصوير مستند تم اكتشاف المستند ✓ كاميرا الجهاز |
| ✅ | camera: bill captured, classified & auto-saved (no save button) | حُفظ تلقائياً في «فواتير الهاتف والإنترنت» فتح |
| ✅ | camera: multi-page mode -> pages combined in one PDF | pages=[2] |
| ✅ | camera: no page errors | [] |
| ✅ | unclear document -> «قيد المراجعة» | reason=low-text |
| ✅ | import: electricity bill -> «فواتير الكهرباء» |  |
| ✅ | import: Omantel bill -> «الهاتف والإنترنت» |  |
| ✅ | import: vehicle registration -> «السيارات» |  |
| ✅ | import: bank statement -> «البنوك» |  |
| ✅ | new user folder used by classifier (farm -> «المزرعة») | المزرعة |
| ✅ | import: personal/family photos ignored |  |
| ✅ | import: duplicate detected & not imported |  |
| ✅ | import: progress counters shown |  |
| ✅ | Arabic OCR read correctly |  |
| ✅ | English OCR read correctly |  |
| ✅ | extraction: amount/currency/due date (electricity) | {"issuer": "مزون للكهرباء", "docType": "فاتورة", "dueDate": "2026-10-25", "issueDate": "2026-10-05", "amount": |
| ✅ | extraction: invoice number (telecom) |  |
| ✅ | extraction: farm total via row re-read | {"issuer": "مؤسسة الواحة للأعلاف", "docType": "فاتورة", "issueDate": "2026-09-12", "amount": 115.5, "invoiceNo |
| ✅ | auto-naming: issuer + type + date | فاتورة - مزون للكهرباء - 2026-10-05 |
| ✅ | PDF valid & opens | Page size:       595.28 x 841.89 pts (A4) |
| ✅ | PDF keeps full processed resolution (no downscale) | [('1708', '2331')] |
| ✅ | PDF searchable (invisible text layer) | ‫‪0‬‬  ‫شركة مزون للكهرباء‬  ‫‏‪le‬‬  ‫فاتورة كهرباء شهرية‬ ‫رقم الفاتورة‪784512 |
| ✅ | PDF searchable (English) |  |
| ✅ | search "مزون" | 1 hits |
| ✅ | search "17.850" | 1 hits |
| ✅ | search "INV-2026-00981" | 1 hits |
| ✅ | search "2026-10" | 1 hits |
| ✅ | search "تويوتا" | 1 hits |
| ✅ | document viewer renders PDF |  |
| ✅ | page rotation saved | Page rot:        90 |
| ✅ | learning: correction stored as local rules | 15 rules |
| ✅ | trash: delete & restore |  |
| ✅ | font change applies to all pages | Tajawal, Cairo, system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif |
| ✅ | background change applies to all folders/pages | [True, True, True, True, True] |
| ✅ | restore royal design in one tap | none |
| ✅ | data persists after closing & reopening | 5 -> 5 |
| ✅ | backup zip contains manifest, data and files |  |
| ✅ | encrypted backup is not readable as zip |  |
| ✅ | restore on another device (plain) | 5 docs |
| ✅ | restore on another device (encrypted) | 5 docs |
| ✅ | corrupt backup detected before restore |  |
| ✅ | encryption at rest: docs & files encrypted | {"docsEnc": true, "blobsEnc": true, "plainPin": false} |
| ✅ | PIN never stored in plain text |  |
| ✅ | app lock screen on reopen |  |
| ✅ | wrong PIN rejected |  |
| ✅ | unlock with PIN decrypts archive |  |
| ✅ | encrypted PDF opens after unlock |  |
| ✅ | no runtime errors during suite | [] |
| ✅ | offline: app shell loads without internet |  |
| ✅ | offline: settings & navigation work |  |
| ✅ | responsive: iphone_se 375x667 (no horizontal overflow) |  |
| ✅ | responsive: iphone_15pm 430x932 (no horizontal overflow) |  |
| ✅ | responsive: android_pixel 412x915 (no horizontal overflow) |  |
| ✅ | responsive: ipad_portrait 820x1180 (no horizontal overflow) |  |
| ✅ | responsive: ipad_landscape 1180x820 (no horizontal overflow) |  |
| ✅ | responsive: desktop 1440x900 (no horizontal overflow) |  |
| ✅ | privacy: zero requests to external servers | [] |

## ما يجب معرفته عن بيئة الاختبار (بشفافية)
- بيئة البناء التي عملتُ فيها بلا اتصال بسجل npm، لذلك لم أستطع تشغيل `npm install` و`vite build` نفسيهما. بُني التطبيق للاختبار بـ **esbuild** من نفس الكود المصدري تماماً (`tests/build-test.mjs`)، والفرق الوحيد:
  1. **محرك القراءة:** بدلاً من `tesseract.js` (نسخة WebAssembly) استُخدم جسر اختبار إلى **محرك Tesseract 5 الأصلي بنفس بيانات اللغتين** (`tests/shims/tesseract-bridge.ts`). نتائج القراءة متطابقة في المبدأ لأن المحرك والنماذج واحدة، لكن تشغيل نسخة WebAssembly داخل المتصفح نفسها لم يُختبر هنا، ويُختبر عند أول نشر.
  2. **الخطوط:** حزم Fontsource لم تكن متاحة؛ اختُبر تطبيق الخط على كل الصفحات عبر متغيرات CSS (النتيجة صحيحة)، لكن ملفات الخطوط نفسها تُحمّل عند `npm install`.
- عامل الخدمة والعمل دون إنترنت اختُبرا فعلياً (قطع الشبكة ثم إعادة التحميل). القراءة دون إنترنت تعتمد على تخزين ملفات Tesseract في المتصفح بعد أول تحميل، وهذا الجزء يُتحقق منه بعد النشر.
- البصمة (Face ID/Touch ID) والإشعارات الحقيقية تحتاج جهازاً فعلياً عبر HTTPS؛ الكود مكتوب وفق WebAuthn/Notifications القياسية ولم يُختبر على جهاز.
- صور «العائلة» في الاختبار اصطناعية (ألوان وأشكال وجوه)، وتمييز الصور الحقيقية المعقدة قد يختلف؛ أي صورة غير مؤكدة تُقرأ ثم تُتجاهل إن لم يوجد نص مستند، أو تُحال لـ«قيد المراجعة».

## تحقق مقترح بعد النشر (5 دقائق)
1. افتح الرابط على الآيفون ← صوّر فاتورة حقيقية ← تأكد من ظهور «حُفظ تلقائياً في…».
2. الإعدادات ← التخزين ← «تحميل الآن» لموارد العمل دون إنترنت، ثم فعّل وضع الطيران وصوّر مستنداً.
3. أضف التطبيق إلى الشاشة الرئيسية وفعّل الإشعارات من مركز التذكيرات.

## أخطاء اكتُشفت أثناء الاختبار وتم إصلاحها
- الفحص المبدئي كان يعتبر الطاولة الخشبية «لون بشرة» فيتجاهل المستندات ← أصبح يعتمد على اكتشاف الورقة أولاً.
- خطوط الجداول كانت تُفقد محرك القراءة صفوف المبالغ ← قراءة ثانية لنسخة بلا خطوط + إعادة قراءة صف المبلغ منفرداً.
- النص العربي في طبقة PDF كان يُستخرج معكوساً ← يُكتب الآن بالترتيب البصري الصحيح.
- النوافذ المنبثقة كانت تظهر تحت شريط التنقل ← تُعرض الآن في طبقة مستقلة.
- لوحة الرمز السري لم تكن تُفرّغ بين الإدخال والتأكيد ← أُصلحت.
- رمز «€» كان يُكتشف خطأً من «ر.ع» المقروءة بشكل مشوّه ← لا تُعتمد العملة إلا بكلمة صريحة.
