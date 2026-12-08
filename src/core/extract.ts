// استخراج المعلومات من نص المستند — يعتمد فقط على ما هو مكتوب فعلاً (لا اختلاق)

import { DOC_TYPES, KNOWN_ISSUERS } from './defaults';
import type { ExtractedFields } from './types';
import { containsPhrase, normalize, toLatinDigits } from './textnorm';

const MONTHS: Record<string, number> = {
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6,
  july: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
  'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يونيه': 6, 'يوليو': 7, 'يوليه': 7, 'اغسطس': 8,
  'سبتمبر': 9, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12,
  'كانون الثاني': 1, 'شباط': 2, 'اذار': 3, 'نيسان': 4, 'ايار': 5, 'حزيران': 6, 'تموز': 7, 'اب': 8, 'ايلول': 9, 'تشرين الاول': 10, 'تشرين الثاني': 11, 'كانون الاول': 12,
};

function pad(n: number) { return String(n).padStart(2, '0'); }
function mkDate(y: number, m: number, d: number): string | null {
  if (y < 100) y += y < 60 ? 2000 : 1900;
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** كل التواريخ في سطر مع مواضعها */
export function findDates(line: string): Array<{ iso: string; index: number }> {
  const s = toLatinDigits(line);
  const out: Array<{ iso: string; index: number }> = [];
  const used: Array<[number, number]> = [];
  const push = (iso: string | null, idx: number, len: number) => {
    if (!iso) return;
    if (used.some(([a, b]) => idx < b && idx + len > a)) return;
    used.push([idx, idx + len]);
    out.push({ iso, index: idx });
  };
  let m: RegExpExecArray | null;
  const ymd = /(?<!\d)(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?!\d)/g;
  while ((m = ymd.exec(s))) push(mkDate(+m[1], +m[2], +m[3]), m.index, m[0].length);
  const dmy = /(?<!\d)(\d{1,2})\s?[\/\-.]\s?(\d{1,2})\s?[\/\-.]\s?(\d{4}|\d{2})(?!\d)/g;
  while ((m = dmy.exec(s))) {
    let d = +m[1], mo = +m[2];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    push(mkDate(+m[3], mo, d), m.index, m[0].length);
  }
  const n = normalize(s);
  const monthNames = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
  const dMonY = new RegExp(`(?<!\\d)(\\d{1,2})\\s*(?:-|\\s)?\\s*(${monthNames})\\s*,?\\s*(?:-|\\s)?\\s*(\\d{4})`, 'g');
  while ((m = dMonY.exec(n))) push(mkDate(+m[3], MONTHS[m[2]], +m[1]), 1000 + m.index, m[0].length);
  const monDY = new RegExp(`(${monthNames})\\s+(\\d{1,2}),?\\s+(\\d{4})`, 'g');
  while ((m = monDY.exec(n))) push(mkDate(+m[3], MONTHS[m[1]], +m[2]), 1000 + m.index, m[0].length);
  return out;
}

const CURRENCIES: Array<{ re: RegExp; code: string }> = [
  { re: /(ريال عماني|ر\.?\s?ع\.?|\bomr\b|\br\.?o\.?\b|بيسه|بيسة|baisa|\d\s*(ريع|ررع|رع)(\s|$))/i, code: 'OMR' },
  { re: /(درهم|\baed\b|dhs)/i, code: 'AED' },
  { re: /(ريال سعودي|\bsar\b|ر\.?\s?س\.?)/i, code: 'SAR' },
  { re: /(ريال قطري|\bqar\b)/i, code: 'QAR' },
  { re: /(دينار كويتي|\bkwd\b)/i, code: 'KWD' },
  { re: /(دينار بحريني|\bbhd\b)/i, code: 'BHD' },
  { re: /(دولار|\busd\b|\$)/i, code: 'USD' },
  { re: /(يورو|\beur\b)/i, code: 'EUR' },
  { re: /(جنيه استرليني|\bgbp\b)/i, code: 'GBP' },
  { re: /(روبيه|\binr\b|₹)/i, code: 'INR' },
];

export function detectCurrency(s: string): string | undefined {
  for (const c of CURRENCIES) if (c.re.test(s)) return c.code;
  return undefined;
}

function parseNumber(raw: string): number | null {
  let s = raw.replace(/\s/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
  else if (/^\d+,\d{1,3}$/.test(s)) s = s.replace(',', '.');
  const v = parseFloat(s);
  return Number.isFinite(v) ? v : null;
}

export function findAmounts(line: string): Array<{ value: number; decimals: boolean }> {
  const s = toLatinDigits(line);
  // استبعاد التواريخ وأرقام الهواتف الطويلة
  const cleaned = s.replace(/(?<!\d)\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}(?!\d)/g, ' ').replace(/\d{9,}/g, ' ');
  const out: Array<{ value: number; decimals: boolean }> = [];
  const re = /(?<![\d.,])(\d{1,3}(?:,\d{3})+(?:\.\d{1,3})?|\d{1,7}(?:[.,]\d{1,3})?)(?![\d])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned))) {
    const v = parseNumber(m[1]);
    if (v !== null && v > 0 && v < 10_000_000) out.push({ value: v, decimals: /[.,]\d{1,3}$/.test(m[1]) });
  }
  return out;
}

