import { createRoot } from 'react-dom/client';
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/600.css';
import '@fontsource/cairo/700.css';
import '@fontsource/cairo/800.css';
import '@fontsource/cairo/900.css';
import './styles.css';
import { loadSettings } from './core/settings';
import { loadSecurity } from './core/security';
import { initRepo } from './core/repo';
import { loadReminders } from './core/reminders';
import { requestPersistence } from './core/storage';

async function boot() {
  const root = document.getElementById('root')!;
  try {
    const s = await loadSettings();
    document.documentElement.lang = s.lang;
    document.documentElement.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    await loadSecurity();
    await initRepo();
    await loadReminders();
  } catch (e) {
    root.innerHTML = '<div style="padding:40px;text-align:center;color:#f5efe0;font-family:Cairo,system-ui">تعذر فتح قاعدة البيانات المحلية. تأكد من عدم تفعيل وضع التصفح الخاص ثم أعد المحاولة.<br><br>Local database unavailable (private browsing?).</div>';
    console.warn('boot failed', (e as Error)?.name);
    return;
  }
  const { default: App } = await import('./ui/App');
  createRoot(root).render(<App />);
  document.getElementById('splash')?.remove();
  // طلب التخزين المستمر بصمت حيث يُمنح تلقائياً (تطبيق مثبت)
  requestPersistence().catch(() => undefined);
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !/[?&]nosw/.test(location.search)) {
    const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => undefined);
  }
}
boot();
