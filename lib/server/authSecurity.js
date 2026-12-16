import crypto from 'node:crypto';
import { NextResponse } from 'next/server.js';
import { and, count, eq, gt } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { sessions, users } from '../../db/schema.js';

export const SESSION_COOKIE_NAME = 'aoc_session';
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
export const SESSION_STANDARD_SEC = 24 * 60 * 60; // 24 hours
export const SESSION_REMEMBER_SEC = 14 * 24 * 60 * 60; // 14 days
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
    .toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

// Precomputed dummy hash for constant-time login failure checks (prevents user enumeration via timing)
const DUMMY_PASSWORD_HASH = hashPassword('AttackOnCode#DummyTimingGuard2026!');

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!n || !r || !p || !salt || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, expectedHex.length / 2, { N: n, r, p });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyDummyPassword(password) {
  verifyPassword(password, DUMMY_PASSWORD_HASH);
}

export function generateSecureToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function validateUserId(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'User ID is required.' };
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 32) {
    return { ok: false, error: 'User ID must be between 3 and 32 characters.' };
  }
  if (!/^[a-z0-9_-]+$/.test(normalized)) {
    return {
      ok: false,
      error: 'User ID may only contain letters, numbers, underscores, and hyphens.',
    };
  }
  return { ok: true, value: normalized };
}

export function validateFullName(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Full name is required.' };
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    return { ok: false, error: 'Full name must be between 2 and 80 characters.' };
  }
  return { ok: true, value: trimmed };
}

export function validateEmail(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Email address is required.' };
  const normalized = raw.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 254) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: normalized };
}

export function validateStrongPassword(raw) {
  if (typeof raw !== 'string') return { ok: false, error: 'Password is required.' };
  if (raw.length < 8 || raw.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  if (!/[a-zA-Z]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one letter.' };
  }
  if (!/[0-9]/.test(raw)) {
    return { ok: false, error: 'Password must include at least one number.' };
  }
  return { ok: true, value: raw };
}

export function parseCookieFromHeader(cookieHeader, name) {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function getSessionTokenFromRequest(request) {
  const cookieToken = parseCookieFromHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (cookieToken) return cookieToken;
  const authHeader = request.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 32 && bearer.length <= 256) return bearer;
  }
  return null;
}

function isHttpsRequest(request) {
  if (!request) return true;
  const forwardedProto = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (forwardedProto === 'https') return true;
  if (forwardedProto === 'http') return false;

  const origin = (request.headers.get('origin') || '').trim().toLowerCase();
  if (origin.startsWith('https://')) return true;
  if (origin.startsWith('http://')) return false;

  const host = (request.headers.get('host') || '').trim().toLowerCase();
  if (host.startsWith('localhost:') || host.startsWith('127.0.0.1:')) {
    return process.env['NODE_ENV'] === 'production';
  }
  return true;
}

export function attachSessionCookie(response, rawToken, maxAgeSeconds, request = null) {
  const securityAttrs = isHttpsRequest(request)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; Max-Age=${maxAgeSeconds}; ${securityAttrs}`;
  response.headers.append('Set-Cookie', cookie);
}

export function clearSessionCookie(response, request = null) {
  const securityAttrs = isHttpsRequest(request)
    ? 'HttpOnly; Secure; SameSite=None; Partitioned'
    : 'HttpOnly; SameSite=Lax';
  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; ${securityAttrs}`;
  response.headers.append('Set-Cookie', cookie);
}