const L = {
  issue: ['تاريخ الاصدار', 'تاريخ الفاتوره', 'تاريخ التحرير', 'تاريخ الكشف', 'issue date', 'date of issue', 'invoice date', 'bill date', 'statement date', 'issued on', 'تاريخ التسجيل'],
  expiry: ['تاريخ الانتهاء', 'تاريخ الانتهاء', 'ينتهي في', 'تنتهي', 'صالح حتى', 'صالحه حتى', 'نهاية العقد', 'نهاية التامين', 'expiry', 'expires', 'expiration', 'valid until', 'valid till', 'date of expiry', 'end date', 'تاريخ النهايه'],
  due: ['تاريخ الاستحقاق', 'اخر موعد للسداد', 'اخر موعد للدفع', 'يستحق الدفع', 'تاريخ السداد', 'due date', 'payment due', 'pay by', 'pay before', 'due on'],
  amountDue: ['المبلغ المستحق', 'اجمالي المبلغ المستحق', 'المستحق', 'amount due', 'total due', 'balance due', 'amount payable', 'total payable', 'المبلغ المطلوب'],
  total: ['الاجمالي', 'المجموع', 'المبلغ الاجمالي', 'اجمالي الفاتوره', 'الصافي', 'grand total', 'total amount', 'net amount', 'total', 'المبلغ المدفوع', 'amount paid', 'القيمه'],
  amount: ['المبلغ', 'amount', 'القسط', 'الايجار الشهري', 'monthly rent', 'installment', 'premium', 'قسط'],
  invoiceNo: ['رقم الفاتوره', 'invoice no', 'invoice number', 'invoice #', 'bill no', 'bill number', 'رقم الايصال', 'receipt no'],
  txnNo: ['رقم المعامله', 'رقم العمليه', 'رقم المرجع', 'الرقم المرجعي', 'رقم الطلب', 'transaction no', 'transaction id', 'reference no', 'ref no', 'reference number', 'application no'],
  caseNo: ['رقم القضيه', 'رقم الدعوى', 'رقم الملف', 'case no', 'case number', 'file no'],
  plate: ['رقم اللوحه', 'رقم المركبه', 'plate no', 'plate number', 'registration no'],
  vehicle: ['نوع المركبه', 'ماركة المركبه', 'الماركه', 'make', 'vehicle type', 'model'],
};

function lineHas(nline: string, labels: string[]): number {
  for (const l of labels) {
    const idx = nline.indexOf(normalize(l));
    if (idx >= 0) return idx;
  }
  return -1;
}

function valueAfterLabel(rawLine: string, labels: string[], re: RegExp): string | undefined {
  const s = toLatinDigits(rawLine);
  const matches = s.match(new RegExp(re.source, 'g'));
  if (!matches) return undefined;
  // اختيار أطول قيمة تحتوي رقماً (غالباً المعرّف)
  const cands = matches.map(x => x.trim()).filter(x => /\d/.test(x) && x.replace(/\D/g, '').length >= 3);
  void labels;
  if (!cands.length) return undefined;
  cands.sort((a, b) => b.length - a.length);
  return cands[0];
}

