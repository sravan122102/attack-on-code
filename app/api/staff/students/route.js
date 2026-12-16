import { NextResponse } from 'next/server';
import { createPool, db } from '@/db/index.js';
import { submissions, users } from '@/db/schema.js';
import { requireAuth, requireRole } from '@/lib/server/authSecurity.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const auth = await requireAuth(request);
  if (auth.errorResponse) return auth.errorResponse;

  const roleError = requireRole(auth.user, ['organizer', 'admin']);
  if (roleError) return roleError;

  try {
    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 20)));
    const search = String(url.searchParams.get('search') || '').trim().toLowerCase();
    const batch = String(url.searchParams.get('batch') || 'ALL').trim();
    const sort = String(url.searchParams.get('sort') || 'totalScore').trim();

    const [allUsers, subStatsMap] = await Promise.all([
      db
        .select({
          id: users.id,
          userId: users.userId,
          fullName: users.fullName,
          role: users.role,
          batchName: users.batchName,
          preferredLanguage: users.preferredLanguage,
          rating: users.rating,
          xp: users.xp,
          streak: users.streak,
          solvedIds: users.solvedIds,
          totalScore: users.totalScore,
          comboStreak: users.comboStreak,
          bestCombo: users.bestCombo,
          currentStage: users.currentStage,
          lastActiveDate: users.lastActiveDate,
        })
        .from(users)
        .limit(1000),
      (async () => {
        const map = new Map();
        const pool = createPool();
        if (pool) {
          const res = await pool.query(
            `SELECT user_db_id,
                    COUNT(*)::int AS total_subs,
                    COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted_subs,
                    COALESCE(AVG(runtime_ms) FILTER (WHERE verdict = 'ACCEPTED'), 0)::int AS avg_runtime_ms
             FROM submissions
             GROUP BY user_db_id`
          );
          for (const r of res.rows) {
            map.set(Number(r.user_db_id), {
              totalSubmissions: Number(r.total_subs) || 0,
              acceptedSubmissions: Number(r.accepted_subs) || 0,
              avgRuntimeMs: Number(r.avg_runtime_ms) || 0,
            });
          }
          return map;
        }
        const subRows = await db
          .select({
            userDbId: submissions.userDbId,
            verdict: submissions.verdict,
            runtimeMs: submissions.runtimeMs,
          })
          .from(submissions)
          .limit(5000);
        for (const s of subRows) {
          const cur = map.get(s.userDbId) || {
            totalSubmissions: 0,
            acceptedSubmissions: 0,
            runtimeSum: 0,
          };
          cur.totalSubmissions += 1;
          if (s.verdict === 'ACCEPTED') {
            cur.acceptedSubmissions += 1;
            cur.runtimeSum += Number(s.runtimeMs) || 0;
          }
          map.set(s.userDbId, cur);
        }
        for (const [uid, v] of map.entries()) {
          v.avgRuntimeMs =
            v.acceptedSubmissions > 0 ? Math.round(v.runtimeSum / v.acceptedSubmissions) : 0;
          map.set(uid, v);
        }
        return map;
      })(),
    ]);

    const enriched = allUsers
      .map((u) => {
        const s = subStatsMap.get(u.id) || {
          totalSubmissions: 0,
          acceptedSubmissions: 0,
          avgRuntimeMs: 0,
        };
        const solvedCount = Array.isArray(u.solvedIds) ? u.solvedIds.length : 0;
        return {
          id: u.id,
          userId: u.userId,
          fullName: u.fullName,
          role: u.role,
          batchName: u.batchName,
          preferredLanguage: u.preferredLanguage,
          rating: u.rating,
          xp: u.xp,
          streak: u.streak,
          totalScore: u.totalScore,
          solvedCount,
          comboStreak: u.comboStreak,
          bestCombo: u.bestCombo,
          currentStage: u.currentStage,
          lastActiveDate: u.lastActiveDate,
          totalSubmissions: s.totalSubmissions,
          acceptedSubmissions: s.acceptedSubmissions,
          acceptanceRatePct:
            s.totalSubmissions > 0
              ? Math.round((s.acceptedSubmissions / s.totalSubmissions) * 100)
              : null,
          avgRuntimeMs: s.avgRuntimeMs,
        };
      })
      .filter((u) => {
        if (batch && batch !== 'ALL' && u.batchName !== batch) return false;
        if (search) {
          const hay = `${u.userId} ${u.fullName} ${u.batchName} ${u.role}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    enriched.sort((a, b) => {
      if (sort === 'xp') return b.xp - a.xp || b.totalScore - a.totalScore;
      if (sort === 'rating') return b.rating - a.rating || b.totalScore - a.totalScore;
      if (sort === 'solved') return b.solvedCount - a.solvedCount || b.totalScore - a.totalScore;
      if (sort === 'acceptance') {
        return (b.acceptanceRatePct ?? -1) - (a.acceptanceRatePct ?? -1);
      }
      return b.totalScore - a.totalScore || b.xp - a.xp;
    });

    const totalCount = enriched.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const safePage = Math.min(totalPages, page);
    const items = enriched.slice((safePage - 1) * limit, safePage * limit);

    return NextResponse.json({
      ok: true,
      page: safePage,
      limit,
      totalCount,
      totalPages,
      items,
    });
  } catch (err) {
    console.error('GET /api/staff/students failed:', err);
    return NextResponse.json({ error: 'Failed to load student analytics.' }, { status: 500 });
  }
}