export function toSafeUser(row) {
  const role = row.role === 'admin' || row.role === 'organizer' ? row.role : 'student';
  const validLangs = new Set(['python', 'cpp', 'cpp17', 'cpp20', 'cpp23', 'c', 'javascript', 'java']);
  const lang = validLangs.has(row.preferredLanguage) ? row.preferredLanguage : 'python';

  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    role,
    batchName: row.batchName,
    preferredLanguage: lang,
    rating: row.rating,
    xp: row.xp,
    streak: row.streak,
    solvedIds: Array.isArray(row.solvedIds) ? row.solvedIds : [],
    livesEarned: row.livesEarned,
    totalScore: row.totalScore,
    avgRuntimeMs: row.avgRuntimeMs,
    currentStage: Number(row.currentStage) || 1,
    unlockedStages: Array.isArray(row.unlockedStages) && row.unlockedStages.length > 0 ? row.unlockedStages : [1],
    comboStreak: Number(row.comboStreak) || 0,
    bestCombo: Number(row.bestCombo) || 0,
    survivalBest: Number(row.survivalBest) || 0,
    timeAttackBest: Number(row.timeAttackBest) || 0,
    bossesDefeated: Number(row.bossesDefeated) || 0,
    achievements: Array.isArray(row.achievements) ? row.achievements : [],
    dailyQuestDate: typeof row.dailyQuestDate === 'string' ? row.dailyQuestDate : '',
    dailyMissions: row.dailyMissions && typeof row.dailyMissions === 'object' ? row.dailyMissions : {},
    weeklyChallenge: row.weeklyChallenge && typeof row.weeklyChallenge === 'object' ? row.weeklyChallenge : {},
    bookmarkedIds: Array.isArray(row.bookmarkedIds) ? row.bookmarkedIds : [],
    topicProgress: row.topicProgress && typeof row.topicProgress === 'object' ? row.topicProgress : {},
    dailyActivity: row.dailyActivity && typeof row.dailyActivity === 'object' ? row.dailyActivity : {},
    personalBests: row.personalBests && typeof row.personalBests === 'object' ? row.personalBests : {},
    reducedMotion: Boolean(row.reducedMotion),
    lastActiveDate: typeof row.lastActiveDate === 'string' ? row.lastActiveDate : '',
  };
}

// Persist rate buckets across hot reloads in dev
const rateBuckets = globalThis._aocRateBuckets || new Map();
if (!globalThis._aocRateBuckets) {
  globalThis._aocRateBuckets = rateBuckets;
}

export function checkSlidingRateLimit(bucket, key, maxRequests, windowMs) {
  const now = Date.now();
  const fullKey = `${bucket}:${key}`;
  if (rateBuckets.size >= 2000) {
    for (const [k, stamps] of rateBuckets.entries()) {
      if (stamps.every((t) => now - t >= windowMs)) rateBuckets.delete(k);
    }
  }
  const stamps = (rateBuckets.get(fullKey) || []).filter((t) => now - t < windowMs);
  if (stamps.length >= maxRequests) {
    rateBuckets.set(fullKey, stamps);
    return false;
  }
  stamps.push(now);
  rateBuckets.set(fullKey, stamps);
  return true;
}

export function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }
  return 'unknown';
}

function getTrustedHosts(request) {
  const allowed = new Set(['localhost:3000', '127.0.0.1:3000', 'localhost:8080', '127.0.0.1:8080']);

  const host = (request.headers.get('host') || '').trim().toLowerCase();
  if (host) allowed.add(host);

  const forwardedHost = request.headers.get('x-forwarded-host') || '';
  for (const part of forwardedHost.split(',')) {
    const h = part.trim().toLowerCase();
    if (h) allowed.add(h);
  }

  const ngAllowed = process.env['NG_ALLOWED_HOSTS'] || '';
  for (const part of ngAllowed.split(',')) {
    const h = part.trim().toLowerCase();
    if (h) allowed.add(h);
  }

  const appUrl = process.env['APP_URL']?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      const appHost = new URL(appUrl).host.toLowerCase();
      allowed.add(appHost);
      if (appHost.startsWith('ais-dev-')) {
        allowed.add(`ais-pre-${appHost.slice('ais-dev-'.length)}`);
      } else if (appHost.startsWith('ais-pre-')) {
        allowed.add(`ais-dev-${appHost.slice('ais-pre-'.length)}`);
      }
    } catch {
      // ignore invalid APP_URL
    }
  }

  return allowed;
}

