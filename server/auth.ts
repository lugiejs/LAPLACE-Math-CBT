import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { verifyStudentSessionToken } from './data-store.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey && serviceKey.length >= 16) {
    return crypto.createHmac('sha256', 'madrasahcbt-serverless-session-v1').update(serviceKey).digest('hex');
  }

  return EPHEMERAL_SECRET;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPinHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derivedBuf = crypto.scryptSync(pin, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

export function verifyEnvPin(inputPin: string, envPin: string): boolean {
  const a = crypto.createHash('sha256').update(inputPin).digest();
  const b = crypto.createHash('sha256').update(envPin).digest();
  return crypto.timingSafeEqual(a, b);
}

interface TokenPayload {
  role: 'admin' | 'student';
  sub: string;
  exp: number;
}

export function signToken(role: 'admin' | 'student', sub: string, ttlSeconds: number): string {
  const payload: TokenPayload = {
    role,
    sub,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string, expectedRole: 'admin' | 'student'): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (parsed.role !== expectedRole) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi admin tidak ditemukan atau telah berakhir.' });
    return;
  }
  const payload = verifyToken(token, 'admin');
  if (!payload) {
    res.status(401).json({ error: 'Token admin tidak valid atau kedaluwarsa.' });
    return;
  }
  next();
}

export interface StudentRequest extends Request {
  studentSessionId?: string;
}

export async function requireStudent(req: StudentRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Sesi ujian tidak terautentikasi.' });
      return;
    }
    const payload = verifyToken(token, 'student');
    if (!payload) {
      res.status(401).json({ error: 'Token sesi ujian tidak valid atau kedaluwarsa.' });
      return;
    }

    const valid = await verifyStudentSessionToken(payload.sub, token);
    if (!valid) {
      res.status(401).json({ error: 'Sesi ujian telah direset oleh Proktor atau dibuka di perangkat lain.' });
      return;
    }

    req.studentSessionId = payload.sub;
    next();
  } catch {
    res.status(500).json({ error: 'Gagal memverifikasi sesi ujian pada server.' });
  }
}
