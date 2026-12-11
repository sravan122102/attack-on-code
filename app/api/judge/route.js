import { NextResponse } from 'next/server';
import {
  checkSlidingRateLimit,
  parseJsonBody,
  requireAuth,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { executeJudgeRequest } from '@/lib/server/judgeService.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_LANGUAGES = new Set(['python', 'cpp', 'java', 'c']);

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const uidKey = String(auth.user.id);
  if (!checkSlidingRateLimit('judge', uidKey, 25, 60_000)) {
    return NextResponse.json(
      { error: 'Rate limit exceeded — wait a few seconds before submitting again.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (typeof body.language !== 'string' || !VALID_LANGUAGES.has(body.language)) {
    return NextResponse.json(
      { error: 'Unsupported language. Choose python, cpp, java, or c.' },
      { status: 400 }
    );
  }

  if (typeof body.code !== 'string' || body.code.length === 0 || body.code.length > 20000) {
    return NextResponse.json(
      { error: 'Source code must be between 1 and 20,000 characters.' },
      { status: 400 }
    );
  }

  if (typeof body.problemId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(body.problemId)) {
    return NextResponse.json({ error: 'Invalid problem ID.' }, { status: 400 });
  }

  if (
    typeof body.methodName !== 'string' ||
    !/^[a-zA-Z_][a-zA-Z0-9_]{0,60}$/.test(body.methodName)
  ) {
    return NextResponse.json({ error: 'Invalid method name.' }, { status: 400 });
  }

  const safeTestCases = Array.isArray(body.testCases)
    ? body.testCases.slice(0, 12).map((tc, idx) => ({
        id: typeof tc?.id === 'string' ? tc.id.slice(0, 64) : `tc-${idx + 1}`,
        label: typeof tc?.label === 'string' ? tc.label.slice(0, 48) : `Case ${idx + 1}`,
        input: typeof tc?.input === 'string' ? tc.input.slice(0, 500) : '',
        expectedOutput: typeof tc?.expectedOutput === 'string' ? tc.expectedOutput.slice(0, 500) : '',
        isHidden: Boolean(tc?.isHidden),
      }))
    : [];

  try {
    const result = executeJudgeRequest({
      language: body.language,
      code: body.code,
      problemId: body.problemId,
      methodName: body.methodName,
      targetComplexity:
        typeof body.targetComplexity === 'string' ? body.targetComplexity.slice(0, 32) : 'O(n)',
      timeLimitMs:
        typeof body.timeLimitMs === 'number' && Number.isFinite(body.timeLimitMs)
          ? Math.min(3000, Math.max(500, Math.round(body.timeLimitMs)))
          : 1000,
      testCases: safeTestCases,
      isFullSubmit: Boolean(body.isFullSubmit),
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('Judge execution error:', err);
    return NextResponse.json(
      { error: 'Judge sandbox encountered an internal error.' },
      { status: 500 }
    );
  }
}
