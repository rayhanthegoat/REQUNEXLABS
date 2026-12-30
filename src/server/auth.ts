import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { gameSettings, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

// Ephemeral fallback avoids committing or hardcoding signing secrets.
const SESSION_SECRET = process.env['SESSION_SECRET']?.trim() || crypto.randomBytes(32).toString('hex');
export const SESSION_COOKIE_NAME = 'requnex_session';

export interface SafeUser {
  id: number;
  uid: string;
  email: string;
  username: string;
  role: 'user' | 'admin';
  avatarUrl: string | null;
  avatarColor: string;
  bio: string;
  cashBalance: number;
  xp: number;
  level: number;
  streakDays: number;
  lastLoginDate: string | null;
  lastDailyRewardDate: string | null;
  totalRealizedPnl: number;
  isActive: boolean;
  isDemo: boolean;
  soundEnabled: boolean;
  themePreference: string;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  authUser?: SafeUser;
  authViaCookie?: boolean;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

interface SessionPayload {
  userId: number;
  role: string;
  exp: number;
}

export function signSessionToken(userId: number, role: string, remember = false): string {
  const ttlSeconds = remember ? 60 * 60 * 24 * 14 : 60 * 60 * 12;
  const payload: SessionPayload = {
    userId,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.userId !== 'number' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, token: string, remember = false) {
  const maxAgeMs = remember ? 1000 * 60 * 60 * 24 * 14 : 1000 * 60 * 60 * 12;
  const cookieParts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
  ];
  res.append('Set-Cookie', cookieParts.join('; '));
}

export function clearSessionCookie(res: Response) {
  res.append(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
  );
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

export function toSafeUser(row: typeof users.$inferSelect): SafeUser {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    username: row.username,
    role: row.role === 'admin' ? 'admin' : 'user',
    avatarUrl: row.avatarUrl,
    avatarColor: row.avatarColor,
    bio: row.bio,
    cashBalance: Number(row.cashBalance),
    xp: row.xp,
    level: row.level,
    streakDays: row.streakDays,
    lastLoginDate: row.lastLoginDate,
    lastDailyRewardDate: row.lastDailyRewardDate,
    totalRealizedPnl: Number(row.totalRealizedPnl),
    isActive: row.isActive,
    isDemo: row.isDemo,
    soundEnabled: row.soundEnabled,
    themePreference: row.themePreference,
    createdAt: row.createdAt,
  };
}

function isSameOriginRequest(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const expectedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() || req.headers.host;
    if (expectedHost && originHost === expectedHost) return true;
    const appUrl = process.env['APP_URL'];
    if (appUrl && originHost === new URL(appUrl).host) return true;
    return false;
  } catch {
    return false;
  }
}

export async function resolveAuthUser(req: Request): Promise<{ user: SafeUser | null; viaCookie: boolean }> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      // 1) Try custom HMAC session token
      const sessionPayload = verifySessionToken(token);
      if (sessionPayload) {
        const [row] = await db.select().from(users).where(eq(users.id, sessionPayload.userId)).limit(1);
        if (row && row.isActive) {
          return { user: toSafeUser(row), viaCookie: false };
        }
        return { user: null, viaCookie: false };
      }
      // 2) Try Firebase ID token
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        const [row] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
        if (row && row.isActive) {
          return { user: toSafeUser(row), viaCookie: false };
        }
      } catch {
        return { user: null, viaCookie: false };
      }
    }
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const payload = verifySessionToken(cookieToken);
    if (payload) {
      const [row] = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      if (row && row.isActive) {
        return { user: toSafeUser(row), viaCookie: true };
      }
    }
  }

  return { user: null, viaCookie: false };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { user, viaCookie } = await resolveAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isSameOriginRequest(req)) {
      res.status(403).json({ error: 'Cross-origin state-changing request rejected.' });
      return;
    }
    req.authUser = user;
    req.authViaCookie = viaCookie;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Unable to verify session right now.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
};

export async function getAdminPasscodeStatus(): Promise<{
  envConfigured: boolean;
  claimed: boolean;
}> {
  const envConfigured = Boolean(process.env['ADMIN_PASSCODE']?.trim());
  const [row] = await db
    .select()
    .from(gameSettings)
    .where(eq(gameSettings.key, 'admin_passcode_hash'))
    .limit(1);
  return { envConfigured, claimed: Boolean(row?.value) };
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
