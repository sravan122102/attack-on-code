'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Flame, Minus, Search, Sparkles, Trophy } from 'lucide-react';
import { getRatingTier } from '@/data/platformData.js';
import { fetchLeaderboard } from '@/lib/client/apiClient.js';
import { soundEngine } from '@/lib/client/soundEngine.js';

const RANKING_TABS = [
  { id: 'global', label: 'Global Score' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'contest', label: 'Contest' },
  { id: 'xp', label: 'Top XP' },
  { id: 'rating', label: 'ELO Rating' },
];

export function LeaderboardView({
  contest,
  batches,
  entries,
  lastBroadcastNote,
}) {
  const [activeTab, setActiveTab] = useState('global');
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('all');
  const [langFilter, setLangFilter] = useState('all');
  const [remoteEntries, setRemoteEntries] = useState(null);
  const [loading, setLoading] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLeaderboard({
      tab: activeTab,
      batch: batchFilter === 'all' ? 'ALL' : batchFilter,
      language: langFilter === 'all' ? 'ALL' : langFilter,
      contestId: activeTab === 'contest' ? contest?.id : undefined,
      search: searchQuery.trim() || undefined,
    })
      .then((res) => {
        if (!active) return;
        setRemoteEntries(Array.isArray(res.entries) ? res.entries : []);
      })
      .catch(() => {
        if (active) setRemoteEntries(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, batchFilter, langFilter, searchQuery, contest?.id, entries.length]);

  const sortedEntries = useMemo(() => {
    const baseSource =
      remoteEntries && remoteEntries.length > 0
        ? remoteEntries
        : entries;

    const merged = [...baseSource];
    if ((activeTab === 'global' || activeTab === 'xp' || activeTab === 'rating') && remoteEntries) {
      const seen = new Set(merged.map((m) => m.userId));
      for (const fallback of entries) {
        if (!seen.has(fallback.userId)) {
          merged.push(fallback);
        }
      }
    }

    const filtered = merged.filter((row) => {
      if (batchFilter !== 'all' && row.batchName !== batchFilter) return false;
      if (langFilter !== 'all' && row.primaryLanguage !== langFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          row.handle.toLowerCase().includes(q) ||
          row.displayName.toLowerCase().includes(q) ||
          row.batchName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return filtered
      .sort((a, b) => {
        if (activeTab === 'xp') return (b.totalXp ?? b.xp) - (a.totalXp ?? a.xp) || b.rating - a.rating;
        if (activeTab === 'rating') return b.rating - a.rating || b.totalScore - a.totalScore;
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.rating !== a.rating) return b.rating - a.rating;
        return (a.avgRuntimeMs || 0) - (b.avgRuntimeMs || 0);
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  }, [remoteEntries, entries, activeTab, batchFilter, langFilter, searchQuery]);

  const topThree = sortedEntries.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Championship Header */}
      <div className="flex flex-wrap items-center justify-between gap-6 pb-5 border-b border-[#2E235C]">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl border-2 border-[#FACC15]/70 bg-[#161130] overflow-hidden shrink-0 flex items-center justify-center shadow-lg shadow-[#FACC15]/15">
            {!imgFailed ? (
              <img
                src="/images/pixel_trophy_emblem_1796969173778.jpg"
                alt="Attack on Code Championship Trophy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover pixel-art"
              />
            ) : (
              <Trophy className="w-7 h-7 text-[#FACC15]" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
              <span>{contest.title}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FACC15]">Live Season Rankings</span>
            </div>
            <h1 className="font-arcade text-xl sm:text-2xl text-white mt-1 tracking-wide">
              Hall of Slayers
            </h1>
          </div>
        </div>

        <div className="text-xs font-mono text-[#C4B5FD] tabular-nums">
          {loading ? 'Refreshing standings...' : `${sortedEntries.length} Ranked Players · Server Verified`}
        </div>
      </div>

      {/* Multi-Category Ranking Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {RANKING_TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveTab(t.id);
                soundEngine.playClick();
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all arcade-press ${
                active
                  ? 'bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#0E0B1E]'
                  : 'bg-[#161130] border border-[#2E235C] text-[#C4B5FD] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Live Announcement Banner */}
      {lastBroadcastNote && (
        <div className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#2E1065]/70 via-[#1E1448] to-[#0E7490]/40 border border-[#8B5CF6]/50 text-xs font-mono text-[#E9D5FF] flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
          <span>{lastBroadcastNote}</span>
        </div>
      )}

      {/* Top 3 Podium Cards */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((row, idx) => {
            const tier = getRatingTier(row.rating);
            const styles = [
              {
                border: 'border-[#FACC15]',
                glow: 'from-[#422006]/70 via-[#1B143B] to-[#161130]',
                rankColor: 'text-[#FACC15]',
                medal: '#1 CHAMPION',
              },
              {
                border: 'border-[#22D3EE]',
                glow: 'from-[#083344]/70 via-[#1B143B] to-[#161130]',
                rankColor: 'text-[#22D3EE]',
                medal: '#2 CHALLENGER',
              },
              {
                border: 'border-[#F43F8E]',
                glow: 'from-[#4C0519]/70 via-[#1B143B] to-[#161130]',
                rankColor: 'text-[#F43F8E]',
                medal: '#3 VANGUARD',
              },
            ][idx];

            return (
              <div
                key={row.userId}
                className={`rounded-2xl border-2 ${styles.border} bg-gradient-to-br ${styles.glow} p-5 space-y-3 shadow-xl`}
              >
                <div className="flex items-center justify-between">
                  <span className={`font-arcade text-xs ${styles.rankColor}`}>{styles.medal}</span>
                  <span className={`text-xs font-mono font-bold ${tier.color}`}>
                    {tier.name} · {row.rating}
                  </span>
                </div>
                <div>
                  <div className="text-base font-bold text-white flex items-center gap-2">
                    <span>{row.displayName}</span>
                    {row.isCurrentUser && (
                      <span className="text-[11px] font-mono text-[#34D399]">(You)</span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-[#C4B5FD]">
                    @{row.handle} · {row.batchName} · Stage {row.currentStage || 1}
                  </div>
                </div>
                <div className="flex items-end justify-between pt-2 border-t border-white/10">
                  <div>
                    <div className="text-[11px] font-mono text-[#94A3B8]">
                      {activeTab === 'xp' ? 'Total XP' : activeTab === 'rating' ? 'ELO Rating' : 'Score'}
                    </div>
                    <div className="font-arcade text-lg text-[#FACC15] tabular-nums">
                      {activeTab === 'xp'
                        ? `${(row.totalXp ?? row.xp).toLocaleString()} XP`
                        : activeTab === 'rating'
                        ? row.rating
                        : row.totalScore.toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right text-xs font-mono text-[#A5F3FC] tabular-nums">
                    <div>{row.solvedCount} Solved</div>
                    <div className="text-[#F43F8E] inline-flex items-center gap-1 justify-end">
                      <Flame className="w-3 h-3" />
                      {row.streak}d · {row.bestCombo || row.comboStreak || 0}x max
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <Search className="w-4 h-4 text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search player handle, name, or squad..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#161130] border border-[#322764] text-sm text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#22D3EE]"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={batchFilter}
            onChange={(e) => {
              setBatchFilter(e.target.value);
              soundEngine.playClick();
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#161130] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#A855F7]"
          >
            <option value="all">All Squads</option>
            {batches.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={langFilter}
            onChange={(e) => {
              setLangFilter(e.target.value);
              soundEngine.playClick();
            }}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#161130] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
          >
            <option value="all">All Languages</option>
            <option value="python">Python 3</option>
            <option value="cpp">C++ 20</option>
            <option value="java">Java 21</option>
            <option value="c">C 17</option>
          </select>
        </div>
      </div>

      {/* Full Rankings Table */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#2E235C] bg-[#120D28] text-xs font-mono text-[#A78BFA]">
                <th className="py-3 px-4 font-medium">Rank</th>
                <th className="py-3 px-4 font-medium">Player</th>
                <th className="py-3 px-4 font-medium hidden sm:table-cell">Rating Tier</th>
                <th className="py-3 px-4 font-medium text-right">Solved</th>
                <th className="py-3 px-4 font-medium text-right hidden md:table-cell">XP</th>
                <th className="py-3 px-4 font-medium text-right hidden lg:table-cell">Combo / Badges</th>
                <th className="py-3 px-4 font-medium text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#251C4D] text-sm">
              {sortedEntries.map((row) => {
                const tier = getRatingTier(row.rating);
                return (
                  <tr
                    key={row.userId}
                    className={`transition-colors ${
                      row.isCurrentUser
                        ? 'bg-[#2E1065]/50 hover:bg-[#3B0764]/60'
                        : 'hover:bg-[#1F1744]'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-arcade text-xs ${
                            row.rank === 1
                              ? 'text-[#FACC15]'
                              : row.rank === 2
                              ? 'text-[#22D3EE]'
                              : row.rank === 3
                              ? 'text-[#F43F8E]'
                              : 'text-[#C4B5FD]'
                          }`}
                        >
                          #{row.rank}
                        </span>
                        {(row.rankDelta || 0) > 0 ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (row.rankDelta || 0) < 0 ? (
                          <ArrowDown className="w-3.5 h-3.5 text-[#F43F8E]" />
                        ) : (
                          <Minus className="w-3 h-3 text-[#4C3D86]" />
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-white flex items-center gap-2">
                        <span>{row.displayName}</span>
                        {row.isCurrentUser && (
                          <span className="text-[11px] font-mono text-[#34D399]">(You)</span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[#A78BFA]">
                        @{row.handle} · {row.batchName} · {row.primaryLanguage.toUpperCase()} · Stage {row.currentStage || 1}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 hidden sm:table-cell whitespace-nowrap">
                      <span className={`text-xs font-mono font-bold ${tier.color}`}>
                        {tier.name}
                      </span>
                      <span className="text-xs font-mono text-[#94A3B8] ml-2 tabular-nums">
                        {row.rating}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#34D399] tabular-nums">
                      {row.solvedCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#22D3EE] hidden md:table-cell tabular-nums">
                      {(row.totalXp ?? row.xp).toLocaleString()} XP
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-[#F43F8E] hidden lg:table-cell tabular-nums">
                      {row.bestCombo || row.comboStreak || 0}x · {row.achievementsCount || 0}★
                    </td>
                    <td className="py-3.5 px-4 text-right font-arcade text-sm text-[#FACC15] tabular-nums">
                      {row.totalScore.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {sortedEntries.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#94A3B8]">
                    No ranked entries match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
