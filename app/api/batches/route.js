import { NextResponse } from 'next/server';
import { db } from '@/db/index.js';
import { batches } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const me = auth.user;
  const body = await parseJsonBody(request);
  const name = typeof body.name === 'string' ? body.name.trim().toUpperCase().slice(0, 32) : '';
  const cohort =
    typeof body.cohort === 'string' ? body.cohort.trim().slice(0, 80) : '2026 Competitive Track';

  if (name.length < 2) {
    return NextResponse.json({ error: 'Squad code must be at least 2 characters.' }, { status: 400 });
  }

  const id = `batch_${Date.now()}`;
  try {
    await db.insert(batches).values({
      id,
      name,
      cohort: cohort || '2026 Competitive Track',
      studentCount: 30,
      avgScore: 1500,
      acceptanceRate: 72,
      topLanguage: 'python',
      createdByUserId: me.id,
    });

    return NextResponse.json(
      {
        batch: {
          id,
          name,
          cohort: cohort || '2026 Competitive Track',
          studentCount: 30,
          avgScore: 1500,
          acceptanceRate: 72,
          topLanguage: 'python',
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json({ error: 'A squad with that code already exists.' }, { status: 409 });
    }
    console.error('POST /api/batches failed:', err);
    return NextResponse.json({ error: 'Failed to create squad.' }, { status: 500 });
  }
}
