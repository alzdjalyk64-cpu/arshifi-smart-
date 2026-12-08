import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  FaArrowRight, FaHouse, FaFolderOpen, FaCamera, FaMagnifyingGlass, FaBell, FaFileLines, FaLock, FaXmark, FaDeleteLeft,
} from 'react-icons/fa6';
import { FolderGlyph } from './icons';
import { closeDialog, dismissToast, goBackSafe, navigate, tr, useDialogs, useRoute, useToasts } from '../store';
import type { DocRecord, Folder } from '../../core/types';
import { getBlob, getFolder, folderName, isFolderLocked } from '../../core/repo';
import { activeReminders } from '../../core/reminders';
import { formatMoney } from '../../core/stats';
import { settings } from '../../core/settings';
import { SHORT_NAMES, SYSTEM_FOLDERS } from '../../core/defaults';
const SYSTEM_NAME: Record<string, string> = Object.fromEntries(SYSTEM_FOLDERS.map(d => [d.key, d.name]));

const BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
export const asset = (p: string) => `${BASE}${p}`;

/** أيقونة المحفظة: مجلد ذهبي برمز داكن (أو دائرة/مربع حسب الاستوديو) */
export function FolderIcon({ icon, color, small, shape: shapeProp }: { icon: string; color?: string; small?: boolean; shape?: string }) {
  const c = color || 'var(--gold)';
  const id = useRef('g' + Math.random().toString(36).slice(2, 8)).current;
  const shape = shapeProp || settings().theme.iconShape || 'folder';
  return (
    <div className={'fold-ico' + (small ? ' small' : '')}>
      <svg className="shape" viewBox={shape === 'folder' ? '0 0 92 68' : '0 0 68 68'} preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff6d0" stopOpacity=".95" />
            <stop offset=".12" stopColor={c} />
            <stop offset="1" stopColor={c} />
          </linearGradient>
          <linearGradient id={id + 's'} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".32" />
          </linearGradient>
        </defs>
        {shape === 'folder' ? (
          <>
            <path d="M6 10a6 6 0 0 1 6-6h20l8 8h40a6 6 0 0 1 6 6v4H6z" fill={c} opacity=".8" />
            <rect x="4" y="16" width="84" height="50" rx="7" fill={`url(#${id})`} />
            <rect x="4" y="16" width="84" height="50" rx="7" fill={`url(#${id}s)`} />
            <rect x="5" y="17" width="82" height="2" rx="1" fill="#fff" opacity=".45" />
          </>
        ) : shape === 'circle' ? (
          <><circle cx="34" cy="34" r="32" fill={`url(#${id})`} /><circle cx="34" cy="34" r="32" fill={`url(#${id}s)`} /></>
        ) : (
          <><rect x="2" y="2" width="64" height="64" rx="16" fill={`url(#${id})`} /><rect x="2" y="2" width="64" height="64" rx="16" fill={`url(#${id}s)`} /></>
        )}
      </svg>
      <span className="glyph"><FolderGlyph name={icon} /></span>
    </div>
  );
}

export function TopBar({ title, back = '/', actions }: { title: string; back?: string | null; actions?: ReactNode }) {
  return (
    <header className="top-bar">
      {back !== null && (
        <button className="icon-btn" aria-label={tr('رجوع', 'Back')} onClick={() => goBackSafe(back)}>
          <FaArrowRight className="flip-rtl" />
        </button>
      )}
      <h1>{title}</h1>
      {actions}
    </header>
  );
}

export function Thumb({ doc }: { doc: DocRecord }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null; let alive = true;
    if (doc.thumbBlob) getBlob(doc.thumbBlob).then(b => { if (b && alive) { u = URL.createObjectURL(b); setUrl(u); } }).catch(() => undefined);
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [doc.thumbBlob]);
  return url ? <img className="thumb" src={url} alt="" loading="lazy" /> : <div className="thumb ph"><FaFileLines /></div>;
}

export function DocCard({ doc, selected, onSelect, selecting, snippet, showFolder }: {
  doc: DocRecord; selected?: boolean; selecting?: boolean; onSelect?: (id: string) => void; snippet?: ReactNode; showFolder?: boolean;
}) {
  const lang = settings().lang;
  const f = getFolder(doc.folderId);
  const date = doc.fields.issueDate || new Date(doc.createdAt).toISOString().slice(0, 10);
  const onClick = (e: React.MouseEvent) => {
    if (selecting && onSelect) { e.preventDefault(); onSelect(doc.id); }
  };
  return (
    <a href={`#/doc/${doc.id}`} className={'doc-card' + (selected ? ' selected' : '')} onClick={onClick}
      onContextMenu={e => { if (onSelect) { e.preventDefault(); onSelect(doc.id); } }}>
      {selecting && <span className="check">{selected ? '✓' : ''}</span>}
      <Thumb doc={doc} />
      <div className="meta">
        <div className="title">{doc.favorite ? '★ ' : ''}{doc.title}</div>
        <div className="sub">
          <span>{date}</span>
          {showFolder && f && <span>{folderName(f, lang)}</span>}
          <span>{doc.pageCount} {tr('صفحة', 'p')}</span>
          {f?.system === 'review' && <span className="pill warn">{tr('قيد المراجعة', 'Review')}</span>}
        </div>
        {snippet && <div className="snippet">{snippet}</div>}
      </div>
      {doc.fields.amount !== undefined && doc.fields.currency && <div className="amt">{formatMoney(doc.fields.amount, doc.fields.currency, lang)}</div>}
    </a>
  );
}

