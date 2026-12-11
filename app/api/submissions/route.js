import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { submissions, users } from '@/db/schema.js';
import {
  parseJsonBody,
  requireAuth,
  toSafeUser,
  verifyCsrf,
} from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_LANGUAGES = new Set(['python', 'cpp', 'java', 'c']);
const VALID_VERDICTS = new Set([
  'ACCEPTED',
  'WRONG_ANSWER',
  'TIME_LIMIT_EXCEEDED',
  'RUNTIME_ERROR',
  'COMPILE_ERROR',
]);

export async function POST(request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const me = auth.user;
  const body = await parseJsonBody(request);

  const contestId =
    typeof body.contestId === 'string' ? body.contestId.slice(0, 128) : 'contest-titan-14';
  const problemId = typeof body.problemId === 'string' ? body.problemId.slice(0, 64) : '';
  const problemCode = typeof body.problemCode === 'string' ? body.problemCode.slice(0, 16) : '';
  const problemTitle = typeof body.problemTitle === 'string' ? body.problemTitle.slice(0, 140) : '';
  const language =
    typeof body.language === 'string' && VALID_LANGUAGES.has(body.language) ? body.language : '';
  const verdict =
    typeof body.verdict === 'string' && VALID_VERDICTS.has(body.verdict) ? body.verdict : '';
  const code = typeof body.code === 'string' ? body.code.slice(0, 20000) : '';

  if (!problemId || !problemCode || !problemTitle || !language || !verdict || !code) {
    return NextResponse.json({ error: 'Missing required submission fields.' }, { status: 400 });
  }

  const passedCount = Math.min(20, Math.max(0, Math.round(Number(body.passedCount) || 0)));
  const totalCount = Math.min(20, Math.max(1, Math.round(Number(body.totalCount) || 6)));
  const runtimeMs = Math.min(10000, Math.max(0, Math.round(Number(body.runtimeMs) || 0)));
  const complexity = typeof body.complexity === 'string' ? body.complexity.slice(0, 32) : 'O(n)';
  const score = Math.min(5000, Math.max(0, Math.round(Number(body.score) || 0)));
  const xpEarned = Math.min(2000, Math.max(0, Math.round(Number(body.xpEarned) || 0)));
  const ratingDelta = Math.min(100, Math.max(0, Math.round(Number(body.ratingDelta) || 0)));

  const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    await db.insert(submissions).values({
      id: subId,
      userDbId: me.id,
      contestId,
      problemId,
      problemCode,
      problemTitle,
      language,
      verdict,
      passedCount,
      totalCount,
      runtimeMs,
      complexity,
      score,
      code,
    });

    let updatedUser = me;
    if (verdict === 'ACCEPTED' && score > 0) {
      const prevSolved = Array.isArray(me.solvedIds) ? me.solvedIds : [];
      const alreadySolved = prevSolved.includes(problemId);
      const nextSolvedIds = alreadySolved ? prevSolved : [...prevSolved, problemId].slice(0, 150);
      const nextXp = me.xp + xpEarned;
      const nextRating = Math.min(5000, me.rating + (alreadySolved ? 6 : ratingDelta));
      const nextScore = me.totalScore + score;
      const nextLives = me.livesEarned + passedCount;
      const nextRuntime = me.avgRuntimeMs
        ? Math.round((me.avgRuntimeMs + runtimeMs) / 2)
        : Math.max(4, runtimeMs);

      const updatedRows = await db
        .update(users)
        .set({
          rating: nextRating,
          xp: nextXp,
          streak: Math.max(1, me.streak),
          solvedIds: nextSolvedIds,
          livesEarned: nextLives,
          totalScore: nextScore,
          avgRuntimeMs: nextRuntime,
          preferredLanguage: language,
          updatedAt: new Date(),
        })
        .where(eq(users.id, me.id))
        .returning();

      if (updatedRows[0]) {
        updatedUser = toSafeUser(updatedRows[0]);
      }
    }

    return NextResponse.json({ id: subId, user: updatedUser }, { status: 201 });
  } catch (err) {
    console.error('POST /api/submissions failed:', err);
    return NextResponse.json({ error: 'Failed to save submission.' }, { status: 500 });
  }
}
