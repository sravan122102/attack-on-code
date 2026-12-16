'use client';

import React, { useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Flame,
  Lock,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { ALL_DSA_SUBJECTS } from '@/data/top150Catalog.js';
import { getRatingTier } from '@/data/platformData.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import {
  ACHIEVEMENTS,
  ARENA_STAGES,
  DAILY_MISSIONS_TEMPLATE,
  GAME_MODES,
  getIsoWeekKey,
  getUtcDateKey,
} from '@/lib/shared/gameDefinitions.js';

const PAGE_SIZE = 25;

export function ProblemsListView({
  problems,
  solvedIds,
  bookmarkedIds = [],
  userProfile,
  userStats,
  dailyQuestProblemId,
  activeMode = 'rescue',
  onSelectMode,
  onSelectStage,
  onToggleBookmark,
  onAttackProblem,
}) {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [bannerError, setBannerError] = useState(false);
  const [showHub, setShowHub] = useState(true);

  const solvedSet = useMemo(() => new Set(solvedIds), [solvedIds]);
  const bookmarkSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const counts = useMemo(() => {
    const easyTotal = problems.filter((p) => p.difficulty === 'Easy').length;
    const medTotal = problems.filter((p) => p.difficulty === 'Medium').length;
    const hardTotal = problems.filter((p) => p.difficulty === 'Hard').length;

    const easySolved = problems.filter((p) => p.difficulty === 'Easy' && solvedSet.has(p.id)).length;
    const medSolved = problems.filter((p) => p.difficulty === 'Medium' && solvedSet.has(p.id)).length;
    const hardSolved = problems.filter((p) => p.difficulty === 'Hard' && solvedSet.has(p.id)).length;

    return { easyTotal, medTotal, hardTotal, easySolved, medSolved, hardSolved };
  }, [problems, solvedSet]);

  const filtered = useMemo(() => {
    return problems.filter((p) => {
      if (subject !== 'all' && p.subject !== subject && !(p.topics || []).includes(subject)) {
        return false;
      }
      if (difficulty !== 'all' && p.difficulty !== difficulty) return false;
      if (statusFilter === 'solved' && !solvedSet.has(p.id)) return false;
      if (statusFilter === 'unsolved' && solvedSet.has(p.id)) return false;
      if (bookmarkedOnly && !bookmarkSet.has(p.id)) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q) ||
          p.methodName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [problems, subject, difficulty, statusFilter, bookmarkedOnly, query, solvedSet, bookmarkSet]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const rating = userProfile?.rating ?? userStats?.rating ?? 1200;
  const xp = userProfile?.xp ?? userStats?.xp ?? 0;
  const streak = userProfile?.streak ?? userStats?.streak ?? 1;
  const currentStage = userProfile?.currentStage ?? 1;
  const unlockedStages = userProfile?.unlockedStages ?? [1];
  const unlockedAchievements = userProfile?.achievements ?? [];
  const tier = getRatingTier(rating);

  const dailyProblem = useMemo(
    () => problems.find((p) => p.id === dailyQuestProblemId) || problems[0],
    [problems, dailyQuestProblemId]
  );

  const todayKey = getUtcDateKey();
  const weekKey = getIsoWeekKey();
  const todayMissions =
    userProfile?.dailyQuestDate === todayKey ? userProfile?.dailyMissions || {} : {};
  const weeklyState =
    userProfile?.weeklyChallenge?.weekKey === weekKey
      ? userProfile.weeklyChallenge
      : { solvedCount: 0, target: 5, completed: false };

  const handlePickRandom = () => {
    const pool = filtered.length > 0 ? filtered : problems;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      soundEngine.playJoinContest();
      onAttackProblem(pick.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Vibrant Colorful Hero Banner */}
      <section className="relative rounded-2xl border-2 border-[#6D28D9]/60 overflow-hidden bg-[#171230] shadow-2xl shadow-[#8B5CF6]/15">
        <div className="relative h-52 sm:h-60 w-full overflow-hidden">
          {!bannerError ? (
            <img
              src="/images/attack_on_code_arena_1796970383843.jpg"
              alt="Attack on Code esports arena"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#2E1065] via-[#701A75] to-[#0E7490]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E0B1E] via-[#0E0B1E]/75 to-[#0E0B1E]/25" />

          <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className={`font-bold ${tier.color}`}>{tier.name}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#FACC15] tabular-nums">Rating {rating}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#22D3EE]">@{userProfile.handle}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="text-[#34D399]">Stage {currentStage}/6</span>
                </div>
                <h1 className="font-arcade text-xl sm:text-3xl text-white mt-1.5 tracking-wide [text-wrap:balance]">
                  Conquer All {problems.length} Coding Bosses
                </h1>
                <p className="text-sm text-[#E2E8F0] mt-2 max-w-xl">
                  Write function-oriented solutions from scratch across 24 DSA topics in Python,
                  C++, Java, or C. Every passing test case hoists your stickman higher!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {dailyProblem && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelectMode) onSelectMode('daily_quest');
                      soundEngine.playJoinContest();
                      onAttackProblem(dailyProblem.id);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E0B1E]/90 border-2 border-[#22D3EE] hover:bg-[#22D3EE]/15 text-[#22D3EE] font-semibold text-sm arcade-press"
                  >
                    <Sparkles className="w-4 h-4 text-[#FACC15]" />
                    <span>Daily Quest: {dailyProblem.code}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePickRandom}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#22D3EE] hover:brightness-110 text-white font-semibold text-sm shadow-lg shadow-[#F43F8E]/25 arcade-press"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Random Boss</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Player Gamification Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 px-6 py-4 bg-[#140F2D] border-t border-[#2E235C]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#34D399]/40 flex items-center justify-center text-[#34D399]">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#A7F3D0]">Solved</div>
              <div className="font-arcade text-sm text-white tabular-nums">
                {solvedIds.length}/{problems.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#FACC15]/40 flex items-center justify-center text-[#FACC15]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#FDE68A]">Total XP</div>
              <div className="font-arcade text-sm text-[#FACC15] tabular-nums">{xp.toLocaleString()} XP</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F43F8E]/15 border border-[#F43F8E]/40 flex items-center justify-center text-[#F43F8E]">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#FDA4AF]">Combo / Streak</div>
              <div className="font-arcade text-sm text-[#F43F8E] tabular-nums">
                {userProfile?.comboStreak || 0}x · {streak}d
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#06B6D4]/15 border border-[#22D3EE]/40 flex items-center justify-center text-[#22D3EE]">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#A5F3FC]">Badges Unlocked</div>
              <div className="font-arcade text-sm text-[#22D3EE] tabular-nums">
                {unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </div>
            </div>
          </div>

          <div className="col-span-2 lg:col-span-1 flex flex-col justify-center gap-1.5 text-[11px] font-mono tabular-nums">
            <div className="flex items-center justify-between text-[#34D399]">
              <span>Easy</span>
              <span>{counts.easySolved}/{counts.easyTotal}</span>
            </div>
            <div className="flex items-center justify-between text-[#FACC15]">
              <span>Medium</span>
              <span>{counts.medSolved}/{counts.medTotal}</span>
            </div>
            <div className="flex items-center justify-between text-[#F43F8E]">
              <span>Hard</span>
              <span>{counts.hardSolved}/{counts.hardTotal}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Game Modes, Arena Stages, Daily Missions & Achievements Hub */}
      <section className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#2E235C] bg-[#1B143B] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Target className="w-4 h-4 text-[#22D3EE]" />
            <span>Game Modes, Arena Stages & Missions</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowHub((v) => !v);
              soundEngine.playClick();
            }}
            className="text-xs font-mono text-[#22D3EE] hover:underline"
          >
            {showHub ? 'Collapse Hub' : 'Expand Hub'}
          </button>
        </div>

        {showHub && (
          <div className="p-5 space-y-5">
            {/* 6 Game Modes */}
            <div>
              <div className="text-xs font-mono text-[#A78BFA] mb-2.5">
                SELECT GAME MODE
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {GAME_MODES.map((m) => {
                  const selected = activeMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (onSelectMode) onSelectMode(m.id);
                        soundEngine.playClick();
                        if (m.id === 'daily_quest' && dailyProblem) {
                          onAttackProblem(dailyProblem.id);
                        }
                      }}
                      className={`text-left p-3.5 rounded-xl border transition-all arcade-press ${
                        selected
                          ? 'bg-[#2E1065]/75 border-[#22D3EE] text-white'
                          : 'bg-[#0E0B1E] border-[#251C4D] text-[#C4B5FD] hover:border-[#8B5CF6]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{m.name}</span>
                        <span className="text-[11px] font-mono text-[#FACC15]">{m.xpBonusLabel}</span>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">{m.shortDesc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 Unlockable Arena Stages */}
            <div>
              <div className="text-xs font-mono text-[#A78BFA] mb-2.5">
                UNLOCKABLE ARENA STAGES (ACTIVE STAGE BOOSTS XP MULTIPLIER)
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {ARENA_STAGES.map((st) => {
                  const unlocked = unlockedStages.includes(st.stage) || xp >= st.minXp;
                  const active = currentStage === st.stage;
                  return (
                    <button
                      key={st.stage}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        if (unlocked && onSelectStage) {
                          soundEngine.playClick();
                          onSelectStage(st.stage);
                        }
                      }}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-[#2E1065] border-[#FACC15] text-white'
                          : unlocked
                          ? 'bg-[#0E0B1E] border-[#322764] text-[#E2E8F0] hover:border-[#22D3EE]'
                          : 'bg-[#090614] border-[#1F173D] text-[#64748B] opacity-75 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className={active ? 'text-[#FACC15] font-bold' : 'text-[#22D3EE]'}>
                          STAGE {st.stage}
                        </span>
                        {unlocked ? (
                          <span className="text-[#34D399] font-bold">{st.xpMultiplier}x</span>
                        ) : (
                          <Lock className="w-3 h-3 text-[#64748B]" />
                        )}
                      </div>
                      <div className="text-xs font-semibold mt-1 truncate">{st.name}</div>
                      <div className="text-[10px] font-mono text-[#94A3B8] mt-0.5 tabular-nums">
                        {unlocked ? (active ? 'Equipped' : 'Click to equip') : `Unlock at ${st.minXp} XP`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Daily Missions, Weekly Challenge & Achievement Gallery */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 rounded-xl bg-[#0E0B1E] border border-[#251C4D] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span>Daily Missions & Weekly Challenge</span>
                  <span className="font-mono text-[#22D3EE] tabular-nums">{todayKey}</span>
                </div>
                <div className="space-y-2">
                  {DAILY_MISSIONS_TEMPLATE.map((dm) => {
                    const st = todayMissions[dm.id] || { progress: 0, completed: false };
                    return (
                      <div
                        key={dm.id}
                        className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-[#161130] border border-[#251C4D]"
                      >
                        <div>
                          <div className="font-semibold text-white flex items-center gap-1.5">
                            {st.completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 text-[#64748B]" />
                            )}
                            <span>{dm.title}</span>
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">{dm.description}</div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className={st.completed ? 'text-[#34D399] font-bold' : 'text-[#C4B5FD]'}>
                            {Math.min(st.progress || 0, dm.target)}/{dm.target}
                          </div>
                          <div className="text-[10px] text-[#FACC15]">+{dm.xpReward} XP</div>
                        </div>
                      </div>
                    );
                  })}

                  <div className="p-2.5 rounded-lg bg-[#161130] border border-[#8B5CF6]/40 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[#E9D5FF] font-semibold">Weekly Challenge ({weekKey})</span>
                      <span className="text-[#34D399] tabular-nums">
                        {Math.min(weeklyState.solvedCount || 0, 5)}/5 solves · +400 XP
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#0E0B1E] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#A855F7] to-[#22D3EE]"
                        style={{ width: `${Math.min(100, ((weeklyState.solvedCount || 0) / 5) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl bg-[#0E0B1E] border border-[#251C4D] p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#FACC15]" />
                    Achievement Badges
                  </span>
                  <span className="font-mono text-[#FACC15] tabular-nums">
                    {unlockedAchievements.length}/{ACHIEVEMENTS.length} Unlocked
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {ACHIEVEMENTS.map((ach) => {
                    const earned = unlockedAchievements.includes(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`p-2.5 rounded-lg border text-xs ${
                          earned
                            ? 'bg-[#1B143B] border-[#FACC15]/60 text-white'
                            : 'bg-[#120D28]/60 border-[#251C4D] text-[#64748B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                          <span className={earned ? 'text-[#FACC15] font-bold' : 'text-[#64748B]'}>
                            {ach.tier.toUpperCase()}
                          </span>
                          <span className="tabular-nums">+{ach.xpBonus} XP</span>
                        </div>
                        <div className="font-semibold mt-0.5 truncate">{ach.title}</div>
                        <div className="text-[10px] leading-snug mt-0.5 opacity-85 line-clamp-2">
                          {ach.description}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Search & Multi-Color Filters */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${problems.length} problems by title, code, or method...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#22D3EE]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setPage(1);
                soundEngine.playClick();
              }}
              aria-label="Filter by topic"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#A855F7]"
            >
              <option value="all">All {ALL_DSA_SUBJECTS.length} Topics ({problems.length})</option>
              {ALL_DSA_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex rounded-xl overflow-hidden border border-[#322764] bg-[#0E0B1E]">
            {['all', 'Easy', 'Medium', 'Hard'].map((diff) => {
              const active = difficulty === diff;
              const colorMap = {
                all: active ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8]',
                Easy: active ? 'bg-[#10B981] text-[#052E16]' : 'text-[#34D399]',
                Medium: active ? 'bg-[#F59E0B] text-[#451A03]' : 'text-[#FACC15]',
                Hard: active ? 'bg-[#F43F8E] text-white' : 'text-[#F43F8E]',
              };
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    setDifficulty(diff);
                    setPage(1);
                    soundEngine.playClick();
                  }}
                  className={`flex-1 py-2 text-xs font-semibold transition-colors ${colorMap[diff]}`}
                >
                  {diff === 'all' ? 'All' : diff[0]}
                </button>
              );
            })}
          </div>

          <div className="md:col-span-2 flex rounded-xl overflow-hidden border border-[#322764] bg-[#0E0B1E]">
            {['all', 'unsolved', 'solved'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                  soundEngine.playClick();
                }}
                className={`flex-1 py-2 text-xs font-medium capitalize transition-colors ${
                  statusFilter === st
                    ? 'bg-[#22D3EE] text-[#0E0B1E] font-semibold'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {st === 'all' ? 'Any' : st === 'unsolved' ? 'Todo' : 'Done'}
              </button>
            ))}
          </div>

          <div className="md:col-span-1">
            <button
              type="button"
              onClick={() => {
                setBookmarkedOnly((v) => !v);
                setPage(1);
                soundEngine.playClick();
              }}
              title="Filter bookmarked problems"
              className={`w-full h-full py-2 px-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                bookmarkedOnly
                  ? 'bg-[#422006] border-[#FACC15] text-[#FACC15]'
                  : 'bg-[#0E0B1E] border-[#322764] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${bookmarkedOnly ? 'fill-[#FACC15]' : ''}`} />
              <span className="tabular-nums">{bookmarkedIds.length}</span>
            </button>
          </div>
        </div>

        {/* Interactive Topic Quick-Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSubject('all');
              setPage(1);
              soundEngine.playClick();
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              subject === 'all'
                ? 'bg-[#22D3EE] text-[#0E0B1E] font-semibold'
                : 'bg-[#0E0B1E] text-[#C4B5FD] hover:text-white border border-[#2E235C]'
            }`}
          >
            All Topics
          </button>
          {ALL_DSA_SUBJECTS.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setSubject(subj);
                setPage(1);
                soundEngine.playClick();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                subject === subj
                  ? 'bg-[#A855F7] text-white font-semibold'
                  : 'bg-[#0E0B1E] text-[#C4B5FD] hover:text-white border border-[#2E235C]'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {/* Paginated Problem Table (25 rows/page for low RAM) */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-[#2E235C] flex flex-wrap items-center justify-between gap-3 bg-[#1B143B]">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Zap className="w-4 h-4 text-[#FACC15]" />
            <span>Mission List</span>
          </div>
          <span className="text-xs font-mono text-[#A5F3FC] tabular-nums">
            Showing {pageItems.length} of {filtered.length} matching ({problems.length} total) · Page {safePage}/{totalPages}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#2E235C] bg-[#120D28] text-xs font-mono text-[#A78BFA]">
                <th className="py-3 px-4 font-medium w-12">Status</th>
                <th className="py-3 px-4 font-medium">Problem</th>
                <th className="py-3 px-4 font-medium hidden sm:table-cell">Topic</th>
                <th className="py-3 px-4 font-medium">Difficulty</th>
                <th className="py-3 px-4 font-medium hidden md:table-cell">Acceptance</th>
                <th className="py-3 px-4 font-medium hidden lg:table-cell">Target</th>
                <th className="py-3 px-4 font-medium text-right">Reward</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#251C4D] text-sm">
              {pageItems.map((p) => {
                const isSolved = solvedSet.has(p.id);
                const isSaved = bookmarkSet.has(p.id);
                const diffColor =
                  p.difficulty === 'Easy'
                    ? 'text-[#34D399]'
                    : p.difficulty === 'Medium'
                    ? 'text-[#FACC15]'
                    : 'text-[#F43F8E]';
                return (
                  <tr
                    key={p.id}
                    className="hover:bg-[#1F1744] transition-colors group"
                  >
                    <td className="py-3 px-4">
                      {isSolved ? (
                        <CheckCircle2 className="w-4 h-4 text-[#34D399]" aria-label="Solved" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#4C3D86]" aria-label="Unsolved" />
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onAttackProblem(p.id);
                        }}
                        className="text-left group-hover:text-[#22D3EE] transition-colors"
                      >
                        <span className="font-mono text-xs text-[#A78BFA] mr-2 tabular-nums">
                          {p.code}
                        </span>
                        <span className="font-semibold text-white group-hover:text-[#22D3EE]">
                          {p.title}
                        </span>
                      </button>
                      <div className="text-[11px] font-mono text-[#7C6FAD] mt-0.5">
                        fn {p.methodName}(...) · {p.testCases.length} test cases
                        {p.id === dailyQuestProblemId && ' · Daily Quest'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#C4B5FD] hidden sm:table-cell whitespace-nowrap">
                      {p.subject}
                    </td>
                    <td className={`py-3 px-4 text-xs font-bold whitespace-nowrap ${diffColor}`}>
                      {p.difficulty}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#CBD5E1] hidden md:table-cell tabular-nums">
                      {p.acceptanceRate}%
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#22D3EE] hidden lg:table-cell whitespace-nowrap">
                      {p.targetComplexity}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-mono font-semibold text-[#FACC15] tabular-nums whitespace-nowrap">
                      +{p.xpReward} XP
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {onToggleBookmark && (
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playClick();
                              onToggleBookmark(p.id);
                            }}
                            aria-label={`Bookmark ${p.title}`}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isSaved
                                ? 'bg-[#422006]/70 border-[#FACC15] text-[#FACC15]'
                                : 'bg-[#0E0B1E] border-[#2E235C] text-[#64748B] hover:text-white'
                            }`}
                          >
                            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#FACC15]' : ''}`} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick();
                            onAttackProblem(p.id);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all arcade-press ${
                            isSolved
                              ? 'bg-[#064E3B]/60 border border-[#34D399]/50 text-[#34D399] hover:bg-[#065F46]'
                              : 'bg-gradient-to-r from-[#8B5CF6] to-[#F43F8E] text-white hover:brightness-110'
                          }`}
                        >
                          <Swords className="w-3.5 h-3.5" />
                          <span>{isSolved ? 'Rematch' : 'Attack'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#94A3B8]">
                    No problems match your filter. Try clearing the search or topic filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-[#2E235C] bg-[#120D28] flex items-center justify-between text-xs font-mono">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                soundEngine.playClick();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#E9D5FF] disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev 25</span>
            </button>
            <span className="text-[#A78BFA] tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => {
                setPage((p) => Math.min(totalPages, p + 1));
                soundEngine.playClick();
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#E9D5FF] disabled:opacity-40"
            >
              <span>Next 25</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
