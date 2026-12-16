import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { problemEvaluationConfigs } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { getServerProblemById } from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_CHECKERS = new Set(['exact', 'token', 'float', 'custom', 'unordered_int', 'unordered_str', 'unordered_2d_int', 'unordered_2d_str']);

export async function GET(request, context) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const problemId = typeof params?.id === 'string' ? params.id.trim().slice(0, 64) : '';
  if (!problemId) {
    return NextResponse.json({ error: 'Problem ID is required.' }, { status: 400 });
  }

  const problem = await getServerProblemById(problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found.' }, { status: 404 });
  }

  const rows = await db
    .select()
    .from(problemEvaluationConfigs)
    .where(eq(problemEvaluationConfigs.problemId, problemId))
    .limit(1);

  const existing = rows[0];
  return NextResponse.json({
    config: existing || {
      problemId,
      timeLimitMs: problem.timeLimitMs || 1000,
      memoryLimitMb: problem.memoryLimitMb || 256,
      outputLimitKb: 256,
      checkerType: problem.compareMode || 'exact',
      checkerConfig: {},
      partialScoringEnabled: false,
      testCaseGroups: [],
    },
    isOverride: Boolean(existing),
    totalCases: (problem.publicTestCases?.length || 0) + (problem.hiddenTestCases?.length || 0),
  });
}

export async function PATCH(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const problemId = typeof params?.id === 'string' ? params.id.trim().slice(0, 64) : '';
  if (!problemId) {
    return NextResponse.json({ error: 'Problem ID is required.' }, { status: 400 });
  }

  const problem = await getServerProblemById(problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found.' }, { status: 404 });
  }

  const body = await parseJsonBody(request);
  const timeLimitMs = Math.min(5000, Math.max(300, Math.round(Number(body.timeLimitMs) || problem.timeLimitMs || 1000)));
  const memoryLimitMb = Math.min(512, Math.max(64, Math.round(Number(body.memoryLimitMb) || problem.memoryLimitMb || 256)));
  const outputLimitKb = Math.min(1024, Math.max(32, Math.round(Number(body.outputLimitKb) || 256)));
  const checkerType =
    typeof body.checkerType === 'string' && VALID_CHECKERS.has(body.checkerType)
      ? body.checkerType
      : problem.compareMode || 'exact';

  const rawCheckerCfg = body.checkerConfig && typeof body.checkerConfig === 'object' ? body.checkerConfig : {};
  const checkerConfig = {};
  if (rawCheckerCfg.epsilon !== undefined) {
    const eps = Number(rawCheckerCfg.epsilon);
    if (Number.isFinite(eps) && eps > 0 && eps <= 1) {
      checkerConfig.epsilon = eps;
    }
  }
  if (typeof rawCheckerCfg.customCheckerCode === 'string') {
    checkerConfig.customCheckerCode = rawCheckerCfg.customCheckerCode.slice(0, 12000);
  }

  const partialScoringEnabled = Boolean(body.partialScoringEnabled);
  const testCaseGroups = Array.isArray(body.testCaseGroups)
    ? body.testCaseGroups.slice(0, 12).map((g, idx) => ({
        id: String(g?.id || `sub_${idx + 1}`).slice(0, 48),
        name: String(g?.name || `Subtask ${idx + 1}`).slice(0, 64),
        weight: Math.min(1000, Math.max(1, Math.round(Number(g?.weight) || 25))),
        caseIndices: Array.isArray(g?.caseIndices)
          ? g.caseIndices.filter((n) => Number.isInteger(n) && n >= 0 && n < 200)
          : [],
        dependsOn: Array.isArray(g?.dependsOn) ? g.dependsOn.map((d) => String(d).slice(0, 48)) : [],
      }))
    : [];

  const now = new Date();
  const existing = await db
    .select()
    .from(problemEvaluationConfigs)
    .where(eq(problemEvaluationConfigs.problemId, problemId))
    .limit(1);

  const values = {
    problemId,
    timeLimitMs,
    memoryLimitMb,
    outputLimitKb,
    checkerType,
    checkerConfig,
    partialScoringEnabled,
    testCaseGroups,
    updatedByUserId: auth.user.id,
    updatedAt: now,
  };

  if (existing.length === 0) {
    await db.insert(problemEvaluationConfigs).values(values);
  } else {
    await db
      .update(problemEvaluationConfigs)
      .set(values)
      .where(eq(problemEvaluationConfigs.problemId, problemId));
  }

  return NextResponse.json({ ok: true, config: values });
}
