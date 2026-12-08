// القفل والتشفير والمصادقة الحيوية (WebAuthn)
import { kvGet, kvSet } from './db';
import {
  b64, deriveKey, generateDataKey, keyFromPrf, makeSecretRecord, randomBytes, unb64, unwrapDataKey, verifySecret, wrapDataKey,
} from './crypto';
import type { SecurityMeta } from './types';

const EMPTY: SecurityMeta = {
  pinHash: null, pinSalt: null, encEnabled: false, wrappedKey: null, wrapSalt: null,
  bioCredId: null, bioWrappedKey: null, bioPrfSalt: null, bioGateOnly: false,
};

let meta: SecurityMeta = EMPTY;
let dataKey: CryptoKey | null = null;
let unlocked = true;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());
export const onSecurity = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };

export async function loadSecurity(): Promise<SecurityMeta> {
  meta = { ...EMPTY, ...((await kvGet<SecurityMeta>('security')) || {}) };
  unlocked = !meta.pinHash;
  return meta;
}
async function save() { await kvSet('security', meta); emit(); }

export const securityMeta = () => meta;
export const isLocked = () => !unlocked;
export const hasPin = () => !!meta.pinHash;
export const encryptionOn = () => meta.encEnabled;
export const sessionKey = () => (meta.encEnabled ? dataKey : null);
/** مفتاح القراءة: متاح ما دام هناك مفتاح مغلّف (حتى أثناء ترحيل غير مكتمل) */
export const readKey = () => dataKey;

export async function setPin(newPin: string, oldPin?: string): Promise<void> {
  if (meta.pinHash) {
    if (!oldPin || !(await verifySecret(oldPin, meta.pinHash))) throw new Error('bad-pin');
  }
  meta.pinHash = await makeSecretRecord(newPin);
  if (meta.wrappedKey && dataKey) {
    const salt = randomBytes(16);
    meta.wrapSalt = b64(salt);
    meta.wrappedKey = await wrapDataKey(dataKey, await deriveKey(newPin, salt));
  }
  unlocked = true;
  await save();
}

export async function removePin(pin: string): Promise<void> {
  if (!meta.pinHash || !(await verifySecret(pin, meta.pinHash))) throw new Error('bad-pin');
  if (meta.encEnabled) throw new Error('disable-encryption-first');
  meta.pinHash = null; meta.bioCredId = null; meta.bioWrappedKey = null; meta.bioGateOnly = false;
  unlocked = true;
  await save();
}

export async function unlockWithPin(pin: string): Promise<boolean> {
  if (!meta.pinHash) { unlocked = true; emit(); return true; }
  if (!(await verifySecret(pin, meta.pinHash))) return false;
  if (meta.wrappedKey && meta.wrapSalt) {
    dataKey = await unwrapDataKey(meta.wrappedKey, await deriveKey(pin, unb64(meta.wrapSalt)));
  }
  unlocked = true; emit();
  return true;
}

export function lockNow() {
  if (!meta.pinHash) return;
  unlocked = false;
  dataKey = null;
  emit();
}

/** تفعيل التشفير: يُنشأ مفتاح بيانات عشوائي ويُغلّف بمفتاح مشتق من الرمز السري */
export async function prepareEncryption(pin: string): Promise<CryptoKey> {
  if (!meta.pinHash || !(await verifySecret(pin, meta.pinHash))) throw new Error('bad-pin');
  const dek = await generateDataKey();
  const salt = randomBytes(16);
  meta.wrapSalt = b64(salt);
  meta.wrappedKey = await wrapDataKey(dek, await deriveKey(pin, salt));
  dataKey = dek;
  await save();
  return dek;
}
export async function commitEncryption(dek: CryptoKey) {
  dataKey = dek; meta.encEnabled = true;
  if (meta.bioCredId && !meta.bioWrappedKey) { meta.bioCredId = null; meta.bioGateOnly = false; }
  await save();
}
export async function commitDecryption() {
  meta.encEnabled = false; meta.wrappedKey = null; meta.wrapSalt = null; meta.bioWrappedKey = null;
  dataKey = null;
  await save();
}

// ---- المصادقة الحيوية (بصمة الوجه / الإصبع) عبر WebAuthn ----
export function bioSupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && window.isSecureContext;
}
export async function bioAvailable(): Promise<boolean> {
  if (!bioSupported()) return false;
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

interface PrfResults { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } }

export async function registerBiometric(): Promise<'prf' | 'gate'> {
  if (!meta.pinHash) throw new Error('need-pin');
  const salt = randomBytes(32);
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'أرشيفي الذكي' },
      user: { id: randomBytes(16) as BufferSource, name: 'arshifi-local', displayName: 'أرشيفي الذكي' },
      challenge: randomBytes(32) as BufferSource,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('cancelled');
  const ext = cred.getClientExtensionResults() as PrfResults;
  meta.bioCredId = b64(cred.rawId);
  meta.bioPrfSalt = b64(salt);
  let prf = ext.prf?.results?.first;
  if (ext.prf?.enabled && !prf) prf = await bioAssert();
  if (prf) {
    meta.bioGateOnly = false;
    if (meta.encEnabled && dataKey) meta.bioWrappedKey = await wrapDataKey(dataKey, await keyFromPrf(prf));
    await save();
    return 'prf';
  }
  if (meta.encEnabled) {
    meta.bioCredId = null; meta.bioPrfSalt = null;
    await save();
    throw new Error('prf-unsupported');
  }
  meta.bioGateOnly = true;
  await save();
  return 'gate';
}

async function bioAssert(): Promise<ArrayBuffer | undefined> {
  if (!meta.bioCredId) throw new Error('no-bio');
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomBytes(32) as BufferSource,
      allowCredentials: [{ type: 'public-key', id: unb64(meta.bioCredId) as BufferSource }],
      userVerification: 'required',
      timeout: 60000,
      extensions: meta.bioPrfSalt ? ({ prf: { eval: { first: unb64(meta.bioPrfSalt) } } } as AuthenticationExtensionsClientInputs) : undefined,
    },
  })) as PublicKeyCredential | null;
  if (!assertion) throw new Error('cancelled');
  const ext = assertion.getClientExtensionResults() as PrfResults;
  return ext.prf?.results?.first;
}

export async function unlockWithBiometric(): Promise<boolean> {
  const prf = await bioAssert();
  if (meta.encEnabled) {
    if (!prf || !meta.bioWrappedKey) return false;
    dataKey = await unwrapDataKey(meta.bioWrappedKey, await keyFromPrf(prf));
  }
  unlocked = true; emit();
  return true;
}

export async function removeBiometric() {
  meta.bioCredId = null; meta.bioWrappedKey = null; meta.bioPrfSalt = null; meta.bioGateOnly = false;
  await save();
}

/** بعد تفعيل التشفير مع بصمة مسجلة تدعم PRF: إعادة تغليف المفتاح */
export async function rewrapBiometric(): Promise<void> {
  if (!meta.bioCredId || !dataKey) return;
  const prf = await bioAssert();
  if (prf) { meta.bioWrappedKey = await wrapDataKey(dataKey, await keyFromPrf(prf)); await save(); }
}
