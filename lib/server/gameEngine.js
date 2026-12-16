import {
  ACHIEVEMENTS,
  DAILY_MISSIONS_TEMPLATE,
  GAME_MODES,
  getDailyQuestProblem,
  getIsoWeekKey,
  getStageMeta,
  getUnlockedStagesForXp,
  getUtcDateKey,
} from '../shared/gameDefinitions.js';

const VALID_GAME_MODES = new Set(GAME_MODES.map((m) => m.id));

export function normalizeGameMode(mode) {
  return typeof mode === 'string' && VALID_GAME_MODES.has(mode) ? mode : 'rescue';
}

export function normalizeDailyMissions(raw, today = getUtcDateKey()) {
  if (!raw || typeof raw !== 'object' || raw.date !== today) {
    return {
      date: today,
      solvesToday: 0,
      bestComboToday: 0,
      dailyQuestDone: false,
      claimedIds: [],
    };
  }
  return {
    date: today,
    solvesToday: Number(raw.solvesToday) || 0,
    bestComboToday: Number(raw.bestComboToday) || 0,
    dailyQuestDone: Boolean(raw.dailyQuestDone),
    claimedIds: Array.isArray(raw.claimedIds) ? raw.claimedIds : [],
  };
}

export function normalizeWeeklyChallenge(raw, week = getIsoWeekKey()) {
  if (!raw || typeof raw !== 'object' || raw.week !== week) {
    return {
      week,
      solvedProblemIds: [],
      completed: false,
      target: 5,
      xpReward: 500,
    };
  }
  return {
    week,
    solvedProblemIds: Array.isArray(raw.solvedProblemIds) ? raw.solvedProblemIds : [],
    completed: Boolean(raw.completed),
    target: 5,
    xpReward: 500,
  };
}

function getYesterdayUtcKey(now = new Date()) {
  const prev = new Date(now.getTime() - 86400000);
  return prev.toISOString().slice(0, 10);
}

