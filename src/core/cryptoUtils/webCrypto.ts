/**
 * 对称加解密与 SHA-256 工具（优先原生 Web Crypto API，回退 crypto-js）
 *
 * 密文前缀：
 *   "W:..." → WebCrypto AES-GCM
 *   "C:..." → crypto-js AES
 *   无前缀  → 尝试 crypto-js 解密
 */

import CryptoJS from 'crypto-js/core';
import 'crypto-js/aes';
import 'crypto-js/sha256';

function str2buf(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function buf2str(buf: ArrayBuffer): string {
  return new TextDecoder().decode(buf);
}

function buf2base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base642buf(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const DEFAULT_ITERATIONS = 100000;
const FIXED_SALT = new Uint8Array([
  0x54, 0x68, 0x65, 0x6c, 0x69, 0x6e, 0x67, 0x2d,
  0x57, 0x65, 0x62, 0x43, 0x72, 0x79, 0x70, 0x74
]);

async function deriveKey(secret: string): Promise<CryptoKey> {
  const subtle = crypto.subtle as any;
  const keyMaterial = await subtle.importKey('raw', str2buf(secret), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: FIXED_SALT, iterations: DEFAULT_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function wcEncrypt(plainText: string, secret: string): Promise<string> {
  const key = await deriveKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf: ArrayBuffer = await (crypto.subtle as any).encrypt(
    { name: 'AES-GCM', iv },
    key,
    str2buf(plainText)
  );
  const combined = new Uint8Array(12 + cipherBuf.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(cipherBuf), 12);
  return `W:${buf2base64(combined.buffer)}`;
}

async function wcDecrypt(cipherText: string, secret: string): Promise<string> {
  const raw = cipherText.startsWith('W:') ? cipherText.slice(2) : cipherText;
  const combined = base642buf(raw);
  const iv = combined.slice(0, 12);
  const data = combined.slice(12);
  const key = await deriveKey(secret);
  const plainBuf: ArrayBuffer = await (crypto.subtle as any).decrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );
  return buf2str(plainBuf);
}

function cjsEncrypt(plainText: string, secret: string): string {
  return `C:${CryptoJS.AES.encrypt(plainText, secret).toString()}`;
}

function cjsDecrypt(cipherText: string, secret: string): string {
  const raw = cipherText.startsWith('C:') ? cipherText.slice(2) : cipherText;
  return CryptoJS.AES.decrypt(raw, secret).toString(CryptoJS.enc.Utf8);
}

export async function encrypt(
  plainText: string,
  secret: string,
  useCryptoJS?: boolean
): Promise<string> {
  if (useCryptoJS) return cjsEncrypt(plainText, secret);
  return wcEncrypt(plainText, secret);
}

export async function decrypt(cipherText: string, secret: string): Promise<string> {
  if (!cipherText) return '';
  if (cipherText.startsWith('W:')) return wcDecrypt(cipherText, secret);
  if (cipherText.startsWith('C:')) return cjsDecrypt(cipherText, secret);
  return cjsDecrypt(cipherText, secret);
}

export function isSupported(): boolean {
  return !!(typeof crypto !== 'undefined' && crypto.subtle);
}

function buf2hex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function arrayBufferToWordArray(buffer: ArrayBuffer): CryptoJS.lib.WordArray {
  const u8 = new Uint8Array(buffer);
  const words: number[] = [];
  for (let i = 0; i < u8.length; i += 4) {
    words.push(
      (((u8[i] << 24) | ((u8[i + 1] ?? 0) << 16) | ((u8[i + 2] ?? 0) << 8) | (u8[i + 3] ?? 0)) >>> 0)
    );
  }
  return CryptoJS.lib.WordArray.create(words, u8.length);
}

function viewToArrayBuffer(view: ArrayBufferView): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return copy.buffer;
}

async function toArrayBuffer(data: ArrayBuffer | ArrayBufferView | Blob | string): Promise<ArrayBuffer> {
  if (typeof data === 'string') {
    return viewToArrayBuffer(new TextEncoder().encode(data));
  }
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    return data.arrayBuffer();
  }
  if (ArrayBuffer.isView(data)) {
    return viewToArrayBuffer(data);
  }
  return data instanceof ArrayBuffer ? data : (data as any).arrayBuffer();
}

export async function sha256Hex(
  data: ArrayBuffer | ArrayBufferView | Blob | string
): Promise<string> {
  const buffer = await toArrayBuffer(data);
  if (isSupported()) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return buf2hex(digest);
  }
  return CryptoJS.SHA256(arrayBufferToWordArray(buffer)).toString(CryptoJS.enc.Hex);
}

export const webCrypto = { encrypt, decrypt, isSupported, sha256Hex };
export default webCrypto;
