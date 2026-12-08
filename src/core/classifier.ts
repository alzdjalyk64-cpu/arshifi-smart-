// محرك التصنيف المحلي: كلمات مفتاحية موزونة + الجهات المعروفة + نوع المستند
// + كلمات المحافظ التي ينشئها المستخدم + قواعد متعلَّمة من تصحيحات المستخدم.

import { DOC_TYPES, KNOWN_ISSUERS, SYSTEM_FOLDERS } from './defaults';
import type { ExtractedFields, Folder, LearnedRule } from './types';
import { containsPhrase, normalize, tokens } from './textnorm';

export interface ClassifyResult {
  folderId: string;
  confidence: number;
  ranking: Array<{ folderId: string; score: number }>;
  reasons: string[];
  wordCount: number;
}

const GENERIC = new Set(['bills', 'receipts', 'government', 'other']);
const SPECIFIC_BILLS = new Set(['electricity', 'water', 'telecom', 'cars', 'rent', 'insurance', 'loans', 'medical', 'traffic', 'travel']);

export function classify(
  text: string,
  fields: ExtractedFields,
  folders: Folder[],
  rules: LearnedRule[],
): ClassifyResult {
  const nText = normalize(text);
  const toks = tokens(text);
  const tokSet = new Set(toks);
  const wordCount = toks.filter(t => /\p{L}/u.test(t)).length;
  const scores = new Map<string, number>();
  const reasons = new Map<string, string[]>();
  const add = (fid: string, v: number, why?: string) => {
    scores.set(fid, (scores.get(fid) || 0) + v);
    if (why) { const r = reasons.get(fid) || []; if (r.length < 6) r.push(why); reasons.set(fid, r); }
  };
  const bySystem = new Map<string, Folder>();
  for (const f of folders) if (f.system) bySystem.set(f.system, f);

  for (const f of folders) {
    if (f.system === 'review') continue;
    const def = f.system ? SYSTEM_FOLDERS.find(d => d.key === f.system) : undefined;
    if (def) {
      for (const k of def.strong) if (containsPhrase(nText, k)) add(f.id, 3, k);
      for (const k of def.normal) if (containsPhrase(nText, k)) add(f.id, 1.5, k);
      for (const k of def.weak || []) if (containsPhrase(nText, k)) add(f.id, 0.5);
    }
    // كلمات المستخدم (لكل محفظة، أساسية أو جديدة)
    for (const k of f.keywords || []) if (k.trim() && containsPhrase(nText, k)) add(f.id, f.system ? 3 : 4, k);
    if (!f.system) {
      const nameToks = tokens(f.name + ' ' + (f.nameEn || '')).filter(t => t.length >= 3);
      for (const t of nameToks) if (tokSet.has(t)) add(f.id, 2, t);
    }
  }

  // الجهات المعروفة
  for (const iss of KNOWN_ISSUERS) {
    if (!iss.folder) continue;
    if (iss.names.some(n => containsPhrase(nText, n))) {
      const fol = bySystem.get(iss.folder);
      if (fol) add(fol.id, 4, iss.label);
    }
  }
  // نوع المستند
  for (const dt of DOC_TYPES) {
    if (!dt.folder) continue;
    if (dt.phrases.some(p => containsPhrase(nText, p))) {
      const fol = bySystem.get(dt.folder);
      if (fol) add(fol.id, 2.5, dt.label);
      break;
    }
  }
  // القواعد المتعلَّمة
  const issuerKey = fields.issuer ? 'issuer:' + normalize(fields.issuer) : null;
  for (const r of rules) {
    if (r.weight <= 0) continue;
    if (r.token.startsWith('issuer:')) {
      if (issuerKey && r.token === issuerKey) add(r.folderId, 3 * Math.min(r.weight, 3), 'تعلم: ' + (fields.issuer || ''));
    } else if (tokSet.has(r.token)) add(r.folderId, 1.2 * Math.min(r.weight, 4));
  }

  // المحافظ الفرعية: ترث نقاط الأب عندما تملك تطابقاً خاصاً بها
  const final = new Map<string, number>();
  for (const f of folders) {
    const own = scores.get(f.id) || 0;
    if (f.parentId && own > 0) final.set(f.id, own + (scores.get(f.parentId) || 0));
    else if (own > 0) final.set(f.id, own);
  }
  // تفضيل محفظة الخدمة المحددة على "الفواتير العامة"
  const bills = bySystem.get('bills');
  let ranking = [...final.entries()].map(([folderId, score]) => ({ folderId, score })).sort((a, b) => b.score - a.score);
  if (bills && ranking[0]?.folderId === bills.id) {
    const spec = ranking.find(r => { const fo = folders.find(x => x.id === r.folderId); return fo?.system && SPECIFIC_BILLS.has(fo.system); });
    if (spec && spec.score >= ranking[0].score * 0.6) {
      spec.score = ranking[0].score + 0.5;
      ranking = ranking.sort((a, b) => b.score - a.score);
    }
  }

  const review = bySystem.get('review');
  const top = ranking[0];
  if (!top) {
    return { folderId: review?.id || folders[0].id, confidence: 0, ranking, reasons: [], wordCount };
  }
  // كون المستند «فاتورة» لا يتعارض مع كونه فاتورة كهرباء أو مزرعة: المحافظ العامة تُحتسب بنصف وزنها في الهامش
  const isGeneric = (id: string) => GENERIC.has(folders.find(x => x.id === id)?.system || '');
  const s1 = top.score;
  const s2 = Math.max(0, ...ranking.slice(1).map(r => (!isGeneric(top.folderId) && isGeneric(r.folderId) ? r.score * 0.5 : r.score)));
  const strength = 1 - Math.exp(-s1 / 4);
  const margin = (s1 - s2) / s1;
  let conf = strength * (0.5 + 0.5 * margin);
  if (wordCount < 8) conf *= 0.6;
  return {
    folderId: top.folderId,
    confidence: Math.max(0, Math.min(1, conf)),
    ranking: ranking.slice(0, 5),
    reasons: reasons.get(top.folderId) || [],
    wordCount,
  };
}

/** الرموز المميزة للتعلم من تصحيح المستخدم */
export function learningTokens(text: string, fields: ExtractedFields): string[] {
  const head = text.split('\n').slice(0, 15).join(' ');
  const toks = tokens(head).filter(t => t.length >= 3 && !/^\d+([.\/-]\d+)*$/.test(t));
  const uniq = Array.from(new Set(toks)).slice(0, 14);
  const out = uniq.slice();
  if (fields.issuer) out.push('issuer:' + normalize(fields.issuer));
  return out;
}

export function applyCorrection(rules: LearnedRule[], toks: string[], fromFolder: string | null, toFolder: string, now = Date.now()): LearnedRule[] {
  const map = new Map(rules.map(r => [r.id, r]));
  const changed: LearnedRule[] = [];
  for (const t of toks) {
    const idTo = `${t}|${toFolder}`;
    const r = map.get(idTo) || { id: idTo, token: t, folderId: toFolder, weight: 0, updatedAt: now };
    r.weight = Math.min(5, r.weight + 1); r.updatedAt = now;
    map.set(idTo, r); changed.push(r);
    if (fromFolder && fromFolder !== toFolder) {
      const idFrom = `${t}|${fromFolder}`;
      const rf = map.get(idFrom);
      if (rf) { rf.weight = Math.max(0, rf.weight - 1); rf.updatedAt = now; changed.push(rf); }
    }
  }
  return changed;
}
