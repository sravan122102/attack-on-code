import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { users } from '@/db/schema.js';
import { requireAuth, requireRole } from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['admin']);
  if (roleError) return roleError;

  try {
    const rows = await db
      .select({
        id: users.id,
        userId: users.userId,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        batchName: users.batchName,
        rating: users.rating,
        xp: users.xp,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(200);

    return NextResponse.json({ users: rows });
  } catch (err) {
    console.error('GET /api/admin/users failed:', err);
    return NextResponse.json({ error: 'Failed to load user directory.' }, { status: 500 });
  }
}
