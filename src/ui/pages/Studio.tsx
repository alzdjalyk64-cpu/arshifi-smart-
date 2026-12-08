import { useEffect, useRef, useState } from 'react';
import { FaImage, FaRotateLeft, FaCheck, FaXmark, FaCamera } from 'react-icons/fa6';
import { FolderIcon, TopBar, Setting, asset } from '../components/common';
import { confirmDialog, toast, tr, useSettings } from '../store';
import { ROYAL_THEME, updateSettings } from '../../core/settings';
import { del } from '../../core/db';
import { putBlob, getBlob } from '../../core/repo';
import { FONTS, applyTheme, ensureFont, previewBgUrl } from '../theme';
import { decodeImage, encodeJpeg } from '../../core/imaging/client';
import type { ThemeSettings } from '../../core/types';

export default function Studio() {
  const s = useSettings();
  const [draft, setDraft] = useState<ThemeSettings>(s.theme);
  const [pendingBg, setPendingBg] = useState<Blob | null | undefined>(undefined); // undefined = بدون تغيير، null = إزالة
  const [bgUrl, setBgUrl] = useState<string | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(s.theme) || pendingBg !== undefined;

  // معاينة حية على لوحة المعاينة فقط
  useEffect(() => { if (preview.current) applyTheme({ ...draft, bgImage: null }, preview.current).then(() => previewBgUrl(bgUrl, preview.current!)); }, [draft, bgUrl]);
  useEffect(() => {
    let u: string | null = null;
    if (pendingBg) { u = URL.createObjectURL(pendingBg); setBgUrl(u); }
    else if (pendingBg === null) setBgUrl(null);
    else if (s.theme.bgImage) getBlob(s.theme.bgImage).then(b => { if (b) { u = URL.createObjectURL(b); setBgUrl(u); } }).catch(() => undefined);
    else setBgUrl(null);
    return () => { const x = u; if (x) setTimeout(() => URL.revokeObjectURL(x), 3000); };
  }, [pendingBg, s.theme.bgImage]);

  const set = <K extends keyof ThemeSettings>(k: K, v: ThemeSettings[K]) => setDraft(d => ({ ...d, [k]: v }));

  const pickImage = async (f: File) => {
    try {
      // تصغير الخلفية إلى 2560 بكسل لتوفير المساحة
      const raw = await decodeImage(f, 2560 * 2560);
      const { blob } = await encodeJpeg(raw.data, raw.width, raw.height, 0.88, 2560);
      setPendingBg(blob);
      if (draft.bgDim < 0.2) set('bgDim', 0.45);
    } catch { toast(tr('تعذر قراءة الصورة', 'Could not read the image'), { kind: 'err' }); }
  };

  const apply = async () => {
    let theme = { ...draft };
    if (pendingBg !== undefined) {
      if (s.theme.bgImage) await del('blobs', s.theme.bgImage).catch(() => undefined);
      theme.bgImage = pendingBg ? await putBlob(pendingBg) : null;
    }
    await ensureFont(theme.font);
    await updateSettings({ theme });
    await applyTheme(theme);
    setPendingBg(undefined);
    setDraft(theme);
    toast(tr('طُبّق التصميم على كامل التطبيق', 'Design applied to the whole app'), { kind: 'ok' });
  };

  const restoreRoyal = async () => {
    if (!(await confirmDialog(tr('استعادة التصميم الملكي الأصلي؟', 'Restore the original royal design?')))) return;
    if (s.theme.bgImage) await del('blobs', s.theme.bgImage).catch(() => undefined);
    await updateSettings({ theme: ROYAL_THEME });
    await applyTheme(ROYAL_THEME);
    setDraft(ROYAL_THEME); setPendingBg(undefined);
    toast(tr('تمت استعادة التصميم الملكي', 'Royal design restored'), { kind: 'ok' });
  };

  const range = (k: keyof ThemeSettings, min: number, max: number, step: number, label: string, fmt?: (v: number) => string) => (
    <label className="field"><span>{label}: <b>{fmt ? fmt(draft[k] as number) : String(draft[k])}</b></span>
      <input type="range" min={min} max={max} step={step} value={draft[k] as number} onChange={e => set(k, +e.target.value as never)} />
    </label>
  );
  const color = (k: keyof ThemeSettings, label: string) => (
    <Setting title={label}><input type="color" value={draft[k] as string} onChange={e => set(k, e.target.value as never)} /></Setting>
  );

  return (
    <div className="page">
      <TopBar title={tr('استوديو التصميم', 'Design studio')} back="/settings" />
      <div ref={preview} className="studio-preview" style={{ position: 'sticky', top: 'calc(64px + var(--safe-t))', zIndex: 10 }}>
        <div className={'app-bg' + (bgUrl ? ' has-image' : '')} />
        <div className="inner">
          <div style={{ textAlign: 'center' }}>
            <img src={asset('brand/emblem.png')} alt="" style={{ width: 70 }} />
            <div className="app-title" style={{ fontSize: '1.7rem' }}>{tr('أرشيفي الذكي', 'My Smart Archive')}</div>
          </div>
          <button className="btn gold block small" style={{ marginTop: 6 }}><FaImage /> {tr('استيراد الصور بذكاء', 'Smart import')}</button>
          <div className="grid" style={{ marginTop: 10, gap: 8 }}>
            {[['bolt', tr('الكهرباء', 'Power')], ['droplet', tr('المياه', 'Water')], ['car', tr('السيارات', 'Cars')]].map(([i, l]) => (
              <div key={i} className="tile" style={{ minHeight: 92, padding: 8 }}><FolderIcon icon={i} color={draft.primary} small shape={draft.iconShape} /><span className="label" style={{ fontSize: '.8rem' }}>{l}</span></div>
            ))}
          </div>
        </div>
      </div>
      <p className="muted small" style={{ textAlign: 'center' }}>{tr('معاينة — التغييرات لا تُطبّق حتى تضغط «تطبيق»', 'Preview — changes apply only when you tap “Apply”')}</p>

      <div className="card">
        <h3>{tr('الخلفية', 'Background')}</h3>
        <Setting title={tr('النمط', 'Mode')}>
          <div className="seg">
            <button className={draft.mode === 'dark' ? 'on' : ''} onClick={() => setDraft(d => ({ ...d, mode: 'dark', bg: d.mode === 'dark' ? d.bg : '#0a1022' }))}>{tr('داكن', 'Dark')}</button>
            <button className={draft.mode === 'light' ? 'on' : ''} onClick={() => setDraft(d => ({ ...d, mode: 'light', bg: d.mode === 'light' ? d.bg : '#f4ecd8' }))}>{tr('فاتح', 'Light')}</button>
          </div>
        </Setting>
        {color('bg', tr('لون الخلفية', 'Background colour'))}
        <div className="row wrap">
          <button className="btn small" onClick={() => fileRef.current?.click()}><FaCamera /> {tr('رفع صورة خلفية من جهازك', 'Upload background photo')}</button>
          {(bgUrl) && <button className="btn small danger" onClick={() => setPendingBg(null)}><FaXmark /> {tr('إزالة الصورة', 'Remove photo')}</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden-input" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) pickImage(f); }} />
        </div>
        {bgUrl && (
          <div style={{ marginTop: 10 }}>
            {range('bgBrightness', 0.3, 1.5, 0.05, tr('السطوع', 'Brightness'), v => `${Math.round(v * 100)}%`)}
            {range('bgDim', 0, 0.9, 0.05, tr('التعتيم', 'Dimming'), v => `${Math.round(v * 100)}%`)}
            {range('bgBlur', 0, 20, 1, tr('الضبابية', 'Blur'), v => `${v}px`)}
            {range('bgZoom', 1, 3, 0.05, tr('التكبير', 'Zoom'), v => `${Math.round(v * 100)}%`)}
            {range('bgPosX', 0, 100, 1, tr('الموضع الأفقي', 'Horizontal position'), v => `${v}%`)}
            {range('bgPosY', 0, 100, 1, tr('الموضع العمودي', 'Vertical position'), v => `${v}%`)}
          </div>
        )}
      </div>

      <div className="card">
        <h3>{tr('الألوان', 'Colours')}</h3>
        {color('primary', tr('اللون الرئيسي', 'Primary colour'))}
        {color('secondary', tr('اللون الثانوي', 'Secondary colour'))}
        {color('border', tr('لون الإطارات', 'Border colour'))}
        {color('iconColor', tr('لون رموز الأيقونات', 'Icon glyph colour'))}
      </div>

      <div className="card">
        <h3>{tr('الأيقونات', 'Icons')}</h3>
        <Setting title={tr('شكل الأيقونات', 'Icon shape')}>
          <div className="seg">
            {([['folder', tr('مجلد', 'Folder')], ['circle', tr('دائرة', 'Circle')], ['square', tr('مربع', 'Square')]] as const).map(([v, l]) => (
              <button key={v} className={draft.iconShape === v ? 'on' : ''} onClick={() => set('iconShape', v)}>{l}</button>
            ))}
          </div>
        </Setting>
        {range('iconSize', 0.8, 1.4, 0.05, tr('حجم الأيقونات', 'Icon size'), v => `${Math.round(v * 100)}%`)}
      </div>

      <div className="card">
        <h3>{tr('الخط', 'Font')}</h3>
        {range('fontScale', 0.85, 1.3, 0.05, tr('حجم الخط', 'Font size'), v => `${Math.round(v * 100)}%`)}
        <select className="input" value={draft.font} onChange={async e => { await ensureFont(e.target.value); set('font', e.target.value); }}>
          {FONTS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
      </div>

      <div className="card" style={{ position: 'sticky', bottom: 'calc(var(--nav-h) + 10px)', zIndex: 5 }}>
        <div className="row wrap">
          <button className="btn gold" style={{ flex: 2 }} disabled={!dirty} onClick={apply}><FaCheck /> {tr('تطبيق على كامل التطبيق', 'Apply to whole app')}</button>
          <button className="btn ghost" style={{ flex: 1 }} disabled={!dirty} onClick={() => { setDraft(s.theme); setPendingBg(undefined); }}>{tr('إلغاء', 'Discard')}</button>
        </div>
        <button className="btn block small" style={{ marginTop: 8 }} onClick={restoreRoyal}><FaRotateLeft /> {tr('استعادة التصميم الملكي الأصلي', 'Restore original royal design')}</button>
      </div>
      <p className="muted small" style={{ textAlign: 'center' }}>{tr('شعار الهوية «أبو نايف» ثابت ولا يمكن تغييره.', 'The “Abu Naif” identity logo is fixed and cannot be changed.')}</p>
    </div>
  );
}
