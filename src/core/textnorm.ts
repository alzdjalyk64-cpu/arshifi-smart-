// تطبيع النص العربي والإنجليزي للبحث والتصنيف

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toLatinDigits(s: string): string {
  let out = '';
  for (const ch of s) {
    let i = AR_DIGITS.indexOf(ch);
    if (i < 0) i = FA_DIGITS.indexOf(ch);
    if (i >= 0) out += String(i);
    else if (ch === '٫') out += '.';
    else if (ch === '٬') out += ',';
    else out += ch;
  }
  return out;
}

/** تطبيع عربي: إزالة التشكيل والتطويل، توحيد الألف والياء والتاء المربوطة */
export function normalize(s: string): string {
  return toLatinDigits(s)
    .toLowerCase()
    .replace(/[ً-ٰٟۖ-ۭ]/g, '') // تشكيل
    .replace(/ـ/g, '')                               // تطويل
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[‌-‏‪-‮]/g, '')
    .replace(/[^\p{L}\p{N}.\/\-\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP = new Set(['في', 'من', 'الى', 'علي', 'عن', 'و', 'او', 'ثم', 'هذا', 'هذه', 'the', 'of', 'and', 'to', 'in', 'for', 'a', 'an', 'is', 'on', 'at', 'by', 'with', 'رقم', 'no', 'date']);

/** تقسيم إلى رموز مع إزالة "ال" التعريف للكلمات الطويلة */
export function tokens(s: string): string[] {
  const n = normalize(s);
  const out: string[] = [];
  for (let w of n.split(' ')) {
    w = w.replace(/^[.\/\-]+|[.\/\-]+$/g, '');
    if (!w || STOP.has(w)) continue;
    if (w.length > 4 && w.startsWith('ال')) w = w.slice(2);
    else if (w.length > 5 && (w.startsWith('وال') || w.startsWith('بال') || w.startsWith('لل'))) w = w.startsWith('لل') ? w.slice(2) : w.slice(3);
    if (w.length < 2) continue;
    out.push(w);
  }
  return out;
}

/** هل العبارة (مطبّعة) موجودة داخل النص المطبّع؟ */
export function containsPhrase(normText: string, phrase: string): boolean {
  const p = normalize(phrase);
  if (!p) return false;
  if (/^[a-z0-9 ]+$/.test(p) && p.length <= 4) {
    // كلمات إنجليزية قصيرة: تطابق كلمة كاملة لتجنب الإيجابيات الكاذبة
    return new RegExp(`(^|[^a-z0-9])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(normText);
  }
  return normText.includes(p);
}
