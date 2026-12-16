import { NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { passwordResetTokens, sessions, users } from '@/db/schema.js';
import {
  checkSlidingRateLimit,
  clearSessionCookie,
  getClientIp,
  hashPassword,
  parseJsonBody,
  sha256Hex,
  validateStrongPassword,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('reset-password', ip, 10, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many reset attempts. Please try again later.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
  if (!rawToken || rawToken.length < 32 || rawToken.length > 256) {
    return NextResponse.json(
      { error: 'Invalid or expired password reset link.' },
      { status: 400 }
    );
  }

  const passCheck = validateStrongPassword(body.newPassword);
  if (!passCheck.ok) {
    return NextResponse.json({ error: passCheck.error }, { status: 400 });
  }
  if (body.newPassword !== body.confirmPassword) {
    return NextResponse.json(
      { error: 'New password and confirm password do not match.' },
      { status: 400 }
    );
  }

  try {
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const tokenRows = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now)
        )
      )
      .limit(1);

    if (tokenRows.length === 0) {
      return NextResponse.json(
        { error: 'Invalid or expired password reset link. Please request a new one.' },
        { status: 400 }
      );
    }

    const tokenRow = tokenRows[0];
    const newHash = hashPassword(passCheck.value);

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash: newHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, tokenRow.userDbId));

      await tx
        .delete(passwordResetTokens)
        .where(eq(passwordResetTokens.userDbId, tokenRow.userDbId));
      await tx.delete(sessions).where(eq(sessions.userDbId, tokenRow.userDbId));
    });

    const response = NextResponse.json({
      ok: true,
      message:
        'Your password has been reset. You can now sign in with your User ID and new password.',
    });
    clearSessionCookie(response, request);
    return response;
  } catch (err) {
    console.error('Reset password error:', err);
    return NextResponse.json(
      { error: 'Unable to reset password right now.' },
      { status: 500 }
    );
  }
}
