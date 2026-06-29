// lib/auth/session.ts
import type { NextRequest } from 'next/server';

export const ADMIN_SESSION_COOKIE = 'arbox_admin_session';
export const ADMIN_SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

const SESSION_VERSION = 'v1';

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || '';
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function encodeJson(value: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodeJson<T>(value: string): T | null {
  try {
    const decoded = new TextDecoder().decode(fromBase64Url(value));
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toBase64Url(new Uint8Array(signature));
}

async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const aBytes = new TextEncoder().encode(a);
  const bBytes = new TextEncoder().encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i += 1) diff |= aBytes[i] ^ bBytes[i];
  return diff === 0;
}

interface SessionPayload {
  version: string;
  role: 'admin';
  exp: number;
}

export function isAuthConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && getSecret());
}

export async function createAdminSessionValue(): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error('ADMIN_SESSION_SECRET is not configured.');

  const payload = encodeJson({
    version: SESSION_VERSION,
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE_SECONDS,
  } satisfies SessionPayload);
  const signature = await sign(payload, secret);
  return `${payload}.${signature}`;
}

export async function verifyAdminSessionValue(value?: string): Promise<boolean> {
  if (!value) return false;

  const secret = getSecret();
  if (!secret) return false;

  const [payload, signature] = value.split('.');
  if (!payload || !signature) return false;

  const expected = await sign(payload, secret);
  if (!(await timingSafeEqual(signature, expected))) return false;

  const decoded = decodeJson<SessionPayload>(payload);
  if (!decoded || decoded.version !== SESSION_VERSION || decoded.role !== 'admin') return false;

  return decoded.exp > Math.floor(Date.now() / 1000);
}

export async function isAdminRequest(request: NextRequest): Promise<boolean> {
  return verifyAdminSessionValue(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
}
