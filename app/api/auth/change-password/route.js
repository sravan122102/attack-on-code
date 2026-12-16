import { NextResponse } from 'next/server';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { sessions, users } from '@/db/schema.js';
import {
  attachSessionCookie,
  createFreshSession,
  hashPassword,
  parseJsonBody,
  requireAuth,
  validateStrongPassword,
  verifyCsrf,
  verifyPassword,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const body = await parseJsonBody(request);
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassCheck = validateStrongPassword(body.newPassword);

  if (!currentPassword) {
    return NextResponse.json({ error: 'Current password is required.' }, { status: 400 });
  }
  if (!newPassCheck.ok) {
    return NextResponse.json({ error: newPassCheck.error }, { status: 400 });
  }
  if (body.newPassword !== body.confirmPassword) {
    return NextResponse.json(
      { error: 'New password and confirm password do not match.' },
      { status: 400 }
    );
  }
  if (currentPassword === newPassCheck.value) {
    return NextResponse.json(
      { error: 'New password must be different from your current password.' },
      { status: 400 }
    );
  }

  try {
    const userIdDb = auth.user.id;
    const rows = await db.select().from(users).where(eq(users.id, userIdDb)).limit(1);
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 401 });
    }
    if (!verifyPassword(currentPassword, rows[0].passwordHash)) {
      return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 401 });
    }

    const newHash = hashPassword(newPassCheck.value);
    await db
      .update(users)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(users.id, userIdDb));

    if (auth.tokenHash) {
      await db
        .delete(sessions)
        .where(and(eq(sessions.userDbId, userIdDb), ne(sessions.tokenHash, auth.tokenHash)));
    }

    const portal = auth.user.role === 'student' ? 'student' : 'staff';
    const { rawToken, ttlSec } = await createFreshSession(request, null, userIdDb, portal, false);
    const response = NextResponse.json({
      ok: true,
      message: 'Password updated successfully. Other sessions have been signed out.',
      sessionToken: rawToken,
    });
    attachSessionCookie(response, rawToken, ttlSec, request);
    return response;
  } catch (err) {
    console.error('Change password error:', err);
    return NextResponse.json(
      { error: 'Could not update password. Please try again.' },
      { status: 500 }
    );
  }
}
