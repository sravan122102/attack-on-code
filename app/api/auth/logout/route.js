import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { sessions } from '@/db/schema.js';
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  sha256Hex,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  try {
    const rawToken = getSessionTokenFromRequest(request);
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    }
  } catch (err) {
    console.error('Logout cleanup error:', err);
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, request);
  return response;
}
