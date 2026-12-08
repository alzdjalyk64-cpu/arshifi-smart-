/* عامل الخدمة: العمل دون إنترنت + التذكيرات الدورية حيث يدعمها المتصفح.
   لا يرسل أي بيانات لأي خادم؛ يخزّن ملفات التطبيق نفسها فقط. */
const VERSION = 'arshifi-v1';
const APP_CACHE = `${VERSION}-app`;
const OCR_CACHE = `${VERSION}-ocr`;
const SCOPE = self.registration.scope;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    let files = ['./', 'index.html', 'manifest.webmanifest'];
    try {
      const r = await fetch('precache-manifest.json', { cache: 'no-store' });
      if (r.ok) files = files.concat((await r.json()).files || []);
    } catch (e) { /* أول تحميل دون قائمة */ }
    await Promise.all(files.map(f => cache.add(new Request(f, { cache: 'reload' })).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('arshifi-') && !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isOcr = url => url.pathname.includes('/vendor/tesseract') || url.pathname.includes('/tessdata/');

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const c = await caches.open(APP_CACHE);
        c.put('index.html', res.clone());
        return res;
      } catch {
        return (await caches.match('index.html', { ignoreSearch: true })) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('precache-manifest.json')) return;
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') {
      const c = await caches.open(isOcr(url) ? OCR_CACHE : APP_CACHE);
      c.put(req, res.clone()).catch(() => undefined);
    }
    return res;
  })());
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'precache-ocr') {
    event.waitUntil((async () => {
      try {
        const r = await fetch('precache-manifest.json', { cache: 'no-store' });
        const list = (await r.json()).ocr || [];
        const c = await caches.open(OCR_CACHE);
        await Promise.all(list.map(f => c.add(f).catch(() => undefined)));
      } catch (e) { /* */ }
    })());
  }
});

// ---- التذكيرات الدورية (Chrome أندرويد لتطبيق مثبت) ----
function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('arshifi-smart');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function allFrom(db, store) {
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(store)) return res([]);
    const r = db.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}
async function checkReminders() {
  const db = await openDb();
  const list = await allFrom(db, 'reminders');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayStr = new Date().toISOString().slice(0, 10);
  for (const r of list) {
    if (r.done) continue;
    const d = Math.round((new Date(r.due + 'T00:00:00') - today) / 86400000);
    if (d > r.leadDays) continue;
    if (r.notifiedAt && new Date(r.notifiedAt).toISOString().slice(0, 10) === todayStr) continue;
    await self.registration.showNotification(r.title, {
      body: d < 0 ? `متأخر ${-d} يوم` : d === 0 ? 'اليوم' : `بعد ${d} يوم`,
      icon: 'icons/icon-192.png', badge: 'icons/icon-96.png', tag: r.id, dir: 'rtl', lang: 'ar',
    });
    r.notifiedAt = Date.now();
    await new Promise(res => { const tx = db.transaction('reminders', 'readwrite'); tx.objectStore('reminders').put(r); tx.oncomplete = res; tx.onerror = res; });
  }
}
self.addEventListener('periodicsync', event => {
  if (event.tag === 'arshifi-reminders') event.waitUntil(checkReminders().catch(() => undefined));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { c.navigate(SCOPE + '#/reminders').catch(() => undefined); return c.focus(); } }
    return self.clients.openWindow(SCOPE + '#/reminders');
  })());
});
