import { NextResponse } from 'next/server';
import { requireAuth, requireRole, verifyCsrf } from '@/lib/server/authSecurity.js';
import { finalizeContestAndRatings } from '@/lib/server/contestEngine.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const contestId = params?.id;
  if (!contestId) {
    return NextResponse.json({ error: 'Contest ID is required.' }, { status: 400 });
  }

  try {
    const outcome = await finalizeContestAndRatings(contestId);
    if (outcome.errorStatus) {
      return NextResponse.json({ error: outcome.errorMessage }, { status: outcome.errorStatus });
    }
    return NextResponse.json(outcome);
  } catch (err) {
    console.error('POST /api/contests/[id]/finalize failed:', err);
    return NextResponse.json({ error: 'Failed to finalize contest.' }, { status: 500 });
  }
}
