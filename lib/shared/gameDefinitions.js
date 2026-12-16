export const ARENA_STAGES = [
  {
    stage: 1,
    name: 'Wall Maria Outpost',
    subtitle: 'Training Grounds · Neon Violet Sky',
    minXp: 0,
    xpMultiplier: 1.0,
    skyTop: '#120C2E',
    skyMid: '#241554',
    skyBot: '#3B1045',
    beamFrom: '#8B5CF6',
    beamMid: '#22D3EE',
    beamTo: '#FACC15',
    pitLabel: 'DANGER ZONE · BUG PLASMA PIT',
  },
  {
    stage: 2,
    name: 'Trost Skyline',
    subtitle: 'Rooftop Grapple Sector · Cyan Dawn',
    minXp: 400,
    xpMultiplier: 1.1,
    skyTop: '#071B2E',
    skyMid: '#0F2E4A',
    skyBot: '#1E293B',
    beamFrom: '#06B6D4',
    beamMid: '#34D399',
    beamTo: '#FACC15',
    pitLabel: 'DANGER ZONE · ACID STEAM TRENCH',
  },
  {
    stage: 3,
    name: 'Forest of Giant Trees',
    subtitle: 'High-Canopy Wire Maze · Emerald Mist',
    minXp: 1200,
    xpMultiplier: 1.2,
    skyTop: '#062019',
    skyMid: '#0E3A2F',
    skyBot: '#1C2E26',
    beamFrom: '#10B981',
    beamMid: '#A3E635',
    beamTo: '#FACC15',
    pitLabel: 'DANGER ZONE · THORN ABYSS',
  },
  {
    stage: 4,
    name: 'Stohess Citadel',
    subtitle: 'Royal Spire Perimeter · Indigo Twilight',
    minXp: 2800,
    xpMultiplier: 1.35,
    skyTop: '#160D35',
    skyMid: '#2D1B69',
    skyBot: '#4C1D95',
    beamFrom: '#A855F7',
    beamMid: '#F472B6',
    beamTo: '#FACC15',
    pitLabel: 'DANGER ZONE · ARCANE CORE',
  },
  {
    stage: 5,
    name: 'Shiganshina Breach',
    subtitle: 'Colossal Siege Line · Crimson Storm',
    minXp: 5500,
    xpMultiplier: 1.5,
    skyTop: '#220918',
    skyMid: '#4C0D26',
    skyBot: '#7F1D1D',
    beamFrom: '#F43F8E',
    beamMid: '#FB923C',
    beamTo: '#FACC15',
    pitLabel: 'DANGER ZONE · MAGMA BREACH',
  },
  {
    stage: 6,
    name: 'Titan Throne Apex',
    subtitle: 'Final Algorithm Summit · Solar Eclipse',
    minXp: 10000,
    xpMultiplier: 1.75,
    skyTop: '#09090B',
    skyMid: '#271A0C',
    skyBot: '#451A03',
    beamFrom: '#FACC15',
    beamMid: '#FB923C',
    beamTo: '#34D399',
    pitLabel: 'DANGER ZONE · SINGULARITY VOID',
  },
];

export const GAME_MODES = [
  {
    id: 'rescue',
    name: 'Rescue Mode',
    shortDesc: 'Classic grapple rescue — hoist your stickman test case by test case.',
    xpBonusLabel: 'Base + Combo',
    timedSeconds: null,
    maxMistakes: null,
  },
  {
    id: 'survival',
    name: 'Survival Mode',
    shortDesc: 'Chain successive problems with at most 2 failed submissions.',
    xpBonusLabel: '1.25x Streak XP',
    timedSeconds: null,
    maxMistakes: 2,
  },
  {
    id: 'time_attack',
    name: 'Time Attack',
    shortDesc: 'Beat the 8-minute arena clock for speed-clear bonus XP.',
    xpBonusLabel: '1.35x Speed XP',
    timedSeconds: 480,
    maxMistakes: null,
  },
  {
    id: 'boss',
    name: 'Boss Rush',
    shortDesc: 'Clear a 3-stage gauntlet (Easy → Medium → Hard) to defeat the Stage Boss.',
    xpBonusLabel: '1.5x Boss Bounty',
    timedSeconds: null,
    maxMistakes: null,
  },
  {
    id: 'daily_quest',
    name: 'Daily Quest',
    shortDesc: 'Today’s featured algorithmic contract with a 1.5x daily clear bonus.',
    xpBonusLabel: '1.5x Daily Bonus',
    timedSeconds: null,
    maxMistakes: null,
  },
  {
    id: 'practice',
    name: 'Practice Mode',
    shortDesc: 'Unlimited experimentation with zero combo reset or competitive penalties.',
    xpBonusLabel: '0.5x Practice XP',
    timedSeconds: null,
    maxMistakes: null,
  },
];

