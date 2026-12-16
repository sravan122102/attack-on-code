import { NextResponse } from 'next/server';
import {
  checkSlidingRateLimit,
  parseJsonBody,
  requireAuth,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { resolveLanguageSpec } from '@/lib/server/judge/languages.js';
import { enqueueEvaluationJob } from '@/lib/server/judge/queueWorker.js';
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
  const contestId =
    typeof body.contestId === 'string' && body.contestId.trim()
      ? body.contestId.trim().slice(0, 128)
      : 'contest-titan-14';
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
    const queued = await enqueueEvaluationJob({
      userDbId: auth.user.id,
      problem,
      contestId,
      language,
      code: body.code,
      isFullSubmit,
      customTestCases,
    });

    return NextResponse.json(
      {
        jobId: queued.jobId,
        status: queued.status,
        language,
        compilerVersion: spec.version,
        judgeVersion: capabilities.judgeVersion,
      },
      { status: 202 }
    );
  } catch (err) {
    console.error('POST /api/judge/submit failed:', err);
    return NextResponse.json(
      { error: 'Unable to enqueue evaluation job.' },
      { status: 500 }
    );
  }
}
