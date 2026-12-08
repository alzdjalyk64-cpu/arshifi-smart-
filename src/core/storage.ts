// مساحة التخزين المحلية وطلب التخزين المستمر
export interface StorageInfo { usage: number; quota: number; persisted: boolean; supported: boolean }

export async function storageInfo(): Promise<StorageInfo> {
  const sm = navigator.storage;
  if (!sm?.estimate) return { usage: 0, quota: 0, persisted: false, supported: false };
  const e = await sm.estimate();
  const persisted = sm.persisted ? await sm.persisted() : false;
  return { usage: e.usage || 0, quota: e.quota || 0, persisted, supported: true };
}

export async function requestPersistence(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) || false; } catch { return false; }
}

export function formatBytes(n: number, lang: 'ar' | 'en' = 'ar'): string {
  const u = lang === 'ar' ? ['بايت', 'ك.ب', 'م.ب', 'ج.ب'] : ['B', 'KB', 'MB', 'GB'];
  let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v < 10 && i ? 1 : 0)} ${u[i]}`;
}

export async function nearQuota(): Promise<boolean> {
  const s = await storageInfo();
  return s.supported && s.quota > 0 && s.usage / s.quota > 0.85;
}
