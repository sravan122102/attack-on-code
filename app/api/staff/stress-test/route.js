import { NextResponse } from 'next/server';
import {
  checkSlidingRateLimit,
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import { resolveLanguageSpec } from '@/lib/server/judge/languages.js';
import { runStressTestSession } from '@/lib/server/judge/stressTester.js';
import { getServerProblemById } from '@/lib/server/problemsCatalogServer.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  if (!checkSlidingRateLimit('stress-test', String(auth.user.id), 12, 60_000)) {
    return NextResponse.json(
      { error: 'Stress-test rate limit exceeded. Wait a few seconds and retry.' },
      { status: 429 }
    );
  }

  const body = await parseJsonBody(request);
  const problemId = typeof body.problemId === 'string' ? body.problemId.trim().slice(0, 64) : '';
  const problem = problemId ? await getServerProblemById(problemId) : null;
  if (!problem) {
    return NextResponse.json({ error: 'Challenge not found.' }, { status: 404 });
  }

  const generatorCode = typeof body.generatorCode === 'string' ? body.generatorCode.slice(0, 15000) : '';
  const candidateCode = typeof body.candidateCode === 'string' ? body.candidateCode.slice(0, 30000) : '';
  const referenceCode = typeof body.referenceCode === 'string' ? body.referenceCode.slice(0, 30000) : '';
  const { normalized: candidateLanguage, spec } = resolveLanguageSpec(body.candidateLanguage || 'python');

  if (!spec) {
    return NextResponse.json({ error: 'Unsupported candidate runtime language.' }, { status: 400 });
  }
  if (!generatorCode.trim() || !candidateCode.trim()) {
    return NextResponse.json(
      { error: 'Both generatorCode and candidateCode are required.' },
      { status: 400 }
    );
  }

  const count = Math.min(30, Math.max(1, Math.round(Number(body.count) || 10)));
  const baseSeed = Math.trunc(Number(body.baseSeed) || 1337);
  const mode = typeof body.mode === 'string' ? body.mode.slice(0, 32) : 'random';

  const sessionRes = runStressTestSession({
    problem,
    generatorCode,
    referenceCode: referenceCode || problem.referenceSolution,
    candidateCode,
    candidateLanguage,
    count,
    baseSeed,
    mode,
  });

  if (!sessionRes.ok) {
    return NextResponse.json({ error: sessionRes.error }, { status: 400 });
  }

  return NextResponse.json(sessionRes);
}
