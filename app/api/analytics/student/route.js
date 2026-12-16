import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { getStudentAnalytics } from '@/lib/server/analyticsService.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';
import { logServerEvent } from '@/lib/server/apiResponse.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const allProblems = await getAllServerProblems();
    const analytics = await getStudentAnalytics(auth.user.id, allProblems);

    return NextResponse.json({
      ok: true,
      userId: auth.user.userId,
      totalCatalogProblems: allProblems.length,
      ...analytics,
    });
  } catch (err) {
    logServerEvent('error', 'analytics_student_failed', { error: err?.message });
    return NextResponse.json({ error: 'Failed to load submission analytics.' }, { status: 500 });
  }
}
