import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Flame,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { LeaderboardEntry, Problem, UserProfile } from '../types';
import { ALL_150_SUBJECTS } from '../data/top150Catalog';
import { getRatingTier } from '../data/platformData';
import { soundEngine } from '../utils/soundEngine';

interface ProblemsListViewProps {
  problems: Problem[];
  solvedIds: string[];
  userProfile: UserProfile;
  userStats: LeaderboardEntry | null;
  onAttackProblem: (problemId: string) => void;
}

export const ProblemsListView: React.FC<ProblemsListViewProps> = ({
  problems,
  solvedIds,
  userProfile,
  userStats,
  onAttackProblem,
}) => {
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState<string>('all');
  const [difficulty, setDifficulty] = useState<'all' | 'Easy' | 'Medium' | 'Hard'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'solved' | 'unsolved'>('all');
  const [bannerError, setBannerError] = useState(false);

  const solvedSet = useMemo(() => new Set(solvedIds), [solvedIds]);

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
      if (subject !== 'all' && p.subject !== subject) return false;
      if (difficulty !== 'all' && p.difficulty !== difficulty) return false;
      if (statusFilter === 'solved' && !solvedSet.has(p.id)) return false;
      if (statusFilter === 'unsolved' && solvedSet.has(p.id)) return false;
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
  }, [problems, subject, difficulty, statusFilter, query, solvedSet]);

  const rating = userStats?.rating ?? 1200;
  const xp = userStats?.xp ?? 0;
  const streak = userStats?.streak ?? 1;
  const tier = getRatingTier(rating);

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
              src="/src/assets/images/attack_on_code_arena_1796970383843.jpg"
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
                </div>
                <h1 className="font-arcade text-xl sm:text-3xl text-white mt-1.5 tracking-wide [text-wrap:balance]">
                  Conquer All 150 Coding Bosses
                </h1>
                <p className="text-sm text-[#E2E8F0] mt-2 max-w-xl">
                  Write function-oriented solutions from scratch in Python, C++, Java, or C. Every
                  test case you pass reels your hanging stickman higher to victory!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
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

        {/* Colorful Player Gamification Strip */}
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
              <div className="font-arcade text-sm text-[#FACC15] tabular-nums">{xp} XP</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F43F8E]/15 border border-[#F43F8E]/40 flex items-center justify-center text-[#F43F8E]">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#FDA4AF]">Battle Streak</div>
              <div className="font-arcade text-sm text-[#F43F8E] tabular-nums">{streak} Days</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#06B6D4]/15 border border-[#22D3EE]/40 flex items-center justify-center text-[#22D3EE]">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-[#A5F3FC]">Rating Tier</div>
              <div className={`font-arcade text-sm tabular-nums ${tier.color}`}>{rating}</div>
            </div>
          </div>

          {/* Difficulty Progress Mini-Bars */}
          <div className="col-span-2 lg:col-span-1 flex flex-col justify-center gap-1.5 text-[11px] font-mono tabular-nums">
            <div className="flex items-center justify-between text-[#34D399]">
              <span>Easy</span>
              <span>
                {counts.easySolved}/{counts.easyTotal}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#FACC15]">
              <span>Medium</span>
              <span>
                {counts.medSolved}/{counts.medTotal}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#F43F8E]">
              <span>Hard</span>
              <span>
                {counts.hardSolved}/{counts.hardTotal}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Multi-Color Filters */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 150 problems by title, #number, or method..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#22D3EE]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                soundEngine.playClick();
              }}
              aria-label="Filter by topic"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#A855F7]"
            >
              <option value="all">All 23 Topics ({problems.length})</option>
              {ALL_150_SUBJECTS.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex rounded-xl overflow-hidden border border-[#322764] bg-[#0E0B1E]">
            {(['all', 'Easy', 'Medium', 'Hard'] as const).map((diff) => {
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
            {(['all', 'unsolved', 'solved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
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
        </div>

        {/* Interactive Topic Quick-Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSubject('all');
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
          {ALL_150_SUBJECTS.slice(0, 10).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => {
                setSubject(subj);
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

      {/* LeetCode / Codeforces-Inspired Problem Table */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-[#2E235C] flex items-center justify-between bg-[#1B143B]">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Zap className="w-4 h-4 text-[#FACC15]" />
            <span>Mission List</span>
          </div>
          <span className="text-xs font-mono text-[#A5F3FC] tabular-nums">
            Showing {filtered.length} of {problems.length} challenges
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
              {filtered.map((p) => {
                const isSolved = solvedSet.has(p.id);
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
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#94A3B8]">
                    No problems match your filter. Try clearing the search or topic filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
