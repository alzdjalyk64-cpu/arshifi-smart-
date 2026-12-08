import { useCallback, useEffect, useState } from 'react';
import { FaFingerprint } from 'react-icons/fa6';
import { BottomNav, Dialogs, PinPad, Toasts, asset } from './components/common';
import { toast, tr, useDataVersion, useIdle, useRoute, useSettings } from './store';
import { applyTheme } from './theme';
import { isLocked, lockNow, securityMeta, unlockWithBiometric, unlockWithPin, hasPin } from '../core/security';
import { purgeExpiredTrash, reloadDocs, relockFolders } from '../core/repo';
import { notifyDue } from '../core/reminders';
import { nearQuota } from '../core/storage';
import Home from './pages/Home';
import Folders from './pages/Folders';
import FolderView from './pages/FolderView';
import DocView from './pages/DocView';
import Search from './pages/Search';
import Import from './pages/Import';
import Camera from './pages/Camera';
import Reminders from './pages/Reminders';
import Trash from './pages/Trash';
import Stats from './pages/Stats';
import Settings from './pages/Settings';
import Studio from './pages/Studio';

export default function App() {
  const s = useSettings();
  useDataVersion();
  const route = useRoute();
  const locked = isLocked();

  useEffect(() => { applyTheme(s.theme); }, [s.theme]);
  useEffect(() => {
    document.documentElement.lang = s.lang;
    document.documentElement.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = tr('أرشيفي الذكي', 'My Smart Archive');
  }, [s.lang]);

  useEffect(() => {
    if (locked) return;
    purgeExpiredTrash(s.trashDays).catch(() => undefined);
    notifyDue().catch(() => undefined);
    nearQuota().then(n => n && toast(tr('مساحة التخزين على وشك النفاد — أنشئ نسخة احتياطية', 'Storage almost full — create a backup'), { kind: 'warn' }));
  }, [locked]);

  const onIdle = useCallback(() => { if (hasPin()) { lockNow(); relockFolders(); } }, []);
  useIdle(hasPin() ? s.autoLockMin : 0, onIdle);

  if (locked) return <><div className={'app-bg' + (s.theme.bgImage ? ' has-image' : '')} /><LockScreen /><Toasts /></>;

  const p = route.parts[0] || '';
  let page;
  switch (p) {
    case 'folders': page = <Folders />; break;
    case 'folder': page = <FolderView key={route.parts[1]} />; break;
    case 'doc': page = <DocView key={route.parts[1]} />; break;
    case 'search': page = <Search />; break;
    case 'import': page = <Import />; break;
    case 'camera': page = <Camera key={route.query.toString()} />; break;
    case 'reminders': page = <Reminders />; break;
    case 'trash': page = <Trash />; break;
    case 'stats': page = <Stats />; break;
    case 'settings': page = <Settings key={route.parts[1] || ''} />; break;
    case 'studio': page = <Studio />; break;
    default: page = <Home />;
  }
  return (
    <>
      <div className={'app-bg' + (s.theme.bgImage ? ' has-image' : '')} />
      <main>{page}</main>
      <BottomNav />
      <Toasts />
      <Dialogs />
    </>
  );
}

function LockScreen() {
  const [err, setErr] = useState(0);
  const [busy, setBusy] = useState(false);
  const meta = securityMeta();
  const done = async () => { await reloadDocs(); };
  const bio = async () => {
    try { if (await unlockWithBiometric()) await done(); else toast(tr('تعذر الفتح بالبصمة؛ استخدم الرمز', 'Biometric unlock failed; use PIN'), { kind: 'warn' }); }
    catch { /* أُلغي */ }
  };
  useEffect(() => { if (meta.bioCredId) bio(); }, []);
  return (
    <div className="lock-screen">
      <img className="logo" src={asset('brand/logo-abunaif.png')} alt="" />
      <h2 className="app-title" style={{ fontSize: '2rem' }}>{tr('أرشيفي الذكي', 'My Smart Archive')}</h2>
      <p className="muted">{tr('أدخل الرمز السري', 'Enter your PIN')}</p>
      {busy ? <span className="spinner" /> : (
        <PinPad error={err} onDone={async pin => {
          setBusy(true);
          const ok = await unlockWithPin(pin).catch(() => false);
          setBusy(false);
          if (ok) await done(); else setErr(e => e + 1);
        }} />
      )}
      {meta.bioCredId && <button className="btn" onClick={bio}><FaFingerprint /> {tr('الفتح بالبصمة', 'Unlock with biometrics')}</button>}
    </div>
  );
}
