'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Brain,
  Calendar,
  Compass,
  Flame,
  Layers,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  fetchLearningRecommendations,
  fetchStudentAnalytics,
} from '@/lib/client/apiClient.js';
import { soundEngine } from '@/lib/client/soundEngine.js';

function diffBadgeColor(diff) {
  if (diff === 'Hard') return 'text-[#F43F8E] border-[#F43F8E]/40 bg-[#4C0519]/40';
  if (diff === 'Medium') return 'text-[#FACC15] border-[#FACC15]/40 bg-[#422006]/40';
  return 'text-[#34D399] border-[#34D399]/40 bg-[#064E3B]/40';
}

function tierBadgeClass(tier) {
  switch (tier) {
    case 'Master':
      return 'text-[#FACC15] border-[#FACC15]/50 bg-[#422006]/50';
    case 'Proficient':
      return 'text-[#34D399] border-[#34D399]/50 bg-[#064E3B]/50';
    case 'Apprentice':
      return 'text-[#22D3EE] border-[#22D3EE]/50 bg-[#083344]/50';
    case 'Novice':
      return 'text-[#F43F8E] border-[#F43F8E]/50 bg-[#4C0519]/50';
    default:
      return 'text-[#94A3B8] border-[#34286A] bg-[#0E0B1E]';
  }
}

function calendarCellColor(level) {
  if (level === 4) return 'bg-[#22D3EE] border-[#67E8F9]';
  if (level === 3) return 'bg-[#0891B2] border-[#22D3EE]/60';
  if (level === 2) return 'bg-[#6D28D9] border-[#A855F7]/60';
  if (level === 1) return 'bg-[#3B2E70] border-[#6D28D9]/60';
  return 'bg-[#120D29] border-[#251C4D]';
}