export function verifyCsrf(request) {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return null;
  }

  const xrw = request.headers.get('x-requested-with');
  if (xrw !== 'XMLHttpRequest') {
    return NextResponse.json({ error: 'Invalid request origin header.' }, { status: 403 });
  }

  const secFetchSite = (request.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  const origin = request.headers.get('origin');
  if (origin && origin.length > 0) {
    if (origin === 'null') {
      const referer = request.headers.get('referer');
      let refererTrusted = false;
      if (referer) {
        try {
          const refHost = new URL(referer).host.toLowerCase();
          refererTrusted = getTrustedHosts(request).has(refHost);
        } catch {
          refererTrusted = false;
        }
      }
      if (secFetchSite !== 'same-origin' && !refererTrusted) {
        return NextResponse.json({ error: 'Cross-origin state mutation blocked.' }, { status: 403 });
      }
      return null;
    }
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const trustedHosts = getTrustedHosts(request);
      if (!trustedHosts.has(originHost) && secFetchSite !== 'same-origin') {
        return NextResponse.json({ error: 'Cross-origin state mutation blocked.' }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: 'Malformed Origin header.' }, { status: 403 });
    }
  }

  return null;
}

export async function resolveSessionByRawToken(rawToken) {
  if (!rawToken || rawToken.length < 32 || rawToken.length > 256) return null;

  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      user: users,
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userDbId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  if (rows.length === 0) return null;
  return {
    user: toSafeUser(rows[0].user),
    tokenHash,
  };
}

export async function resolveSessionUser(request) {
  const rawToken = getSessionTokenFromRequest(request);
  return resolveSessionByRawToken(rawToken);
}

export async function requireAuth(request) {
  try {
    const resolved = await resolveSessionUser(request);
    if (!resolved) {
      return {
        errorResponse: NextResponse.json(
          { error: 'Authentication required. Please sign in.' },
          { status: 401 }
        ),
      };
    }
    return {
      user: resolved.user,
      tokenHash: resolved.tokenHash,
      errorResponse: null,
    };
  } catch (err) {
    console.error('Session resolution failed:', err);
    return {
      errorResponse: NextResponse.json(
        { error: 'Authentication service temporarily unavailable.' },
        { status: 503 }
      ),
    };
  }
}

export function requireRole(user, allowedRoles) {
  if (!user) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!allowedRoles.includes(user.role)) {
    return NextResponse.json(
      { error: 'Forbidden: your account role does not have permission for this action.' },
      { status: 403 }
    );
  }
  return null;
}

export async function createFreshSession(request, response, userDbId, portal, rememberMe) {
  const priorToken = getSessionTokenFromRequest(request);
  if (priorToken) {
    const priorHash = sha256Hex(priorToken);
    await db.delete(sessions).where(eq(sessions.tokenHash, priorHash)).catch(() => {});
  }

  const rawToken = generateSecureToken();
  const tokenHash = sha256Hex(rawToken);
  const ttlSec = rememberMe ? SESSION_REMEMBER_SEC : SESSION_STANDARD_SEC;
  const expiresAt = new Date(Date.now() + ttlSec * 1000);

  await db.insert(sessions).values({
    tokenHash,
    userDbId,
    portal,
    rememberMe,
    expiresAt,
  });

  if (response) {
    attachSessionCookie(response, rawToken, ttlSec, request);
  }
  return { rawToken, ttlSec };
}

export async function hasAnyAdminAccount() {
  const rows = await db
    .select({ total: count() })
    .from(users)
    .where(eq(users.role, 'admin'));
  return Number(rows[0]?.total || 0) > 0;
}

export function getBaseAppUrl(request) {
  const envUrl = process.env['APP_URL']?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const proto = (request.headers.get('x-forwarded-proto') || 'https').split(',')[0].trim();
  const host = (
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    'localhost:3000'
  )
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export async function parseJsonBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}
