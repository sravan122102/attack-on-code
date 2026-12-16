import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/db/index.js';
import { judgeReceipts } from '@/db/schema.js';
import {
  checkSlidingRateLimit,
  parseJsonBody,
  requireAuth,
  sha256Hex,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { resolveLanguageSpec, VERDICTS } from '@/lib/server/judge/languages.js';
import { executeJudgeRequestWithConfig } from '@/lib/server/judgeService.js';
import { getServerProblemById } from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const uidKey = String(auth.user.id);
  if (!checkSlidingRateLimit('judge', uidKey, 30, 60_000)) {
    return NextResponse.json(
      { error: 'Rate limit exceeded — wait a few seconds before submitting again.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const { normalized: language, spec, capabilities } = resolveLanguageSpec(body.language);
  if (!spec) {
    const supportedList = capabilities.verifiedLanguages.map((l) => l.id).join(', ');
    return NextResponse.json(
      {
        error: `Language "${body.language}" is not installed on this judge host. Verified languages: ${supportedList}.`,
      },
      { status: 400 }
    );
  }

  if (typeof body.code !== 'string' || body.code.length === 0 || body.code.length > 30000) {
    return NextResponse.json(
      { error: 'Source code must be between 1 and 30,000 characters.' },
      { status: 400 }
    );
  }

  if (typeof body.problemId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.problemId)) {
    return NextResponse.json({ error: 'Invalid problem ID.' }, { status: 400 });
  }

  const problem = await getServerProblemById(body.problemId);
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found on server.' }, { status: 404 });
  }

  const isFullSubmit = Boolean(body.isFullSubmit);
  const customTestCases =
    !isFullSubmit && Array.isArray(body.customTestCases)
      ? body.customTestCases.slice(0, 6).map((tc, idx) => ({
          id: typeof tc?.id === 'string' ? tc.id.slice(0, 64) : `custom-${idx + 1}`,
          label: typeof tc?.label === 'string' ? tc.label.slice(0, 48) : `Case ${idx + 1}`,
          input: typeof tc?.input === 'string' ? tc.input.slice(0, 1000) : '',
          expectedOutput:
            typeof tc?.expectedOutput === 'string' ? tc.expectedOutput.slice(0, 1000) : '',
          args: Array.isArray(tc?.args) ? tc.args : undefined,
          expected: tc?.expected !== undefined ? tc.expected : undefined,
          isHidden: false,
        }))
      : undefined;

  try {
    const result = await executeJudgeRequestWithConfig({
      problem,
      language,
      code: body.code,
      isFullSubmit,
      customTestCases,
    });

    if (!isFullSubmit || result.finalVerdict === VERDICTS.INTERNAL_ERROR) {
      return NextResponse.json(result);
    }

    const expectedTotal =
      (problem.publicTestCases?.length || 0) + (problem.hiddenTestCases?.length || 0);
    const totalCount = Math.max(1, expectedTotal || (result.testOutcomes?.length || 0));
    const passedCount = (result.testOutcomes || []).filter((o) => o.status === 'PASSED').length;
    const partialScore =
      result.partialScoring?.partialScore ?? (result.finalVerdict === VERDICTS.ACCEPTED ? 100 : 0);
    const maxPartialScore = result.partialScoring?.maxPartialScore ?? 100;

    const receiptNonce = crypto.randomUUID();
    const codeHash = sha256Hex(body.code);
    await db.insert(judgeReceipts).values({
      nonce: receiptNonce,
      userDbId: auth.user.id,
      problemId: problem.id,
      language,
      codeHash,
      verdict: result.finalVerdict,
      passedCount,
      totalCount,
      runtimeMs: Math.max(1, Math.round(Number(result.totalRuntimeMs) || 1)),
      memoryKb: Math.max(0, Math.round(Number(result.peakMemoryKb) || 0)),
      compileMs: Math.max(0, Math.round(Number(result.compileTimeMs) || 0)),
      compilerVersion: String(result.compilerVersion || '').slice(0, 80),
      partialScore,
      maxPartialScore,
      complexity: String(result.detectedComplexity || problem.targetComplexity || 'O(n)').slice(0, 32),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    return NextResponse.json({
      ...result,
      receiptNonce,
      passedCount,
      totalCount,
      partialScore,
      maxPartialScore,
    });
  } catch (err) {
    console.error('Judge execution error:', err);
    return NextResponse.json(
      {
        finalVerdict: VERDICTS.INTERNAL_ERROR,
        error: 'Judge sandbox encountered an internal error.',
      },
      { status: 500 }
    );
  }
}
