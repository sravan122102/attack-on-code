import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  attachSessionCookie,
  checkSlidingRateLimit,
  createFreshSession,
  getClientIp,
  hashPassword,
  parseJsonBody,
  toSafeUser,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { adminAuth } from '@/lib/server/firebaseAdmin.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('google-login', ip, 15, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
  const portal = body.portal === 'staff' ? 'staff' : 'student';
  const rememberMe = Boolean(body.rememberMe);

  if (!idToken || idToken.length > 4096) {
    return NextResponse.json({ error: 'Missing Google authentication token.' }, { status: 400 });
  }

  let decodedEmail = '';
  let decodedName = '';
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      return NextResponse.json(
        { error: 'Your Google account must have a verified email address.' },
        { status: 401 }
      );
    }
    decodedEmail = decoded.email.trim().toLowerCase();
    decodedName = (decoded.name || decodedEmail.split('@')[0] || 'Arena Player').trim().slice(0, 80);
  } catch (err) {
    console.error('Google ID token verification failed:', err);
    return NextResponse.json(
      { error: 'Google sign-in token is invalid or expired. Please try again.' },
      { status: 401 }
    );
  }

  try {
    const existingRows = await db
      .select()
      .from(users)
      .where(eq(users.email, decodedEmail))
      .limit(1);

    if (existingRows.length > 0) {
      const userRow = existingRows[0];
      const now = new Date();
      if (userRow.lockedUntil && userRow.lockedUntil > now) {
        return NextResponse.json(
          {
            error:
              'Account temporarily locked due to repeated failed attempts. Please try again later.',
          },
          { status: 429 }
        );
      }

      const isStaffRole = userRow.role === 'organizer' || userRow.role === 'admin';
      if (portal === 'staff' && !isStaffRole) {
        return NextResponse.json(
          { error: 'This Google account is registered as a Student. Please sign in via the Student Portal.' },
          { status: 403 }
        );
      }
      if (portal === 'student' && isStaffRole) {
        return NextResponse.json(
          { error: 'Staff and Admin accounts must sign in through the Staff & Admin Portal.' },
          { status: 403 }
        );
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
    }

    if (portal === 'staff') {
      return NextResponse.json(
        {
          error:
            'No Staff or Admin account matches this Google email. Use First-Time Admin Setup or ask an Admin to provision your staff account.',
        },
        { status: 403 }
      );
    }

    const baseHandle = decodedEmail
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 22);
    let candidateUserId =
      baseHandle.length >= 3 ? baseHandle : `coder_${crypto.randomInt(1000, 9999)}`;

    const handleExists = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.userId, candidateUserId))
      .limit(1);
    if (handleExists.length > 0) {
      candidateUserId = `${candidateUserId.slice(0, 24)}_${crypto.randomInt(1000, 9999)}`;
    }

    const inserted = await db
      .insert(users)
      .values({
        userId: candidateUserId,
        fullName: decodedName.length >= 2 ? decodedName : 'Arena Player',
        email: decodedEmail,
        passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
        role: 'student',
        batchName: 'SCOUT-2026',
        preferredLanguage: 'python',
      })
      .returning();

    const created = inserted[0];
    const { rawToken, ttlSec } = await createFreshSession(
      request,
      null,
      created.id,
      'student',
      rememberMe
    );
    const response = NextResponse.json(
      { user: toSafeUser(created), sessionToken: rawToken },
      { status: 201 }
    );
    attachSessionCookie(response, rawToken, ttlSec, request);
    return response;
  } catch (err) {
    console.error('Google sign-in handler failed:', err);
    return NextResponse.json(
      { error: 'Unable to complete Google sign-in right now.' },
      { status: 500 }
    );
  }
}
