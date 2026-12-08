// الإحصائيات المالية: تُجمع المبالغ لكل عملة على حدة، دون تكرار، ودون خلط العملات
import { STATS_GROUPS } from './defaults';
import { allDocs, docTextKey, getFolder } from './repo';
import type { DocRecord } from './types';

export type GroupKey = 'cars' | 'electricity' | 'water' | 'telecom' | 'general';
export interface MonthRow { month: string; byGroup: Record<GroupKey, number>; total: number }
export interface CurrencyStats { currency: string; months: MonthRow[]; yearTotals: Record<string, number>; groupTotals: Record<GroupKey, number>; count: number }

function rootSystem(folderId: string): string | null {
  let f = getFolder(folderId);
  while (f?.parentId) f = getFolder(f.parentId);
  return f?.system || null;
}
function groupOf(d: DocRecord): GroupKey | null {
  const sys = rootSystem(d.folderId);
  if (!sys) return 'general';
  for (const [g, list] of Object.entries(STATS_GROUPS)) if (list.includes(sys)) return g as GroupKey;
  return null;
}
const emptyGroups = (): Record<GroupKey, number> => ({ cars: 0, electricity: 0, water: 0, telecom: 0, general: 0 });

export function computeStats(): { currencies: CurrencyStats[]; unknownCurrency: number; skippedDuplicates: number } {
  const seen = new Set<string>();
  const by = new Map<string, CurrencyStats>();
  let unknownCurrency = 0, skippedDuplicates = 0;
  for (const d of allDocs()) {
    if (d.excludeFromStats || d.fields.amount === undefined) continue;
    const g = groupOf(d);
    if (!g) continue;
    if (!d.fields.currency) { unknownCurrency++; continue; }
    const key = docTextKey(d) || d.sha.join(',');
    if (key && seen.has(key)) { skippedDuplicates++; continue; }
    if (key) seen.add(key);
    const date = d.fields.issueDate || d.fields.dueDate || new Date(d.createdAt).toISOString().slice(0, 10);
    const month = date.slice(0, 7);
    let cs = by.get(d.fields.currency);
    if (!cs) { cs = { currency: d.fields.currency, months: [], yearTotals: {}, groupTotals: emptyGroups(), count: 0 }; by.set(d.fields.currency, cs); }
    let row = cs.months.find(m => m.month === month);
    if (!row) { row = { month, byGroup: emptyGroups(), total: 0 }; cs.months.push(row); }
    row.byGroup[g] += d.fields.amount; row.total += d.fields.amount;
    cs.groupTotals[g] += d.fields.amount;
    cs.yearTotals[month.slice(0, 4)] = (cs.yearTotals[month.slice(0, 4)] || 0) + d.fields.amount;
    cs.count++;
  }
  const currencies = [...by.values()].map(c => ({ ...c, months: c.months.sort((a, b) => a.month.localeCompare(b.month)) }))
    .sort((a, b) => (a.currency === 'OMR' ? -1 : b.currency === 'OMR' ? 1 : b.count - a.count));
  return { currencies, unknownCurrency, skippedDuplicates };
}

export function formatMoney(v: number, cur: string, lang: 'ar' | 'en'): string {
  const dec = ['OMR', 'KWD', 'BHD'].includes(cur) ? 3 : 2;
  const s = v.toLocaleString(lang === 'ar' ? 'ar-OM' : 'en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const sym: Record<string, string> = { OMR: lang === 'ar' ? 'ر.ع' : 'OMR' };
  return `${s} ${sym[cur] || cur}`;
}
