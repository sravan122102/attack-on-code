import { NextResponse } from 'next/server';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  hashPassword,
  parseJsonBody,
  requireAuth,
  requireRole,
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

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['admin']);
  if (roleError) return roleError;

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
  const targetRole = body.role === 'admin' ? 'admin' : 'organizer';

  try {
    const inserted = await db
      .insert(users)
      .values({
        userId: userIdCheck.value,
        fullName: nameCheck.value,
        email: emailCheck.value,
        passwordHash: hashPassword(passCheck.value),
        role: targetRole,
        batchName: 'FACULTY-HQ',
        preferredLanguage: 'python',
      })
      .returning();

    return NextResponse.json({ user: toSafeUser(inserted[0]) }, { status: 201 });
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json(
        { error: 'User ID or email address is already registered.' },
        { status: 409 }
      );
    }
    console.error('POST /api/admin/create-staff failed:', err);
    return NextResponse.json({ error: 'Failed to create staff account.' }, { status: 500 });
  }
}