export function evaluateSubmissionProgression({
  userRow,
  problem,
  contest,
  verdict,
  passedCount,
  runtimeMs,
  complexity,
  language,
  gameMode: rawMode,
  elapsedSec = 0,
  survivalWave = 0,
  bossCleared = false,
  distinctAcceptedLanguagesCount = 1,
  allCatalogProblems = [],
  partialScore = null,
  maxPartialScore = null,
  partialScoringEnabled = false,
}) {
  const now = new Date();
  const today = getUtcDateKey(now);
  const yesterday = getYesterdayUtcKey(now);
  const week = getIsoWeekKey(now);
  const gameMode = normalizeGameMode(rawMode);

  const unlockedStagesBefore =
    Array.isArray(userRow.unlockedStages) && userRow.unlockedStages.length > 0
      ? userRow.unlockedStages
      : getUnlockedStagesForXp(userRow.xp || 0);
  const activeStageNum = unlockedStagesBefore.includes(Number(userRow.currentStage))
    ? Number(userRow.currentStage)
    : Math.max(...unlockedStagesBefore);
  const stageMeta = getStageMeta(activeStageNum);

  const dailyQuestProb = getDailyQuestProblem(allCatalogProblems, today);
  const isDailyQuestMatch =
    gameMode === 'daily_quest' || (dailyQuestProb && dailyQuestProb.id === problem.id);

  // Streak across calendar days
  let nextDailyStreak = Math.max(1, Number(userRow.streak) || 1);
  if (userRow.lastActiveDate === yesterday) {
    nextDailyStreak = nextDailyStreak + 1;
  } else if (userRow.lastActiveDate && userRow.lastActiveDate !== today) {
    nextDailyStreak = 1;
  }

  // Daily activity log (keep up to 35 recent UTC days)
  const prevActivity =
    userRow.dailyActivity && typeof userRow.dailyActivity === 'object' ? userRow.dailyActivity : {};
  const nextActivity = {
    ...prevActivity,
    [today]: (Number(prevActivity[today]) || 0) + 1,
  };
  const activityKeys = Object.keys(nextActivity).sort();
  if (activityKeys.length > 35) {
    for (const k of activityKeys.slice(0, activityKeys.length - 35)) {
      delete nextActivity[k];
    }
  }

  // Topic progress
  const prevTopicProgress =
    userRow.topicProgress && typeof userRow.topicProgress === 'object' ? userRow.topicProgress : {};
  const topicKey = problem.subject || 'General';
  const prevTopicStat = prevTopicProgress[topicKey] || { solved: 0, attempts: 0 };

  const prevSolved = Array.isArray(userRow.solvedIds) ? userRow.solvedIds : [];
  const alreadySolved = prevSolved.includes(problem.id);

  const dailyMissions = normalizeDailyMissions(userRow.dailyMissions, today);
  const weeklyChallenge = normalizeWeeklyChallenge(userRow.weeklyChallenge, week);
  const prevAchievements = Array.isArray(userRow.achievements) ? userRow.achievements : [];
  const prevPersonalBests =
    userRow.personalBests && typeof userRow.personalBests === 'object' ? userRow.personalBests : {};

  if (verdict !== 'ACCEPTED') {
    const nextComboStreak = gameMode === 'practice' ? Number(userRow.comboStreak) || 0 : 0;
    const nextTopicProgress = {
      ...prevTopicProgress,
      [topicKey]: {
        solved: Number(prevTopicStat.solved) || 0,
        attempts: (Number(prevTopicStat.attempts) || 0) + 1,
      },
    };

    const hasPartialCredit =
      partialScoringEnabled &&
      Number(maxPartialScore) > 0 &&
      Number(partialScore) > 0 &&
      verdict !== 'COMPILE_ERROR' &&
      verdict !== 'RESTRICTED_OPERATION' &&
      verdict !== 'INTERNAL_ERROR';

    const partialRatio = hasPartialCredit
      ? Math.min(0.85, Math.max(0.05, Number(partialScore) / Number(maxPartialScore)))
      : 0;
    const partialPoints = hasPartialCredit
      ? Math.round((Number(problem.maxPoints) || 400) * partialRatio)
      : 0;
    const partialXp = hasPartialCredit
      ? Math.round((Number(problem.xpReward) || 120) * partialRatio * 0.5)
      : 0;

    return {
      gameMode,
      stageNumber: activeStageNum,
      comboMultiplier: 1,
      scoreBreakdown: {
        basePoints: partialPoints,
        timePenalty: 0,
        runtimeBonus: 0,
        complexityBonus: 0,
        totalScore: gameMode === 'practice' ? 0 : partialPoints,
        xpEarned: partialXp,
        ratingDelta: 0,
        detectedComplexity: complexity || 'N/A',
        bonusXpFromMissions: 0,
        bonusXpFromAchievements: 0,
        partialRatio,
      },
      newlyUnlockedAchievements: [],
      newlyUnlockedStages: [],
      userPatch: {
        comboStreak: nextComboStreak,
        preferredLanguage: language,
        xp: (Number(userRow.xp) || 0) + partialXp,
        totalScore: (Number(userRow.totalScore) || 0) + (gameMode === 'practice' ? 0 : partialPoints),
        topicProgress: nextTopicProgress,
        dailyActivity: nextActivity,
        dailyMissions,
        weeklyChallenge,
        lastActiveDate: today,
        streak: nextDailyStreak,
        updatedAt: now,
      },
    };
  }

  // ACCEPTED — Server-Authoritative Score, XP, Combo, Missions, Weekly, Achievements
  const basePoints = Number(problem.maxPoints) || 400;
  const elapsedMinutes = Math.max(0, Math.floor((Number(elapsedSec) || 0) / 60));
  const timeDecayPerMin = contest?.scoringWeights?.timeDecayPerMin ?? 2;
  const runtimeBonusMax = contest?.scoringWeights?.runtimeBonusMax ?? 120;
  const complexityBonusMax = contest?.scoringWeights?.complexityBonusMax ?? 150;

  const timePenalty =
    gameMode === 'practice'
      ? 0
      : Math.min(Math.round(basePoints * 0.3), elapsedMinutes * timeDecayPerMin);
  const timeLimitMs = Math.max(100, Number(problem.timeLimitMs) || 1000);
  const runtimeRatio = Math.max(0, 1 - Math.max(1, runtimeMs) / timeLimitMs);
  const runtimeBonus = Math.round(runtimeRatio * runtimeBonusMax);
  const complexityBonus =
    complexity === problem.targetComplexity
      ? complexityBonusMax
      : Math.round(complexityBonusMax * 0.65);

  let modeMultiplier = 1.0;
  if (gameMode === 'survival') modeMultiplier = 1.25;
  else if (gameMode === 'time_attack') modeMultiplier = elapsedSec > 0 && elapsedSec <= 480 ? 1.35 : 1.05;
  else if (gameMode === 'boss') modeMultiplier = 1.5;
  else if (gameMode === 'daily_quest') modeMultiplier = isDailyQuestMatch ? 1.5 : 1.1;
  else if (gameMode === 'practice') modeMultiplier = 0.5;

  const nextComboStreak =
    gameMode === 'practice' ? Number(userRow.comboStreak) || 0 : (Number(userRow.comboStreak) || 0) + 1;
  const nextBestCombo = Math.max(Number(userRow.bestCombo) || 0, nextComboStreak);
  const comboMultiplier = Math.min(4, 1 + Math.floor(Math.max(0, nextComboStreak - 1) / 2));
  const comboXpBoost = 1 + Math.min(0.75, Math.max(0, nextComboStreak - 1) * 0.15);

  const rawScore = Math.max(120, basePoints - timePenalty + runtimeBonus + complexityBonus);
  const totalScore = gameMode === 'practice' ? 0 : Math.round(rawScore * modeMultiplier);

  const baseXp = Number(problem.xpReward) || 120;
  const solveRepeatFactor = alreadySolved ? 0.35 : 1.0;
  let xpEarned = Math.max(
    25,
    Math.round(baseXp * solveRepeatFactor * modeMultiplier * stageMeta.xpMultiplier * comboXpBoost)
  );

  const ratingDelta =
    gameMode === 'practice'
      ? 0
      : alreadySolved
      ? 6
      : problem.difficulty === 'Hard'
      ? 42
      : problem.difficulty === 'Medium'
      ? 28
      : 16;

  const nextSolvedIds = alreadySolved ? prevSolved : [...prevSolved, problem.id];

  // Update Daily Missions
  dailyMissions.solvesToday += 1;
  dailyMissions.bestComboToday = Math.max(dailyMissions.bestComboToday, nextComboStreak);
  if (isDailyQuestMatch) {
    dailyMissions.dailyQuestDone = true;
  }

  let bonusXpFromMissions = 0;
  for (const tmpl of DAILY_MISSIONS_TEMPLATE) {
    if (dailyMissions.claimedIds.includes(tmpl.id)) continue;
    let progress = 0;
    if (tmpl.id === 'dm_solve_2') progress = dailyMissions.solvesToday;
    else if (tmpl.id === 'dm_combo_2') progress = dailyMissions.bestComboToday;
    else if (tmpl.id === 'dm_daily_quest') progress = dailyMissions.dailyQuestDone ? 1 : 0;
    if (progress >= tmpl.target) {
      dailyMissions.claimedIds.push(tmpl.id);
      bonusXpFromMissions += tmpl.xpReward;
    }
  }

  // Update Weekly Challenge
  if (!weeklyChallenge.solvedProblemIds.includes(problem.id)) {
    weeklyChallenge.solvedProblemIds.push(problem.id);
  }
  if (!weeklyChallenge.completed && weeklyChallenge.solvedProblemIds.length >= weeklyChallenge.target) {
    weeklyChallenge.completed = true;
    bonusXpFromMissions += weeklyChallenge.xpReward;
  }

  // Update Mode Records
  const nextSurvivalBest =
    gameMode === 'survival'
      ? Math.max(Number(userRow.survivalBest) || 0, Math.max(1, Number(survivalWave) || 1))
      : Number(userRow.survivalBest) || 0;
  const nextTimeAttackBest =
    gameMode === 'time_attack' && elapsedSec > 0
      ? Number(userRow.timeAttackBest) > 0
        ? Math.min(Number(userRow.timeAttackBest), Math.round(elapsedSec))
        : Math.round(elapsedSec)
      : Number(userRow.timeAttackBest) || 0;
  const nextBossesDefeated =
    gameMode === 'boss' && bossCleared
      ? (Number(userRow.bossesDefeated) || 0) + 1
      : Number(userRow.bossesDefeated) || 0;

  // Evaluate Achievements
  const candidateAchievements = new Set(prevAchievements);
  const newlyUnlockedAchievements = [];
  let bonusXpFromAchievements = 0;

  const checkGrant = (id, condition) => {
    if (condition && !candidateAchievements.has(id)) {
      candidateAchievements.add(id);
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        newlyUnlockedAchievements.push(def);
        bonusXpFromAchievements += def.xpBonus;
      }
    }
  };

  checkGrant('first_blood', nextSolvedIds.length >= 1);
  checkGrant('combo_3', nextBestCombo >= 3);
  checkGrant('combo_7', nextBestCombo >= 7);
  checkGrant('polyglot', distinctAcceptedLanguagesCount >= 2);
  checkGrant('hard_slayer', problem.difficulty === 'Hard');
  checkGrant('solver_10', nextSolvedIds.length >= 10);
  checkGrant('solver_25', nextSolvedIds.length >= 25);
  checkGrant('solver_50', nextSolvedIds.length >= 50);
  checkGrant('speed_demon', runtimeMs > 0 && runtimeMs <= 15);
  checkGrant('boss_hunter', nextBossesDefeated >= 1 || (gameMode === 'boss' && problem.difficulty === 'Hard'));
  checkGrant('daily_devotee', Boolean(dailyMissions.dailyQuestDone));
  checkGrant('survival_5', nextSurvivalBest >= 5);

  const totalXpAward = xpEarned + bonusXpFromMissions + bonusXpFromAchievements;
  const nextXp = (Number(userRow.xp) || 0) + totalXpAward;
  const nextRating = Math.min(5000, (Number(userRow.rating) || 1200) + ratingDelta);
  const nextTotalScore = (Number(userRow.totalScore) || 0) + totalScore;
  const nextLivesEarned = (Number(userRow.livesEarned) || 0) + Math.max(1, Number(passedCount) || 1);
  const nextAvgRuntime =
    Number(userRow.avgRuntimeMs) > 0
      ? Math.round((Number(userRow.avgRuntimeMs) + Math.max(1, runtimeMs)) / 2)
      : Math.max(4, runtimeMs);

  const nextUnlockedStages = getUnlockedStagesForXp(nextXp);
  const newlyUnlockedStages = nextUnlockedStages.filter((s) => !unlockedStagesBefore.includes(s));

  const nextTopicProgress = {
    ...prevTopicProgress,
    [topicKey]: {
      solved: alreadySolved
        ? Number(prevTopicStat.solved) || 1
        : (Number(prevTopicStat.solved) || 0) + 1,
      attempts: (Number(prevTopicStat.attempts) || 0) + 1,
    },
  };

  const nextPersonalBests = {
    fastestRuntimeMs:
      prevPersonalBests.fastestRuntimeMs > 0
        ? Math.min(prevPersonalBests.fastestRuntimeMs, Math.max(1, runtimeMs))
        : Math.max(1, runtimeMs),
    highestSingleScore: Math.max(Number(prevPersonalBests.highestSingleScore) || 0, totalScore),
    bestCombo: nextBestCombo,
    bestSurvivalWave: nextSurvivalBest,
    bestTimeAttackSec: nextTimeAttackBest,
  };

  return {
    gameMode,
    stageNumber: activeStageNum,
    comboMultiplier,
    scoreBreakdown: {
      basePoints,
      timePenalty,
      runtimeBonus,
      complexityBonus,
      totalScore,
      xpEarned: totalXpAward,
      baseXpEarned: xpEarned,
      bonusXpFromMissions,
      bonusXpFromAchievements,
      ratingDelta,
      detectedComplexity: complexity || problem.targetComplexity,
    },
    newlyUnlockedAchievements,
    newlyUnlockedStages,
    userPatch: {
      rating: nextRating,
      xp: nextXp,
      streak: nextDailyStreak,
      solvedIds: nextSolvedIds,
      livesEarned: nextLivesEarned,
      totalScore: nextTotalScore,
      avgRuntimeMs: nextAvgRuntime,
      preferredLanguage: language,
      unlockedStages: nextUnlockedStages,
      comboStreak: nextComboStreak,
      bestCombo: nextBestCombo,
      survivalBest: nextSurvivalBest,
      timeAttackBest: nextTimeAttackBest,
      bossesDefeated: nextBossesDefeated,
      achievements: Array.from(candidateAchievements),
      dailyQuestDate: isDailyQuestMatch ? today : userRow.dailyQuestDate || '',
      dailyMissions,
      weeklyChallenge,
      topicProgress: nextTopicProgress,
      dailyActivity: nextActivity,
      personalBests: nextPersonalBests,
      lastActiveDate: today,
      updatedAt: now,
    },
  };
}
