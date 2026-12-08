// حالة الواجهة: التنقل، اللغة، الإشعارات المنبثقة، الحوارات
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { onSettings, settings } from '../core/settings';
import { onData } from '../core/repo';
import { onReminders } from '../core/reminders';
import { onSecurity } from '../core/security';
import type { AppSettings } from '../core/types';

// ---------- اللغة ----------
export function tr(ar: string, en: string): string { return settings().lang === 'en' ? en : ar; }
export function lang(): 'ar' | 'en' { return settings().lang; }

let settingsVer = 0;
onSettings(() => { settingsVer++; settingsSubs.forEach(f => f()); });
const settingsSubs = new Set<() => void>();
export function useSettings(): AppSettings {
  useSyncExternalStore(cb => { settingsSubs.add(cb); return () => settingsSubs.delete(cb); }, () => settingsVer);
  return settings();
}

let dataVer = 0;
const dataSubs = new Set<() => void>();
const bump = () => { dataVer++; dataSubs.forEach(f => f()); };
onData(bump); onReminders(bump); onSecurity(bump);
export function useDataVersion(): number {
  return useSyncExternalStore(cb => { dataSubs.add(cb); return () => dataSubs.delete(cb); }, () => dataVer);
}

// ---------- التنقل (hash router) ----------
export interface Route { path: string; parts: string[]; query: URLSearchParams }
function parseRoute(): Route {
  const h = location.hash.replace(/^#/, '') || '/';
  const [p, q] = h.split('?');
  return { path: p, parts: p.split('/').filter(Boolean), query: new URLSearchParams(q || '') };
}
let route = parseRoute();
const routeSubs = new Set<() => void>();
let curDepth = 1;
history.replaceState({ d: 1 }, '', location.hash || '#/');
const refresh = () => { route = parseRoute(); routeSubs.forEach(f => f()); };
window.addEventListener('hashchange', () => {
  const st = history.state as { d?: number } | null;
  if (!st || st.d === undefined) history.replaceState({ d: curDepth + 1 }, '', location.hash);
  curDepth = (history.state as { d: number }).d;
  refresh(); window.scrollTo(0, 0);
});
window.addEventListener('popstate', () => { curDepth = (history.state as { d?: number } | null)?.d ?? 1; refresh(); });
export function useRoute(): Route {
  return useSyncExternalStore(cb => { routeSubs.add(cb); return () => routeSubs.delete(cb); }, () => route);
}
export function navigate(path: string, replace = false) {
  const h = '#' + path;
  if (replace) history.replaceState({ d: curDepth }, '', h);
  else { history.pushState({ d: curDepth + 1 }, '', h); curDepth++; }
  refresh(); window.scrollTo(0, 0);
}
/** رجوع داخل التطبيق، أو إلى الصفحة البديلة عند فتح الرابط مباشرة */
export function goBackSafe(fallback = '/') {
  if (curDepth > 1) history.back();
  else navigate(fallback, true);
}

// ---------- الإشعارات المنبثقة ----------
export interface Toast { id: number; text: string; kind?: 'ok' | 'warn' | 'err'; action?: { label: string; run: () => void }; ms?: number }
let toasts: Toast[] = [];
let toastSeq = 0;
const toastSubs = new Set<() => void>();
export function toast(text: string, opts: Omit<Toast, 'id' | 'text'> = {}) {
  const t: Toast = { id: ++toastSeq, text, ...opts };
  toasts = [...toasts.slice(-2), t];
  toastSubs.forEach(f => f());
  setTimeout(() => { toasts = toasts.filter(x => x.id !== t.id); toastSubs.forEach(f => f()); }, t.ms || (t.action ? 7000 : 3200));
}
export function useToasts(): Toast[] {
  return useSyncExternalStore(cb => { toastSubs.add(cb); return () => toastSubs.delete(cb); }, () => toasts);
}
export function dismissToast(id: number) { toasts = toasts.filter(x => x.id !== id); toastSubs.forEach(f => f()); }

// ---------- الحوارات ----------
export interface DialogSpec {
  title: string;
  message?: ReactNode;
  input?: { label?: string; value?: string; type?: 'text' | 'password' | 'number' | 'date'; placeholder?: string; inputMode?: 'numeric' | 'text' };
  okText?: string;
  cancelText?: string;
  danger?: boolean;
  options?: Array<{ value: string; label: string }>;
  resolve: (v: string | boolean | null) => void;
}
let dialogs: DialogSpec[] = [];
const dialogSubs = new Set<() => void>();
const pushDialog = (d: DialogSpec) => { dialogs = [...dialogs, d]; dialogSubs.forEach(f => f()); };
export function closeDialog(d: DialogSpec, v: string | boolean | null) {
  dialogs = dialogs.filter(x => x !== d); dialogSubs.forEach(f => f()); d.resolve(v);
}
export function useDialogs(): DialogSpec[] {
  return useSyncExternalStore(cb => { dialogSubs.add(cb); return () => dialogSubs.delete(cb); }, () => dialogs);
}
export function confirmDialog(title: string, message?: ReactNode, opts: { okText?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise(res => pushDialog({ title, message, ...opts, resolve: v => res(v === true) }));
}
export function promptDialog(title: string, input: DialogSpec['input'] = {}, message?: ReactNode): Promise<string | null> {
  return new Promise(res => pushDialog({ title, message, input: { type: 'text', ...input }, resolve: v => res(typeof v === 'string' ? v : null) }));
}
export function chooseDialog(title: string, options: Array<{ value: string; label: string }>, message?: ReactNode): Promise<string | null> {
  return new Promise(res => pushDialog({ title, message, options, resolve: v => res(typeof v === 'string' ? v : null) }));
}

/** مؤقت قفل تلقائي بعد الخمول */
export function useIdle(minutes: number, onIdle: () => void) {
  useEffect(() => {
    if (!minutes) return;
    let t: ReturnType<typeof setTimeout>;
    const reset = () => { clearTimeout(t); t = setTimeout(onIdle, minutes * 60_000); };
    const evs = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'];
    evs.forEach(e => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(t); evs.forEach(e => window.removeEventListener(e, reset)); };
  }, [minutes, onIdle]);
}

export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
