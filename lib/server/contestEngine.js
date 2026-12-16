import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  contestParticipants,
  contestRegistrations,
  contests,
  contestScores,
  users,
} from '../../db/schema.js';

export function getContestPhase(contest, now = new Date()) {
  const nowMs = now.getTime();
  const startMs = contest?.startTime ? new Date(contest.startTime).getTime() : null;
  const endMs = contest?.endTime ? new Date(contest.endTime).getTime() : null;

  if (contest?.ratingFinalizedAt || contest?.status === 'Ended') {
    return {
      status: 'Ended',
      startsInSec: 0,
      remainingSec: 0,
      elapsedSec: contest?.durationMinutes ? contest.durationMinutes * 60 : 0,
      isSubmissionOpen: false,
    };
  }

  if (startMs && nowMs < startMs) {
    return {
      status: 'Upcoming',
      startsInSec: Math.max(0, Math.round((startMs - nowMs) / 1000)),
      remainingSec: contest?.durationMinutes ? contest.durationMinutes * 60 : 5400,
      elapsedSec: 0,
      isSubmissionOpen: false,
    };
  }

  if (endMs && nowMs > endMs) {
    return {
      status: 'Ended',
      startsInSec: 0,
      remainingSec: 0,
      elapsedSec: startMs ? Math.max(0, Math.round((endMs - startMs) / 1000)) : 0,
      isSubmissionOpen: false,
    };
  }

  if (contest?.status === 'Upcoming' && !startMs) {
    return {
      status: 'Upcoming',
      startsInSec: 0,
      remainingSec: (contest.durationMinutes || 90) * 60,
      elapsedSec: 0,
      isSubmissionOpen: false,
    };
  }

  const effectiveStartMs = startMs || (contest?.createdAt ? new Date(contest.createdAt).getTime() : nowMs);
  const effectiveEndMs =
    endMs || effectiveStartMs + Math.max(15, Number(contest?.durationMinutes) || 90) * 60 * 1000;

  const remainingSec = Math.max(0, Math.round((effectiveEndMs - nowMs) / 1000));
  const elapsedSec = Math.max(0, Math.round((nowMs - effectiveStartMs) / 1000));

  if (endMs && remainingSec <= 0) {
    return {
      status: 'Ended',
      startsInSec: 0,
      remainingSec: 0,
      elapsedSec,
      isSubmissionOpen: false,
    };
  }

  return {
    status: 'Live',
    startsInSec: 0,
    remainingSec,
    elapsedSec,
    isSubmissionOpen: true,
  };
}

/**
 * Deterministic Competitive Score for a contest problem (independent of arcade XP).
 * Score decays linearly with elapsed contest time and rewards faster runtime.
 */
export function computeContestProblemScore({
  problemDifficulty,
  elapsedContestSec,
  wrongAttemptsBeforeAc,
  runtimeMs,
  timeLimitMs = 1000,
}) {
  const basePoints =
    problemDifficulty === 'Hard' ? 1000 : problemDifficulty === 'Medium' ? 600 : 300;
  const elapsedMin = Math.max(0, Math.floor((Number(elapsedContestSec) || 0) / 60));
  const timePenaltyPts = Math.min(Math.round(basePoints * 0.45), elapsedMin * 3);
  const wrongPenaltyPts = Math.min(Math.round(basePoints * 0.35), wrongAttemptsBeforeAc * 25);
  const speedRatio = Math.max(0, 1 - Math.max(1, runtimeMs) / Math.max(100, timeLimitMs));
  const runtimeBonus = Math.round(speedRatio * 50);

  return Math.max(Math.round(basePoints * 0.3), basePoints - timePenaltyPts - wrongPenaltyPts + runtimeBonus);
}

/**
 * Multi-player Codeforces-style logistic ELO rating update algorithm.
 * Pure, deterministic, zero dependency on arcade XP.
 */
