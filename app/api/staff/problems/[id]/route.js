import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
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

export async function PATCH(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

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
    const existingRows = await db
      .select()
      .from(customProblems)
      .where(eq(customProblems.id, problemId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: 'Custom problem not found.' }, { status: 404 });
    }

    const body = await parseJsonBody(request);
    if (typeof body.isPublished === 'boolean' && Object.keys(body).length === 1) {
      const updated = await db
        .update(customProblems)
        .set({
          isPublished: body.isPublished,
          version: (Number(existing.version) || 1) + 1,
          updatedAt: new Date(),
        })
        .where(eq(customProblems.id, problemId))
        .returning();
      invalidateServerCatalogCache();
      return NextResponse.json({ problem: updated[0] });
    }

    const mergedBody = {
      ...existing,
      ...body,
    };
    const parsed = validateAndBuildCustomProblemPayload(mergedBody, existing.id);
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const validation = validateProblemReferenceSolution(parsed.built);
    if (!validation.ok) {
      return NextResponse.json(
        { error: `Updated reference solution failed validation: ${validation.error}` },
        { status: 400 }
      );
    }

    const r = parsed.raw;
    await db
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
        isPublished: typeof body.isPublished === 'boolean' ? body.isPublished : existing.isPublished,
        version: (Number(existing.version) || 1) + 1,
        updatedAt: new Date(),
      })
      .where(eq(customProblems.id, problemId));

    invalidateServerCatalogCache();
    return NextResponse.json({
      problem: stripProblemForClient(parsed.built),
      validation,
    });
  } catch (err) {
    console.error('PATCH /api/staff/problems/[id] failed:', err);
    return NextResponse.json({ error: 'Failed to update custom problem.' }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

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
    const removed = await db
      .delete(customProblems)
      .where(eq(customProblems.id, problemId))
      .returning();

    if (!removed || removed.length === 0) {
      return NextResponse.json({ error: 'Custom problem not found.' }, { status: 404 });
    }

    invalidateServerCatalogCache();
    return NextResponse.json({ ok: true, deletedId: problemId });
  } catch (err) {
    console.error('DELETE /api/staff/problems/[id] failed:', err);
    return NextResponse.json({ error: 'Failed to delete custom problem.' }, { status: 500 });
  }
}
