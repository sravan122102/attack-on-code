'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Flame, KeyRound, LogOut, Monitor, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  getRatingTier,
  INITIAL_BATCHES,
  INITIAL_CONTESTS,
  INITIAL_LEADERBOARD,
  INITIAL_PROBLEMS,
} from '@/data/platformData.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import { apiRequest } from '@/lib/client/apiClient.js';
import { LoginGate, mapAuthUserToProfile } from './LoginGate.jsx';
import { AccountSecurityModal } from './AccountSecurityModal.jsx';
import { ProblemsListView } from './ProblemsListView.jsx';
import { ArenaView } from './ArenaView.jsx';
import { LeaderboardView } from './LeaderboardView.jsx';
import { StudentDashboard } from './StudentDashboard.jsx';
import { StaffStudioView } from './StaffStudioView.jsx';

export default function AttackOnCodeApp({
  initialUser = null,
  initialAdminSetupAvailable = false,
  initialBootstrapSecretRequired = false,
  initialEmailResetConfigured = false,
}) {
  const initialProfile = useMemo(
    () => (initialUser ? mapAuthUserToProfile(initialUser) : null),
    [initialUser]
  );

  const [userProfile, setUserProfile] = useState(initialProfile);
  const [adminSetupAvailable, setAdminSetupAvailable] = useState(
    Boolean(initialAdminSetupAvailable)
  );
  const [bootstrapSecretRequired, setBootstrapSecretRequired] = useState(
    Boolean(initialBootstrapSecretRequired)
  );
  const [emailResetConfigured, setEmailResetConfigured] = useState(
    Boolean(initialEmailResetConfigured)
  );
  const [initialResetToken, setInitialResetToken] = useState(null);

  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [activeView, setActiveView] = useState(() =>
    initialProfile && (initialProfile.role === 'organizer' || initialProfile.role === 'admin')
      ? 'staff'
      : 'problems'
  );
  const [problems] = useState(INITIAL_PROBLEMS);
  const [selectedProblemId, setSelectedProblemId] = useState('lc-1');
  const [dbBatches, setDbBatches] = useState([]);
  const [dbContests, setDbContests] = useState([]);
  const [activeContestId, setActiveContestId] = useState(INITIAL_CONTESTS[0].id);

  const [submissions, setSubmissions] = useState([]);
  const [dbLeaderboard, setDbLeaderboard] = useState([]);
  const [replaySubmission, setReplaySubmission] = useState(null);
  const [lastBroadcastNote, setLastBroadcastNote] = useState(null);

  const [soundOn, setSoundOn] = useState(true);
  const [crtEnabled, setCrtEnabled] = useState(false);

  useEffect(() => {
    soundEngine.setEnabled(soundOn);
  }, [soundOn]);

  // Read password reset token safely on the client only
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('resetToken');
    if (token) {
      window.history.replaceState({}, '', window.location.pathname);
      setInitialResetToken(token);
    }
  }, []);

  const loadAppState = useCallback(async () => {
    try {
      const data = await apiRequest('/api/app-state');
      setDbLeaderboard(data.leaderboard || []);
      setSubmissions(data.submissions || []);
      setDbContests(data.contests || []);
      setDbBatches(data.batches || []);
    } catch (err) {
      console.error('Failed to load arena state:', err);
    }
  }, []);

  // Load app state on mount when already authenticated from SSR, or sync session status
  useEffect(() => {
    let active = true;
    (async () => {
      if (initialProfile) {
        await loadAppState();
        return;
      }
      try {
        const res = await apiRequest('/api/auth/me');
        if (!active) return;
        setAdminSetupAvailable(Boolean(res.adminSetupAvailable));
        setBootstrapSecretRequired(Boolean(res.bootstrapSecretRequired));
        setEmailResetConfigured(Boolean(res.emailResetConfigured));
        if (res.authenticated && res.user) {
          const prof = mapAuthUserToProfile(res.user);
          setUserProfile(prof);
          if (prof.role === 'organizer' || prof.role === 'admin') {
            setActiveView('staff');
          }
          await loadAppState();
        }
      } catch (err) {
        console.error('Auth status check failed:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialProfile, loadAppState]);

  const isStaff = userProfile?.role === 'organizer' || userProfile?.role === 'admin';

  const navItems = useMemo(() => {
    const base = [
      { id: 'problems', label: 'Problems' },
      { id: 'arena', label: 'Arena' },
      { id: 'leaderboard', label: 'Leaderboard' },
      { id: 'contests', label: 'Contests' },
    ];
    if (isStaff) {
      base.push({
        id: 'staff',
        label: userProfile?.role === 'admin' ? 'Admin & Staff' : 'Staff Studio',
      });
    }
    return base;
  }, [isStaff, userProfile?.role]);

  const allBatches = useMemo(() => {
    const names = new Set(dbBatches.map((b) => b.name));
    return [...dbBatches, ...INITIAL_BATCHES.filter((b) => !names.has(b.name))];
  }, [dbBatches]);

  const allContests = useMemo(() => {
    const ids = new Set(dbContests.map((c) => c.id));
    return [...dbContests, ...INITIAL_CONTESTS.filter((c) => !ids.has(c.id))];
  }, [dbContests]);

  const activeContest = allContests.find((c) => c.id === activeContestId) || allContests[0];

  const mergedLeaderboard = useMemo(() => {
    const liveIds = new Set(dbLeaderboard.map((r) => r.userId));
    const merged = [
      ...dbLeaderboard,
      ...INITIAL_LEADERBOARD.filter((r) => !liveIds.has(r.userId)),
    ];
    return merged.sort((a, b) => b.totalScore - a.totalScore || b.rating - a.rating);
  }, [dbLeaderboard]);

  const currentUserStats = useMemo(
    () => mergedLeaderboard.find((r) => r.isCurrentUser) || null,
    [mergedLeaderboard]
  );

  const solvedIds = currentUserStats?.solvedIds || [];

  const handleAuthenticated = async (authUser) => {
    const prof = mapAuthUserToProfile(authUser);
    setUserProfile(prof);
    setAdminSetupAvailable(false);
    soundEngine.playJoinContest();
    if (prof.role === 'organizer' || prof.role === 'admin') {
      setActiveView('staff');
    } else {
      setActiveView('problems');
    }
    await loadAppState();
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network errors on logout
    }
    setUserProfile(null);
    setSubmissions([]);
    setDbLeaderboard([]);
    setDbContests([]);
    setDbBatches([]);
    setSecurityModalOpen(false);
    setActiveView('problems');
  };

  const handleAttackProblem = (problemId) => {
    setSelectedProblemId(problemId);
    setActiveView('arena');
  };

  const handleSubmissionComplete = async (record, breakdown) => {
    if (!userProfile) return;

    try {
      await apiRequest('/api/submissions', {
        method: 'POST',
        body: {
          contestId: activeContest.id,
          problemId: record.problemId,
          problemCode: record.problemCode,
          problemTitle: record.problemTitle,
          language: record.language,
          verdict: record.verdict,
          passedCount: record.passedCount,
          totalCount: record.totalCount,
          runtimeMs: record.runtimeMs,
          complexity: record.complexity,
          score: record.score,
          xpEarned: breakdown.xpEarned,
          ratingDelta: breakdown.ratingDelta,
          code: record.code || '# empty',
        },
      });
      if (record.verdict === 'ACCEPTED' && breakdown.totalScore > 0) {
        soundEngine.playRankUp();
        setLastBroadcastNote(
          `@${userProfile.handle} slew ${record.problemCode} (${record.problemTitle}) for +${breakdown.totalScore} PTS & +${breakdown.xpEarned} XP!`
        );
      }
      await loadAppState();
    } catch (err) {
      console.error('Failed to persist submission:', err);
    }
  };

  const handleCreateContest = async (newContest) => {
    const res = await apiRequest('/api/contests', {
      method: 'POST',
      body: {
        title: newContest.title,
        joinCode: newContest.joinCode,
        durationMinutes: newContest.durationMinutes,
        problemIds: newContest.problemIds,
        assignedBatchIds: newContest.assignedBatchIds,
      },
    });
    setActiveContestId(res.contest.id);
    await loadAppState();
  };

  const handleCreateBatch = async (batchInput) => {
    await apiRequest('/api/batches', {
      method: 'POST',
      body: batchInput,
    });
    await loadAppState();
  };

  const handleJoinByCodeOrLink = (rawInput) => {
    const trimmed = rawInput.trim();
    const codeCandidate = trimmed.includes('/')
      ? trimmed.split('/').filter(Boolean).pop()?.toUpperCase() || ''
      : trimmed.toUpperCase();

    const matched = allContests.find(
      (c) => c.joinCode.toUpperCase() === codeCandidate
    );
    if (!matched) {
      return {
        ok: false,
        message: `No live contest found for code "${codeCandidate}". Try TITAN14 or SCOUT99.`,
      };
    }
    setActiveContestId(matched.id);
    if (matched.problemIds[0]) {
      setSelectedProblemId(matched.problemIds[0]);
    }
    setActiveView('arena');
    return { ok: true, message: `Joined ${matched.title}! Launching Arena...` };
  };

  if (!userProfile) {
    return (
      <LoginGate
        adminSetupAvailable={adminSetupAvailable}
        bootstrapSecretRequired={bootstrapSecretRequired}
        emailResetConfigured={emailResetConfigured}
        initialResetToken={initialResetToken}
        onAuthenticated={handleAuthenticated}
        onClearResetToken={() => setInitialResetToken(null)}
      />
    );
  }

  const rating = currentUserStats?.rating ?? 1200;
  const tier = getRatingTier(rating);

  return (
    <div className="min-h-screen bg-[#0E0B1E] text-[#F8FAFC] flex flex-col">
      {crtEnabled && <div className="crt-overlay" aria-hidden="true" />}

      {securityModalOpen && (
        <AccountSecurityModal
          user={userProfile}
          onClose={() => setSecurityModalOpen(false)}
        />
      )}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#2E235C] bg-[#0E0B1E]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveView('problems');
              soundEngine.playClick();
            }}
            className="font-arcade text-base sm:text-lg tracking-wider bg-gradient-to-r from-[#22D3EE] via-[#F43F8E] to-[#FACC15] bg-clip-text text-transparent shrink-0 whitespace-nowrap"
          >
            Attack on Code
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    soundEngine.playClick();
                  }}
                  className={`relative py-5 text-sm font-semibold whitespace-nowrap transition-colors ${
                    active ? 'text-white' : 'text-[#A78BFA] hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#22D3EE] via-[#F43F8E] to-[#FACC15]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-white">@{userProfile.userId}</span>
                {isStaff && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono uppercase text-[#FACC15]">
                    <Shield className="w-3 h-3" />
                    {userProfile.role}
                  </span>
                )}
              </div>
              <span className={`text-[11px] font-mono tabular-nums ${tier.color}`}>
                {tier.name} · {rating}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSecurityModalOpen(true);
                soundEngine.playClick();
              }}
              title="Change Password"
              aria-label="Change Password"
              className="p-2 rounded-xl bg-[#181236] border border-[#34286A] hover:border-[#22D3EE] text-[#C4B5FD] hover:text-[#22D3EE] transition-colors arcade-press"
            >
              <KeyRound className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#181236] border border-[#34286A] hover:border-[#F43F8E] text-xs font-semibold text-[#E9D5FF] hover:text-[#F43F8E] whitespace-nowrap transition-colors arcade-press"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-t border-[#2E235C] px-4 py-2 flex items-center gap-4 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  soundEngine.playClick();
                }}
                className={`text-xs font-semibold whitespace-nowrap pb-1 border-b-2 ${
                  active
                    ? 'text-[#22D3EE] border-[#22D3EE]'
                    : 'text-[#A78BFA] border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Secondary Utility Strip */}
      <div className="border-b border-[#251C4D] bg-[#140F2D]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <span className="text-[#FACC15] inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              {currentUserStats?.xp ?? 0} XP
            </span>
            <span className="text-[#F43F8E] inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              {currentUserStats?.streak ?? 1}d streak
            </span>
            <span className="text-[#34D399]">{solvedIds.length}/150 Solved</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                const next = !soundOn;
                setSoundOn(next);
                soundEngine.setEnabled(next);
                if (next) soundEngine.playClick();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#C4B5FD] hover:text-white"
            >
              {soundOn ? (
                <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#64748B]" />
              )}
              <span>{soundOn ? 'SFX On' : 'SFX Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCrtEnabled((v) => !v);
                soundEngine.playClick();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#C4B5FD] hover:text-white"
            >
              <Monitor className={`w-3.5 h-3.5 ${crtEnabled ? 'text-[#FACC15]' : 'text-[#64748B]'}`} />
              <span>{crtEnabled ? 'Arcade Scanlines' : 'Clean Mode'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main App View */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeView === 'problems' && (
          <ProblemsListView
            problems={problems}
            solvedIds={solvedIds}
            userProfile={userProfile}
            userStats={currentUserStats}
            onAttackProblem={handleAttackProblem}
          />
        )}

        {activeView === 'arena' && (
          <ArenaView
            contest={activeContest}
            problems={problems}
            selectedProblemId={selectedProblemId}
            solvedIds={solvedIds}
            submissions={submissions}
            defaultLanguage={userProfile.preferredLanguage}
            onSelectProblem={(pid) => setSelectedProblemId(pid)}
            onBackToProblems={() => setActiveView('problems')}
            replaySubmission={replaySubmission}
            onClearReplay={() => setReplaySubmission(null)}
            onSubmissionComplete={handleSubmissionComplete}
          />
        )}

        {activeView === 'leaderboard' && (
          <LeaderboardView
            contest={activeContest}
            batches={allBatches}
            entries={mergedLeaderboard}
            lastBroadcastNote={lastBroadcastNote}
          />
        )}

        {activeView === 'contests' && (
          <StudentDashboard
            userProfile={userProfile}
            contests={allContests}
            activeContestId={activeContest.id}
            submissions={submissions}
            leaderboard={mergedLeaderboard}
            onEnterContest={(cid) => {
              const target = allContests.find((c) => c.id === cid);
              setActiveContestId(cid);
              if (target?.problemIds[0]) setSelectedProblemId(target.problemIds[0]);
              setActiveView('arena');
              soundEngine.playJoinContest();
            }}
            onReplaySubmission={(sub) => {
              setSelectedProblemId(sub.problemId);
              setReplaySubmission(sub);
              setActiveView('arena');
            }}
            onJoinByCodeOrLink={handleJoinByCodeOrLink}
          />
        )}

        {activeView === 'staff' && (
          <StaffStudioView
            userRole={userProfile.role}
            contests={allContests}
            batches={allBatches}
            problems={problems}
            onCreateContest={handleCreateContest}
            onCreateBatch={handleCreateBatch}
            onOpenContest={(cid) => {
              const target = allContests.find((c) => c.id === cid);
              setActiveContestId(cid);
              if (target?.problemIds[0]) setSelectedProblemId(target.problemIds[0]);
              setActiveView('arena');
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#251C4D] bg-[#0B0818] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C6FAD]">
          <span className="font-arcade text-[11px] text-[#A78BFA]">ATTACK ON CODE</span>
          <span className="font-mono">
            150 Function Challenges · Python · C++ · Java · C
          </span>
        </div>
      </footer>
    </div>
  );
}
