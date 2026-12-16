import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { customProblems, problemVersions } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { stripProblemForClient } from '@/data/catalog/catalogFactory.js';
import { validateProblemReferenceSolution } from '@/lib/server/judgeService.js';
import { invalidateServerCatalogCache } from '@/lib/server/problemsCatalogServer.js';
import { validateAndBuildCustomProblemPayload } from '@/lib/server/customProblemHelper.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const problemId = typeof params?.id === 'string' ? params.id.trim() : '';
  if (!problemId) {
    return NextResponse.json({ error: 'Problem ID is required.' }, { status: 400 });
  }

  try {
    const versions = await db
      .select()
      .from(problemVersions)
      .where(eq(problemVersions.problemId, problemId))
      .orderBy(desc(problemVersions.version))
      .limit(40);

    return NextResponse.json({
      ok: true,
      problemId,
      versions: versions.map((v) => ({
        id: v.id,
        problemId: v.problemId,
        version: v.version,
        status: v.status,
        qualityStatus: v.qualityStatus,
        changeSummary: v.changeSummary,
        snapshot: v.snapshotJson,
        createdAt: v.createdAt instanceof Date ? v.createdAt.toISOString() : v.createdAt,
      })),
    });
  } catch (err) {
    console.error('GET /api/staff/problems/[id]/versions failed:', err);
    return NextResponse.json({ error: 'Failed to load problem version history.' }, { status: 500 });
  }
}

export async function POST(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const params = await context.params;
  const problemId = typeof params?.id === 'string' ? params.id.trim() : '';
  const body = await parseJsonBody(request);
  const targetVersion = Math.round(Number(body.version) || 0);

  if (!problemId || targetVersion <= 0) {
    return NextResponse.json(
      { error: 'Valid problemId and target version number are required.' },
      { status: 400 }
    );
  }

  try {
    const [existing] = await db
      .select()
      .from(customProblems)
      .where(eq(customProblems.id, problemId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: 'Custom problem not found.' }, { status: 404 });
    }

    const [versionRow] = await db
      .select()
      .from(problemVersions)
      .where(
        and(eq(problemVersions.problemId, problemId), eq(problemVersions.version, targetVersion))
      )
      .limit(1);

    if (!versionRow || !versionRow.snapshotJson) {
      return NextResponse.json({ error: `Version v${targetVersion} not found.` }, { status: 404 });
    }

    const snap = versionRow.snapshotJson;
    const parsed = validateAndBuildCustomProblemPayload(snap, problemId);
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const validation = validateProblemReferenceSolution(parsed.built);
    if (!validation.ok && parsed.isPublished) {
      return NextResponse.json(
        { error: `Cannot restore published v${targetVersion}: ${validation.error}` },
        { status: 400 }
      );
    }

    const nextVersion = (Number(existing.version) || 1) + 1;
    const now = new Date();
    const r = parsed.raw;

    await db.transaction(async (tx) => {
      await tx
        .update(customProblems)
        .set({
          code: r.code,
          title: r.title,
          subject: r.subject,
          topics: r.topics,
          difficulty: r.difficulty,
          statement: r.statement,
          inputFormat: r.inputFormat,
          outputFormat: r.outputFormat,
          constraints: r.constraints,
          examples: r.examples,
          hint: r.hint,
          methodName: r.methodName,
          params: r.params,
          returnType: r.returnType,
          compareMode: r.compareMode,
          timeComplexity: r.timeComplexity,
          spaceComplexity: r.spaceComplexity,
          timeLimitMs: r.timeLimitMs,
          starterCode: parsed.built.starterCode,
          publicTestCases: r.publicTestCases,
          hiddenTestCases: r.hiddenTestCases,
          referenceSolution: r.referenceSolution,
          status: parsed.status,
          qualityStatus: validation.ok ? 'verified' : 'needs_review',
          isPublished: parsed.isPublished,
          version: nextVersion,
          updatedAt: now,
        })
        .where(eq(customProblems.id, problemId));

      await tx.insert(problemVersions).values({
        problemId,
        version: nextVersion,
        status: parsed.status,
        qualityStatus: validation.ok ? 'verified' : 'needs_review',
        changeSummary: `Rolled back to v${targetVersion}`,
        snapshotJson: { ...snap, version: nextVersion },
        createdByUserId: auth.user.id,
        createdAt: now,
      });
    });

    invalidateServerCatalogCache();
    return NextResponse.json({
      ok: true,
      version: nextVersion,
      problem: stripProblemForClient(parsed.built),
    });
  } catch (err) {
    console.error('POST /api/staff/problems/[id]/versions failed:', err);
    return NextResponse.json({ error: 'Failed to restore problem version.' }, { status: 500 });
  }
}
