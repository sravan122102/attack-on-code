import { NextResponse } from 'next/server';
import { db } from '@/db/index.js';
import { contests } from '@/db/schema.js';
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
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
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

  if (title.length < 3 || joinCode.length < 4 || problemIds.length === 0) {
    return NextResponse.json(
      {
        error:
          'Contest requires a title (3+ chars), join code (4+ chars), and at least 1 problem.',
      },
      { status: 400 }
    );
  }

  const id = `contest_${Date.now()}`;
  try {
    await db.insert(contests).values({
      id,
      title,
      joinCode,
      status: 'Live',
      durationMinutes,
      problemIds,
      assignedBatchIds,
      participantCount: 1,
      createdByUserId: me.id,
    });

    return NextResponse.json(
      {
        contest: {
          id,
          title,
          joinCode,
          inviteUrl: `https://attackoncode.gg/join/${joinCode}`,
          status: 'Live',
          durationMinutes,
          elapsedMinutes: 0,
          assignedBatchIds,
          problemIds,
          scoringWeights: {
            basePoints: 500,
            timeDecayPerMin: 2,
            runtimeBonusMax: 120,
            complexityBonusMax: 150,
          },
          participantCount: 1,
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
