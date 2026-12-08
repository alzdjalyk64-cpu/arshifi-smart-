// طبقة البيانات: المحافظ والمستندات والملفات (مع التشفير الشفاف عند تفعيله)
import { atomic, del, get, getAll, put, type StoreName } from './db';
import { aesDecrypt, aesEncrypt, decryptString, encryptString, makeSecretRecord, uid, verifySecret } from './crypto';
import { GOLD, SYSTEM_FOLDERS } from './defaults';
import { applyCorrection, learningTokens } from './classifier';
import { readKey, sessionKey } from './security';
import type { DocRecord, Folder, LearnedRule } from './types';
import { hamming } from './imaging/imageproc';

type Listener = () => void;
const listeners = new Set<Listener>();
export function onData(fn: Listener) { listeners.add(fn); return () => listeners.delete(fn); }
let emitTimer: ReturnType<typeof setTimeout> | null = null;
export function emitChange() {
  if (emitTimer) return;
  emitTimer = setTimeout(() => { emitTimer = null; listeners.forEach(f => f()); }, 30);
}

let folders: Folder[] = [];
const docs = new Map<string, DocRecord>();
let rules: LearnedRule[] = [];
const unlockedFolders = new Set<string>();

// ---------- الترميز / التشفير ----------
interface StoredDoc extends DocRecord { secret?: string }

export async function encodeDoc(d: DocRecord, key: CryptoKey | null = sessionKey()): Promise<StoredDoc> {
  if (!key) return { ...d, enc: false };
  const secret = await encryptString(key, JSON.stringify({ title: d.title, text: d.text, notes: d.notes, fields: d.fields, tags: d.tags, sourceName: d.sourceName }));
  return { ...d, title: '', text: '', notes: '', fields: {}, tags: [], sourceName: undefined, enc: true, secret };
}

async function decodeDoc(s: StoredDoc): Promise<DocRecord | null> {
  if (!s.enc) return s;
  const key = readKey();
  if (!key || !s.secret) return null;
  const p = JSON.parse(await decryptString(key, s.secret));
  const d: DocRecord = { ...s, ...p, enc: false };
  delete (d as StoredDoc).secret;
  return d;
}

interface StoredBlob { id: string; data: Blob | Uint8Array; type: string; enc: boolean; size: number }

export async function blobRecord(blob: Blob, id = uid(), key: CryptoKey | null = sessionKey()): Promise<StoredBlob> {
  if (!key) return { id, data: blob, type: blob.type, enc: false, size: blob.size };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { id, data: await aesEncrypt(key, bytes), type: blob.type, enc: true, size: blob.size };
}

export async function putBlob(blob: Blob): Promise<string> {
  const r = await blobRecord(blob);
  await put('blobs', r);
  return r.id;
}

export async function getBlob(id: string): Promise<Blob | null> {
  const r = await get<StoredBlob>('blobs', id);
  if (!r) return null;
  return decodeBlob(r);
}

async function decodeBlob(r: StoredBlob): Promise<Blob> {
  if (!r.enc) return r.data instanceof Blob ? r.data : new Blob([r.data as BlobPart], { type: r.type });
  const key = readKey();
  if (!key) throw new Error('locked');
  const plain = await aesDecrypt(key, r.data instanceof Blob ? new Uint8Array(await r.data.arrayBuffer()) : (r.data as Uint8Array));
  return new Blob([plain as BlobPart], { type: r.type });
}

export async function getBlobBytes(id: string): Promise<Uint8Array> {
  const b = await getBlob(id);
  if (!b) throw new Error('missing-blob');
  return new Uint8Array(await b.arrayBuffer());
}

// ---------- التهيئة ----------
export async function initRepo(): Promise<void> {
  folders = await getAll<Folder>('folders');
  const now = Date.now();
  const missing: Folder[] = [];
  SYSTEM_FOLDERS.forEach((d, i) => {
    if (!folders.some(f => f.system === d.key)) {
      missing.push({
        id: 'sys-' + d.key, name: d.name, nameEn: d.nameEn, icon: d.icon, color: GOLD, parentId: null, order: i,
        pinned: !!d.pinned, hidden: false, lockHash: null, keywords: [], system: d.key, createdAt: now,
      });
    }
  });
  if (missing.length) {
    await atomic({ put: missing.map(f => ({ store: 'folders' as StoreName, value: f })) });
    folders.push(...missing);
  }
  rules = await getAll<LearnedRule>('rules');
  await reloadDocs();
}

