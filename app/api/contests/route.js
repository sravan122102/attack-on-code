import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { contestRegistrations, contests } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { getContestPhase } from '@/lib/server/contestEngine.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const [dbContests, myRegs] = await Promise.all([
      db.select().from(contests).orderBy(desc(contests.createdAt)).limit(50),
      db
        .select({ contestId: contestRegistrations.contestId })
        .from(contestRegistrations)
        .where(eq(contestRegistrations.userDbId, auth.user.id)),
    ]);

    const regSet = new Set(myRegs.map((r) => r.contestId));
    const now = new Date();

    return NextResponse.json({
      ok: true,
      contests: dbContests.map((c) => {
        const phase = getContestPhase(c, now);
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          joinCode: c.joinCode,
          inviteUrl: `https://attackoncode.gg/join/${c.joinCode}`,
          status: phase.status,
          durationMinutes: c.durationMinutes,
          startTime: c.startTime instanceof Date ? c.startTime.toISOString() : c.startTime,
          endTime: c.endTime instanceof Date ? c.endTime.toISOString() : c.endTime,
          startsInSec: phase.startsInSec,
          remainingSec: phase.remainingSec,
          elapsedSec: phase.elapsedSec,
          isSubmissionOpen: phase.isSubmissionOpen,
          scoringMode: c.scoringMode,
          ratingEnabled: Boolean(c.ratingEnabled),
          ratingFinalizedAt: c.ratingFinalizedAt,
          assignedBatchIds: Array.isArray(c.assignedBatchIds) ? c.assignedBatchIds : [],
          problemIds: Array.isArray(c.problemIds) ? c.problemIds : [],
          participantCount: c.participantCount,
          isRegistered: regSet.has(c.id),
        };
      }),
    });
  } catch (err) {
    console.error('GET /api/contests failed:', err);
    return NextResponse.json({ error: 'Failed to load contests.' }, { status: 500 });
  }
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const me = auth.user;
  const body = await parseJsonBody(request);
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const description =
    typeof body.description === 'string' && body.description.trim()
      ? body.description.trim().slice(0, 600)
      : 'Competitive DSA arena contest.';
  const joinCode =
    typeof body.joinCode === 'string'
      ? body.joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16)
      : '';
  const durationMinutes = Math.min(480, Math.max(15, Math.round(Number(body.durationMinutes) || 90)));
  const problemIds = Array.isArray(body.problemIds)
    ? body.problemIds.filter((x) => typeof x === 'string').slice(0, 25)
    : [];
  const assignedBatchIds = Array.isArray(body.assignedBatchIds)
    ? body.assignedBatchIds.filter((x) => typeof x === 'string').slice(0, 20)
    : ['batch-scouts'];
  const ratingEnabled = body.ratingEnabled !== undefined ? Boolean(body.ratingEnabled) : true;
  const scoringMode = body.scoringMode === 'ioi_score' ? 'ioi_score' : 'icpc_time';

  if (title.length < 3 || joinCode.length < 4 || problemIds.length === 0) {
    return NextResponse.json(
      {
        error:
          'Contest requires a title (3+ chars), join code (4+ chars), and at least 1 problem.',
      },
      { status: 400 }
    );
  }

  const now = new Date();
  let startTime = body.startTime ? new Date(body.startTime) : now;
  if (Number.isNaN(startTime.getTime())) startTime = now;

  let endTime = body.endTime
    ? new Date(body.endTime)
    : new Date(startTime.getTime() + durationMinutes * 60 * 1000);
  if (Number.isNaN(endTime.getTime()) || endTime.getTime() <= startTime.getTime()) {
    return NextResponse.json(
      { error: 'Contest end time must be after start time.' },
      { status: 400 }
    );
  }

  const computedMinutes = Math.max(
    15,
    Math.min(1440, Math.round((endTime.getTime() - startTime.getTime()) / 60000))
  );
  const initialStatus = startTime.getTime() > now.getTime() ? 'Upcoming' : 'Live';
  const id = `contest_${Date.now()}`;

  try {
    const [created] = await db
      .insert(contests)
      .values({
        id,
        title,
        description,
        joinCode,
        status: initialStatus,
        durationMinutes: computedMinutes,
        startTime,
        endTime,
        scoringMode,
        ratingEnabled,
        problemIds,
        assignedBatchIds,
        participantCount: 0,
        createdByUserId: me.id,
      })
      .returning();

    const phase = getContestPhase(created, now);

    return NextResponse.json(
      {
        contest: {
          id,
          title,
          description,
          joinCode,
          inviteUrl: `https://attackoncode.gg/join/${joinCode}`,
          status: phase.status,
          durationMinutes: computedMinutes,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          startsInSec: phase.startsInSec,
          remainingSec: phase.remainingSec,
          elapsedMinutes: 0,
          isSubmissionOpen: phase.isSubmissionOpen,
          scoringMode,
          ratingEnabled,
          assignedBatchIds,
          problemIds,
          scoringWeights: {
            basePoints: 500,
            timeDecayPerMin: 2,
            runtimeBonusMax: 120,
            complexityBonusMax: 150,
          },
          participantCount: 0,
          isRegistered: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json(
        { error: 'That contest join code already exists. Please try again.' },
        { status: 409 }
      );
    }
    console.error('POST /api/contests failed:', err);
    return NextResponse.json({ error: 'Failed to create contest.' }, { status: 500 });
  }
}
