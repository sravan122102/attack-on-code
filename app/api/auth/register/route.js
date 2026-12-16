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
  validateEmail,
  validateFullName,
  validateStrongPassword,
  validateUserId,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const body = await parseJsonBody(request);
  const nameCheck = validateFullName(body.fullName);
  if (!nameCheck.ok) {
    return NextResponse.json({ error: nameCheck.error }, { status: 400 });
  }
  const userIdCheck = validateUserId(body.userId);
  if (!userIdCheck.ok) {
    return NextResponse.json({ error: userIdCheck.error }, { status: 400 });
  }
  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) {
    return NextResponse.json({ error: emailCheck.error }, { status: 400 });
  }
  const passCheck = validateStrongPassword(body.password);
  if (!passCheck.ok) {
    return NextResponse.json({ error: passCheck.error }, { status: 400 });
  }
  if (body.password !== body.confirmPassword) {
    return NextResponse.json(
      { error: 'Password and confirm password do not match.' },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('register', ip, 60, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many registration attempts. Please try again later.' },
      { status: 429 }
    );
  }

  const batchName =
    typeof body.batchName === 'string' && body.batchName.trim().length > 0
      ? body.batchName.trim().toUpperCase().slice(0, 32)
      : 'SCOUT-2026';

  try {
    const existingById = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.userId, userIdCheck.value))
      .limit(1);
    if (existingById.length > 0) {
      return NextResponse.json(
        { error: 'That User ID is already taken. Please choose another.' },
        { status: 409 }
      );
    }

    const existingByEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, emailCheck.value))
      .limit(1);
    if (existingByEmail.length > 0) {
      return NextResponse.json(
        { error: 'An account with that email address already exists.' },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(passCheck.value);
    const inserted = await db
      .insert(users)
      .values({
        userId: userIdCheck.value,
        fullName: nameCheck.value,
        email: emailCheck.value,
        passwordHash,
        role: 'student',
        batchName,
        preferredLanguage: 'python',
      })
      .returning();

    const created = inserted[0];
    const { rawToken, ttlSec } = await createFreshSession(
      request,
      null,
      created.id,
      'student',
      false
    );
    const response = NextResponse.json(
      { user: toSafeUser(created), sessionToken: rawToken },
      { status: 201 }
    );
    attachSessionCookie(response, rawToken, ttlSec, request);
    return response;
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json(
        { error: 'User ID or email address is already registered.' },
        { status: 409 }
      );
    }
    console.error('Registration error:', err);
    return NextResponse.json({ error: 'Registration failed. Please try again.' }, { status: 500 });
  }
}