export async function reloadDocs(): Promise<void> {
  docs.clear();
  const all = await getAll<StoredDoc>('docs');
  for (const s of all) {
    const d = await decodeDoc(s).catch(() => null);
    if (d) docs.set(d.id, d);
  }
  emitChange();
}

// ---------- المحافظ ----------
export function listFolders(): Folder[] { return folders.slice().sort((a, b) => a.order - b.order); }
export function getFolder(id: string): Folder | undefined { return folders.find(f => f.id === id); }
export function folderBySystem(key: string): Folder | undefined { return folders.find(f => f.system === key); }
export function reviewFolder(): Folder { return folderBySystem('review')!; }
export function otherFolder(): Folder { return folderBySystem('other')!; }
export function folderName(f: Folder | undefined, lang: 'ar' | 'en'): string { return f ? (lang === 'en' ? f.nameEn || f.name : f.name) : ''; }

export async function createFolder(p: Partial<Folder> & { name: string }): Promise<Folder> {
  const f: Folder = {
    id: uid(), name: p.name.trim(), nameEn: (p.nameEn || p.name).trim(), icon: p.icon || 'folder', color: p.color || GOLD,
    parentId: p.parentId || null, order: Math.max(0, ...folders.map(x => x.order)) + 1, pinned: !!p.pinned,
    hidden: false, lockHash: null, keywords: (p.keywords || []).map(k => k.trim()).filter(Boolean), system: null, createdAt: Date.now(),
  };
  await put('folders', f);
  folders.push(f);
  emitChange();
  return f;
}

export async function updateFolder(id: string, patch: Partial<Folder>): Promise<void> {
  const f = getFolder(id);
  if (!f) return;
  Object.assign(f, patch);
  await put('folders', f);
  emitChange();
}

export async function reorderFolders(ids: string[]): Promise<void> {
  const ops = ids.map((id, i) => { const f = getFolder(id)!; f.order = i; return { store: 'folders' as StoreName, value: f }; });
  await atomic({ put: ops });
  emitChange();
}

/** حذف محفظة: تُنقل مستنداتها ومحافظها الفرعية إلى الوجهة */
export async function deleteFolder(id: string, moveTo: string): Promise<void> {
  const f = getFolder(id);
  if (!f || f.system) throw new Error('system-folder');
  const ops: Array<{ store: StoreName; value: unknown }> = [];
  for (const d of docs.values()) if (d.folderId === id) { d.folderId = moveTo; ops.push({ store: 'docs', value: await encodeDoc(d) }); }
  for (const c of folders) if (c.parentId === id) { c.parentId = f.parentId; ops.push({ store: 'folders', value: c }); }
  await atomic({ put: ops, del: [{ store: 'folders', key: id }] });
  folders = folders.filter(x => x.id !== id);
  emitChange();
}

/** دمج محفظة في أخرى: المستندات + الكلمات المفتاحية */
export async function mergeFolders(srcId: string, dstId: string): Promise<void> {
  const src = getFolder(srcId), dst = getFolder(dstId);
  if (!src || !dst || srcId === dstId) return;
  dst.keywords = Array.from(new Set([...dst.keywords, ...src.keywords]));
  await put('folders', dst);
  if (src.system) {
    for (const d of docs.values()) if (d.folderId === srcId) await saveDoc({ ...d, folderId: dstId }, false);
    src.hidden = true; await put('folders', src);
  } else await deleteFolder(srcId, dstId);
  for (const r of rules) if (r.folderId === srcId) { r.folderId = dstId; r.id = `${r.token}|${dstId}`; await put('rules', r); }
  emitChange();
}

