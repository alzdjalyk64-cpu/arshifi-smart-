// النسخ الاحتياطي والاستعادة: ملف ZIP يحوي كل المستندات والمحافظ والإعدادات والقواعد والتذكيرات،
// مع بصمة SHA-256 لكل ملف للتحقق من السلامة قبل الاستعادة، وخيار التشفير بكلمة مرور (AES-256-GCM).
import JSZip from 'jszip';
import { atomic, clearStore, getAll, kvGet, put, type StoreName } from './db';
import { decryptWithPassword, encryptWithPassword, isPasswordEncrypted, sha256Hex } from './crypto';
import { allDocs, blobRecord, encodeDoc, getBlob, initRepo, listFolders, listRules, reloadDocs } from './repo';
import { listReminders, loadReminders } from './reminders';
import { loadSettings, settings } from './settings';
import type { DocRecord, Folder, LearnedRule, Reminder } from './types';

export const BACKUP_FORMAT = 'arshifi-backup';
export const BACKUP_VERSION = 1;

interface BackupData {
  folders: Folder[];
  docs: DocRecord[];
  rules: LearnedRule[];
  reminders: Reminder[];
  settings: unknown;
}

export interface BackupProgress { (phase: string, done: number, total: number): void }

function extOf(type: string) { return type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'; }

export async function createBackup(opts: { password?: string; folderId?: string }, progress?: BackupProgress): Promise<{ blob: Blob; name: string; count: number }> {
  const zip = new JSZip();
  const docs = allDocs(true).filter(d => !opts.folderId || d.folderId === opts.folderId);
  const blobIds = new Set<string>();
  for (const d of docs) [d.pdfBlob, d.thumbBlob, ...d.originalBlobs].forEach(id => id && blobIds.add(id));
  const s = settings();
  if (!opts.folderId && s.theme.bgImage) blobIds.add(s.theme.bgImage);
  const checksums: Record<string, string> = {};
  const types: Record<string, string> = {};
  let i = 0;
  for (const id of blobIds) {
    const b = await getBlob(id);
    if (!b) continue;
    const bytes = new Uint8Array(await b.arrayBuffer());
    const path = `files/${id}.${extOf(b.type)}`;
    zip.file(path, bytes, { binary: true, compression: b.type === 'application/pdf' ? 'DEFLATE' : 'STORE' });
    checksums[path] = await sha256Hex(bytes);
    types[id] = b.type;
    progress?.('files', ++i, blobIds.size);
  }
  const data: BackupData = {
    folders: listFolders(),
    docs,
    rules: opts.folderId ? [] : listRules(),
    reminders: opts.folderId ? listReminders().filter(r => docs.some(d => d.id === r.docId)) : listReminders(),
    settings: opts.folderId ? null : await kvGet('settings'),
  };
  const dataBytes = new TextEncoder().encode(JSON.stringify(data));
  zip.file('data.json', dataBytes);
  checksums['data.json'] = await sha256Hex(dataBytes);
  zip.file('manifest.json', JSON.stringify({
    format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: new Date().toISOString(),
    counts: { docs: docs.length, folders: data.folders.length, files: blobIds.size, reminders: data.reminders.length, rules: data.rules.length },
    blobTypes: types, checksums,
  }, null, 1));
  progress?.('zip', 0, 1);
  const date = new Date().toISOString().slice(0, 10);
  if (opts.password) {
    const raw = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const enc = await encryptWithPassword(raw, opts.password);
    return { blob: new Blob([enc as BlobPart], { type: 'application/octet-stream' }), name: `arshifi-backup-${date}.arshifi`, count: docs.length };
  }
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, name: `arshifi-backup-${date}.zip`, count: docs.length };
}

export interface BackupInspection {
  ok: boolean;
  encrypted: boolean;
  needsPassword?: boolean;
  createdAt?: string;
  counts?: { docs: number; folders: number; files: number; reminders: number; rules: number };
  corrupt: string[];
  zip?: JSZip;
  data?: BackupData;
  blobTypes?: Record<string, string>;
  error?: string;
}

