import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, desc, eq, gt } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { activeGameSessions } from '@/db/schema.js';
import { parseJsonBody, requireAuth, verifyCsrf } from '@/lib/server/authSecurity.js';
import { normalizeGameMode } from '@/lib/server/gameEngine.js';
import { getAllServerProblems, getServerProblemById } from '@/lib/server/problemsCatalogServer.js';
import { getBossGauntletProblems, getUnlockedStagesForXp } from '@/lib/shared/gameDefinitions.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const now = new Date();
  const rows = await db
    .select()
    .from(activeGameSessions)
    .where(
      and(
        eq(activeGameSessions.userDbId, auth.user.id),
        eq(activeGameSessions.status, 'ACTIVE'),
        gt(activeGameSessions.expiresAt, now)
      )
    )
    .orderBy(desc(activeGameSessions.updatedAt))
    .limit(1);

  const session = rows[0] || null;
  return NextResponse.json({
    ok: true,
    activeSession: session
      ? {
          id: session.id,
          mode: session.mode,
          stageNumber: session.stageNumber,
          problemId: session.problemId,
          status: session.status,
          state: session.stateJson,
          startedAt: session.startedAt instanceof Date ? session.startedAt.toISOString() : session.startedAt,
          updatedAt: session.updatedAt instanceof Date ? session.updatedAt.toISOString() : session.updatedAt,
          expiresAt: session.expiresAt instanceof Date ? session.expiresAt.toISOString() : session.expiresAt,
        }
      : null,
  });
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const me = auth.user;
  const body = await parseJsonBody(request);
  const action = typeof body.action === 'string' ? body.action : 'start';
  const now = new Date();

  if (action === 'abandon') {
    await db
      .update(activeGameSessions)
      .set({ status: 'ABANDONED', completedAt: now, updatedAt: now })
      .where(
        and(eq(activeGameSessions.userDbId, me.id), eq(activeGameSessions.status, 'ACTIVE'))
      );
    return NextResponse.json({ ok: true, activeSession: null });
  }

  const mode = normalizeGameMode(body.mode);
  const problemId =
    typeof body.problemId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(body.problemId)
      ? body.problemId
      : 'lc-1';

  const problem = await getServerProblemById(problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found.' }, { status: 404 });
  }

  const unlockedStages = getUnlockedStagesForXp(me.xp || 0);
  const requestedStage = Math.round(Number(body.stageNumber) || me.currentStage || 1);
  const stageNumber = unlockedStages.includes(requestedStage)
    ? requestedStage
    : Math.max(...unlockedStages);

  if (action === 'switch_problem' && body.sessionId) {
    const [existing] = await db
      .select()
      .from(activeGameSessions)
      .where(
        and(
          eq(activeGameSessions.id, String(body.sessionId)),
          eq(activeGameSessions.userDbId, me.id),
          eq(activeGameSessions.status, 'ACTIVE')
        )
      )
      .limit(1);

    if (existing) {
      const nextState = {
        ...(existing.stateJson || {}),
        timeAttackStartedMs: Date.now(),
      };
      const [updated] = await db
        .update(activeGameSessions)
        .set({
          problemId: problem.id,
          stateJson: nextState,
          updatedAt: now,
          expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
        })
        .where(eq(activeGameSessions.id, existing.id))
        .returning();

      return NextResponse.json({
        ok: true,
        activeSession: {
          id: updated.id,
          mode: updated.mode,
          stageNumber: updated.stageNumber,
          problemId: updated.problemId,
          status: updated.status,
          state: updated.stateJson,
          startedAt: updated.startedAt,
        },
      });
    }
  }

  // Abandon any previous active session cleanly before starting a new authoritative session
  await db
    .update(activeGameSessions)
    .set({ status: 'SUPERSEDED', completedAt: now, updatedAt: now })
    .where(and(eq(activeGameSessions.userDbId, me.id), eq(activeGameSessions.status, 'ACTIVE')));

  let bossProblemIds = [];
  if (mode === 'boss') {
    const allProblems = await getAllServerProblems();
    bossProblemIds = getBossGauntletProblems(allProblems, stageNumber).map((p) => p.id);
  }

  const stateJson = {
    survivalWave: mode === 'survival' ? 1 : 0,
    survivalMistakes: 0,
    bossStep: 0,
    bossProblemIds,
    timeAttackStartedMs: now.getTime(),
  };

  const sessionId = `gs_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const [inserted] = await db
    .insert(activeGameSessions)
    .values({
      id: sessionId,
      userDbId: me.id,
      mode,
      stageNumber,
      problemId: mode === 'boss' && bossProblemIds[0] ? bossProblemIds[0] : problem.id,
      status: 'ACTIVE',
      stateJson,
      startedAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    })
    .returning();

  return NextResponse.json(
    {
      ok: true,
      activeSession: {
        id: inserted.id,
        mode: inserted.mode,
        stageNumber: inserted.stageNumber,
        problemId: inserted.problemId,
        status: inserted.status,
        state: inserted.stateJson,
        startedAt: inserted.startedAt instanceof Date ? inserted.startedAt.toISOString() : inserted.startedAt,
      },
    },
    { status: 201 }
  );
}
