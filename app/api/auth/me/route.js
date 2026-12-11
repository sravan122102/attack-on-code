import { NextResponse } from 'next/server';
import { hasAnyAdminAccount, resolveSessionUser } from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const [resolved, adminExists] = await Promise.all([
      resolveSessionUser(request),
      hasAnyAdminAccount(),
    ]);
    const bootstrapSecretConfigured = Boolean(process.env['ADMIN_BOOTSTRAP_SECRET']?.trim());
    const emailConfigured = Boolean(
      process.env['RESEND_API_KEY']?.trim() ||
        (process.env['SMTP_HOST']?.trim() &&
          process.env['SMTP_USER']?.trim() &&
          process.env['SMTP_PASS']?.trim())
    );

    return NextResponse.json({
      authenticated: Boolean(resolved),
      user: resolved ? resolved.user : null,
      adminSetupAvailable: !adminExists,
      bootstrapSecretRequired: !adminExists && bootstrapSecretConfigured,
      emailResetConfigured: emailConfigured,
    });
  } catch (err) {
    console.error('GET /api/auth/me error:', err);
    return NextResponse.json({ error: 'Unable to check authentication status.' }, { status: 500 });
  }
}
