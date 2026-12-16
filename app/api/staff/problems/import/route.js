import { NextResponse } from 'next/server';
import { db } from '@/db/index.js';
import { customProblems } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { stripProblemForClient } from '@/data/catalog/catalogFactory.js';
import { validateProblemReferenceSolution } from '@/lib/server/judgeService.js';
import { invalidateServerCatalogCache } from '@/lib/server/problemsCatalogServer.js';
import { validateAndBuildCustomProblemPayload } from '../route.js';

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

  const imported = [];
  const failed = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const parsed = validateAndBuildCustomProblemPayload(item);
    if (parsed.error) {
      failed.push({ index: i, title: item?.title || `Item ${i + 1}`, error: parsed.error });
      continue;
    }

    const validation = validateProblemReferenceSolution(parsed.built);
    if (!validation.ok) {
      failed.push({
        index: i,
        title: parsed.raw.title,
        error: `Reference solution verification failed: ${validation.error}`,
      });
      continue;
    }

    try {
      const r = parsed.raw;
      await db.insert(customProblems).values({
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
        isPublished: true,
        createdByUserId: auth.user.id,
      });
      imported.push(stripProblemForClient(parsed.built));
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
