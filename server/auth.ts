import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'nirnaya_session';
export const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 4; // 4 hours

export interface TokenPayload {
  sub: string;
  email: string;
  jti: string;
  iat: number;
  exp: number;
}

// Track revoked token JTIs (e.g. after logout or explicit expiry test)
const revokedJtis = new Map<string, number>();

function pruneRevokedTokens(): void {
  const now = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedJtis.entries()) {
    if (exp <= now) {
      revokedJtis.delete(jti);
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padLength = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLength);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function signToken(
  sellerId: string,
  email: string,
  ttlSeconds: number = DEFAULT_TOKEN_TTL_SECONDS
): { token: string; payload: TokenPayload } {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: sellerId,
    email,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const sigB64 = base64UrlEncode(sig);
  return { token: `${headerB64}.${payloadB64}.${sigB64}`, payload };
}

export function verifyToken(token: string): { valid: true; payload: TokenPayload } | { valid: false; code: 'TOKEN_EXPIRED' | 'TOKEN_INVALID' } {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return { valid: false, code: 'TOKEN_INVALID' };
    const [headerB64, payloadB64, sigB64] = parts;

    const expectedSig = base64UrlEncode(
      crypto
        .createHmac('sha256', SESSION_SECRET)
        .update(`${headerB64}.${payloadB64}`)
        .digest()
    );

    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, code: 'TOKEN_INVALID' };
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as TokenPayload;
    if (!payload.sub || !payload.jti || typeof payload.exp !== 'number') {
      return { valid: false, code: 'TOKEN_INVALID' };
    }

    pruneRevokedTokens();
    if (revokedJtis.has(payload.jti)) {
      return { valid: false, code: 'TOKEN_EXPIRED' };
    }

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now) {
      return { valid: false, code: 'TOKEN_EXPIRED' };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false, code: 'TOKEN_INVALID' };
  }
}

export function revokeToken(payload: TokenPayload): void {
  revokedJtis.set(payload.jti, payload.exp + 60);
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function setSessionCookie(req: Request, res: Response, token: string, maxAgeSeconds: number): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, maxAgeSeconds)}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export interface AuthenticatedRequest extends Request {
  sellerId?: string;
  sellerEmail?: string;
  tokenPayload?: TokenPayload;
}

export function extractTokenFromRequest(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractTokenFromRequest(req);
  if (!token) {
    res.status(401).json({
      code: 'UNAUTHORIZED',
      error: 'Authentication required. Please sign in to continue.',
    });
    return;
  }

  // CSRF defense for cookie-only state-changing requests
  const method = req.method.toUpperCase();
  if (source === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const xRequested = req.headers['x-requested-with'];
    if (xRequested !== 'Nirnaya') {
      res.status(403).json({
        code: 'CSRF_CHECK_FAILED',
        error: 'Missing required X-Requested-With header.',
      });
      return;
    }
  }

  const verification = verifyToken(token);
  if (!verification.valid) {
    clearSessionCookie(req, res);
    res.status(401).json({
      code: verification.code,
      error:
        verification.code === 'TOKEN_EXPIRED'
          ? 'Your session has expired. Please sign in again.'
          : 'Invalid authentication token. Please sign in again.',
    });
    return;
  }

  req.sellerId = verification.payload.sub;
  req.sellerEmail = verification.payload.email;
  req.tokenPayload = verification.payload;
  next();
}