export async function setFolderLock(id: string, pin: string | null): Promise<void> {
  await updateFolder(id, { lockHash: pin ? await makeSecretRecord(pin) : null });
  if (pin) unlockedFolders.delete(id);
}
export async function unlockFolder(id: string, pin: string): Promise<boolean> {
  const f = getFolder(id);
  if (!f?.lockHash) return true;
  const ok = await verifySecret(pin, f.lockHash);
  if (ok) { unlockedFolders.add(id); emitChange(); }
  return ok;
}
export function isFolderLocked(id: string | null | undefined): boolean {
  let f = id ? getFolder(id) : undefined;
  while (f) {
    if (f.lockHash && !unlockedFolders.has(f.id)) return true;
    f = f.parentId ? getFolder(f.parentId) : undefined;
  }
  return false;
}
export function relockFolders() { unlockedFolders.clear(); emitChange(); }

// ---------- المستندات ----------
export function allDocs(includeDeleted = false): DocRecord[] {
  return [...docs.values()].filter(d => includeDeleted || !d.deletedAt).sort((a, b) => b.createdAt - a.createdAt);
}
/** المستندات المرئية (تُستبعد المحافظ المقفلة) */
export function visibleDocs(): DocRecord[] { return allDocs().filter(d => !isFolderLocked(d.folderId)); }
export function docsIn(folderId: string): DocRecord[] { return allDocs().filter(d => d.folderId === folderId); }
export function trashDocs(): DocRecord[] { return [...docs.values()].filter(d => d.deletedAt).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0)); }
export function getDoc(id: string): DocRecord | undefined { return docs.get(id); }
export function folderStats(): Map<string, { count: number; size: number }> {
  const m = new Map<string, { count: number; size: number }>();
  for (const d of docs.values()) {
    if (d.deletedAt) continue;
    const e = m.get(d.folderId) || { count: 0, size: 0 };
    e.count++; e.size += d.size; m.set(d.folderId, e);
  }
  return m;
}

/** حفظ مستند جديد مع ملفاته في معاملة واحدة */
export async function insertDoc(d: DocRecord, blobs: Array<{ id: string; blob: Blob }>): Promise<void> {
  const recs = await Promise.all(blobs.map(b => blobRecord(b.blob, b.id)));
  await atomic({ put: [...recs.map(r => ({ store: 'blobs' as StoreName, value: r })), { store: 'docs', value: await encodeDoc(d) }] });
  docs.set(d.id, d);
  emitChange();
}

export async function saveDoc(d: DocRecord, emit = true): Promise<void> {
  d.updatedAt = Date.now();
  await put('docs', await encodeDoc(d));
  docs.set(d.id, d);
  if (emit) emitChange();
}

export async function updateDoc(id: string, patch: Partial<DocRecord>): Promise<DocRecord | undefined> {
  const d = docs.get(id);
  if (!d) return;
  const n = { ...d, ...patch };
  await saveDoc(n);
  return n;
}

