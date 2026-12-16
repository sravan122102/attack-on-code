import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { contestParticipants, contestRegistrations, contests } from '@/db/schema.js';
import { parseJsonBody, requireAuth, verifyCsrf } from '@/lib/server/authSecurity.js';
import { getContestPhase } from '@/lib/server/contestEngine.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const me = auth.user;
  const body = await parseJsonBody(request);
  const contestId = typeof body.contestId === 'string' ? body.contestId.trim() : '';
  const joinCode =
    typeof body.joinCode === 'string'
      ? body.joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
      : '';

  if (!contestId && !joinCode) {
    return NextResponse.json(
      { error: 'contestId or joinCode is required to register.' },
      { status: 400 }
    );
  }

  try {
    const rows = contestId
      ? await db.select().from(contests).where(eq(contests.id, contestId)).limit(1)
      : await db.select().from(contests).where(eq(contests.joinCode, joinCode)).limit(1);

    const contest = rows[0];
    if (!contest) {
      return NextResponse.json({ error: 'Contest not found.' }, { status: 404 });
    }

    const phase = getContestPhase(contest);
    if (phase.status === 'Ended') {
      return NextResponse.json(
        { error: 'Registration closed — this contest has already ended.' },
        { status: 403 }
      );
    }

    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(contestRegistrations)
        .where(
          and(
            eq(contestRegistrations.contestId, contest.id),
            eq(contestRegistrations.userDbId, me.id)
          )
        )
        .limit(1);

      if (existing.length === 0) {
        await tx.insert(contestRegistrations).values({
          contestId: contest.id,
          userDbId: me.id,
        });

        await tx.insert(contestParticipants).values({
          contestId: contest.id,
          userDbId: me.id,
          totalScore: 0,
          solvedCount: 0,
          penaltySec: 0,
          ratingBefore: Number(me.rating) || 1200,
          ratingAfter: Number(me.rating) || 1200,
          ratingDelta: 0,
          rank: 0,
        });
      }

      const countRes = await tx
        .select({ total: count() })
        .from(contestRegistrations)
        .where(eq(contestRegistrations.contestId, contest.id));
      const regCount = Number(countRes[0]?.total) || 1;

      await tx
        .update(contests)
        .set({ participantCount: regCount, updatedAt: new Date() })
        .where(eq(contests.id, contest.id));

      return { regCount, alreadyRegistered: existing.length > 0 };
    });

    return NextResponse.json({
      ok: true,
      contestId: contest.id,
      title: contest.title,
      status: phase.status,
      participantCount: result.regCount,
      alreadyRegistered: result.alreadyRegistered,
    });
  } catch (err) {
    console.error('POST /api/contests/register failed:', err);
    return NextResponse.json({ error: 'Failed to register for contest.' }, { status: 500 });
  }
}
