import { NextResponse } from 'next/server';
import { count, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  toSafeUser,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const targetId = Number(params?.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  }

  const body = await parseJsonBody(request);
  const nextRole = body.role;
  if (nextRole !== 'student' && nextRole !== 'organizer' && nextRole !== 'admin') {
    return NextResponse.json(
      { error: 'Role must be student, organizer, or admin.' },
      { status: 400 }
    );
  }

  try {
    const existing = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (existing.length === 0) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    if (existing[0].role === 'admin' && nextRole !== 'admin') {
      const adminCountRows = await db
        .select({ total: count() })
        .from(users)
        .where(eq(users.role, 'admin'));
      if (Number(adminCountRows[0]?.total || 0) <= 1) {
        return NextResponse.json(
          { error: 'Cannot demote the last remaining Admin account.' },
          { status: 400 }
        );
      }
    }

    const updated = await db
      .update(users)
      .set({ role: nextRole, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    return NextResponse.json({ user: toSafeUser(updated[0]) });
  } catch (err) {
    console.error('PATCH /api/admin/users/[id]/role failed:', err);
    return NextResponse.json({ error: 'Failed to update user role.' }, { status: 500 });
  }
}
