import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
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
    const now = new Date();
    const nextVersion = (Number(existing.version) || 1) + 1;

    // Fast status/publish toggle
    const keys = Object.keys(body);
    const isToggleOnly =
      keys.length <= 2 &&
      (typeof body.isPublished === 'boolean' || body.status === 'draft' || body.status === 'published');

    if (isToggleOnly) {
      const nextPublished =
        typeof body.isPublished === 'boolean'
          ? body.isPublished
          : body.status === 'published';
      const nextStatus = nextPublished ? 'published' : 'draft';

      if (nextPublished) {
        const checkPayload = validateAndBuildCustomProblemPayload(existing, existing.id);
        if (!checkPayload.error) {
          const checkRef = validateProblemReferenceSolution(checkPayload.built);
          if (!checkRef.ok) {
            return NextResponse.json(
              { error: `Cannot publish: reference solution fails (${checkRef.error})` },
              { status: 400 }
            );
          }
        }
      }

      const updated = await db.transaction(async (tx) => {
        const [u] = await tx
          .update(customProblems)
          .set({
            isPublished: nextPublished,
            status: nextStatus,
            version: nextVersion,
            updatedAt: now,
          })
          .where(eq(customProblems.id, problemId))
          .returning();

        await tx.insert(problemVersions).values({
          problemId,
          version: nextVersion,
          status: nextStatus,
          qualityStatus: existing.qualityStatus || 'verified',
          changeSummary: `Changed status to ${nextStatus}`,
          snapshotJson: u || existing,
          createdByUserId: auth.user.id,
          createdAt: now,
        });

        return u;
      });

      invalidateServerCatalogCache();
      return NextResponse.json({ problem: updated });
    }

    const mergedBody = {
      ...existing,
      ...body,
    };
    const parsed = validateAndBuildCustomProblemPayload(mergedBody, existing.id);
    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    // Duplicate title guard (excluding itself)
    const allCatalog = await getAllServerProblems();
    const normTitle = parsed.raw.title.trim().toLowerCase();
    const collision = allCatalog.find(
      (p) => p.id !== problemId && String(p.title || '').trim().toLowerCase() === normTitle
    );
    if (collision) {
      return NextResponse.json(
        { error: `Duplicate title "${parsed.raw.title}" collides with ${collision.code}.` },
        { status: 409 }
      );
    }

    const validation = validateProblemReferenceSolution(parsed.built);
    if (!validation.ok && parsed.isPublished) {
      return NextResponse.json(
        { error: `Updated reference solution failed validation: ${validation.error}` },
        { status: 400 }
      );
    }

    const qualityStatus = validation.ok ? 'verified' : 'needs_review';
    const qualityNotes = validation.ok
      ? `Passed ${validation.passedCount}/${validation.totalCount} cases in ${validation.runtimeMs}ms`
      : String(validation.error || 'Reference check failed in draft').slice(0, 400);

    const r = parsed.raw;
    const nextSnapshot = {
      id: problemId,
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
      qualityStatus,
      qualityNotes,
      isPublished: parsed.isPublished,
      version: nextVersion,
      updatedAt: now,
    };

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
          qualityStatus,
          qualityNotes,
          isPublished: parsed.isPublished,
          version: nextVersion,
          updatedAt: now,
        })
        .where(eq(customProblems.id, problemId));

      await tx.insert(problemVersions).values({
        problemId,
        version: nextVersion,
        status: parsed.status,
        qualityStatus,
        changeSummary:
          typeof body.changeSummary === 'string' && body.changeSummary.trim()
            ? body.changeSummary.trim().slice(0, 200)
            : `Updated to v${nextVersion} (${parsed.status})`,
        snapshotJson: nextSnapshot,
        createdByUserId: auth.user.id,
        createdAt: now,
      });
    });

    invalidateServerCatalogCache();
    return NextResponse.json({
      problem: {
        ...stripProblemForClient(parsed.built),
        status: parsed.status,
        qualityStatus,
        qualityNotes,
        version: nextVersion,
      },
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