/** فحص النسخة والتحقق من سلامة كل ملف قبل أي استعادة */
export async function inspectBackup(file: Blob, password?: string): Promise<BackupInspection> {
  let bytes = new Uint8Array(await file.arrayBuffer());
  const encrypted = isPasswordEncrypted(bytes);
  if (encrypted) {
    if (!password) return { ok: false, encrypted, needsPassword: true, corrupt: [] };
    try { bytes = new Uint8Array(await decryptWithPassword(bytes, password)); }
    catch { return { ok: false, encrypted, needsPassword: true, corrupt: [], error: 'bad-password' }; }
  }
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(bytes); } catch { return { ok: false, encrypted, corrupt: [], error: 'not-a-backup' }; }
  const mf = zip.file('manifest.json');
  if (!mf) return { ok: false, encrypted, corrupt: [], error: 'not-a-backup' };
  const manifest = JSON.parse(await mf.async('string'));
  if (manifest.format !== BACKUP_FORMAT) return { ok: false, encrypted, corrupt: [], error: 'not-a-backup' };
  const corrupt: string[] = [];
  for (const [path, sum] of Object.entries(manifest.checksums as Record<string, string>)) {
    const f = zip.file(path);
    if (!f) { corrupt.push(path); continue; }
    const b = await f.async('uint8array');
    if ((await sha256Hex(b)) !== sum) corrupt.push(path);
  }
  let data: BackupData | undefined;
  try { data = JSON.parse(await zip.file('data.json')!.async('string')); } catch { corrupt.push('data.json'); }
  return { ok: corrupt.length === 0 && !!data, encrypted, createdAt: manifest.createdAt, counts: manifest.counts, corrupt, zip, data, blobTypes: manifest.blobTypes };
}

/** الاستعادة: دمج (افتراضي، لا يحذف شيئاً) أو استبدال (بعد موافقة صريحة) */
export async function restoreBackup(ins: BackupInspection, mode: 'merge' | 'replace', progress?: BackupProgress): Promise<{ added: number; skipped: number }> {
  if (!ins.ok || !ins.zip || !ins.data) throw new Error('invalid-backup');
  const { zip, data } = ins;
  if (mode === 'replace') {
    for (const s of ['docs', 'blobs', 'folders', 'rules', 'reminders'] as StoreName[]) await clearStore(s);
    await initRepo();
  }
  const existingFolders = new Map(listFolders().map(f => [f.id, f]));
  const sysMap = new Map(listFolders().filter(f => f.system).map(f => [f.system!, f.id]));
  const folderIdMap = new Map<string, string>();
  for (const f of data.folders) {
    if (f.system && sysMap.has(f.system)) {
      folderIdMap.set(f.id, sysMap.get(f.system)!);
      const cur = existingFolders.get(sysMap.get(f.system)!)!;
      if (mode === 'replace') await put('folders', { ...f, id: cur.id });
      else if (f.keywords.length) await put('folders', { ...cur, keywords: Array.from(new Set([...cur.keywords, ...f.keywords])) });
    } else if (!existingFolders.has(f.id)) {
      await put('folders', f); folderIdMap.set(f.id, f.id);
    } else folderIdMap.set(f.id, f.id);
  }
  const existingDocs = new Set(allDocs(true).map(d => d.id));
  const existingSha = new Set(allDocs(true).flatMap(d => d.sha));
  let added = 0, skipped = 0, i = 0;
  for (const d of data.docs) {
    progress?.('docs', ++i, data.docs.length);
    if (existingDocs.has(d.id) || (d.sha.length && d.sha.every(s => existingSha.has(s)))) { skipped++; continue; }
    const ids = [d.pdfBlob, d.thumbBlob, ...d.originalBlobs].filter(Boolean) as string[];
    const recs = [];
    for (const id of ids) {
      const type = ins.blobTypes?.[id] || 'application/octet-stream';
      const f = zip.file(`files/${id}.${extOf(type)}`);
      if (!f) continue;
      const b = new Blob([await f.async('uint8array') as BlobPart], { type });
      recs.push({ store: 'blobs' as StoreName, value: await blobRecord(b, id) });
    }
    const doc: DocRecord = { ...d, folderId: folderIdMap.get(d.folderId) || d.folderId };
    await atomic({ put: [...recs, { store: 'docs', value: await encodeDoc(doc) }] });
    added++;
  }
  for (const r of data.rules) await put('rules', { ...r, folderId: folderIdMap.get(r.folderId) || r.folderId });
  for (const r of data.reminders) await put('reminders', r);
  if (data.settings && mode === 'replace') {
    await put('kv', { key: 'settings', value: data.settings });
    const bg = (data.settings as { theme?: { bgImage?: string } }).theme?.bgImage;
    if (bg) {
      const type = ins.blobTypes?.[bg] || 'image/jpeg';
      const f = zip.file(`files/${bg}.${extOf(type)}`);
      if (f) await put('blobs', await blobRecord(new Blob([await f.async('uint8array') as BlobPart], { type }), bg));
    }
    await loadSettings();
  }
  await initRepo();
  await reloadDocs();
  await loadReminders();
  void getAll;
  return { added, skipped };
}