export function LearningAnalyticsView({ onAttackProblem }) {
  const [analytics, setAnalytics] = useState(null);
  const [learning, setLearning] = useState(null);
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [recTab, setRecTab] = useState('all');
  const [hoveredDay, setHoveredDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async (selectedTopic = topicFilter) => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, lRes] = await Promise.all([
        fetchStudentAnalytics(),
        fetchLearningRecommendations(selectedTopic),
      ]);
      setAnalytics(aRes);
      setLearning(lRes);
    } catch (err) {
      setError(err?.message || 'Unable to load analytics and recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData('ALL');
  }, []);

  const handleTopicChange = async (nextTopic) => {
    setTopicFilter(nextTopic);
    try {
      const lRes = await fetchLearningRecommendations(nextTopic);
      setLearning(lRes);
    } catch (err) {
      setError(err?.message || 'Unable to filter recommendations.');
    }
  };

  const summary = analytics?.summary;
  const recs = learning?.recommendations;
  const weakness = learning?.weaknessDetection;
  const topicMastery = useMemo(() => learning?.topicMastery || [], [learning]);

  const displayedRecommendations = useMemo(() => {
    if (!recs) return [];
    if (recTab === 'revision') return recs.revisionChallenges || [];
    if (recTab === 'topic') return recs.topicPractice || [];
    if (recTab === 'progression') return recs.difficultyProgression || [];
    if (recTab === 'advanced') return recs.advancedChallenges || [];
    return [
      ...(recs.nextBestProblem ? [recs.nextBestProblem] : []),
      ...(recs.revisionChallenges || []).slice(0, 2),
      ...(recs.difficultyProgression || []).slice(0, 2),
      ...(recs.topicPractice || []).slice(0, 3),
    ];
  }, [recs, recTab]);

  const maxWeeklySubs = useMemo(() => {
    const arr = analytics?.weeklyActivity || [];
    return Math.max(1, ...arr.map((w) => w.submissions || 0));
  }, [analytics]);

  if (loading && !analytics) {
    return (
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-10 text-center space-y-3">
        <Brain className="w-8 h-8 text-[#22D3EE] mx-auto animate-pulse" />
        <p className="font-mono text-sm text-[#C4B5FD]">
          Computing real-time SQL analytics & 24-topic mastery profile...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border-2 border-[#6D28D9]/60 bg-gradient-to-r from-[#1A103D] via-[#24134A] to-[#0F2442] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-mono text-[#22D3EE] inline-flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5" />
            DETERMINISTIC LEARNING ENGINE &amp; SQL TELEMETRY
          </div>
          <h1 className="font-arcade text-xl sm:text-2xl text-white">
            Analytics &amp; 24-Topic Mastery
          </h1>
          <p className="text-sm text-[#C4B5FD] max-w-2xl">
            Every metric comes directly from your verified database submissions. Every study
            recommendation explains why it was chosen.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {learning && (
            <div className="rounded-xl border border-[#3B2E70] bg-[#0E0B1E]/90 px-4 py-2.5 text-center">
              <div className="text-[10px] font-mono uppercase text-[#94A3B8]">Overall Mastery</div>
              <div className="font-arcade text-lg text-[#FACC15]">
                {learning.overallMasteryScore ?? 0}%
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              loadData(topicFilter);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#181236] border border-[#34286A] hover:border-[#22D3EE] text-xs font-semibold text-[#C4B5FD] hover:text-white arcade-press"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F43F8E]/60 bg-[#4C0519]/50 px-4 py-3 text-xs font-mono text-[#FECDD3]">
          {error}
        </div>
      )}

      {/* Insufficient Activity Banner when 0 submissions */}
      {summary && !summary.hasSufficientActivity && (
        <div className="rounded-xl border border-[#22D3EE]/50 bg-[#083344]/40 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#22D3EE]" />
              No Submissions Recorded Yet
            </div>
            <p className="text-xs text-[#BAE6FD]">
              Accuracy rates and solving averages show <strong>N/A</strong> until you submit your
              first challenge. Start with the recommended starter problem below to unlock live
              charts.
            </p>
          </div>
          {recs?.nextBestProblem && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onAttackProblem(recs.nextBestProblem.problemId);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#6366F1] text-slate-950 font-bold text-xs arcade-press"
            >
              Attack {recs.nextBestProblem.problemCode}
            </button>
          )}
        </div>
      )}

      {/* Phase 4 KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">Total Submissions</div>
            <div className="font-arcade text-lg text-white mt-1 tabular-nums">
              {summary.totalSubmissions}
            </div>
          </div>
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">Accepted</div>
            <div className="font-arcade text-lg text-[#34D399] mt-1 tabular-nums">
              {summary.acceptedSubmissions}
            </div>
          </div>
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">Acceptance Rate</div>
            <div className="font-arcade text-lg text-[#22D3EE] mt-1 tabular-nums">
              {summary.acceptanceRate !== null ? `${summary.acceptanceRate}%` : 'N/A'}
            </div>
          </div>
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">First-Try AC</div>
            <div className="font-arcade text-lg text-[#FACC15] mt-1 tabular-nums">
              {summary.firstAttemptAcceptanceRate !== null
                ? `${summary.firstAttemptAcceptanceRate}%`
                : 'N/A'}
            </div>
          </div>
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">Avg Attempts / AC</div>
            <div className="font-arcade text-lg text-[#C084FC] mt-1 tabular-nums">
              {summary.avgAttemptsPerAccepted !== null ? summary.avgAttemptsPerAccepted : 'N/A'}
            </div>
          </div>
          <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
            <div className="text-[11px] font-mono text-[#94A3B8]">Avg Solve Runtime</div>
            <div className="font-arcade text-lg text-[#F43F8E] mt-1 tabular-nums">
              {summary.avgSolvingTimeMs !== null ? `${summary.avgSolvingTimeMs}ms` : 'N/A'}
            </div>
          </div>
        </div>
      )}

      {/* Next Best Problem + Weakness Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Next Best Problem Card */}
        <div className="lg:col-span-5 rounded-2xl border-2 border-[#22D3EE]/50 bg-gradient-to-br from-[#161130] to-[#0E1D38] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono uppercase text-[#22D3EE] inline-flex items-center gap-1.5">
                <Target className="w-4 h-4" /> Next Best Problem
              </span>
              {recs?.nextBestProblem && (
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-mono ${diffBadgeColor(
                    recs.nextBestProblem.difficulty
                  )}`}
                >
                  {recs.nextBestProblem.difficulty}
                </span>
              )}
            </div>

            {recs?.nextBestProblem ? (
              <>
                <div>
                  <div className="text-xs font-mono text-[#94A3B8]">
                    {recs.nextBestProblem.problemCode} · {recs.nextBestProblem.subject}
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">
                    {recs.nextBestProblem.title}
                  </h2>
                </div>
                <ul className="space-y-1.5 text-xs text-[#BAE6FD]">
                  {recs.nextBestProblem.reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-[#22D3EE] font-mono">•</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-[#C4B5FD]">
                All challenges in the selected filter are solved!
              </p>
            )}
          </div>

          {recs?.nextBestProblem && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onAttackProblem(recs.nextBestProblem.problemId);
              }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#6366F1] hover:brightness-110 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 arcade-press"
            >
              <Zap className="w-4 h-4" />
              <span>Attack Recommended Challenge</span>
            </button>
          )}
        </div>

        {/* Weakness Detection Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#FACC15]" />
              Weakness &amp; Plateau Diagnostics
            </h2>
            <span className="text-[11px] font-mono text-[#94A3B8]">Deterministic Audit</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-3.5 space-y-2">
              <div className="font-mono text-[11px] text-[#F43F8E] uppercase">
                Weak / Failed Patterns ({weakness?.weakTopics?.length || 0})
              </div>
              {weakness?.weakTopics?.length > 0 ? (
                <ul className="space-y-1.5 text-[#E2E8F0]">
                  {weakness.weakTopics.slice(0, 3).map((w) => (
                    <li key={w.topic} className="leading-snug">
                      <span className="font-semibold text-white">{w.topic}:</span>{' '}
                      <span className="text-[#94A3B8]">{w.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#94A3B8]">No weak topics flagged yet.</p>
              )}
            </div>

            <div className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-3.5 space-y-2">
              <div className="font-mono text-[11px] text-[#FACC15] uppercase">
                Difficulty Plateaus ({weakness?.difficultyPlateaus?.length || 0})
              </div>
              {weakness?.difficultyPlateaus?.length > 0 ? (
                <ul className="space-y-1.5 text-[#E2E8F0]">
                  {weakness.difficultyPlateaus.slice(0, 3).map((dp) => (
                    <li key={dp.topic} className="leading-snug">
                      <span className="font-semibold text-white">{dp.topic}:</span>{' '}
                      <span className="text-[#94A3B8]">{dp.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#94A3B8]">No difficulty plateaus detected.</p>
              )}
            </div>

            <div className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-3.5 space-y-2">
              <div className="font-mono text-[11px] text-[#22D3EE] uppercase">
                Repeated TLE Watch ({weakness?.repeatedTleProblems?.length || 0})
              </div>
              {weakness?.repeatedTleProblems?.length > 0 ? (
                <ul className="space-y-1.5 text-[#E2E8F0]">
                  {weakness.repeatedTleProblems.slice(0, 3).map((tle) => (
                    <li key={tle.problemId} className="leading-snug">
                      <button
                        type="button"
                        onClick={() => onAttackProblem(tle.problemId)}
                        className="font-semibold text-[#22D3EE] hover:underline"
                      >
                        {tle.problemCode}
                      </button>{' '}
                      <span className="text-[#94A3B8]">({tle.tleCount}x TLE)</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#94A3B8]">Zero repeated TLE bottlenecks.</p>
              )}
            </div>

            <div className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-3.5 space-y-2">
              <div className="font-mono text-[11px] text-[#C084FC] uppercase">
                Revision &amp; Inactive Topics
              </div>
              <p className="text-[#94A3B8]">
                {weakness?.topicsRequiringRevision?.length || 0} topic(s) due for spaced
                repetition · {weakness?.inactiveTopics?.length || 0} dormant/untapped topic(s).
              </p>
              {weakness?.inactiveTopics?.[0] && (
                <p className="text-[#C4B5FD]">
                  Next dormant: <strong>{weakness.inactiveTopics[0].topic}</strong>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Visualizations: Difficulty, Languages, Weekly Activity & 90-Day Heatmap */}
      {analytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Weekly Activity Bar Chart */}
          <div className="lg:col-span-6 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white text-sm flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#34D399]" />
                Weekly Activity &amp; Monthly Trend
              </h2>
              <span className="text-xs font-mono text-[#94A3B8]">Last 8 Weeks</span>
            </div>

            <div className="h-36 flex items-end gap-2 pt-2">
              {(analytics.weeklyActivity || []).map((w) => {
                const subH = Math.max(4, Math.round((w.submissions / maxWeeklySubs) * 100));
                const accH =
                  w.submissions > 0
                    ? Math.round((w.accepted / Math.max(1, w.submissions)) * subH)
                    : 0;
                return (
                  <div
                    key={w.week}
                    className="flex-1 flex flex-col items-center gap-1.5 group"
                    title={`${w.week}: ${w.accepted}/${w.submissions} Accepted`}
                  >
                    <div className="w-full h-24 bg-[#0E0B1E] border border-[#251C4D] rounded-lg flex items-end overflow-hidden relative">
                      <div
                        className="w-full bg-[#6D28D9]/55 transition-all"
                        style={{ height: `${w.submissions > 0 ? subH : 0}%` }}
                      />
                      <div
                        className="w-full bg-[#34D399] absolute bottom-0 left-0 transition-all"
                        style={{ height: `${accH}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#94A3B8]">
                      {w.week.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Monthly improvement chips */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1 border-t border-[#251C4D]">
              {(analytics.monthlyImprovement || []).map((m) => (
                <div key={m.month} className="rounded-lg bg-[#0E0B1E] p-2 text-center">
                  <div className="text-[10px] font-mono text-[#94A3B8]">{m.month.slice(2)}</div>
                  <div className="text-xs font-bold text-white tabular-nums">
                    {m.acceptanceRate !== null ? `${m.acceptanceRate}%` : '—'}
                  </div>
                  {m.deltaPct !== null && (
                    <div
                      className={`text-[10px] font-mono ${
                        m.deltaPct >= 0 ? 'text-[#34D399]' : 'text-[#F43F8E]'
                      }`}
                    >
                      {m.deltaPct >= 0 ? `+${m.deltaPct}%` : `${m.deltaPct}%`}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Difficulty & Language Stats */}
          <div className="lg:col-span-6 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#22D3EE]" />
              Difficulty &amp; Language Performance
            </h2>

            <div className="space-y-2.5">
              {(analytics.difficultyPerformance || []).map((d) => {
                const pct =
                  d.totalProblems > 0 ? Math.round((d.solvedCount / d.totalProblems) * 100) : 0;
                const barColor =
                  d.difficulty === 'Hard'
                    ? 'bg-[#F43F8E]'
                    : d.difficulty === 'Medium'
                    ? 'bg-[#FACC15]'
                    : 'bg-[#34D399]';
                return (
                  <div key={d.difficulty} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-white">{d.difficulty}</span>
                      <span className="text-[#94A3B8] tabular-nums">
                        {d.solvedCount}/{d.totalProblems} solved · AC{' '}
                        {d.acceptanceRate !== null ? `${d.acceptanceRate}%` : 'N/A'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0E0B1E] overflow-hidden">
                      <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#251C4D] space-y-2">
              <div className="text-[11px] font-mono uppercase text-[#94A3B8]">
                Language Breakdown
              </div>
              {analytics.languageStats?.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {analytics.languageStats.map((l) => (
                    <div
                      key={l.language}
                      className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-2.5 text-xs"
                    >
                      <div className="font-bold text-white uppercase">{l.language}</div>
                      <div className="font-mono text-[11px] text-[#22D3EE] tabular-nums">
                        {l.accepted}/{l.submissions} AC (
                        {l.acceptanceRate !== null ? `${l.acceptanceRate}%` : 'N/A'})
                      </div>
                      <div className="font-mono text-[10px] text-[#94A3B8]">
                        {l.avgRuntimeMs !== null ? `${l.avgRuntimeMs}ms avg` : '—'}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#94A3B8] font-mono">
                  Submit solutions in Python, C++, C, or JavaScript to compare runtime efficiency.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 90-Day Submission Calendar Heatmap */}
      {analytics && (
        <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-white text-sm flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#C084FC]" />
              90-Day Submission Calendar ({summary?.activeDaysLast90 || 0} active days)
            </h2>
            <div className="text-xs font-mono text-[#94A3B8]">
              {hoveredDay
                ? `${hoveredDay.date}: ${hoveredDay.count} submission(s), ${hoveredDay.acceptedCount} accepted`
                : 'Hover any cell to inspect daily activity'}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(analytics.submissionCalendar || []).map((cell) => (
              <button
                key={cell.date}
                type="button"
                onMouseEnter={() => setHoveredDay(cell)}
                onFocus={() => setHoveredDay(cell)}
                title={`${cell.date}: ${cell.count} submissions (${cell.acceptedCount} AC)`}
                className={`w-3.5 h-3.5 rounded-sm border transition-transform hover:scale-125 ${calendarCellColor(
                  cell.level
                )}`}
                aria-label={`${cell.date}: ${cell.count} submissions`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Explainable Recommendations & Learning Paths */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#F43F8E]" />
            Explainable Practice Recommendations
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'Balanced Mix' },
              { id: 'revision', label: 'Revision' },
              { id: 'topic', label: 'Topic Practice' },
              { id: 'progression', label: 'Step-Up' },
              { id: 'advanced', label: 'Advanced Boss' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRecTab(t.id)}
                className={`px-3 py-1 rounded-lg text-xs font-mono border transition-colors ${
                  recTab === t.id
                    ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-[#22D3EE]'
                    : 'bg-[#0E0B1E] border-[#251C4D] text-[#A78BFA] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {displayedRecommendations.map((rec) => (
            <div
              key={`${rec.category}-${rec.problemId}`}
              className="rounded-xl border border-[#2E235C] bg-[#0E0B1E] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#22D3EE]">
                    {rec.problemCode} · {rec.subject}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono ${diffBadgeColor(
                      rec.difficulty
                    )}`}
                  >
                    {rec.difficulty}
                  </span>
                </div>
                <div className="font-bold text-sm text-white">{rec.title}</div>
                <ul className="space-y-1 text-[11px] text-[#C4B5FD]">
                  {rec.reasons.map((reason, idx) => (
                    <li key={idx} className="leading-snug">
                      • {reason}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onAttackProblem(rec.problemId);
                }}
                className="w-full py-2 rounded-lg bg-[#1C1440] border border-[#3B2E70] hover:border-[#22D3EE] text-xs font-semibold text-white transition-colors"
              >
                Attack Challenge (+{rec.xpReward} XP)
              </button>
            </div>
          ))}
        </div>

        {/* Learning Paths */}
        {recs?.learningPaths?.length > 0 && (
          <div className="pt-3 border-t border-[#251C4D] space-y-3">
            <div className="text-xs font-mono uppercase text-[#FACC15] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Structured Learning Paths
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recs.learningPaths.map((path) => (
                <div
                  key={path.id}
                  className="rounded-xl border border-[#2E235C] bg-[#0E0B1E] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white">{path.title}</span>
                      <span className="font-mono text-xs text-[#34D399]">{path.progressPct}%</span>
                    </div>
                    <p className="text-xs text-[#94A3B8]">{path.description}</p>
                    <div className="h-1.5 rounded-full bg-[#181236] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#22D3EE] to-[#34D399]"
                        style={{ width: `${path.progressPct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-[#A78BFA]">
                      {path.solvedCount}/{path.totalCount} milestones cleared
                    </div>
                  </div>
                  {path.nextProblem && (
                    <button
                      type="button"
                      onClick={() => onAttackProblem(path.nextProblem.problemId)}
                      className="w-full py-1.5 rounded-lg bg-[#181236] border border-[#34286A] hover:border-[#34D399] text-xs font-mono text-[#34D399]"
                    >
                      Next: {path.nextProblem.problemCode}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 24-Topic Mastery Matrix */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-white text-sm flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#F43F8E]" />
            24-Topic Mastery Breakdown
          </h2>
          <select
            value={topicFilter}
            onChange={(e) => handleTopicChange(e.target.value)}
            aria-label="Filter recommendations by DSA topic"
            className="px-3 py-1.5 rounded-xl bg-[#0E0B1E] border border-[#34286A] text-xs font-mono text-[#C4B5FD] focus:outline-none focus:border-[#22D3EE]"
          >
            <option value="ALL">Focus: All 24 DSA Topics</option>
            {topicMastery.map((m) => (
              <option key={m.topic} value={m.topic}>
                {m.topic} ({m.masteryScore}%)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {topicMastery.map((m) => (
            <div
              key={m.topic}
              className="rounded-xl border border-[#251C4D] bg-[#0E0B1E] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white truncate">{m.topic}</span>
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono ${tierBadgeClass(
                    m.masteryTier
                  )}`}
                >
                  {m.masteryTier} · {m.masteryScore}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#181236] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#A855F7] to-[#22D3EE]"
                  style={{ width: `${m.masteryScore}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
                <span>
                  {m.acceptedCount}/{m.totalProblems} solved
                </span>
                <span>
                  AC {m.overallAccuracyPct !== null ? `${m.overallAccuracyPct}%` : 'N/A'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
