import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { count, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  attachSessionCookie,
  checkSlidingRateLimit,
  createFreshSession,
  getClientIp,
  hasAnyAdminAccount,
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

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('setup-admin', ip, 15, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many attempts. Please wait before trying again.' },
      { status: 429 }
    );
  }

  try {
    const adminExists = await hasAnyAdminAccount();
    if (adminExists) {
      return NextResponse.json(
        { error: 'Initial Admin setup is locked because an Admin account already exists.' },
        { status: 403 }
      );
    }

    const body = await parseJsonBody(request);
    const configuredSecret = process.env['ADMIN_BOOTSTRAP_SECRET']?.trim();
    if (configuredSecret) {
      const provided = typeof body.bootstrapSecret === 'string' ? body.bootstrapSecret : '';
      const a = Buffer.from(provided);
      const b = Buffer.from(configuredSecret);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json({ error: 'Invalid admin setup passcode.' }, { status: 403 });
      }
    }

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

    const passwordHash = hashPassword(passCheck.value);
    const created = await db.transaction(async (tx) => {
      const existingAdmins = await tx
        .select({ total: count() })
        .from(users)
        .where(eq(users.role, 'admin'));
      if (Number(existingAdmins[0]?.total || 0) > 0) {
        return null;
      }
      const rows = await tx
        .insert(users)
        .values({
          userId: userIdCheck.value,
          fullName: nameCheck.value,
          email: emailCheck.value,
          passwordHash,
          role: 'admin',
          batchName: 'FACULTY-HQ',
          preferredLanguage: 'python',
        })
        .returning();
      return rows[0];
    });

    if (!created) {
      return NextResponse.json(
        { error: 'Admin account has already been initialized.' },
        { status: 403 }
      );
    }

    const { rawToken, ttlSec } = await createFreshSession(
      request,
      null,
      created.id,
      'staff',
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
    console.error('Admin setup error:', err);
    return NextResponse.json({ error: 'Unable to initialize Admin account.' }, { status: 500 });
  }
}
