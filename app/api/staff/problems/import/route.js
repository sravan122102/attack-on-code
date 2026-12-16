import { NextResponse } from 'next/server';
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
import {
  getAllServerProblems,
  invalidateServerCatalogCache,
} from '@/lib/server/problemsCatalogServer.js';
import { validateAndBuildCustomProblemPayload } from '@/lib/server/customProblemHelper.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const body = await parseJsonBody(request);
  const list = Array.isArray(body.problems) ? body.problems : [];

  if (list.length === 0 || list.length > 50) {
    return NextResponse.json(
      { error: 'Provide between 1 and 50 problems in the JSON import array.' },
      { status: 400 }
    );
  }

  const allExisting = await getAllServerProblems();
  const seenTitles = new Set(
    allExisting.map((p) => String(p.title || '').trim().toLowerCase())
  );
  const seenCodes = new Set(
    allExisting.map((p) => String(p.code || '').trim().toUpperCase())
  );

  const imported = [];
  const failed = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const parsed = validateAndBuildCustomProblemPayload(item);
    if (parsed.error) {
      failed.push({ index: i, title: item?.title || `Item ${i + 1}`, error: parsed.error });
      continue;
    }

    const normTitle = parsed.raw.title.trim().toLowerCase();
    if (seenTitles.has(normTitle)) {
      failed.push({
        index: i,
        title: parsed.raw.title,
        error: 'Duplicate problem title in catalog or import batch.',
      });
      continue;
    }
    if (seenCodes.has(parsed.raw.code.toUpperCase())) {
      failed.push({
        index: i,
        title: parsed.raw.title,
        error: `Duplicate problem code "${parsed.raw.code}".`,
      });
      continue;
    }

    const validation = validateProblemReferenceSolution(parsed.built);
    if (!validation.ok && parsed.isPublished) {
      failed.push({
        index: i,
        title: parsed.raw.title,
        error: `Reference solution verification failed: ${validation.error}`,
      });
      continue;
    }

    const qualityStatus = validation.ok ? 'verified' : 'needs_review';
    const qualityNotes = validation.ok
      ? `Passed ${validation.passedCount}/${validation.totalCount} cases in ${validation.runtimeMs}ms`
      : String(validation.error || 'Reference validation failed').slice(0, 400);

    try {
      const r = parsed.raw;
      const now = new Date();
      const recordValues = {
        id: parsed.id,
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
        memoryLimitMb: 256,
        starterCode: parsed.built.starterCode,
        publicTestCases: r.publicTestCases,
        hiddenTestCases: r.hiddenTestCases,
        referenceSolution: r.referenceSolution,
        version: 1,
        status: parsed.status,
        qualityStatus,
        qualityNotes,
        isPublished: parsed.isPublished,
        createdByUserId: auth.user.id,
        createdAt: now,
        updatedAt: now,
      };

      await db.transaction(async (tx) => {
        await tx.insert(customProblems).values(recordValues);
        await tx.insert(problemVersions).values({
          problemId: parsed.id,
          version: 1,
          status: parsed.status,
          qualityStatus,
          changeSummary: `Bulk imported (${parsed.status})`,
          snapshotJson: recordValues,
          createdByUserId: auth.user.id,
          createdAt: now,
        });
      });

      seenTitles.add(normTitle);
      seenCodes.add(r.code.toUpperCase());
      imported.push({
        ...stripProblemForClient(parsed.built),
        status: parsed.status,
        qualityStatus,
      });
    } catch (err) {
      failed.push({
        index: i,
        title: parsed.raw.title,
        error: err?.code === '23505' ? 'Duplicate problem code.' : 'Database insert failed.',
      });
    }
  }

  if (imported.length > 0) {
    invalidateServerCatalogCache();
  }

  return NextResponse.json(
    {
      importedCount: imported.length,
      failedCount: failed.length,
      imported,
      failed,
    },
    { status: imported.length > 0 ? 201 : 400 }
  );
}
