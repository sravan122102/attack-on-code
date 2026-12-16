import { NextResponse } from 'next/server';
import {
  parseJsonBody,
  requireAuth,
  requireRole,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';
import {
  getJudgeMonitorSnapshot,
  requeueFailedJob,
  setWorkerEnabled,
} from '@/lib/server/judge/queueWorker.js';
import { getJudgeCapabilities } from '@/lib/server/judgeService.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  const [monitor, capabilities] = await Promise.all([
    getJudgeMonitorSnapshot(),
    Promise.resolve(getJudgeCapabilities()),
  ]);

  return NextResponse.json({
    ...monitor,
    capabilities,
  });
}

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['admin']);
  if (roleError) return roleError;

  const body = await parseJsonBody(request);
  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'requeue') {
    const jobId = typeof body.jobId === 'string' ? body.jobId.trim() : '';
    if (!jobId) {
      return NextResponse.json({ error: 'jobId is required.' }, { status: 400 });
    }
    const res = await requeueFailedJob(jobId, auth.user.id);
    if (res.error) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json(res);
  }

  if (action === 'toggle_worker') {
    const enabled = Boolean(body.enabled);
    const worker = await setWorkerEnabled(enabled, auth.user.id);
    return NextResponse.json({ ok: true, worker });
  }

  return NextResponse.json({ error: 'Unsupported judge monitor action.' }, { status: 400 });
}
