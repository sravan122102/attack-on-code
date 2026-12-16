import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/authSecurity.js';
import {
  getEvaluationJobWithResult,
  subscribeToJobEvents,
} from '@/lib/server/judge/queueWorker.js';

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

  const initial = await getEvaluationJobWithResult(jobId);
  if (!initial.job) {
    return NextResponse.json({ error: 'Evaluation job not found.' }, { status: 404 });
  }

  if (initial.job.userDbId !== auth.user.id && auth.user.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let unsubscribe = () => {};
      let heartbeatId = null;
      let safetyTimer = null;

      const closeStream = () => {
        if (closed) return;
        closed = true;
        if (heartbeatId) clearInterval(heartbeatId);
        if (safetyTimer) clearTimeout(safetyTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // ignore
        }
      };

      const sendEvent = (eventName, data) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closeStream();
        }
      };

      if (initial.job.status === 'COMPLETED' || initial.job.status === 'FAILED') {
        sendEvent('completed', {
          jobId,
          status: initial.job.status,
          result: initial.result || {
            jobId,
            finalVerdict: initial.job.verdict || 'INTERNAL_ERROR',
            receiptNonce: initial.job.receiptNonce,
            testOutcomes: [],
          },
        });
        closeStream();
        return;
      }

      sendEvent('status', {
        jobId,
        status: initial.job.status,
        totalCases: initial.job.totalCount,
      });

      unsubscribe = subscribeToJobEvents(jobId, (evt) => {
        const evtName = evt.type || 'update';
        sendEvent(evtName, evt);
        if (evtName === 'completed') {
          closeStream();
        }
      });

      heartbeatId = setInterval(() => {
        sendEvent('ping', { ts: Date.now() });
      }, 15000);

      safetyTimer = setTimeout(() => {
        closeStream();
      }, 60000);

      request.signal?.addEventListener('abort', closeStream);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
