// تطبيق الهوية البصرية على كامل التطبيق عبر متغيرات CSS
import type { ThemeSettings } from '../core/types';
import { getBlob } from '../core/repo';

export const FONTS: Array<{ key: string; label: string; family: string; load?: () => Promise<unknown> }> = [
  { key: 'cairo', label: 'Cairo', family: "'Cairo'" },
  { key: 'tajawal', label: 'Tajawal', family: "'Tajawal'", load: () => Promise.all([import('@fontsource/tajawal/400.css'), import('@fontsource/tajawal/700.css')]) },
  { key: 'almarai', label: 'Almarai', family: "'Almarai'", load: () => Promise.all([import('@fontsource/almarai/400.css'), import('@fontsource/almarai/700.css')]) },
  { key: 'plex', label: 'IBM Plex Sans Arabic', family: "'IBM Plex Sans Arabic'", load: () => Promise.all([import('@fontsource/ibm-plex-sans-arabic/400.css'), import('@fontsource/ibm-plex-sans-arabic/700.css')]) },
  { key: 'noto', label: 'Noto Sans Arabic', family: "'Noto Sans Arabic'", load: () => Promise.all([import('@fontsource/noto-sans-arabic/400.css'), import('@fontsource/noto-sans-arabic/700.css')]) },
  { key: 'readex', label: 'Readex Pro', family: "'Readex Pro'", load: () => Promise.all([import('@fontsource/readex-pro/400.css'), import('@fontsource/readex-pro/700.css')]) },
  { key: 'alexandria', label: 'Alexandria', family: "'Alexandria'", load: () => Promise.all([import('@fontsource/alexandria/400.css'), import('@fontsource/alexandria/700.css')]) },
  { key: 'system', label: 'خط النظام / System', family: 'system-ui, -apple-system, "Segoe UI", Tahoma' },
];

const loaded = new Set<string>(['cairo', 'system']);
export async function ensureFont(key: string) {
  const f = FONTS.find(x => x.key === key);
  if (!f || loaded.has(key) || !f.load) return;
  try { await f.load(); loaded.add(key); } catch { /* بدون إنترنت قبل التخزين: يستخدم البديل */ }
}

function hexToRgb(h: string): [number, number, number] {
  const m = h.replace('#', '');
  const v = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((x, i) => Math.round(x + (B[i] - x) * t)).join(',')})`;
}

let bgUrl: string | null = null;
let bgUrlFor: string | null = null;

export async function applyTheme(t: ThemeSettings, target: HTMLElement = document.documentElement) {
  const r = target.style;
  const light = t.mode === 'light';
  r.setProperty('--bg', t.bg);
  r.setProperty('--gold', t.primary);
  r.setProperty('--gold-2', t.secondary);
  r.setProperty('--gold-deep', mix(t.primary, '#000000', 0.35));
  r.setProperty('--border', t.border);
  r.setProperty('--icon-ink', t.iconColor);
  r.setProperty('--icon-scale', String(t.iconSize));
  r.setProperty('--font-scale', String(t.fontScale));
  r.setProperty('--text', light ? '#1d1a14' : '#f5efe0');
  r.setProperty('--text-dim', light ? '#5e5644' : '#b8ae96');
  r.setProperty('--surface', light ? 'rgba(255,255,255,0.72)' : 'rgba(14,22,44,0.72)');
  r.setProperty('--surface-2', light ? 'rgba(255,252,244,0.9)' : 'rgba(20,30,58,0.86)');
  r.setProperty('--sheet', light ? '#fbf7ec' : mix(t.bg, '#000000', 0.15));
  r.setProperty('--glow', light ? 'rgba(160,120,20,0.18)' : 'rgba(212,175,55,0.22)');
  r.setProperty('--bg-dim', String(t.bgDim));
  r.setProperty('--bg-blur', `${t.bgBlur}px`);
  r.setProperty('--bg-bright', String(t.bgBrightness));
  r.setProperty('--bg-zoom', String(t.bgZoom));
  r.setProperty('--bg-pos', `${t.bgPosX}% ${t.bgPosY}%`);
  target.dataset.mode = t.mode;
  target.dataset.iconShape = t.iconShape;
  const font = FONTS.find(f => f.key === t.font) || FONTS[0];
  void ensureFont(font.key);
  r.setProperty('--font', `${font.family}, 'Cairo', system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif`);
  if (t.bgImage) {
    if (bgUrlFor !== t.bgImage) {
      try {
        const b = await getBlob(t.bgImage);
        const old = bgUrl; if (old) setTimeout(() => URL.revokeObjectURL(old), 3000);
        bgUrl = b ? URL.createObjectURL(b) : null; bgUrlFor = t.bgImage;
      } catch { bgUrl = null; }
    }
    r.setProperty('--bg-image', bgUrl ? `url("${bgUrl}")` : 'none');
  } else r.setProperty('--bg-image', 'none');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && target === document.documentElement) meta.setAttribute('content', t.bg);
}

/** معاينة صورة خلفية غير محفوظة بعد */
export function previewBgUrl(url: string | null, target: HTMLElement) {
  target.style.setProperty('--bg-image', url ? `url("${url}")` : 'none');
}
