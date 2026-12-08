// التشفير: Web Crypto API فقط (AES-GCM 256 + PBKDF2-SHA256). لا تُحفظ أي كلمة مرور كنص مكشوف.

const PBKDF2_ITER = 310_000;

export function uid(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Date.now().toString(36) + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

export function b64(buf: ArrayBuffer | Uint8Array): string {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return Array.from(new Uint8Array(h), x => x.toString(16).padStart(2, '0')).join('');
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function deriveKey(secret: string, salt: Uint8Array, usage: KeyUsage[] = ['encrypt', 'decrypt'], iter = PBKDF2_ITER): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, usage,
  );
}

/** تجزئة تحقق للرمز السري (لا يمكن عكسها) */
export async function hashSecret(secret: string, saltB64?: string): Promise<{ hash: string; salt: string }> {
  const salt = saltB64 ? unb64(saltB64) : randomBytes(16);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITER, hash: 'SHA-256' }, base, 256);
  return { hash: b64(bits), salt: b64(salt) };
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  // الصيغة المخزنة: salt$hash
  const [salt, hash] = stored.split('$');
  if (!salt || !hash) return false;
  const r = await hashSecret(secret, salt);
  return timingSafeEqual(r.hash, hash);
}
export async function makeSecretRecord(secret: string): Promise<string> {
  const r = await hashSecret(secret);
  return `${r.salt}$${r.hash}`;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function aesEncrypt(key: CryptoKey, data: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, data as BufferSource));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv, 0); out.set(ct, 12);
  return out;
}

export async function aesDecrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const iv = data.subarray(0, 12);
  const ct = data.subarray(12);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, ct as BufferSource));
}

export async function generateDataKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapDataKey(dek: CryptoKey, kek: CryptoKey): Promise<string> {
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', dek));
  return b64(await aesEncrypt(kek, raw));
}

export async function unwrapDataKey(wrapped: string, kek: CryptoKey): Promise<CryptoKey> {
  const raw = await aesDecrypt(kek, unb64(wrapped));
  return crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

export async function encryptString(key: CryptoKey, s: string): Promise<string> {
  return b64(await aesEncrypt(key, new TextEncoder().encode(s)));
}
export async function decryptString(key: CryptoKey, s: string): Promise<string> {
  return new TextDecoder().decode(await aesDecrypt(key, unb64(s)));
}

/** مفتاح من مخرجات WebAuthn PRF (32 بايت) عبر HKDF */
export async function keyFromPrf(prf: ArrayBuffer): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('arshifi-bio'), info: new TextEncoder().encode('kek') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

// ---- تنسيق ملف مشفر بكلمة مرور (للنسخ الاحتياطي) ----
const MAGIC = new TextEncoder().encode('ARSHIFI-ENC1');

export async function encryptWithPassword(data: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  const ct = await aesEncrypt(key, data);
  const out = new Uint8Array(MAGIC.length + 16 + ct.length);
  out.set(MAGIC, 0); out.set(salt, MAGIC.length); out.set(ct, MAGIC.length + 16);
  return out;
}

export function isPasswordEncrypted(data: Uint8Array): boolean {
  if (data.length < MAGIC.length) return false;
  for (let i = 0; i < MAGIC.length; i++) if (data[i] !== MAGIC[i]) return false;
  return true;
}

export async function decryptWithPassword(data: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = data.subarray(MAGIC.length, MAGIC.length + 16);
  const key = await deriveKey(password, salt);
  return aesDecrypt(key, data.subarray(MAGIC.length + 16));
}