export function computeContestEloUpdates(standings = []) {
  if (!Array.isArray(standings) || standings.length < 2) {
    return standings.map((p, idx) => ({
      ...p,
      rank: idx + 1,
      ratingBefore: Number(p.ratingBefore) || 1200,
      ratingAfter: Number(p.ratingBefore) || 1200,
      ratingDelta: 0,
    }));
  }

  const sorted = [...standings].sort(
    (a, b) =>
      b.solvedCount - a.solvedCount ||
      b.totalScore - a.totalScore ||
      a.penaltySec - b.penaltySec
  );

  const n = sorted.length;
  const K = 40;

  return sorted.map((player, idx) => {
    const rA = Number(player.ratingBefore) || 1200;
    let expectedWins = 0;
    let actualWins = 0;

    for (let j = 0; j < n; j++) {
      if (j === idx) continue;
      const opp = sorted[j];
      const rB = Number(opp.ratingBefore) || 1200;
      const winProb = 1 / (1 + Math.pow(10, (rB - rA) / 400));
      expectedWins += winProb;

      if (
        player.solvedCount > opp.solvedCount ||
        (player.solvedCount === opp.solvedCount && player.totalScore > opp.totalScore) ||
        (player.solvedCount === opp.solvedCount &&
          player.totalScore === opp.totalScore &&
          player.penaltySec < opp.penaltySec)
      ) {
        actualWins += 1;
      } else if (
        player.solvedCount === opp.solvedCount &&
        player.totalScore === opp.totalScore &&
        player.penaltySec === opp.penaltySec
      ) {
        actualWins += 0.5;
      }
    }

    const expectedScore = expectedWins / (n - 1);
    const actualScore = actualWins / (n - 1);
    const rawDelta = Math.round(K * (actualScore - expectedScore) * Math.sqrt(Math.min(16, n) / 2));
    const boundedDelta = Math.max(-120, Math.min(120, rawDelta));
    const ratingAfter = Math.max(100, Math.min(5000, rA + boundedDelta));

    return {
      ...player,
      rank: idx + 1,
      ratingBefore: rA,
      ratingAfter,
      ratingDelta: ratingAfter - rA,
    };
  });
}

export async function recordContestSubmissionTx(
  tx,
  { contestRow, userRow, problem, verdict, runtimeMs, now = new Date() }
) {
  const phase = getContestPhase(contestRow, now);
  if (!phase.isSubmissionOpen) {
    return {
      errorStatus: 403,
      errorMessage:
        phase.status === 'Upcoming'
          ? 'This contest has not started yet.'
          : 'Submission window closed — this contest has ended.',
    };
  }

  const probIds = Array.isArray(contestRow.problemIds) ? contestRow.problemIds : [];
  if (probIds.length > 0 && !probIds.includes(problem.id)) {
    return {
      errorStatus: 400,
      errorMessage: 'This problem is not part of the selected contest.',
    };
  }

  // Verify user registered for contest
  const [regRow] = await tx
    .select()
    .from(contestRegistrations)
    .where(
      and(
        eq(contestRegistrations.contestId, contestRow.id),
        eq(contestRegistrations.userDbId, userRow.id)
      )
    )
    .limit(1);

  if (!regRow) {
    return {
      errorStatus: 403,
      errorMessage: 'You must register for this contest before submitting.',
    };
  }

  // Upsert per-problem contest score (prevents duplicate score awards on re-solve!)
  const [existingScore] = await tx
    .select()
    .from(contestScores)
    .where(
      and(
        eq(contestScores.contestId, contestRow.id),
        eq(contestScores.userDbId, userRow.id),
        eq(contestScores.problemId, problem.id)
      )
    )
    .limit(1);

  const isAccepted = verdict === 'ACCEPTED';
  const elapsedSec = phase.elapsedSec;

  if (!existingScore) {
    const score = isAccepted
      ? computeContestProblemScore({
          problemDifficulty: problem.difficulty,
          elapsedContestSec: elapsedSec,
          wrongAttemptsBeforeAc: 0,
          runtimeMs,
          timeLimitMs: problem.timeLimitMs,
        })
      : 0;
    const penaltySec = isAccepted ? elapsedSec : 0;

    await tx.insert(contestScores).values({
      contestId: contestRow.id,
      userDbId: userRow.id,
      problemId: problem.id,
      bestScore: score,
      attempts: 1,
      wrongAttempts: isAccepted ? 0 : 1,
      accepted: isAccepted,
      firstAcceptedAt: isAccepted ? now : null,
      penaltySec,
      bestRuntimeMs: isAccepted ? Math.max(1, runtimeMs) : 0,
      updatedAt: now,
    });
  } else {
    const nextAttempts = (Number(existingScore.attempts) || 0) + 1;
    // Once a contest problem is accepted, neither wrong attempts nor score re-awards inflate or erase it
    if (existingScore.accepted) {
      const nextRuntime =
        isAccepted && existingScore.bestRuntimeMs > 0
          ? Math.min(existingScore.bestRuntimeMs, Math.max(1, runtimeMs))
          : existingScore.bestRuntimeMs;
      await tx
        .update(contestScores)
        .set({
          attempts: nextAttempts,
          bestRuntimeMs: nextRuntime,
          updatedAt: now,
        })
        .where(eq(contestScores.id, existingScore.id));
    } else {
      const prevWrong = Number(existingScore.wrongAttempts) || 0;
      const nextWrong = isAccepted ? prevWrong : prevWrong + 1;
      const computedScore = isAccepted
        ? computeContestProblemScore({
            problemDifficulty: problem.difficulty,
            elapsedContestSec: elapsedSec,
            wrongAttemptsBeforeAc: prevWrong,
            runtimeMs,
            timeLimitMs: problem.timeLimitMs,
          })
        : 0;
      // ICPC penalty: solve elapsed time + 20 minutes per prior wrong attempt
      const penaltySec = isAccepted ? elapsedSec + prevWrong * 1200 : 0;

      await tx
        .update(contestScores)
        .set({
          bestScore: computedScore,
          attempts: nextAttempts,
          wrongAttempts: nextWrong,
          accepted: isAccepted,
          firstAcceptedAt: isAccepted ? now : null,
          penaltySec,
          bestRuntimeMs: isAccepted ? Math.max(1, runtimeMs) : 0,
          updatedAt: now,
        })
        .where(eq(contestScores.id, existingScore.id));
    }
  }

  // Recompute participant aggregate directly from contestScores rows (zero duplicate inflation)
  const allProblemScores = await tx
    .select()
    .from(contestScores)
    .where(
      and(
        eq(contestScores.contestId, contestRow.id),
        eq(contestScores.userDbId, userRow.id)
      )
    );

  let totalScore = 0;
  let solvedCount = 0;
  let totalPenaltySec = 0;
  for (const ps of allProblemScores) {
    if (ps.accepted) {
      solvedCount += 1;
      totalScore += Number(ps.bestScore) || 0;
      totalPenaltySec += Number(ps.penaltySec) || 0;
    }
  }

  const [existingPart] = await tx
    .select()
    .from(contestParticipants)
    .where(
      and(
        eq(contestParticipants.contestId, contestRow.id),
        eq(contestParticipants.userDbId, userRow.id)
      )
    )
    .limit(1);

  if (!existingPart) {
    await tx.insert(contestParticipants).values({
      contestId: contestRow.id,
      userDbId: userRow.id,
      totalScore,
      solvedCount,
      penaltySec: totalPenaltySec,
      ratingBefore: Number(userRow.rating) || 1200,
      ratingAfter: Number(userRow.rating) || 1200,
      ratingDelta: 0,
      rank: 0,
      updatedAt: now,
    });
  } else {
    await tx
      .update(contestParticipants)
      .set({
        totalScore,
        solvedCount,
        penaltySec: totalPenaltySec,
        updatedAt: now,
      })
      .where(eq(contestParticipants.id, existingPart.id));
  }

  return {
    ok: true,
    contestStanding: {
      contestId: contestRow.id,
      totalScore,
      solvedCount,
      penaltySec: totalPenaltySec,
    },
  };
}

