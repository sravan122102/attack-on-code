import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { getEvaluationJobWithResult } from '@/lib/server/judge/queueWorker.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const params = await context.params;
  const jobId = typeof params?.jobId === 'string' ? params.jobId.trim() : '';
  if (!jobId) {
    return NextResponse.json({ error: 'Job ID is required.' }, { status: 400 });
  }

  const { job, result } = await getEvaluationJobWithResult(jobId);
  if (!job) {
    return NextResponse.json({ error: 'Evaluation job not found.' }, { status: 404 });
  }

  if (job.userDbId !== auth.user.id && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  return NextResponse.json({
    jobId: job.id,
    status: job.status,
    verdict: job.verdict,
    language: job.language,
    compilerVersion: job.compilerVersion,
    judgeVersion: job.judgeVersion,
    queueTimeMs: job.queueTimeMs,
    compileTimeMs: job.compileTimeMs,
    executionTimeMs: job.executionTimeMs,
    peakMemoryKb: job.peakMemoryKb,
    passedCount: job.passedCount,
    totalCount: job.totalCount,
    partialScore: job.partialScore,
    maxPartialScore: job.maxPartialScore,
    receiptNonce: job.receiptNonce,
    result,
  });
}