export function FolderTile({ folder, count, onClick, dragProps, className }: { folder: Folder; count: number; onClick?: () => void; dragProps?: Record<string, unknown>; className?: string }) {
  const lang = settings().lang;
  const locked = !!folder.lockHash;
  return (
    <a href={`#/folder/${folder.id}`} className={'tile ' + (className || '')} onClick={e => { if (onClick) { e.preventDefault(); onClick(); } }} {...dragProps}>
      {count > 0 && <span className="count">{count}</span>}
      {locked && <span className="lock"><FaLock /></span>}
      <FolderIcon icon={folder.icon} color={folder.color} />
      <span className="label">{folder.system && SHORT_NAMES[folder.system] && folder.name === SYSTEM_NAME[folder.system] ? SHORT_NAMES[folder.system][lang === 'en' ? 1 : 0] : folderName(folder, lang)}</span>
    </a>
  );
}

export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal onClick={e => e.stopPropagation()}>
        <div className="row between">
          {title ? <h3>{title}</h3> : <span />}
          <button className="icon-btn" aria-label={tr('إغلاق', 'Close')} onClick={onClose}><FaXmark /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} aria-label={label} onChange={e => onChange(e.target.checked)} />
      <span />
    </label>
  );
}

export function Setting({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="setting">
      <div className="txt"><b>{title}</b>{desc && <small>{desc}</small>}</div>
      {children}
    </div>
  );
}

export function Empty({ icon, text, children }: { icon?: ReactNode; text: string; children?: ReactNode }) {
  return <div className="empty">{icon}<div>{text}</div>{children}</div>;
}

export function Signature() {
  return (
    <div className="signature" aria-hidden>
      <img src={asset('brand/logo-abunaif.png')} alt="" draggable={false} />
    </div>
  );
}

export function BottomNav() {
  const r = useRoute();
  const p = r.parts[0] || '';
  const due = activeReminders().length;
  const item = (href: string, key: string, icon: ReactNode, label: string, badge?: number) => (
    <a href={'#' + href} className={p === key ? 'on' : ''}>
      {icon}<span>{label}</span>{!!badge && <span className="badge">{badge}</span>}
    </a>
  );
  if (p === 'camera') return null;
  return (
    <nav className="bottom-nav" aria-label={tr('التنقل', 'Navigation')}>
      {item('/', '', <FaHouse />, tr('الرئيسية', 'Home'))}
      {item('/folders', 'folders', <FaFolderOpen />, tr('المحافظ', 'Folders'))}
      <a href="#/camera" aria-label={tr('تصوير مستند', 'Scan document')}><span className="fab"><FaCamera /></span></a>
      {item('/search', 'search', <FaMagnifyingGlass />, tr('البحث', 'Search'))}
      {item('/reminders', 'reminders', <FaBell />, tr('التنبيهات', 'Alerts'), due)}
    </nav>
  );
}

export function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts" aria-live="polite">
      {list.map(t => (
        <div key={t.id} className={'toast ' + (t.kind || '')}>
          <span>{t.text}</span>
          {t.action && <button onClick={() => { t.action!.run(); dismissToast(t.id); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function Dialogs() {
  const list = useDialogs();
  const d = list[list.length - 1];
  const [val, setVal] = useState('');
  useEffect(() => { setVal(d?.input?.value || ''); }, [d]);
  if (!d) return null;
  const ok = () => closeDialog(d, d.input ? val : true);
  return (
    <div className="overlay" onClick={() => closeDialog(d, null)}>
      <div className="sheet" role="alertdialog" aria-modal onClick={e => e.stopPropagation()}>
        <h3>{d.title}</h3>
        {d.message && <div className="muted" style={{ marginBottom: 10 }}>{d.message}</div>}
        {d.input && (
          <label className="field">
            {d.input.label && <span>{d.input.label}</span>}
            <input className="input" autoFocus type={d.input.type} inputMode={d.input.inputMode} placeholder={d.input.placeholder} value={val}
              onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') ok(); }} />
          </label>
        )}
        {d.options ? (
          <div className="menu-list">
            {d.options.map(o => <button key={o.value} onClick={() => closeDialog(d, o.value)}>{o.label}</button>)}
          </div>
        ) : (
          <div className="actions">
            <button className="btn ghost" onClick={() => closeDialog(d, null)}>{d.cancelText || tr('إلغاء', 'Cancel')}</button>
            <button className={'btn ' + (d.danger ? 'danger' : 'gold')} onClick={ok}>{d.okText || tr('موافق', 'OK')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** لوحة إدخال رمز سري */
export function PinPad({ length = 4, onDone, error }: { length?: number; onDone: (pin: string) => void; error?: number }) {
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);
  useEffect(() => { if (error) { setShake(true); setPin(''); const t = setTimeout(() => setShake(false), 450); return () => clearTimeout(t); } }, [error]);
  const press = (d: string) => {
    if (pin.length >= length) return;
    const n = pin + d;
    setPin(n);
    if (n.length === length) setTimeout(() => { setPin(''); onDone(n); }, 120);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') setPin(p => p.slice(0, -1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="stack" style={{ display: 'grid', justifyItems: 'center', gap: 18 }}>
      <div className={'pin-dots' + (shake ? ' shake' : '')}>{Array.from({ length }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}</div>
      <div className="pin-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} onClick={() => press(d)}>{d}</button>)}
        <span />
        <button onClick={() => press('0')}>0</button>
        <button aria-label="delete" onClick={() => setPin(p => p.slice(0, -1))}><FaDeleteLeft /></button>
      </div>
    </div>
  );
}

export function useFolderGuard(folderId: string | undefined): boolean {
  return !!folderId && isFolderLocked(folderId);
}

export function go(path: string) { navigate(path); }