export async function getContestDetailAndStandings(contestId, viewerUserId = null) {
  const [contestRow] = await db
    .select()
    .from(contests)
    .where(eq(contests.id, contestId))
    .limit(1);

  if (!contestRow) return null;

  const phase = getContestPhase(contestRow);
  const [registrations, partRows, scoreRows] = await Promise.all([
    db
      .select({
        userDbId: contestRegistrations.userDbId,
        registeredAt: contestRegistrations.registeredAt,
      })
      .from(contestRegistrations)
      .where(eq(contestRegistrations.contestId, contestId)),
    db
      .select({
        userDbId: contestParticipants.userDbId,
        totalScore: contestParticipants.totalScore,
        solvedCount: contestParticipants.solvedCount,
        penaltySec: contestParticipants.penaltySec,
        ratingBefore: contestParticipants.ratingBefore,
        ratingAfter: contestParticipants.ratingAfter,
        ratingDelta: contestParticipants.ratingDelta,
        rank: contestParticipants.rank,
        finalizedAt: contestParticipants.finalizedAt,
        userId: users.userId,
        fullName: users.fullName,
        batchName: users.batchName,
        rating: users.rating,
      })
      .from(contestParticipants)
      .innerJoin(users, eq(contestParticipants.userDbId, users.id))
      .where(eq(contestParticipants.contestId, contestId))
      .orderBy(
        desc(contestParticipants.solvedCount),
        desc(contestParticipants.totalScore),
        asc(contestParticipants.penaltySec)
      ),
    db
      .select()
      .from(contestScores)
      .where(eq(contestScores.contestId, contestId)),
  ]);

  const isRegistered = viewerUserId
    ? registrations.some((r) => r.userDbId === viewerUserId)
    : false;

  const problemStatsMap = new Map();
  for (const pid of Array.isArray(contestRow.problemIds) ? contestRow.problemIds : []) {
    problemStatsMap.set(pid, { problemId: pid, attempts: 0, solved: 0 });
  }
  for (const sc of scoreRows) {
    if (!problemStatsMap.has(sc.problemId)) {
      problemStatsMap.set(sc.problemId, { problemId: sc.problemId, attempts: 0, solved: 0 });
    }
    const rec = problemStatsMap.get(sc.problemId);
    rec.attempts += Number(sc.attempts) || 0;
    if (sc.accepted) rec.solved += 1;
  }

  return {
    contest: {
      id: contestRow.id,
      title: contestRow.title,
      description: contestRow.description,
      joinCode: contestRow.joinCode,
      inviteUrl: `https://attackoncode.gg/join/${contestRow.joinCode}`,
      status: phase.status,
      durationMinutes: contestRow.durationMinutes,
      startTime: contestRow.startTime instanceof Date ? contestRow.startTime.toISOString() : contestRow.startTime,
      endTime: contestRow.endTime instanceof Date ? contestRow.endTime.toISOString() : contestRow.endTime,
      startsInSec: phase.startsInSec,
      remainingSec: phase.remainingSec,
      elapsedSec: phase.elapsedSec,
      isSubmissionOpen: phase.isSubmissionOpen,
      scoringMode: contestRow.scoringMode,
      ratingEnabled: contestRow.ratingEnabled,
      ratingFinalizedAt: contestRow.ratingFinalizedAt,
      problemIds: Array.isArray(contestRow.problemIds) ? contestRow.problemIds : [],
      assignedBatchIds: Array.isArray(contestRow.assignedBatchIds) ? contestRow.assignedBatchIds : [],
      registeredCount: registrations.length,
      isRegistered,
    },
    standings: partRows.map((p, idx) => ({
      rank: p.rank > 0 ? p.rank : idx + 1,
      userId: p.userId,
      displayName: p.fullName,
      batchName: p.batchName,
      solvedCount: p.solvedCount,
      totalScore: p.totalScore,
      penaltySec: p.penaltySec,
      ratingBefore: p.ratingBefore,
      ratingAfter: p.ratingAfter,
      ratingDelta: p.ratingDelta,
      currentRating: p.rating,
      finalized: Boolean(p.finalizedAt),
      isCurrentUser: viewerUserId ? p.userDbId === viewerUserId : false,
    })),
    problemAnalytics: Array.from(problemStatsMap.values()).map((ps) => ({
      ...ps,
      solveRatePct: ps.attempts > 0 ? Math.round((ps.solved / ps.attempts) * 100) : null,
    })),
  };
}

