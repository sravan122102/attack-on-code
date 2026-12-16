'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  KeyRound,
  RotateCcw,
  Swords,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { ALL_DSA_SUBJECTS } from '@/data/top150Catalog.js';
import { getRatingTier } from '@/data/platformData.js';
import { fetchContestDetails, finalizeContest } from '@/lib/client/apiClient.js';
import { soundEngine } from '@/lib/client/soundEngine.js';

function formatCountdown(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function StudentDashboard({
  userProfile,
  contests,
  activeContestId,
  submissions,
  leaderboard,
  problems = [],
  gameRuns = [],
  onEnterContest,
  onRegisterContest,
  onRefreshState,
  onReplaySubmission,
  onJoinByCodeOrLink,
}) {
  const [joinInput, setJoinInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState(null);
  const [registeringId, setRegisteringId] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [detailContestId, setDetailContestId] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [finalizing, setFinalizing] = useState(false);

  const isStaff = userProfile?.role === 'organizer' || userProfile?.role === 'admin';

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const ranked = [...leaderboard].sort((a, b) => b.totalScore - a.totalScore);
  const myIndex = ranked.findIndex((r) => r.isCurrentUser);
  const myEntry = ranked[myIndex];
  const rating = userProfile?.rating ?? myEntry?.rating ?? 1200;
  const tier = getRatingTier(rating);
  const solvedIds = useMemo(
    () => new Set(userProfile?.solvedIds || myEntry?.solvedIds || []),
    [userProfile?.solvedIds, myEntry?.solvedIds]
  );

  const personalBests = userProfile?.personalBests || {};

  const topicBreakdown = useMemo(() => {
    return ALL_DSA_SUBJECTS.map((topic) => {
      const topicProblems = problems.filter(
        (p) => p.subject === topic || (Array.isArray(p.topics) && p.topics.includes(topic))
      );
      const solvedCount = topicProblems.filter((p) => solvedIds.has(p.id)).length;
      return {
        topic,
        solved: solvedCount,
        total: topicProblems.length,
        pct: topicProblems.length > 0 ? Math.round((solvedCount / topicProblems.length) * 100) : 0,
      };
    });
  }, [problems, solvedIds]);

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    if (!joinInput.trim()) return;
    const res = await onJoinByCodeOrLink(joinInput.trim());
    setJoinFeedback(res);
    if (res?.ok) {
      soundEngine.playJoinContest();
      setJoinInput('');
    } else {
      soundEngine.playCompileError();
    }
  };

  const handleRegisterClick = async (contestId) => {
    if (!onRegisterContest) return;
    setRegisteringId(contestId);
    setJoinFeedback(null);
    try {
      const res = await onRegisterContest(contestId);
      soundEngine.playJoinContest();
      setJoinFeedback({
        ok: true,
        message: `Registered for ${res.title || 'contest'}! (${res.participantCount} players registered)`,
      });
    } catch (err) {
      soundEngine.playCompileError();
      setJoinFeedback({
        ok: false,
        message: err.message || 'Unable to register for contest.',
      });
    } finally {
      setRegisteringId(null);
    }
  };

  const openContestDetails = async (contestId) => {
    soundEngine.playClick();
    setDetailContestId(contestId);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await fetchContestDetails(contestId);
      setDetailData(res);
    } catch (err) {
      setDetailError(err.message || 'Failed to load contest details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleFinalizeRatings = async (contestId) => {
    setFinalizing(true);
    setDetailError(null);
    try {
      await finalizeContest(contestId);
      soundEngine.playVictoryFanfare();
      const updated = await fetchContestDetails(contestId);
      setDetailData(updated);
      if (onRefreshState) await onRefreshState();
    } catch (err) {
      setDetailError(err.message || 'Could not finalize ratings.');
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-[#6D28D9]/60 bg-gradient-to-r from-[#1C1240] via-[#26154D] to-[#132042] p-6 sm:p-7 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs font-mono text-[#22D3EE]">
            {userProfile.displayName} · @{userProfile.handle} ·{' '}
            <span className={tier.color}>{tier.name} ({rating})</span>
          </div>
          <h1 className="font-arcade text-xl sm:text-2xl text-white">
            Live Contests & Battle Log
          </h1>
          <p className="text-sm text-[#C4B5FD] max-w-xl">
            Join an active contest with your squad invite code or link, track personal records, and
            inspect your topic mastery across {problems.length} DSA challenges.
          </p>
        </div>

        <form onSubmit={handleJoinSubmit} className="w-full lg:w-auto flex flex-col sm:flex-row gap-2.5">
          <div className="relative">
            <KeyRound className="w-4 h-4 text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="Enter code (TITAN14) or invite link"
              className="w-full sm:w-72 pl-10 pr-4 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#3B2E70] text-sm font-mono text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#22D3EE]"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F43F8E] to-[#A855F7] hover:brightness-110 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 arcade-press"
          >
            <span>Join Match</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {joinFeedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-mono ${
            joinFeedback.ok
              ? 'bg-[#064E3B]/40 border-[#34D399]/60 text-[#A7F3D0]'
              : 'bg-[#4C0519]/60 border-[#F43F8E]/60 text-[#FECDD3]'
          }`}
        >
          {joinFeedback.message}
        </div>
      )}

      {/* Personal Bests Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-[#34D399]" /> Fastest Clear
          </div>
          <div className="font-arcade text-base text-[#34D399] mt-1 tabular-nums">
            {personalBests.fastestRuntimeMs ? `${personalBests.fastestRuntimeMs}ms` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-[#FACC15]" /> Best Score
          </div>
          <div className="font-arcade text-base text-[#FACC15] mt-1 tabular-nums">
            {personalBests.highestSingleScore || 0}
          </div>
        </div>
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#F43F8E]" /> Peak Combo
          </div>
          <div className="font-arcade text-base text-[#F43F8E] mt-1 tabular-nums">
            {userProfile?.bestCombo || 0}x
          </div>
        </div>
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Swords className="w-3.5 h-3.5 text-[#22D3EE]" /> Survival Wave
          </div>
          <div className="font-arcade text-base text-[#22D3EE] mt-1 tabular-nums">
            Wave {userProfile?.survivalBest || 0}
          </div>
        </div>
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Timer className="w-3.5 h-3.5 text-[#C084FC]" /> Time Attack
          </div>
          <div className="font-arcade text-base text-[#C084FC] mt-1 tabular-nums">
            {userProfile?.timeAttackBest ? `${userProfile.timeAttackBest}s` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
          <div className="text-[11px] font-mono text-[#94A3B8] flex items-center gap-1">
            <Crown className="w-3.5 h-3.5 text-[#FACC15]" /> Bosses Slain
          </div>
          <div className="font-arcade text-base text-white mt-1 tabular-nums">
            {userProfile?.bossesDefeated || 0}
          </div>
        </div>
      </div>

      {/* Live & Scheduled Contests */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {contests.map((c) => {
          const isActive = c.id === activeContestId;
          const startMs = c.startTime ? new Date(c.startTime).getTime() : null;
          const endMs = c.endTime ? new Date(c.endTime).getTime() : null;
          let liveStatus = c.status || 'Live';
          let countdownLabel = `${c.durationMinutes} min window`;

          if (startMs && endMs) {
            if (nowMs < startMs) {
              liveStatus = 'Upcoming';
              countdownLabel = `Starts in ${formatCountdown((startMs - nowMs) / 1000)}`;
            } else if (nowMs > endMs) {
              liveStatus = 'Ended';
              countdownLabel = 'Window closed';
            } else {
              liveStatus = 'Live';
              countdownLabel = `${formatCountdown((endMs - nowMs) / 1000)} remaining`;
            }
          }

          const registered = c.isRegistered !== false;

          return (
            <div
              key={c.id}
              className={`rounded-2xl border-2 p-5 space-y-4 transition-all ${
                isActive
                  ? 'border-[#22D3EE] bg-gradient-to-br from-[#19153E] to-[#122645]'
                  : 'border-[#2E235C] bg-[#161130] hover:border-[#8B5CF6]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span
                      className={
                        liveStatus === 'Live'
                          ? 'text-[#34D399] font-bold'
                          : liveStatus === 'Upcoming'
                          ? 'text-[#FACC15] font-bold'
                          : 'text-[#94A3B8]'
                      }
                    >
                      {liveStatus.toUpperCase()}
                    </span>
                    <span className="text-[#4C3D86]">·</span>
                    <span className="text-[#22D3EE]">CODE: {c.joinCode}</span>
                    {c.ratingEnabled && (
                      <>
                        <span className="text-[#4C3D86]">·</span>
                        <span className="text-[#C084FC]">
                          {c.ratingFinalizedAt ? 'Rated (Finalized)' : 'Rated ELO'}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg font-bold text-white mt-1">{c.title}</h2>
                  {c.description && (
                    <p className="text-xs text-[#A78BFA] mt-0.5 line-clamp-2">{c.description}</p>
                  )}
                </div>
                <Trophy className="w-5 h-5 text-[#FACC15] shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#C4B5FD] tabular-nums">
                <span>{c.problemIds.length} Boss Problems</span>
                <span>·</span>
                <span>{c.durationMinutes} min</span>
                <span>·</span>
                <span>{c.participantCount} Players</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-[#22D3EE]">
                  <Clock className="w-3.5 h-3.5" />
                  {countdownLabel}
                </span>
              </div>

              <div className="pt-2 border-t border-[#2E235C] flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => openContestDetails(c.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E0B1E] border border-[#322764] hover:border-[#22D3EE] text-xs font-semibold text-[#C4B5FD] hover:text-white"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#22D3EE]" />
                  <span>Standings & Stats</span>
                </button>

                <div className="flex items-center gap-2">
                  {!registered && liveStatus !== 'Ended' && (
                    <button
                      type="button"
                      disabled={registeringId === c.id}
                      onClick={() => handleRegisterClick(c.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#F43F8E] to-[#A855F7] text-white font-bold text-xs shrink-0 disabled:opacity-50 arcade-press"
                    >
                      <span>{registeringId === c.id ? 'Registering...' : 'Register'}</span>
                    </button>
                  )}

                  {registered && liveStatus === 'Upcoming' && (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#064E3B]/40 border border-[#34D399]/50 text-[#34D399] font-mono text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Registered
                    </span>
                  )}

                  {liveStatus === 'Live' && (
                    <button
                      type="button"
                      disabled={!registered}
                      onClick={() => onEnterContest(c.id)}
                      title={!registered ? 'Register first to enter this contest' : 'Enter Arena'}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#0E0B1E] font-bold text-xs shrink-0 disabled:opacity-40 arcade-press"
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>Enter Arena</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contest Standings & Analytics Drawer/Modal */}
      {detailContestId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl border-2 border-[#3B2E70] bg-[#140F2D] overflow-hidden flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-[#22D3EE] uppercase">
                  Contest Intelligence & Standings
                </div>
                <h3 className="text-base font-bold text-white">
                  {detailData?.contest?.title || 'Loading contest...'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailContestId(null);
                  setDetailData(null);
                }}
                aria-label="Close contest standings"
                className="p-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-[#C4B5FD] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {detailLoading ? (
                <div className="py-10 text-center text-xs font-mono text-[#A78BFA]">
                  Loading standings and problem solve rates...
                </div>
              ) : detailError ? (
                <div className="p-4 rounded-xl bg-[#4C0519]/60 border border-[#F43F8E]/60 text-xs font-mono text-[#FECDD3]">
                  {detailError}
                </div>
              ) : detailData ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] p-4 text-xs font-mono">
                    <div className="flex flex-wrap items-center gap-3 text-[#C4B5FD]">
                      <span className="text-[#22D3EE] font-bold">
                        {detailData.contest.status}
                      </span>
                      <span>·</span>
                      <span>Code: {detailData.contest.joinCode}</span>
                      <span>·</span>
                      <span>{detailData.standings?.length || 0} Ranked Players</span>
                    </div>
                    {isStaff &&
                      detailData.contest.ratingEnabled &&
                      !detailData.contest.ratingFinalizedAt && (
                        <button
                          type="button"
                          disabled={finalizing}
                          onClick={() => handleFinalizeRatings(detailData.contest.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#F43F8E] text-[#0E0B1E] font-bold text-xs disabled:opacity-50"
                        >
                          {finalizing ? 'Finalizing...' : 'Finalize Ratings & ELO'}
                        </button>
                      )}
                    {detailData.contest.ratingFinalizedAt && (
                      <span className="text-[#34D399] font-bold">
                        ELO Ratings Finalized
                      </span>
                    )}
                  </div>

                  {/* Problem Solve Rates */}
                  {Array.isArray(detailData.problemAnalytics) &&
                    detailData.problemAnalytics.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-xs font-mono uppercase text-[#A78BFA]">
                          Problem Solve Breakdown
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {detailData.problemAnalytics.map((pa) => {
                            const pObj = problems.find((p) => p.id === pa.problemId);
                            return (
                              <div
                                key={pa.problemId}
                                className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] text-xs space-y-1"
                              >
                                <div className="font-semibold text-white truncate">
                                  <span className="font-mono text-[#22D3EE] mr-1.5">
                                    {pObj?.code || pa.problemId}
                                  </span>
                                  {pObj?.title || ''}
                                </div>
                                <div className="font-mono text-[#94A3B8] tabular-nums">
                                  Solved: <span className="text-[#34D399]">{pa.solved}</span> /{' '}
                                  {pa.attempts} attempts
                                  {pa.solveRatePct !== null ? ` (${pa.solveRatePct}%)` : ''}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* Standings Table */}
                  <div className="rounded-xl border border-[#2E235C] bg-[#0E0B1E] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#251C4D] text-xs font-bold text-white">
                      Participant Rankings
                    </div>
                    {detailData.standings?.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#94A3B8]">
                        No participants or submissions recorded in this contest yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs font-mono">
                          <thead>
                            <tr className="border-b border-[#251C4D] text-[#A78BFA]">
                              <th className="py-2 px-3">Rank</th>
                              <th className="py-2 px-3">Scout</th>
                              <th className="py-2 px-3 text-right">Solved</th>
                              <th className="py-2 px-3 text-right">Score</th>
                              <th className="py-2 px-3 text-right">Penalty</th>
                              <th className="py-2 px-3 text-right">ELO Delta</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1D153F] tabular-nums">
                            {detailData.standings.map((row) => (
                              <tr key={row.userDbId} className="hover:bg-[#191339]">
                                <td className="py-2 px-3 text-[#FACC15] font-bold">#{row.rank}</td>
                                <td className="py-2 px-3 text-white font-sans font-medium">
                                  @{row.handle} · <span className="text-[#94A3B8]">{row.displayName}</span>
                                </td>
                                <td className="py-2 px-3 text-right text-[#34D399]">{row.solvedCount}</td>
                                <td className="py-2 px-3 text-right text-[#22D3EE] font-bold">
                                  {row.totalScore}
                                </td>
                                <td className="py-2 px-3 text-right text-[#94A3B8]">
                                  {Math.round((row.penaltySec || 0) / 60)}m
                                </td>
                                <td
                                  className={`py-2 px-3 text-right font-bold ${
                                    row.ratingDelta > 0
                                      ? 'text-[#34D399]'
                                      : row.ratingDelta < 0
                                      ? 'text-[#F43F8E]'
                                      : 'text-[#94A3B8]'
                                  }`}
                                >
                                  {row.ratingDelta > 0
                                    ? `+${row.ratingDelta}`
                                    : row.ratingDelta || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* 24-Topic DSA Mastery Grid */}
      {problems.length > 0 && (
        <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-[#22D3EE]" />
              <span>24-Topic DSA Mastery</span>
            </h2>
            <span className="text-xs font-mono text-[#A5F3FC] tabular-nums">
              {solvedIds.size}/{problems.length} Total Solved
            </span>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {topicBreakdown.map((item) => (
              <div
                key={item.topic}
                className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#E2E8F0] font-medium truncate">{item.topic}</span>
                  <span className="font-mono text-[#22D3EE] tabular-nums shrink-0">
                    {item.solved}/{item.total}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#161130] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#34D399] to-[#22D3EE]"
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Game Runs History */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Game Mode Progression Runs</h2>
          <span className="text-xs font-mono text-[#A5F3FC] tabular-nums">
            {gameRuns.length} verified runs
          </span>
        </div>

        {gameRuns.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#94A3B8]">
            Complete a run in Rescue, Survival, Time Attack, Boss Rush, or Daily Quest mode to record game history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2E235C] bg-[#120D28] text-xs font-mono text-[#A78BFA]">
                  <th className="py-2.5 px-4 font-medium">Mode</th>
                  <th className="py-2.5 px-4 font-medium">Stage</th>
                  <th className="py-2.5 px-4 font-medium">Problem</th>
                  <th className="py-2.5 px-4 font-medium">Verdict</th>
                  <th className="py-2.5 px-4 font-medium text-right">Peak Combo</th>
                  <th className="py-2.5 px-4 font-medium text-right">XP</th>
                  <th className="py-2.5 px-4 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#251C4D] text-xs font-mono">
                {gameRuns.slice(0, 20).map((run) => (
                  <tr key={run.id} className="hover:bg-[#1F1744]">
                    <td className="py-2.5 px-4 text-[#22D3EE] uppercase">{run.mode.replace('_', ' ')}</td>
                    <td className="py-2.5 px-4 text-[#C4B5FD] tabular-nums">Stage {run.stageNumber}</td>
                    <td className="py-2.5 px-4 text-white font-sans font-medium">
                      <span className="font-mono text-[#A78BFA] mr-1.5">{run.problemCode}</span>
                      {run.problemTitle}
                    </td>
                    <td className={`py-2.5 px-4 font-bold ${run.verdict === 'ACCEPTED' ? 'text-[#34D399]' : 'text-[#F43F8E]'}`}>
                      {run.verdict.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#F43F8E] tabular-nums">{run.comboPeak}x</td>
                    <td className="py-2.5 px-4 text-right text-[#34D399] tabular-nums">+{run.xpEarned} XP</td>
                    <td className="py-2.5 px-4 text-right text-[#FACC15] font-bold tabular-nums">+{run.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Submission History */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Your Personal Submission History</h2>
          <span className="text-xs font-mono text-[#A5F3FC] tabular-nums">
            {submissions.length} saved runs
          </span>
        </div>

        {submissions.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#94A3B8]">
            You haven&apos;t launched an attack yet. Pick any problem in the Problems tab to start
            building your battle log!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#2E235C] bg-[#120D28] text-xs font-mono text-[#A78BFA]">
                  <th className="py-2.5 px-4 font-medium">Problem</th>
                  <th className="py-2.5 px-4 font-medium">Language</th>
                  <th className="py-2.5 px-4 font-medium">Verdict</th>
                  <th className="py-2.5 px-4 font-medium text-right">Cases</th>
                  <th className="py-2.5 px-4 font-medium text-right">Score</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#251C4D] text-xs">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#1F1744]">
                    <td className="py-3 px-4 font-semibold text-white">
                      <span className="font-mono text-[#22D3EE] mr-2">{sub.problemCode}</span>
                      {sub.problemTitle}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#C4B5FD] uppercase">{sub.language}</td>
                    <td className="py-3 px-4 font-mono font-bold">
                      <span
                        className={
                          sub.verdict === 'ACCEPTED' ? 'text-[#34D399]' : 'text-[#F43F8E]'
                        }
                      >
                        {sub.verdict.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#E2E8F0] tabular-nums">
                      {sub.passedCount}/{sub.totalCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#FACC15] tabular-nums">
                      +{sub.score}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onReplaySubmission(sub);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0E0B1E] border border-[#322764] hover:border-[#22D3EE] text-[#22D3EE] font-medium"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Open Code</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