/** استبدال ملف PDF لمستند (بعد التحرير) بشكل ذري */
export async function replacePdf(id: string, bytes: Uint8Array, pageCount: number, thumb?: Blob): Promise<void> {
  const d = docs.get(id);
  if (!d) return;
  const pdfRec = await blobRecord(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const ops: Array<{ store: StoreName; value: unknown }> = [{ store: 'blobs', value: pdfRec }];
  const dels: Array<{ store: StoreName; key: string }> = [{ store: 'blobs', key: d.pdfBlob }];
  const n: DocRecord = { ...d, pdfBlob: pdfRec.id, pageCount, size: bytes.length, updatedAt: Date.now() };
  if (thumb) {
    const t = await blobRecord(thumb);
    ops.push({ store: 'blobs', value: t });
    if (d.thumbBlob) dels.push({ store: 'blobs', key: d.thumbBlob });
    n.thumbBlob = t.id;
  }
  ops.push({ store: 'docs', value: await encodeDoc(n) });
  await atomic({ put: ops, del: dels });
  docs.set(id, n);
  emitChange();
}

/** نقل مستند مع التعلم من التصحيح */
export async function moveDoc(id: string, folderId: string, learn = true): Promise<void> {
  const d = docs.get(id);
  if (!d || d.folderId === folderId) return;
  const from = d.folderId;
  await saveDoc({ ...d, folderId, classifiedBy: 'user', confidence: 1 });
  const f = getFolder(folderId);
  if (learn && f && f.system !== 'review' && f.system !== 'other') {
    const fromF = getFolder(from);
    const changed = applyCorrection(rules, learningTokens(d.text, d.fields), fromF?.system === 'review' ? null : from, folderId);
    for (const r of changed) {
      const i = rules.findIndex(x => x.id === r.id);
      if (i >= 0) rules[i] = r; else rules.push(r);
      await put('rules', r);
    }
  }
}

export async function trashDoc(id: string): Promise<void> { await updateDoc(id, { deletedAt: Date.now() }); }
export async function restoreDoc(id: string): Promise<void> {
  const d = docs.get(id);
  if (!d) return;
  const folderId = getFolder(d.folderId) ? d.folderId : otherFolder().id;
  await updateDoc(id, { deletedAt: null, folderId });
}
export async function purgeDoc(id: string): Promise<void> {
  const d = docs.get(id);
  if (!d) return;
  const keys = [d.pdfBlob, d.thumbBlob, ...d.originalBlobs].filter(Boolean) as string[];
  await atomic({ put: [], del: [{ store: 'docs', key: id }, ...keys.map(k => ({ store: 'blobs' as StoreName, key: k }))] });
  docs.delete(id);
  emitChange();
}
export async function purgeExpiredTrash(days: number): Promise<number> {
  const limit = Date.now() - days * 86400000;
  let n = 0;
  for (const d of trashDocs()) if ((d.deletedAt || 0) < limit) { await purgeDoc(d.id); n++; }
  return n;
}

// ---------- المكررات ----------
export function findDuplicate(sha: string | null, phashes: string[], textKey?: string): DocRecord | undefined {
  for (const d of docs.values()) {
    if (d.deletedAt) continue;
    if (sha && d.sha.includes(sha)) return d;
    if (phashes.length && d.phash.length && phashes.length === d.phash.length && phashes.every((p, i) => hamming(p, d.phash[i]) <= 4)) return d;
    if (textKey && textKey.length > 6 && docTextKey(d) === textKey) return d;
  }
  return undefined;
}
/** مفتاح نصي للتكرار: الجهة + رقم الفاتورة/المعاملة + المبلغ */
export function docTextKey(d: Pick<DocRecord, 'fields'>): string {
  const f = d.fields;
  const id = f.invoiceNo || f.transactionNo || f.caseNo;
  if (!id) return '';
  return [f.issuer || '', id, f.amount ?? '', f.issueDate || ''].join('|');
}

// ---------- القواعد ----------
export function listRules(): LearnedRule[] { return rules.slice(); }
export async function deleteRule(id: string) { rules = rules.filter(r => r.id !== id); await del('rules', id); emitChange(); }
export async function clearRules() { for (const r of rules) await del('rules', r.id); rules = []; emitChange(); }
export async function setRules(list: LearnedRule[]) { for (const r of list) await put('rules', r); rules = await getAll<LearnedRule>('rules'); }

// ---------- ترحيل التشفير ----------
/** ترحيل التشفير: كل ملف يُعاد كتابته على حدة (لا تحميل للأرشيف كاملاً في الذاكرة).
 *  أي انقطاع آمن: كل سجل يحمل علامة enc الخاصة به والمفتاح المغلّف يبقى محفوظاً حتى الانتهاء. */
export async function migrateEncryption(toKey: CryptoKey | null, progress?: (done: number, total: number) => void): Promise<void> {
  const db = await import('./db');
  const ids = await db.getAllKeys('blobs');
  const total = ids.length + docs.size;
  let done = 0;
  for (const id of ids) {
    const r = await get<StoredBlob>('blobs', id);
    if (r && r.enc !== !!toKey) {
      const plain = await decodeBlob(r);
      await put('blobs', await blobRecord(plain, id, toKey));
    }
    progress?.(++done, total);
  }
  for (const d of docs.values()) { await put('docs', await encodeDoc(d, toKey)); progress?.(++done, total); }
  emitChange();
}

export function folderPath(id: string, lang: 'ar' | 'en'): string {
  const parts: string[] = [];
  let f = getFolder(id);
  while (f) { parts.unshift(folderName(f, lang)); f = f.parentId ? getFolder(f.parentId) : undefined; }
  return parts.join(' / ');
}