export const ACHIEVEMENTS = [
  {
    id: 'first_blood',
    title: 'First Rescue',
    description: 'Rescue your stickman on your very first problem.',
    tier: 'Bronze',
    xpBonus: 50,
  },
  {
    id: 'combo_3',
    title: 'Triple Grapple',
    description: 'Chain 3 accepted solutions without a failed submit.',
    tier: 'Silver',
    xpBonus: 120,
  },
  {
    id: 'combo_7',
    title: 'Survey Corps Ace',
    description: 'Reach a 7x consecutive solve streak.',
    tier: 'Gold',
    xpBonus: 300,
  },
  {
    id: 'polyglot',
    title: 'Multi-Blade Specialist',
    description: 'Earn accepted verdicts in at least 2 different programming languages.',
    tier: 'Silver',
    xpBonus: 150,
  },
  {
    id: 'hard_slayer',
    title: 'Apex Titan Slayer',
    description: 'Conquer a Hard difficulty challenge.',
    tier: 'Gold',
    xpBonus: 250,
  },
  {
    id: 'solver_10',
    title: 'Deca-Slayer',
    description: 'Solve 10 distinct problems in the catalog.',
    tier: 'Bronze',
    xpBonus: 180,
  },
  {
    id: 'solver_25',
    title: 'Quartermaster',
    description: 'Solve 25 distinct problems across topics.',
    tier: 'Silver',
    xpBonus: 350,
  },
  {
    id: 'solver_50',
    title: 'Vanguard Commander',
    description: 'Solve 50 distinct algorithmic challenges.',
    tier: 'Gold',
    xpBonus: 700,
  },
  {
    id: 'speed_demon',
    title: 'Lightning Winch',
    description: 'Pass all test cases with peak runtime <= 15ms.',
    tier: 'Silver',
    xpBonus: 120,
  },
  {
    id: 'boss_hunter',
    title: 'Boss Vanquisher',
    description: 'Complete a Boss Rush gauntlet or defeat a Boss challenge.',
    tier: 'Gold',
    xpBonus: 300,
  },
  {
    id: 'daily_devotee',
    title: 'Daily Sentinel',
    description: 'Complete a Daily Quest challenge.',
    tier: 'Bronze',
    xpBonus: 150,
  },
  {
    id: 'survival_5',
    title: 'Iron Survivor',
    description: 'Reach Wave 5 in Survival Mode.',
    tier: 'Gold',
    xpBonus: 320,
  },
];

export const DAILY_MISSIONS_TEMPLATE = [
  {
    id: 'dm_solve_2',
    title: 'Twin Rescues',
    description: 'Clear 2 challenges today',
    target: 2,
    xpReward: 150,
  },
  {
    id: 'dm_combo_2',
    title: 'Cable Momentum',
    description: 'Reach a 2x solve combo today',
    target: 2,
    xpReward: 100,
  },
  {
    id: 'dm_daily_quest',
    title: 'Daily Contract',
    description: 'Complete today’s Daily Quest problem',
    target: 1,
    xpReward: 200,
  },
];

export function getUtcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function getIsoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getDailyQuestProblem(problems, dateKey = getUtcDateKey()) {
  if (!Array.isArray(problems) || problems.length === 0) return null;
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const pool = problems.filter((p) => p.difficulty !== 'Hard');
  const source = pool.length > 0 ? pool : problems;
  return source[hash % source.length];
}

export function getBossGauntletProblems(problems, stageNumber = 1) {
  if (!Array.isArray(problems) || problems.length === 0) return [];
  const easy = problems.filter((p) => p.difficulty === 'Easy');
  const med = problems.filter((p) => p.difficulty === 'Medium');
  const hard = problems.filter((p) => p.difficulty === 'Hard');
  const offset = Math.max(0, stageNumber - 1) * 7;
  const picks = [];
  if (easy.length) picks.push(easy[offset % easy.length]);
  if (med.length) picks.push(med[offset % med.length]);
  if (hard.length) picks.push(hard[offset % hard.length]);
  return picks;
}

export function getUnlockedStagesForXp(xp) {
  return ARENA_STAGES.filter((s) => xp >= s.minXp).map((s) => s.stage);
}

export function getStageMeta(stageNum) {
  return ARENA_STAGES.find((s) => s.stage === stageNum) || ARENA_STAGES[0];
}
