// البحث المحلي الذكي في كل المستندات (لا يغادر الجهاز)
import { findDates } from './extract';
import { normalize, toLatinDigits } from './textnorm';
import { folderPath, visibleDocs } from './repo';
import type { DocRecord } from './types';

export interface SearchFilters {
  folderId?: string;
  from?: string; to?: string;        // YYYY-MM-DD
  minAmount?: number; maxAmount?: number;
  currency?: string;
  favorite?: boolean;
  tag?: string;
}

export interface SearchHit { doc: DocRecord; score: number; where: string[]; snippet: string }

const idx = new Map<string, { at: number; title: string; meta: string; ids: string; text: string; tags: string; notes: string }>();

function indexOf(d: DocRecord) {
  const c = idx.get(d.id);
  if (c && c.at === d.updatedAt) return c;
  const f = d.fields;
  const e = {
    at: d.updatedAt,
    title: normalize(d.title),
    meta: normalize([f.issuer, f.company, f.docType, f.vehicleInfo, f.vehiclePlate, folderPath(d.folderId, 'ar'), folderPath(d.folderId, 'en'), d.sourceName].filter(Boolean).join(' ')),
    ids: normalize([f.invoiceNo, f.transactionNo, f.caseNo, f.vehiclePlate].filter(Boolean).join(' ')).replace(/\s/g, ' '),
    text: normalize(d.text),
    tags: normalize(d.tags.join(' ')),
    notes: normalize(d.notes),
  };
  idx.set(d.id, e);
  return e;
}

function snippetFor(text: string, terms: string[]): string {
  const raw = text.replace(/\s+/g, ' ');
  const n = normalize(raw);
  for (const t of terms) {
    const i = n.indexOf(t);
    if (i >= 0) {
      // التقريب: الموضع في النص المطبّع قريب من الموضع في الأصل
      const s = Math.max(0, i - 40);
      return (s > 0 ? '…' : '') + raw.slice(s, s + 120) + '…';
    }
  }
  return '';
}

export function search(query: string, filters: SearchFilters = {}): SearchHit[] {
  const q = normalize(query);
  const terms = q.split(' ').filter(t => t.length >= 1);
  const qLatin = toLatinDigits(query).trim();
  const numMatch = /^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(qLatin) ? parseFloat(qLatin.replace(/,/g, '')) : null;
  const dates = findDates(query).map(d => d.iso);
  const ym = qLatin.match(/^(\d{4})[-\/](\d{1,2})$/) || qLatin.match(/^(\d{1,2})[-\/](\d{4})$/);
  const ymPrefix = ym ? (ym[1].length === 4 ? `${ym[1]}-${ym[2].padStart(2, '0')}` : `${ym[2]}-${ym[1].padStart(2, '0')}`) : null;

  const out: SearchHit[] = [];
  for (const d of visibleDocs()) {
    if (filters.folderId && d.folderId !== filters.folderId) continue;
    if (filters.favorite && !d.favorite) continue;
    if (filters.tag && !d.tags.includes(filters.tag)) continue;
    const date = d.fields.issueDate || new Date(d.createdAt).toISOString().slice(0, 10);
    if (filters.from && date < filters.from) continue;
    if (filters.to && date > filters.to) continue;
    if (filters.currency && d.fields.currency !== filters.currency) continue;
    if (filters.minAmount !== undefined && !(d.fields.amount !== undefined && d.fields.amount >= filters.minAmount)) continue;
    if (filters.maxAmount !== undefined && !(d.fields.amount !== undefined && d.fields.amount <= filters.maxAmount)) continue;
    if (!terms.length) { out.push({ doc: d, score: 0, where: [], snippet: '' }); continue; }

    const e = indexOf(d);
    let score = 0;
    const where = new Set<string>();
    let allFound = true;
    for (const t of terms) {
      let found = false;
      if (e.title.includes(t)) { score += 5; where.add('title'); found = true; }
      if (e.meta.includes(t)) { score += 4; where.add('meta'); found = true; }
      if (e.ids.includes(t)) { score += 6; where.add('ids'); found = true; }
      if (e.tags.includes(t)) { score += 3; where.add('tags'); found = true; }
      if (e.notes.includes(t)) { score += 2; where.add('notes'); found = true; }
      if (e.text.includes(t)) { score += 1; where.add('text'); found = true; }
      if (!found) allFound = false;
    }
    if (numMatch !== null && d.fields.amount !== undefined && Math.abs(d.fields.amount - numMatch) < 0.0051) { score += 8; where.add('amount'); allFound = true; }
    if (dates.length && [d.fields.issueDate, d.fields.dueDate, d.fields.expiryDate].some(x => x && dates.includes(x))) { score += 8; where.add('date'); allFound = true; }
    if (ymPrefix && [d.fields.issueDate, d.fields.dueDate].some(x => x?.startsWith(ymPrefix))) { score += 6; where.add('date'); allFound = true; }
    if (!allFound || score === 0) continue;
    // تطابق العبارة كاملة
    if (terms.length > 1 && (e.text.includes(q) || e.title.includes(q))) score += 5;
    out.push({ doc: d, score, where: [...where], snippet: where.has('text') ? snippetFor(d.text, terms) : '' });
  }
  return out.sort((a, b) => b.score - a.score || b.doc.createdAt - a.doc.createdAt);
}
