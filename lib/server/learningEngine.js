import { ALL_DSA_TOPICS, normalizeCanonicalTopic } from '../../data/catalog/catalogFactory.js';

const DIFF_WEIGHT = { Easy: 1, Medium: 2.2, Hard: 3.8 };

function getTopicListForProblem(problem) {
  const primary = normalizeCanonicalTopic(problem.subject);
  if (Array.isArray(problem.topics) && problem.topics.length > 0) {
    return Array.from(new Set(problem.topics.map((t) => normalizeCanonicalTopic(t))));
  }
  return [primary];
}

function classifyMasteryTier(score, attemptCount) {
  if (attemptCount === 0 && score === 0) return 'Untapped';
  if (score >= 80) return 'Master';
  if (score >= 60) return 'Proficient';
  if (score >= 35) return 'Apprentice';
  return 'Novice';
}

export function computeLearningIntelligence({
  userRow,
  submissionFacts = [],
  catalogProblems = [],
  now = new Date(),
  filterTopic = null,
}) {
  const solvedIdSet = new Set(Array.isArray(userRow?.solvedIds) ? userRow.solvedIds : []);
  const problemMap = new Map(catalogProblems.map((p) => [p.id, p]));
  const nowMs = now.getTime();
  const fourteenDaysAgoMs = nowMs - 14 * 86400000;
  const twentyEightDaysAgoMs = nowMs - 28 * 86400000;

  // Per-problem submission aggregation
  const problemStats = new Map();
  for (const s of submissionFacts) {
    if (!problemStats.has(s.problemId)) {
      problemStats.set(s.problemId, {
        problemId: s.problemId,
        attempts: 0,
        failures: 0,
        accepted: 0,
        tleCount: 0,
        reOrCeCount: 0,
        lastVerdict: s.verdict,
        lastAttemptAt: s.createdAt,
        lastAcceptedAt: null,
      });
    }
    const rec = problemStats.get(s.problemId);
    rec.attempts += 1;
    rec.lastVerdict = s.verdict;
    rec.lastAttemptAt = s.createdAt;
    if (s.verdict === 'ACCEPTED') {
      rec.accepted += 1;
      rec.lastAcceptedAt = s.createdAt;
      solvedIdSet.add(s.problemId);
    } else {
      rec.failures += 1;
      if (s.verdict === 'TIME_LIMIT_EXCEEDED') rec.tleCount += 1;
      if (s.verdict === 'RUNTIME_ERROR' || s.verdict === 'COMPILE_ERROR') rec.reOrCeCount += 1;
    }
  }

  // Group catalog problems & activity by 24 canonical topics
  const topicData = new Map(
    ALL_DSA_TOPICS.map((topic) => [
      topic,
      {
        topic,
        problems: [],
        acceptedProblems: [],
        failedUnresolvedProblems: [],
        submissions: 0,
        acceptedSubmissions: 0,
        recentSubs: 0,
        recentAccepted: 0,
        priorSubs: 0,
        priorAccepted: 0,
        activeDays: new Set(),
        lastPracticedMs: 0,
        diffSolved: { Easy: 0, Medium: 0, Hard: 0 },
        diffTotal: { Easy: 0, Medium: 0, Hard: 0 },
        tleProblemIds: [],
      },
    ])
  );

  for (const p of catalogProblems) {
    const topics = getTopicListForProblem(p);
    const ps = problemStats.get(p.id);
    const isSolved = solvedIdSet.has(p.id);

    for (const topic of topics) {
      const td = topicData.get(topic);
      if (!td) continue;
      td.problems.push(p);
      if (td.diffTotal[p.difficulty] !== undefined) td.diffTotal[p.difficulty] += 1;

      if (isSolved) {
        td.acceptedProblems.push(p);
        if (td.diffSolved[p.difficulty] !== undefined) td.diffSolved[p.difficulty] += 1;
      } else if (ps && ps.failures >= 2 && ps.accepted === 0) {
        td.failedUnresolvedProblems.push({ problem: p, failures: ps.failures });
      }

      if (ps && ps.tleCount >= 2) {
        td.tleProblemIds.push(p.id);
      }
    }
  }

  for (const s of submissionFacts) {
    const p = problemMap.get(s.problemId);
    if (!p) continue;
    const ms = new Date(s.createdAt).getTime();
    const dayKey = Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10);
    const isAc = s.verdict === 'ACCEPTED';

    for (const topic of getTopicListForProblem(p)) {
      const td = topicData.get(topic);
      if (!td) continue;
      td.submissions += 1;
      if (isAc) td.acceptedSubmissions += 1;
      if (dayKey) td.activeDays.add(dayKey);
      if (!Number.isNaN(ms) && ms > td.lastPracticedMs) td.lastPracticedMs = ms;

      if (!Number.isNaN(ms) && ms >= fourteenDaysAgoMs) {
        td.recentSubs += 1;
        if (isAc) td.recentAccepted += 1;
      } else if (!Number.isNaN(ms) && ms >= twentyEightDaysAgoMs) {
        td.priorSubs += 1;
        if (isAc) td.priorAccepted += 1;
      }
    }
  }

  // Compute deterministic Topic Mastery across all 24 topics
  const topicMastery = ALL_DSA_TOPICS.map((topic) => {
    const td = topicData.get(topic);
    const totalWeight = td.problems.reduce((sum, p) => sum + (DIFF_WEIGHT[p.difficulty] || 1), 0);
    const solvedWeight = td.acceptedProblems.reduce(
      (sum, p) => sum + (DIFF_WEIGHT[p.difficulty] || 1),
      0
    );

    const coverageScore = totalWeight > 0 ? (solvedWeight / totalWeight) * 50 : 0;
    const accuracyRatio = td.submissions > 0 ? td.acceptedSubmissions / td.submissions : 0;
    const accuracyScore = td.submissions > 0 ? accuracyRatio * 20 : 0;

    // Difficulty breadth bonus (Medium + Hard progression)
    const hasMed = td.diffSolved.Medium > 0 ? 1 : 0;
    const hasHard = td.diffSolved.Hard > 0 ? 1 : 0;
    const depthScore = hasMed * 7 + hasHard * 8;

    // Practice consistency & recency
    const consistencyScore = Math.min(10, td.activeDays.size * 2.5);
    const daysSinceLast =
      td.lastPracticedMs > 0 ? Math.max(0, (nowMs - td.lastPracticedMs) / 86400000) : 999;
    const recencyScore =
      td.lastPracticedMs === 0 ? 0 : daysSinceLast <= 7 ? 5 : daysSinceLast <= 21 ? 3 : 1;

    // Penalty for repeated unresolved failures
    const repeatFailurePenalty = Math.min(12, td.failedUnresolvedProblems.length * 4);

    const rawMastery =
      coverageScore + accuracyScore + depthScore + consistencyScore + recencyScore - repeatFailurePenalty;
    const masteryScore =
      td.acceptedProblems.length === 0 && td.submissions === 0
        ? 0
        : Math.max(0, Math.min(100, Math.round(rawMastery)));

    const recentAccuracyPct =
      td.recentSubs > 0 ? Math.round((td.recentAccepted / td.recentSubs) * 100) : null;
    const priorAccuracyPct =
      td.priorSubs > 0 ? Math.round((td.priorAccepted / td.priorSubs) * 100) : null;
    const improvementDeltaPct =
      recentAccuracyPct !== null && priorAccuracyPct !== null
        ? recentAccuracyPct - priorAccuracyPct
        : null;

    return {
      topic,
      masteryScore,
      masteryTier: classifyMasteryTier(masteryScore, td.submissions),
      acceptedCount: td.acceptedProblems.length,
      totalProblems: td.problems.length,
      attemptCount: td.submissions,
      overallAccuracyPct:
        td.submissions > 0 ? Math.round((td.acceptedSubmissions / td.submissions) * 100) : null,
      recentAccuracyPct,
      improvementDeltaPct,
      activeDays: td.activeDays.size,
      daysSinceLastPractice: td.lastPracticedMs > 0 ? Math.round(daysSinceLast) : null,
      difficultyDistribution: {
        solved: { ...td.diffSolved },
        total: { ...td.diffTotal },
      },
      repeatedFailureCount: td.failedUnresolvedProblems.length,
      tleCount: td.tleProblemIds.length,
    };
  });

  const masteryMap = new Map(topicMastery.map((m) => [m.topic, m]));

  // Weakness Detection
  const weakTopics = topicMastery
    .filter(
      (m) =>
        (m.attemptCount >= 2 && (m.masteryScore < 45 || (m.overallAccuracyPct !== null && m.overallAccuracyPct < 45))) ||
        m.repeatedFailureCount >= 1
    )
    .sort((a, b) => a.masteryScore - b.masteryScore)
    .slice(0, 6)
    .map((m) => ({
      topic: m.topic,
      masteryScore: m.masteryScore,
      accuracyPct: m.overallAccuracyPct,
      reason:
        m.repeatedFailureCount > 0
          ? `${m.repeatedFailureCount} unresolved problem(s) with repeated failures in ${m.topic}.`
          : `Low accuracy (${m.overallAccuracyPct ?? 0}%) across ${m.attemptCount} attempts in ${m.topic}.`,
    }));

  const frequentlyFailedProblems = [];
  for (const ps of problemStats.values()) {
    if (ps.failures >= 2 && ps.accepted === 0) {
      const p = problemMap.get(ps.problemId);
      if (p) {
        frequentlyFailedProblems.push({
          problemId: p.id,
          problemCode: p.code,
          title: p.title,
          difficulty: p.difficulty,
          subject: normalizeCanonicalTopic(p.subject),
          failures: ps.failures,
          lastVerdict: ps.lastVerdict,
          reason: `Failed ${ps.failures} times (latest: ${ps.lastVerdict}) without an Accepted solution yet.`,
        });
      }
    }
  }
  frequentlyFailedProblems.sort((a, b) => b.failures - a.failures);

  const difficultyPlateaus = [];
  for (const m of topicMastery) {
    const { solved, total } = m.difficultyDistribution;
    if (solved.Easy >= 2 && solved.Medium === 0 && total.Medium > 0) {
      difficultyPlateaus.push({
        topic: m.topic,
        currentCeiling: 'Easy',
        nextTier: 'Medium',
        reason: `Solved ${solved.Easy} Easy challenges in ${m.topic} with 0 Medium clears — ready to step up to Medium.`,
      });
    } else if (solved.Medium >= 2 && solved.Hard === 0 && total.Hard > 0) {
      difficultyPlateaus.push({
        topic: m.topic,
        currentCeiling: 'Medium',
        nextTier: 'Hard',
        reason: `Solved ${solved.Medium} Medium challenges in ${m.topic} with 0 Hard clears — ready for Hard boss problems.`,
      });
    }
  }

  const inactiveTopics = topicMastery
    .filter((m) => m.attemptCount === 0 || (m.daysSinceLastPractice !== null && m.daysSinceLastPractice > 14))
    .sort((a, b) => (b.daysSinceLastPractice ?? 9999) - (a.daysSinceLastPractice ?? 9999))
    .slice(0, 8)
    .map((m) => ({
      topic: m.topic,
      totalProblems: m.totalProblems,
      daysSinceLastPractice: m.daysSinceLastPractice,
      reason:
        m.attemptCount === 0
          ? `Zero attempts recorded in ${m.topic} (${m.totalProblems} challenges waiting).`
          : `No activity in ${m.topic} for ${m.daysSinceLastPractice} days.`,
    }));

  const repeatedTleProblems = [];
  for (const ps of problemStats.values()) {
    if (ps.tleCount >= 2) {
      const p = problemMap.get(ps.problemId);
      if (p) {
        repeatedTleProblems.push({
          problemId: p.id,
          problemCode: p.code,
          title: p.title,
          targetComplexity: p.targetComplexity || 'O(n)',
          tleCount: ps.tleCount,
          reason: `Hit Time Limit Exceeded ${ps.tleCount} times — optimize toward ${p.targetComplexity || 'target complexity'}.`,
        });
      }
    }
  }

  const topicsRequiringRevision = topicMastery
    .filter(
      (m) =>
        m.acceptedCount > 0 &&
        ((m.daysSinceLastPractice !== null && m.daysSinceLastPractice >= 14) ||
          (m.improvementDeltaPct !== null && m.improvementDeltaPct < -10))
    )
    .slice(0, 5)
    .map((m) => ({
      topic: m.topic,
      masteryScore: m.masteryScore,
      daysSinceLastPractice: m.daysSinceLastPractice,
      reason:
        m.improvementDeltaPct !== null && m.improvementDeltaPct < -10
          ? `Recent accuracy dropped by ${Math.abs(m.improvementDeltaPct)}% compared to prior window.`
          : `Previously solved ${m.acceptedCount} in ${m.topic}, not practiced in ${m.daysSinceLastPractice} days.`,
    }));

  // Deterministic Explainable Recommendation Engine
  const makeRecCard = (problem, category, reasons, priorityScore) => ({
    problemId: problem.id,
    problemCode: problem.code,
    title: problem.title,
    difficulty: problem.difficulty,
    subject: normalizeCanonicalTopic(problem.subject),
    targetComplexity: problem.targetComplexity || 'O(n)',
    xpReward: problem.xpReward || 120,
    category,
    priorityScore: Math.round(priorityScore),
    reasons,
  });

  const userTotalSolved = solvedIdSet.size;
  const preferredDifficulty =
    userTotalSolved < 5 ? 'Easy' : userTotalSolved < 20 ? 'Medium' : 'Hard';

  const unsolvedProblems = catalogProblems.filter((p) => {
    if (solvedIdSet.has(p.id)) return false;
    if (filterTopic && filterTopic !== 'ALL') {
      return getTopicListForProblem(p).includes(filterTopic);
    }
    return true;
  });

  // Score every unsolved candidate deterministically
  const scoredCandidates = unsolvedProblems.map((p) => {
    const topic = normalizeCanonicalTopic(p.subject);
    const m = masteryMap.get(topic);
    const ps = problemStats.get(p.id);
    const reasons = [];
    let score = 40;

    if (ps && ps.failures > 0 && ps.accepted === 0) {
      score += Math.min(30, ps.failures * 12);
      reasons.push(`Unfinished attempt (${ps.failures} prior failure(s), latest ${ps.lastVerdict}) — finish what you started.`);
    }

    if (weakTopics.some((w) => w.topic === topic)) {
      score += 22;
      reasons.push(`Targets weak topic "${topic}" (current mastery ${m?.masteryScore ?? 0}/100).`);
    } else if (m && m.attemptCount === 0) {
      score += 15;
      reasons.push(`Unlocks unpracticed topic "${topic}" to expand 24-topic coverage.`);
    }

    const plateauMatch = difficultyPlateaus.find(
      (dp) => dp.topic === topic && dp.nextTier === p.difficulty
    );
    if (plateauMatch) {
      score += 24;
      reasons.push(`Breaks your ${plateauMatch.currentCeiling} plateau in ${topic} with a calibrated ${p.difficulty} step-up.`);
    } else if (p.difficulty === preferredDifficulty) {
      score += 14;
      reasons.push(`Matches your current progression tier (${preferredDifficulty}) based on ${userTotalSolved} cleared challenges.`);
    } else if (p.difficulty === 'Easy' && userTotalSolved < 10) {
      score += 10;
      reasons.push('Builds foundational speed and combo confidence.');
    }

    if (reasons.length === 0) {
      reasons.push(`Solid next ${p.difficulty} exercise in ${topic} targeting ${p.targetComplexity || 'optimal'} complexity.`);
    }

    return { problem: p, score, reasons };
  });

  scoredCandidates.sort((a, b) => b.score - a.score);

  const nextBestProblem = scoredCandidates[0]
    ? makeRecCard(
        scoredCandidates[0].problem,
        'next_best',
        scoredCandidates[0].reasons,
        scoredCandidates[0].score
      )
    : null;

  // Revision challenges: unresolved failed problems OR previously solved in stale/regression topics
  const revisionMap = new Map();
  for (const fp of frequentlyFailedProblems.slice(0, 3)) {
    const p = problemMap.get(fp.problemId);
    if (p) {
      revisionMap.set(p.id, makeRecCard(p, 'revision', [fp.reason, `Aim for ${p.targetComplexity || 'optimal'} time complexity.`], 95));
    }
  }
  for (const rt of topicsRequiringRevision) {
    if (revisionMap.size >= 5) break;
    const candidate = catalogProblems.find(
      (p) => solvedIdSet.has(p.id) && getTopicListForProblem(p).includes(rt.topic) && !revisionMap.has(p.id)
    );
    if (candidate) {
      revisionMap.set(
        candidate.id,
        makeRecCard(candidate, 'revision', [rt.reason, 'Spaced-repetition refresh to retain mastery.'], 78)
      );
    }
  }
  const revisionChallenges = Array.from(revisionMap.values()).slice(0, 5);

  // Topic-specific practice
  const targetTopicOrder = [
    ...weakTopics.map((w) => w.topic),
    ...inactiveTopics.map((i) => i.topic),
    ...ALL_DSA_TOPICS,
  ];
  const topicPractice = [];
  const usedTopicIds = new Set();
  for (const t of new Set(targetTopicOrder)) {
    if (topicPractice.length >= 6) break;
    if (filterTopic && filterTopic !== 'ALL' && t !== filterTopic) continue;
    const cand = unsolvedProblems.find(
      (p) => getTopicListForProblem(p).includes(t) && !usedTopicIds.has(p.id)
    );
    if (cand) {
      usedTopicIds.add(cand.id);
      const m = masteryMap.get(t);
      const reasons = [
        m?.attemptCount === 0
          ? `Kickstart "${t}" (${m.totalProblems} challenges available, 0 attempted yet).`
          : `Strengthen "${t}" mastery (currently ${m?.masteryScore ?? 0}/100, tier: ${m?.masteryTier || 'Novice'}).`,
        `Recommended difficulty: ${cand.difficulty} · Target ${cand.targetComplexity || 'O(n)'}.`,
      ];
      topicPractice.push(makeRecCard(cand, 'topic_practice', reasons, 80 - topicPractice.length * 3));
    }
  }

  // Appropriate difficulty progression
  const difficultyProgression = [];
  for (const dp of difficultyPlateaus.slice(0, 5)) {
    const cand = unsolvedProblems.find(
      (p) => getTopicListForProblem(p).includes(dp.topic) && p.difficulty === dp.nextTier
    );
    if (cand) {
      difficultyProgression.push(
        makeRecCard(cand, 'difficulty_progression', [dp.reason], 88)
      );
    }
  }
  if (difficultyProgression.length === 0) {
    const stepDiff = userTotalSolved < 4 ? 'Easy' : userTotalSolved < 15 ? 'Medium' : 'Hard';
    for (const c of scoredCandidates.filter((x) => x.problem.difficulty === stepDiff).slice(0, 4)) {
      difficultyProgression.push(
        makeRecCard(c.problem, 'difficulty_progression', c.reasons, c.score)
      );
    }
  }

  // Advanced challenges (Hard / mastery stretch)
  const strongTopicSet = new Set(
    topicMastery.filter((m) => m.masteryScore >= 50).map((m) => m.topic)
  );
  const advancedChallenges = unsolvedProblems
    .filter((p) => p.difficulty === 'Hard')
    .sort((a, b) => {
      const aStrong = strongTopicSet.has(normalizeCanonicalTopic(a.subject)) ? 1 : 0;
      const bStrong = strongTopicSet.has(normalizeCanonicalTopic(b.subject)) ? 1 : 0;
      return bStrong - aStrong;
    })
    .slice(0, 4)
    .map((p) => {
      const t = normalizeCanonicalTopic(p.subject);
      const reasons = strongTopicSet.has(t)
        ? [`Stretch your strong "${t}" foundation with a Hard boss challenge (${p.targetComplexity || 'O(n log n)'}).`]
        : [`High-value Hard challenge in "${t}" (+${p.xpReward || 240} XP).`];
      return makeRecCard(p, 'advanced_challenge', reasons, 85);
    });

  // Curated Learning Paths
  const pathConfigs = [
    {
      id: 'path-foundations',
      title: 'Core Foundations Shield',
      description: 'Build rock-solid accuracy across Arrays, Hashing, Two Pointers, Stacks, and Binary Search.',
      topics: ['Arrays and Strings', 'Hashing', 'Two Pointers', 'Stacks and Queues', 'Binary Search'],
      difficulties: new Set(['Easy', 'Medium']),
    },
    {
      id: 'path-interview',
      title: 'Algorithmic Interview Core',
      description: 'Master Sliding Window, Trees, Graphs, Heaps, Recursion, and Dynamic Programming.',
      topics: ['Sliding Window', 'Trees', 'Graphs', 'Heaps', 'Recursion', 'Dynamic Programming'],
      difficulties: new Set(['Easy', 'Medium', 'Hard']),
    },
    {
      id: 'path-titan',
      title: 'Titan Grandmaster Gauntlet',
      description: 'Conquer Tries, DSU, Segment Trees, Fenwick Trees, Number Theory, and Advanced Graphs.',
      topics: ['Tries', 'Disjoint Set Union', 'Segment Trees', 'Fenwick Trees', 'Number Theory', 'Advanced Graph Algorithms'],
      difficulties: new Set(['Medium', 'Hard']),
    },
  ];

  const learningPaths = pathConfigs.map((cfg) => {
    const pathProblems = catalogProblems.filter(
      (p) =>
        cfg.topics.includes(normalizeCanonicalTopic(p.subject)) && cfg.difficulties.has(p.difficulty)
    );
    const solvedInPath = pathProblems.filter((p) => solvedIdSet.has(p.id));
    const nextInPath = pathProblems.find((p) => !solvedIdSet.has(p.id)) || null;
    return {
      id: cfg.id,
      title: cfg.title,
      description: cfg.description,
      topics: cfg.topics,
      solvedCount: solvedInPath.length,
      totalCount: pathProblems.length,
      progressPct:
        pathProblems.length > 0 ? Math.round((solvedInPath.length / pathProblems.length) * 100) : 0,
      nextProblem: nextInPath
        ? makeRecCard(
            nextInPath,
            'learning_path',
            [
              `Next milestone in "${cfg.title}" (${solvedInPath.length}/${pathProblems.length} complete).`,
              `Topic: ${normalizeCanonicalTopic(nextInPath.subject)} · ${nextInPath.difficulty}.`,
            ],
            82
          )
        : null,
    };
  });

  return {
    generatedAt: now.toISOString(),
    overallMasteryScore: Math.round(
      topicMastery.reduce((sum, m) => sum + m.masteryScore, 0) / Math.max(1, topicMastery.length)
    ),
    topicMastery,
    weaknessDetection: {
      weakTopics,
      frequentlyFailedProblems: frequentlyFailedProblems.slice(0, 6),
      difficultyPlateaus,
      inactiveTopics,
      repeatedTleProblems,
      topicsRequiringRevision,
    },
    recommendations: {
      nextBestProblem,
      revisionChallenges,
      topicPractice,
      difficultyProgression,
      advancedChallenges,
      learningPaths,
    },
  };
}
