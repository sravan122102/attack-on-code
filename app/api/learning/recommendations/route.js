import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/authSecurity.js';
import { fetchUserSubmissionFacts } from '@/lib/server/analyticsService.js';
import { computeLearningIntelligence } from '@/lib/server/learningEngine.js';
import { getAllServerProblems } from '@/lib/server/problemsCatalogServer.js';
import { logServerEvent } from '@/lib/server/apiResponse.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const url = new URL(request.url);
    const topicFilter = url.searchParams.get('topic') || 'ALL';

    const [allProblems, facts] = await Promise.all([
      getAllServerProblems(),
      fetchUserSubmissionFacts(auth.user.id),
    ]);

    const intelligence = computeLearningIntelligence({
      userRow: auth.user,
      submissionFacts: facts.subs,
      catalogProblems: allProblems,
      filterTopic: topicFilter,
    });

    return NextResponse.json({
      ok: true,
      userId: auth.user.userId,
      topicFilter,
      ...intelligence,
    });
  } catch (err) {
    logServerEvent('error', 'learning_recommendations_failed', { error: err?.message });
    return NextResponse.json({ error: 'Failed to compute learning recommendations.' }, { status: 500 });
  }
}
