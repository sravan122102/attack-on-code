import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { passwordResetTokens, users } from '@/db/schema.js';
import {
  checkSlidingRateLimit,
  generateSecureToken,
  getBaseAppUrl,
  getClientIp,
  parseJsonBody,
  RESET_TOKEN_TTL_MS,
  sha256Hex,
  validateEmail,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { sendPasswordResetEmail } from '@/lib/server/emailService.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkSlidingRateLimit('forgot-password', ip, 6, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'Too many reset requests. Please try again in 15 minutes.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) {
    return NextResponse.json({ error: emailCheck.error }, { status: 400 });
  }

  const genericSuccess =
    'If an account with that email address exists, a time-limited password reset link has been sent.';

  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, emailCheck.value))
      .limit(1);

    if (rows.length > 0) {
      const targetUser = rows[0];
      await db
        .delete(passwordResetTokens)
        .where(eq(passwordResetTokens.userDbId, targetUser.id));

      const rawToken = generateSecureToken();
      const tokenHash = sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await db.insert(passwordResetTokens).values({
        tokenHash,
        userDbId: targetUser.id,
        expiresAt,
      });

      const resetUrl = `${getBaseAppUrl(request)}/?resetToken=${encodeURIComponent(rawToken)}`;
      await sendPasswordResetEmail({
        toEmail: targetUser.email,
        fullName: targetUser.fullName,
        resetUrl,
        expiresMinutes: 30,
      }).catch((mailErr) => {
        console.error('Reset email dispatch error:', mailErr);
      });
    }

    return NextResponse.json({ ok: true, message: genericSuccess });
  } catch (err) {
    console.error('Forgot password error:', err);
    return NextResponse.json(
      { error: 'Unable to process reset request right now.' },
      { status: 500 }
    );
  }
}
