import { kvGet, kvSet } from './db';
import type { AppSettings, ThemeSettings } from './types';

export const ROYAL_THEME: ThemeSettings = {
  mode: 'dark',
  bg: '#0a1022',
  bgImage: null,
  bgBrightness: 1,
  bgDim: 0.45,
  bgBlur: 0,
  bgZoom: 1,
  bgPosX: 50,
  bgPosY: 50,
  primary: '#D4AF37',
  secondary: '#F3D98B',
  border: '#B8923A',
  iconColor: '#1a1408',
  iconShape: 'folder',
  iconSize: 1,
  fontScale: 1,
  font: 'cairo',
};

export const DEFAULT_SETTINGS: AppSettings = {
  lang: 'ar',
  theme: ROYAL_THEME,
  quality: 'high',
  pageSize: 'auto',
  colorMode: 'color',
  autoCrop: true,
  enhance: true,
  keepOriginal: false,
  searchablePdf: true,
  reviewThreshold: 0.42,
  importBatch: 4,
  ignoreScreenshots: false,
  trashDays: 30,
  autoLockMin: 5,
  reminderLeadDays: 14,
  voiceConsent: false,
  statsEnabled: true,
  autoReminders: true,
  showDecor: true,
};

let current: AppSettings = DEFAULT_SETTINGS;
const listeners = new Set<(s: AppSettings) => void>();

export async function loadSettings(): Promise<AppSettings> {
  const s = await kvGet<Partial<AppSettings>>('settings');
  current = { ...DEFAULT_SETTINGS, ...(s || {}), theme: { ...ROYAL_THEME, ...(s?.theme || {}) } };
  return current;
}
export function settings(): AppSettings { return current; }
export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  current = { ...current, ...patch, theme: { ...current.theme, ...(patch.theme || {}) } };
  await kvSet('settings', current);
  listeners.forEach(f => f(current));
  return current;
}
export function onSettings(fn: (s: AppSettings) => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }

export const QUALITY_PRESETS: Record<string, { jpeg: number; maxSide: number }> = {
  original: { jpeg: 0.97, maxSide: 0 },
  high: { jpeg: 0.9, maxSide: 0 },
  medium: { jpeg: 0.8, maxSide: 2200 },
};
