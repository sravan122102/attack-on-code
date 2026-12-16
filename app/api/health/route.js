import { NextResponse } from 'next/server';
import { checkDatabaseHealth } from '@/db/index.js';
import { validateEnvironment } from '@/lib/server/envValidation.js';
import { getJudgeCapabilities } from '@/lib/server/judgeService.js';
import { getWorkerStatus } from '@/lib/server/judge/queueWorker.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [dbHealth, worker] = await Promise.all([
    checkDatabaseHealth(2500),
    getWorkerStatus().catch(() => ({ status: 'DEGRADED', activeJobs: 0, processedCount: 0 })),
  ]);
  const capabilities = getJudgeCapabilities();
  const envReport = validateEnvironment();

  const judgeHealthy =
    capabilities.verifiedLanguages.length > 0 && worker?.status !== 'ERROR';
  const overallOk = dbHealth.ok && judgeHealthy;

  return NextResponse.json(
    {
      ok: overallOk,
      status: overallOk ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      judgeVersion: capabilities.judgeVersion,
      compilers: capabilities.verifiedLanguages.map((l) => l.id),
      services: {
        application: { ok: true, env: envReport.nodeEnv },
        database: {
          ok: dbHealth.ok,
          mode: dbHealth.mode,
          latencyMs: dbHealth.latencyMs,
        },
        worker: {
          ok: worker?.status !== 'ERROR',
          status: worker?.status || 'UNKNOWN',
          activeJobs: Number(worker?.activeJobs) || 0,
          processedCount: Number(worker?.processedCount) || 0,
        },
        evaluation: {
          ok: capabilities.verifiedLanguages.length > 0,
          verifiedRuntimes: capabilities.verifiedLanguages.map((l) => ({
            id: l.id,
            version: l.version,
          })),
        },
      },
    },
    { status: overallOk ? 200 : 503 }
  );
}