export async function finalizeContestAndRatings(contestId) {
  const now = new Date();
  return db.transaction(async (tx) => {
    const [contestRow] = await tx
      .select()
      .from(contests)
      .where(eq(contests.id, contestId))
      .limit(1);

    if (!contestRow) return { errorStatus: 404, errorMessage: 'Contest not found.' };
    if (contestRow.ratingFinalizedAt) {
      return { errorStatus: 409, errorMessage: 'Contest ratings have already been finalized.' };
    }

    const partRows = await tx
      .select({
        id: contestParticipants.id,
        userDbId: contestParticipants.userDbId,
        totalScore: contestParticipants.totalScore,
        solvedCount: contestParticipants.solvedCount,
        penaltySec: contestParticipants.penaltySec,
        userRating: users.rating,
      })
      .from(contestParticipants)
      .innerJoin(users, eq(contestParticipants.userDbId, users.id))
      .where(eq(contestParticipants.contestId, contestId));

    const updates = contestRow.ratingEnabled
      ? computeContestEloUpdates(
          partRows.map((p) => ({
            ...p,
            ratingBefore: Number(p.userRating) || 1200,
          }))
        )
      : [...partRows]
          .sort(
            (a, b) =>
              b.solvedCount - a.solvedCount ||
              b.totalScore - a.totalScore ||
              a.penaltySec - b.penaltySec
          )
          .map((p, idx) => ({
            ...p,
            rank: idx + 1,
            ratingBefore: Number(p.userRating) || 1200,
            ratingAfter: Number(p.userRating) || 1200,
            ratingDelta: 0,
          }));

    for (const u of updates) {
      await tx
        .update(contestParticipants)
        .set({
          rank: u.rank,
          ratingBefore: u.ratingBefore,
          ratingAfter: u.ratingAfter,
          ratingDelta: u.ratingDelta,
          finalizedAt: now,
          updatedAt: now,
        })
        .where(eq(contestParticipants.id, u.id));

      if (contestRow.ratingEnabled && u.ratingDelta !== 0) {
        await tx
          .update(users)
          .set({ rating: u.ratingAfter, updatedAt: now })
          .where(eq(users.id, u.userDbId));
      }
    }

    await tx
      .update(contests)
      .set({
        status: 'Ended',
        endTime: contestRow.endTime || now,
        ratingFinalizedAt: now,
        updatedAt: now,
      })
      .where(eq(contests.id, contestId));

    return {
      ok: true,
      contestId,
      participantsUpdated: updates.length,
      finalizedAt: now.toISOString(),
    };
  });
}
