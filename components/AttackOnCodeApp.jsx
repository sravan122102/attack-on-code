'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  KeyRound,
  LogOut,
  Monitor,
  PauseCircle,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getRatingTier,
  INITIAL_BATCHES,
  INITIAL_CONTESTS,
  INITIAL_LEADERBOARD,
  INITIAL_PROBLEMS,
} from '@/data/platformData.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import {
  apiRequest,
  clearClientSessionToken,
  postGameSessionAction,
  registerForContest,
  saveUserPreferences,
} from '@/lib/client/apiClient.js';
import { ACHIEVEMENTS, getStageMeta } from '@/lib/shared/gameDefinitions.js';
import { LoginGate, mapAuthUserToProfile } from './LoginGate.jsx';
import { AccountSecurityModal } from './AccountSecurityModal.jsx';
import { ProblemsListView } from './ProblemsListView.jsx';
import { ArenaView } from './ArenaView.jsx';
import { LeaderboardView } from './LeaderboardView.jsx';
import { StudentDashboard } from './StudentDashboard.jsx';
import { StaffStudioView } from './StaffStudioView.jsx';
import { LearningAnalyticsView } from './LearningAnalyticsView.jsx';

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
  const [customProblems, setCustomProblems] = useState([]);
  const [selectedProblemId, setSelectedProblemId] = useState('lc-1');
  const [dailyQuestProblemId, setDailyQuestProblemId] = useState('lc-1');
  const [dbBatches, setDbBatches] = useState([]);
  const [dbContests, setDbContests] = useState([]);
  const [activeContestId, setActiveContestId] = useState(INITIAL_CONTESTS[0].id);

  const [submissions, setSubmissions] = useState([]);
  const [gameRuns, setGameRuns] = useState([]);
  const [dbLeaderboard, setDbLeaderboard] = useState([]);
  const [replaySubmission, setReplaySubmission] = useState(null);
  const [lastBroadcastNote, setLastBroadcastNote] = useState(null);
  const [lastRewardNotice, setLastRewardNotice] = useState(null);
  const [activeGameMode, setActiveGameMode] = useState('rescue');
  const [activeGameSession, setActiveGameSession] = useState(null);

  const [soundOn, setSoundOn] = useState(true);
  const [crtEnabled, setCrtEnabled] = useState(false);

  const problems = useMemo(() => {
    const map = new Map();
    for (const p of INITIAL_PROBLEMS) map.set(p.id, p);
    for (const cp of customProblems) map.set(cp.id, cp);
    return Array.from(map.values());
  }, [customProblems]);

  const reducedMotion = Boolean(userProfile?.reducedMotion);
  const activeStage = useMemo(
    () => getStageMeta(userProfile?.currentStage || 1),
    [userProfile?.currentStage]
  );

  useEffect(() => {
    soundEngine.setEnabled(soundOn);
  }, [soundOn]);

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
      setGameRuns(data.gameRuns || []);
      setDbContests(data.contests || []);
      setDbBatches(data.batches || []);
      setCustomProblems(data.customProblems || []);
      setActiveGameSession(data.activeGameSession || null);
      if (data.dailyQuestProblemId) {
        setDailyQuestProblemId(data.dailyQuestProblemId);
      }
      if (data.user) {
        setUserProfile(mapAuthUserToProfile(data.user));
      }
    } catch (err) {
      console.error('Failed to load arena state:', err);
    }
  }, []);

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
      { id: 'insights', label: 'Analytics' },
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

  const solvedIds = userProfile?.solvedIds || currentUserStats?.solvedIds || [];

  const handleAuthenticated = async (authUser) => {
    const prof = mapAuthUserToProfile(authUser);
    setUserProfile(prof);
    if (prof.role === 'admin') {
      setAdminSetupAvailable(false);
    }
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
    clearClientSessionToken();
    setUserProfile(null);
    setSubmissions([]);
    setGameRuns([]);
    setCustomProblems([]);
    setDbLeaderboard([]);
    setDbContests([]);
    setDbBatches([]);
    setActiveGameSession(null);
    setLastRewardNotice(null);
    setSecurityModalOpen(false);
    setActiveView('problems');
    try {
      const me = await apiRequest('/api/auth/me');
      setAdminSetupAvailable(Boolean(me.adminSetupAvailable));
      setBootstrapSecretRequired(Boolean(me.bootstrapSecretRequired));
    } catch {
      // ignore
    }
  };

  const handleAttackProblem = (problemId) => {
    setSelectedProblemId(problemId);
    setLastRewardNotice(null);
    setActiveView('arena');
  };

  const handleToggleBookmark = async (problemId) => {
    try {
      const res = await saveUserPreferences({ toggleBookmarkProblemId: problemId });
      if (res.user) {
        setUserProfile(mapAuthUserToProfile(res.user));
      }
    } catch (err) {
      console.error('Failed to update bookmark:', err);
    }
  };

  const handleSelectStage = async (stageNumber) => {
    try {
      const res = await saveUserPreferences({ currentStage: stageNumber });
      if (res.user) {
        setUserProfile(mapAuthUserToProfile(res.user));
      }
    } catch (err) {
      console.error('Failed to equip stage:', err);
    }
  };

  const handleToggleReducedMotion = async () => {
    const next = !reducedMotion;
    soundEngine.playClick();
    setUserProfile((prev) => (prev ? { ...prev, reducedMotion: next } : prev));
    try {
      const res = await saveUserPreferences({ reducedMotion: next });
      if (res.user) {
        setUserProfile(mapAuthUserToProfile(res.user));
      }
    } catch (err) {
      console.error('Failed to update reduced motion:', err);
    }
  };

  const handleSubmissionComplete = async (record, _breakdown, meta = {}) => {
    if (!userProfile || (!meta?.receiptNonce && !meta?.jobId)) return;

    try {
      const res = await apiRequest('/api/submissions', {
        method: 'POST',
        body: {
          contestId: activeContest.id,
          problemId: record.problemId,
          language: record.language,
          code: record.code || '# empty',
          jobId: meta.jobId || undefined,
          receiptNonce: meta.receiptNonce || undefined,
          gameMode: meta.gameMode || activeGameMode,
          elapsedSec: meta.elapsedSec || 0,
          survivalWave: meta.survivalWave || 0,
          bossCleared: Boolean(meta.bossCleared),
        },
      });

      if (res.user) {
        setUserProfile(mapAuthUserToProfile(res.user));
      }

      const badges = (res.newlyUnlockedAchievements || []).map(
        (id) => ACHIEVEMENTS.find((a) => a.id === id)?.title || id
      );
      const stages = (res.newlyUnlockedStages || []).map(
        (s) => `Stage ${s}: ${getStageMeta(s).name}`
      );

      if (badges.length > 0 || stages.length > 0) {
        const parts = [];
        if (badges.length > 0) parts.push(`Unlocked Badge: ${badges.join(', ')}`);
        if (stages.length > 0) parts.push(`Unlocked Arena: ${stages.join(', ')}`);
        setLastRewardNotice(parts.join(' · '));
      }

      if (record.verdict === 'ACCEPTED' && res.scoreBreakdown?.totalScore > 0) {
        soundEngine.playRankUp();
        setLastBroadcastNote(
          `@${userProfile.handle} cleared ${record.problemCode} (${record.problemTitle}) in ${res.gameMode} for +${res.scoreBreakdown.totalScore} PTS & +${res.scoreBreakdown.xpEarned} XP!`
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
        description: newContest.description || '',
        joinCode: newContest.joinCode,
        durationMinutes: newContest.durationMinutes,
        startTime: newContest.startTime || undefined,
        endTime: newContest.endTime || undefined,
        ratingEnabled: newContest.ratingEnabled !== undefined ? Boolean(newContest.ratingEnabled) : true,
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

  const handleRegisterContest = async (contestId) => {
    const res = await registerForContest({ contestId });
    await loadAppState();
    return res;
  };

  const handleJoinByCodeOrLink = async (rawInput) => {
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
        message: `No contest found for code "${codeCandidate}". Try TITAN14 or check the invite code.`,
      };
    }

    const isDbContest = dbContests.some((c) => c.id === matched.id);
    if (isDbContest && !matched.isRegistered) {
      try {
        await registerForContest({ contestId: matched.id, joinCode: codeCandidate });
        await loadAppState();
      } catch (err) {
        return {
          ok: false,
          message: err.message || 'Could not register for this contest.',
        };
      }
    }

    setActiveContestId(matched.id);
    if (matched.status === 'Upcoming') {
      return {
        ok: true,
        message: `Registered for ${matched.title}! Match begins when the countdown reaches 00:00.`,
      };
    }
    if (matched.problemIds[0]) {
      setSelectedProblemId(matched.problemIds[0]);
    }
    setActiveView('arena');
    return { ok: true, message: `Joined ${matched.title}! Launching Arena...` };
  };

  const handleGameSessionAction = async (payload) => {
    try {
      const res = await postGameSessionAction(payload);
      setActiveGameSession(res?.activeSession || null);
      return res?.activeSession || null;
    } catch {
      return null;
    }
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

  const rating = userProfile.rating ?? currentUserStats?.rating ?? 1200;
  const xp = userProfile.xp ?? currentUserStats?.xp ?? 0;
  const streak = userProfile.streak ?? currentUserStats?.streak ?? 1;
  const tier = getRatingTier(rating);

  return (
    <div
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="min-h-screen bg-[#0E0B1E] text-[#F8FAFC] flex flex-col"
    >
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
              {xp.toLocaleString()} XP
            </span>
            <span className="text-[#F43F8E] inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              {userProfile.comboStreak || 0}x combo · {streak}d
            </span>
            <span className="text-[#22D3EE]">
              Stage {activeStage.stage} · {activeStage.name}
            </span>
            <span className="text-[#34D399]">
              {solvedIds.length}/{problems.length} Solved
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleToggleReducedMotion}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[#C4B5FD] hover:text-white"
            >
              <PauseCircle className={`w-3.5 h-3.5 ${reducedMotion ? 'text-[#34D399]' : 'text-[#64748B]'}`} />
              <span>{reducedMotion ? 'Reduced Motion' : 'Full Motion'}</span>
            </button>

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
            bookmarkedIds={userProfile.bookmarkedIds || []}
            userProfile={userProfile}
            userStats={currentUserStats}
            dailyQuestProblemId={dailyQuestProblemId}
            activeMode={activeGameMode}
            onSelectMode={setActiveGameMode}
            onSelectStage={handleSelectStage}
            onToggleBookmark={handleToggleBookmark}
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
            userProfile={userProfile}
            activeStage={activeStage}
            gameMode={activeGameMode}
            onChangeGameMode={setActiveGameMode}
            activeGameSession={activeGameSession}
            onGameSessionAction={handleGameSessionAction}
            dailyQuestProblemId={dailyQuestProblemId}
            onToggleBookmark={handleToggleBookmark}
            reducedMotion={reducedMotion}
            lastRewardNotice={lastRewardNotice}
            onClearRewardNotice={() => setLastRewardNotice(null)}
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

        {activeView === 'insights' && (
          <LearningAnalyticsView onAttackProblem={handleAttackProblem} />
        )}

        {activeView === 'contests' && (
          <StudentDashboard
            userProfile={userProfile}
            contests={allContests}
            activeContestId={activeContest.id}
            submissions={submissions}
            leaderboard={mergedLeaderboard}
            problems={problems}
            gameRuns={gameRuns}
            onEnterContest={(cid) => {
              const target = allContests.find((c) => c.id === cid);
              setActiveContestId(cid);
              if (target?.problemIds[0]) setSelectedProblemId(target.problemIds[0]);
              setActiveView('arena');
              soundEngine.playJoinContest();
            }}
            onRegisterContest={handleRegisterContest}
            onRefreshState={loadAppState}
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
            onProblemsChanged={loadAppState}
          />
        )}
      </main>

      <footer className="border-t border-[#251C4D] bg-[#0B0818] mt-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C6FAD]">
          <span className="font-arcade text-[11px] text-[#A78BFA]">ATTACK ON CODE</span>
          <span className="font-mono">
            {problems.length} Challenges · Judge V2.0 · Python 3 · C++17/20/23 · C17 · JavaScript
          </span>
        </div>
      </footer>
    </div>
  );
}
