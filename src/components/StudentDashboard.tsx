import React, { useState } from 'react';
import { ArrowRight, KeyRound, RotateCcw, Swords, Trophy } from 'lucide-react';
import { Contest, LeaderboardEntry, SubmissionRecord, UserProfile } from '../types';
import { getRatingTier } from '../data/platformData';
import { soundEngine } from '../utils/soundEngine';

interface StudentDashboardProps {
  userProfile: UserProfile;
  contests: Contest[];
  activeContestId: string;
  submissions: SubmissionRecord[];
  leaderboard: LeaderboardEntry[];
  onEnterContest: (contestId: string) => void;
  onReplaySubmission: (sub: SubmissionRecord) => void;
  onJoinByCodeOrLink: (input: string) => { ok: boolean; message: string };
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  userProfile,
  contests,
  activeContestId,
  submissions,
  leaderboard,
  onEnterContest,
  onReplaySubmission,
  onJoinByCodeOrLink,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const ranked = [...leaderboard].sort((a, b) => b.totalScore - a.totalScore);
  const myIndex = ranked.findIndex((r) => r.isCurrentUser);
  const myEntry = ranked[myIndex];
  const rating = myEntry?.rating ?? 1200;
  const tier = getRatingTier(rating);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinInput.trim()) return;
    const res = onJoinByCodeOrLink(joinInput.trim());
    setJoinFeedback(res);
    if (res.ok) {
      soundEngine.playJoinContest();
      setJoinInput('');
    } else {
      soundEngine.playCompileError();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Join Code Bar */}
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
            Join an active contest with your squad invite code or link, or jump straight into a
            featured arena match.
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

      {/* Active & Upcoming Contests Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {contests.map((c) => {
          const isActive = c.id === activeContestId;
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
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span
                      className={
                        c.status === 'Live'
                          ? 'text-[#34D399] font-bold'
                          : c.status === 'Upcoming'
                          ? 'text-[#FACC15] font-bold'
                          : 'text-[#94A3B8]'
                      }
                    >
                      {c.status.toUpperCase()}
                    </span>
                    <span className="text-[#4C3D86]">·</span>
                    <span className="text-[#22D3EE]">CODE: {c.joinCode}</span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-1">{c.title}</h2>
                </div>
                <Trophy className="w-5 h-5 text-[#FACC15] shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#C4B5FD] tabular-nums">
                <span>{c.problemIds.length} Boss Problems</span>
                <span>·</span>
                <span>{c.durationMinutes} min</span>
                <span>·</span>
                <span>{c.participantCount} Players</span>
              </div>

              <div className="pt-2 border-t border-[#2E235C] flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono text-[#7C6FAD] truncate">
                  {c.inviteUrl}
                </span>
                <button
                  type="button"
                  onClick={() => onEnterContest(c.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#0E0B1E] font-bold text-xs shrink-0 arcade-press"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Enter Arena</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Personal Recent Submissions */}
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
};
