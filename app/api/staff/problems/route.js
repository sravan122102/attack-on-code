import { NextResponse } from 'next/server';
import { desc } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { customProblems, problemVersions } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import {
  ALL_DSA_TOPICS,
  stripProblemForClient,
} from '@/data/catalog/catalogFactory.js';
import { validateAndBuildCustomProblemPayload } from '@/lib/server/customProblemHelper.js';
import { validateProblemReferenceSolution } from '@/lib/server/judgeService.js';
import {
  getAllServerProblems,
  invalidateServerCatalogCache,
} from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  try {
    const [customRows, allProblems] = await Promise.all([
      db.select().from(customProblems).orderBy(desc(customProblems.createdAt)).limit(200),
      getAllServerProblems(),
    ]);

    const countsByDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
    for (const p of allProblems) {
      if (countsByDifficulty[p.difficulty] !== undefined) countsByDifficulty[p.difficulty] += 1;
    }

    return NextResponse.json({
      customProblems: customRows.map((row) => ({
        id: row.id,
        code: row.code,
        title: row.title,
        subject: row.subject,
        topics: row.topics,
        difficulty: row.difficulty,
        statement: row.statement,
        inputFormat: row.inputFormat,
        outputFormat: row.outputFormat,
        constraints: row.constraints,
        examples: row.examples,
        hint: row.hint,
        methodName: row.methodName,
        params: row.params,
        returnType: row.returnType,
        compareMode: row.compareMode,
        timeComplexity: row.timeComplexity,
        spaceComplexity: row.spaceComplexity,
        timeLimitMs: row.timeLimitMs,
        publicTestCases: row.publicTestCases,
        hiddenTestCases: row.hiddenTestCases,
        referenceSolution: row.referenceSolution,
        version: row.version,
        status: row.status || (row.isPublished ? 'published' : 'draft'),
        qualityStatus: row.qualityStatus || 'verified',
        qualityNotes: row.qualityNotes || '',
        isPublished: row.isPublished,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      totalCatalogProblems: allProblems.length,
      countsByDifficulty,
      availableTopics: ALL_DSA_TOPICS,
    });
  } catch (err) {
    console.error('GET /api/staff/problems failed:', err);
    return NextResponse.json({ error: 'Failed to load staff problem manager.' }, { status: 500 });
  }
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const body = await parseJsonBody(request);
  const parsed = validateAndBuildCustomProblemPayload(body);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // Duplicate title detection across catalog + custom problems
  const allCatalog = await getAllServerProblems();
  const normNewTitle = parsed.raw.title.trim().toLowerCase();
  const titleCollision = allCatalog.find(
    (p) => String(p.title || '').trim().toLowerCase() === normNewTitle
  );
  if (titleCollision) {
    return NextResponse.json(
      {
        error: `Duplicate title: "${parsed.raw.title}" already exists in the catalog (${titleCollision.code}).`,
      },
      { status: 409 }
    );
  }

  // Server-side reference solution validation
  const validation = validateProblemReferenceSolution(parsed.built);
  if (!validation.ok && parsed.isPublished) {
    return NextResponse.json(
      { error: `Reference solution failed verification: ${validation.error}` },
      { status: 400 }
    );
  }

  const qualityStatus = validation.ok ? 'verified' : 'needs_review';
  const qualityNotes = validation.ok
    ? `Passed ${validation.passedCount}/${validation.totalCount} cases in ${validation.runtimeMs}ms`
    : String(validation.error || 'Reference validation failed in draft state').slice(0, 400);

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
        changeSummary:
          typeof body.changeSummary === 'string' && body.changeSummary.trim()
            ? body.changeSummary.trim().slice(0, 200)
            : `Initial ${parsed.status} creation`,
        snapshotJson: recordValues,
        createdByUserId: auth.user.id,
        createdAt: now,
      });
    });

    invalidateServerCatalogCache();

    return NextResponse.json(
      {
        problem: {
          ...stripProblemForClient(parsed.built),
          status: parsed.status,
          qualityStatus,
          qualityNotes,
          version: 1,
        },
        validation,
      },
      { status: 201 }
    );
  } catch (err) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      return NextResponse.json({ error: 'A problem with that code already exists.' }, { status: 409 });
    }
    console.error('POST /api/staff/problems failed:', err);
    return NextResponse.json({ error: 'Failed to create custom problem.' }, { status: 500 });
  }
}
