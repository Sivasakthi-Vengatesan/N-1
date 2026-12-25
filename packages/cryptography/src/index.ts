import { canonicalJson } from '@n1/shared';

function getSubtle(): SubtleCrypto {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Web Crypto API subtle interface is unavailable in this environment.');
  }
  return cryptoObj.subtle;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export async function sha256Digest(value: unknown): Promise<string> {
  const text = typeof value === 'string' ? value : canonicalJson(value);
  const data = new TextEncoder().encode(text);
  const hash = await getSubtle().digest('SHA-256', data);
  return `sha256:${bytesToHex(new Uint8Array(hash))}`;
}

export interface SigningKeyPair {
  publicKeyId: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicJwk: JsonWebKey;
}

export async function generateSigningKeyPair(publicKeyId: string): Promise<SigningKeyPair> {
  const subtle = getSubtle();
  const keyPair = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const publicJwk = await subtle.exportKey('jwk', keyPair.publicKey);
  return {
    publicKeyId,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    publicJwk,
  };
}

export async function importPublicJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return getSubtle().importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
}

export async function signCanonicalPayload(
  payload: unknown,
  privateKey: CryptoKey,
): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(payload));
  const sig = await getSubtle().sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    bytes,
  );
  return bytesToBase64Url(new Uint8Array(sig));
}

export async function verifyCanonicalSignature(
  payload: unknown,
  signatureBase64Url: string,
  publicKey: CryptoKey,
): Promise<boolean> {
  try {
    const bytes = new TextEncoder().encode(canonicalJson(payload));
    const sigBytes = base64UrlToBytes(signatureBase64Url);
    return await getSubtle().verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      toArrayBuffer(sigBytes),
      bytes,
    );
  } catch {
    return false;
  }
}
