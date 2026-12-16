import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  attachSessionCookie,
  checkSlidingRateLimit,
  createFreshSession,
  getClientIp,
  LOCKOUT_MS,
  MAX_FAILED_LOGINS,
  parseJsonBody,
  toSafeUser,
  verifyCsrf,
  verifyDummyPassword,
  verifyPassword,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('login-ip', ip, 30, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many login attempts from this network. Please wait 15 minutes and try again.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  const rawUserId = typeof body.userId === 'string' ? body.userId.trim().toLowerCase() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';
  const portal = body.portal === 'staff' ? 'staff' : 'student';
  const rememberMe = Boolean(body.rememberMe);

  const maxIdLen = rawUserId.includes('@') ? 254 : 64;
  if (!rawUserId || !rawPassword || rawUserId.length > maxIdLen || rawPassword.length > 128) {
    return NextResponse.json(
      { error: 'Please enter both your User ID and password.' },
      { status: 400 }
    );
  }

  const genericInvalidMsg = 'Invalid User ID or password.';

  try {
    const lookupCol = rawUserId.includes('@') ? users.email : users.userId;
    const rows = await db
      .select()
      .from(users)
      .where(eq(lookupCol, rawUserId))
      .limit(1);

    if (rows.length === 0) {
      verifyDummyPassword(rawPassword);
      return NextResponse.json({ error: genericInvalidMsg }, { status: 401 });
    }

    const userRow = rows[0];
    const now = new Date();
    if (userRow.lockedUntil && userRow.lockedUntil > now) {
      verifyDummyPassword(rawPassword);
      return NextResponse.json(
        {
          error:
            'Account temporarily locked due to repeated failed attempts. Please try again in 15 minutes.',
        },
        { status: 429 }
      );
    }

    const validPass = verifyPassword(rawPassword, userRow.passwordHash);
    if (!validPass) {
      const nextAttempts = (userRow.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
      await db
        .update(users)
        .set({
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MS) : null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userRow.id));

      return NextResponse.json({ error: genericInvalidMsg }, { status: 401 });
    }

    const isStaffRole = userRow.role === 'organizer' || userRow.role === 'admin';
    if (portal === 'staff' && !isStaffRole) {
      return NextResponse.json(
        { error: 'This account is registered as a Student. Please switch to the Student Login portal.' },
        { status: 403 }
      );
    }
    if (portal === 'student' && isStaffRole) {
      return NextResponse.json(
        { error: 'Staff and Admin accounts must sign in through the Staff / Admin Login portal.' },
        { status: 403 }
      );
    }

    if (userRow.failedLoginAttempts > 0 || userRow.lockedUntil) {
      await db
        .update(users)
        .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
        .where(eq(users.id, userRow.id));
    }

    const { rawToken, ttlSec } = await createFreshSession(
      request,
      null,
      userRow.id,
      portal,
      rememberMe
    );
    const response = NextResponse.json({ user: toSafeUser(userRow), sessionToken: rawToken });
    attachSessionCookie(response, rawToken, ttlSec, request);
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
