import { NextResponse } from 'next/server';
import { INITIAL_CONTESTS } from '@/data/platformData.js';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { getContestDetailAndStandings } from '@/lib/server/contestEngine.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const params = await context.params;
  const contestId = params?.id;
  if (!contestId) {
    return NextResponse.json({ error: 'Contest ID is required.' }, { status: 400 });
  }

  try {
    const detail = await getContestDetailAndStandings(contestId, auth.user.id);
    if (detail) {
      return NextResponse.json({ ok: true, ...detail });
    }

    const seed = INITIAL_CONTESTS.find((c) => c.id === contestId);
    if (seed) {
      return NextResponse.json({
        ok: true,
        contest: {
          ...seed,
          description: 'Season open arcade blitz arena.',
          ratingEnabled: false,
          isRegistered: true,
          isSubmissionOpen: true,
          startsInSec: 0,
          remainingSec: seed.durationMinutes * 60,
        },
        standings: [],
        problemAnalytics: seed.problemIds.map((pid) => ({
          problemId: pid,
          attempts: 0,
          solved: 0,
          solveRatePct: null,
        })),
      });
    }

    return NextResponse.json({ error: 'Contest not found.' }, { status: 404 });
  } catch (err) {
    console.error('GET /api/contests/[id] failed:', err);
    return NextResponse.json({ error: 'Failed to load contest details.' }, { status: 500 });
  }
}
