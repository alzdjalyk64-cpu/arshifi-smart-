// مدير الاستيراد الذكي: دفعات، إيقاف/استئناف، حفظ التقدم لمواصلة العمل بعد أي انقطاع
import { kvGet, kvSet } from './db';
import { uid } from './crypto';
import { importOne, type PipelineResult } from './pipeline';
import { settings } from './settings';
import type { ImportJob } from './types';

export interface ImportItemView { name: string; status: PipelineResult['status'] | 'pending' | 'skipped'; docId?: string; dupOf?: string; reason?: string; folderId?: string }
export interface ImportState {
  running: boolean; paused: boolean; finished: boolean;
  total: number; scanned: number; docs: number; review: number; dups: number; ignored: number; errors: number; resumedSkipped: number;
  items: ImportItemView[];
  startedAt: number;
}

const blank = (): ImportState => ({ running: false, paused: false, finished: false, total: 0, scanned: 0, docs: 0, review: 0, dups: 0, ignored: 0, errors: 0, resumedSkipped: 0, items: [], startedAt: 0 });

let state: ImportState = blank();
const listeners = new Set<(s: ImportState) => void>();
export const onImport = (f: (s: ImportState) => void) => { listeners.add(f); f(state); return () => listeners.delete(f); };
const emit = () => { state = { ...state }; listeners.forEach(f => f(state)); };
export const importState = () => state;

let files: File[] = [];
let cancelFlag = false;
let resumeWaiter: (() => void) | null = null;
let wakeLock: { release: () => Promise<void> } | null = null;

export const sig = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

export async function pendingJob(): Promise<ImportJob | null> {
  const j = await kvGet<ImportJob>('import-job');
  return j && j.state !== 'done' ? j : null;
}

export async function discardJob() { await kvSet('import-job', null); }

async function acquireWakeLock() {
  try { wakeLock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') || null; } catch { wakeLock = null; }
}

export async function startImport(list: File[], opts: { forceFolder?: string } = {}): Promise<void> {
  if (state.running) return;
  files = list;
  cancelFlag = false;
  state = blank();
  state.running = true; state.total = list.length; state.startedAt = Date.now();
  state.items = list.map(f => ({ name: f.name, status: 'pending' }));
  // استئناف عمل سابق: الملفات المعالجة سابقاً تُتخطى فوراً
  const prev = await pendingJob();
  const job: ImportJob = prev || { id: uid(), createdAt: Date.now(), updatedAt: Date.now(), state: 'running', items: [] };
  const done = new Map(job.items.filter(i => i.status !== 'pending' && i.status !== 'error').map(i => [i.sig, i]));
  job.state = 'running';
  emit();
  await acquireWakeLock();
  const batch = Math.max(1, settings().importBatch);
  let saveCounter = 0;
  for (let i = 0; i < files.length; i++) {
    if (cancelFlag) break;
    if (state.paused) {
      job.state = 'paused'; await kvSet('import-job', job);
      await new Promise<void>(r => { resumeWaiter = r; });
      if (cancelFlag) break;
      job.state = 'running';
    }
    const f = files[i];
    const s = sig(f);
    const prevItem = done.get(s);
    if (prevItem) {
      state.items[i] = { name: f.name, status: 'skipped', docId: prevItem.docId, reason: 'already' };
      state.resumedSkipped++; state.scanned++;
      emit();
      continue;
    }
    const r = await importOne(f, { source: 'import', sourceName: f.name, strictDocCheck: true, forceFolder: opts.forceFolder });
    state.scanned++;
    const view: ImportItemView = { name: f.name, status: r.status, docId: r.doc?.id, dupOf: r.dupOf?.id, reason: r.reason, folderId: r.doc?.folderId };
    state.items[i] = view;
    if (r.status === 'doc') state.docs++;
    else if (r.status === 'review') { state.review++; }
    else if (r.status === 'dup') state.dups++;
    else if (r.status === 'ignored') state.ignored++;
    else state.errors++;
    job.items.push({ sig: s, status: r.status === 'doc' ? 'doc' : r.status, docId: r.doc?.id, note: r.reason });
    job.updatedAt = Date.now();
    if (++saveCounter % 1 === 0) await kvSet('import-job', job);
    emit();
    if ((i + 1) % batch === 0) await new Promise(res => setTimeout(res, 60)); // استراحة بين الدفعات لتحرير الذاكرة
  }
  job.state = cancelFlag ? 'interrupted' : 'done';
  await kvSet('import-job', cancelFlag ? job : null);
  state.running = false; state.paused = false; state.finished = true;
  files = [];
  try { await wakeLock?.release(); } catch { /* */ }
  wakeLock = null;
  emit();
}

export function pauseImport() { if (state.running) { state.paused = true; emit(); } }
export function resumeImport() { if (state.paused) { state.paused = false; emit(); resumeWaiter?.(); resumeWaiter = null; } }
export function cancelImport() { cancelFlag = true; if (state.paused) { state.paused = false; resumeWaiter?.(); resumeWaiter = null; } emit(); }
export function resetImportView() { if (!state.running) { state = blank(); emit(); } }