export function extractFields(text: string): ExtractedFields {
  const f: ExtractedFields = {};
  const rawLines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
  const nLines = rawLines.map(normalize);
  const nAll = nLines.join('\n');

  // الجهة
  for (const iss of KNOWN_ISSUERS) {
    if (iss.names.some(n => containsPhrase(nAll, n))) { f.issuer = iss.label; break; }
  }
  if (!f.issuer) {
    const re = /(شركة|شركه|مؤسسة|مؤسسه|وزارة|وزاره|بنك|مستشفى|مجمع|مركز|محكمة|محكمه|جامعة|بلدية|هيئة)\s+\S+(\s+\S+){0,4}|[A-Za-z][A-Za-z&.\- ]{2,40}\b(LLC|L\.L\.C|SAOG|S\.A\.O\.G|SAOC|Co\.|Company|Est\.|Hospital|Bank|Ministry)\b/;
    for (const l of rawLines.slice(0, 12)) {
      const m = l.match(re);
      if (m) { f.issuer = m[0].trim().slice(0, 60); break; }
    }
  }
  const companyLine = rawLines.find(l => /(ش\.?\s?م\.?\s?[عم]|LLC|SAOG|S\.A\.O\.G|L\.L\.C)/i.test(l));
  if (companyLine) f.company = companyLine.slice(0, 70);

  // نوع المستند
  for (const dt of DOC_TYPES) {
    if (dt.phrases.some(p => containsPhrase(nAll, p))) { f.docType = dt.label; break; }
  }

  // التواريخ حسب التسميات
  const assignDate = (key: 'issueDate' | 'expiryDate' | 'dueDate', labels: string[]) => {
    for (let i = 0; i < nLines.length; i++) {
      if (lineHas(nLines[i], labels) < 0) continue;
      const ds = findDates(rawLines[i]);
      if (ds.length) { f[key] = ds[ds.length - 1].iso; return; }
      if (i + 1 < rawLines.length) {
        const nx = findDates(rawLines[i + 1]);
        if (nx.length) { f[key] = nx[0].iso; return; }
      }
    }
  };
  assignDate('expiryDate', L.expiry);
  assignDate('dueDate', L.due);
  assignDate('issueDate', L.issue);
  if (!f.issueDate) {
    const all = rawLines.flatMap(l => findDates(l).map(d => d.iso)).filter(d => d !== f.expiryDate && d !== f.dueDate);
    if (all.length) f.issueDate = all[0];
  }

  // المبالغ
  const currencyAll = detectCurrency(text);
  const pick = (labels: string[]): { v: number; cur?: string } | null => {
    for (let i = 0; i < nLines.length; i++) {
      const pos = lineHas(nLines[i], labels);
      if (pos < 0) continue;
      let am = findAmounts(rawLines[i]);
      let cur = detectCurrency(rawLines[i]);
      if (!am.length && i + 1 < rawLines.length) { am = findAmounts(rawLines[i + 1]); cur = cur || detectCurrency(rawLines[i + 1]); }
      if (!am.length) continue;
      const dec = am.filter(a => a.decimals);
      const chosen = (dec.length ? dec : am).sort((a, b) => b.value - a.value)[0];
      return { v: chosen.value, cur };
    }
    return null;
  };
  const amt = pick(L.amountDue) || pick(L.total) || pick(L.amount);
  if (amt) {
    f.amount = amt.v;
    f.currency = amt.cur || currencyAll;
  } else if (currencyAll) {
    // مبلغ ملاصق لرمز العملة
    for (const l of rawLines) {
      if (!detectCurrency(l)) continue;
      const am = findAmounts(l).filter(a => a.decimals);
      if (am.length) { f.amount = am.sort((a, b) => b.value - a.value)[0].value; f.currency = detectCurrency(l); break; }
    }
  }

  // المعرفات
  const idRe = /[A-Za-z0-9][A-Za-z0-9\-\/]{2,24}/;
  const findId = (labels: string[], re = idRe): string | undefined => {
    for (let i = 0; i < nLines.length; i++) {
      if (lineHas(nLines[i], labels) < 0) continue;
      const v = valueAfterLabel(rawLines[i], labels, re) || (rawLines[i + 1] ? valueAfterLabel(rawLines[i + 1], labels, re) : undefined);
      if (v) return v;
    }
    return undefined;
  };
  f.invoiceNo = findId(L.invoiceNo);
  f.transactionNo = findId(L.txnNo);
  f.caseNo = findId(L.caseNo, /\d{1,6}\s?\/\s?\d{2,4}|[A-Za-z0-9][A-Za-z0-9\-\/]{2,24}/);
  for (let i = 0; i < nLines.length; i++) {
    if (lineHas(nLines[i], L.plate) >= 0) {
      const m = toLatinDigits(rawLines[i]).match(/\d{1,6}\s*[ء-يA-Za-z]{1,2}(\s*[ء-يA-Za-z]{1,2})?|\d{1,6}/);
      if (m) { f.vehiclePlate = m[0].trim(); break; }
    }
  }
  for (let i = 0; i < nLines.length; i++) {
    const p = lineHas(nLines[i], L.vehicle);
    if (p >= 0) {
      const raw = rawLines[i].replace(/^[^:：]*[:：]\s*/, '').trim();
      if (raw && raw.length <= 50 && raw !== rawLines[i]) { f.vehicleInfo = raw; break; }
    }
  }
  for (const k of Object.keys(f) as (keyof ExtractedFields)[]) if (f[k] === undefined) delete f[k];
  return f;
}

/** اسم واضح للمستند: النوع/المحفظة – الجهة – التاريخ */
export function buildTitle(fields: ExtractedFields, folderName: string, lang: 'ar' | 'en' = 'ar'): string {
  const parts: string[] = [];
  parts.push(fields.docType || folderName);
  if (fields.issuer && !parts[0].includes(fields.issuer)) parts.push(fields.issuer);
  const d = fields.issueDate || fields.dueDate || fields.expiryDate;
  if (d) parts.push(d);
  else parts.push(new Date().toISOString().slice(0, 10));
  void lang;
  return parts.join(' - ');
}
