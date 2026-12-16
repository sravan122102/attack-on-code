import { NextResponse } from 'next/server';
import { getJudgeCapabilities } from '@/lib/server/judgeService.js';
import { getWorkerHealthSummary } from '@/lib/server/judge/queueWorker.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const capabilities = getJudgeCapabilities();
  const workerSummary = await getWorkerHealthSummary().catch(() => ({
    worker: { status: 'UNAVAILABLE', activeJobs: 0, processedCount: 0, internalErrorCount: 0 },
    queueDepth: 0,
    orphanedRecovered: 0,
  }));

  const isHealthy =
    capabilities.verifiedLanguages.length > 0 &&
    workerSummary.worker?.status !== 'ERROR';

  return NextResponse.json(
    {
      ok: isHealthy,
      service: 'judge',
      judgeVersion: capabilities.judgeVersion,
      worker: {
        workerId: workerSummary.worker?.workerId || 'worker-primary-1',
        status: workerSummary.worker?.status || 'UNKNOWN',
        concurrencyLimit: Number(workerSummary.worker?.concurrencyLimit) || 0,
        activeJobs: Number(workerSummary.worker?.activeJobs) || 0,
        queueDepth: workerSummary.queueDepth || 0,
        processedCount: Number(workerSummary.worker?.processedCount) || 0,
        internalErrorCount: Number(workerSummary.worker?.internalErrorCount) || 0,
        lastHeartbeatAt: workerSummary.worker?.lastHeartbeatAt || null,
      },
      evaluation: {
        sandboxBackend: capabilities.sandboxBackend,
        verifiedLanguages: capabilities.verifiedLanguages.map((l) => ({
          id: l.id,
          label: l.label,
          version: l.version,
        })),
        unavailableLanguages: (capabilities.unavailableLanguages || []).map((l) => ({
          id: l.id,
          label: l.label,
        })),
      },
      timestamp: new Date().toISOString(),
    },
    { status: isHealthy ? 200 : 503 }
  );
}
