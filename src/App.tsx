import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Flame, LogOut, Monitor, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  Batch,
  Contest,
  Language,
  LeaderboardEntry,
  NavView,
  ScoreBreakdown,
  SubmissionRecord,
  UserProfile,
} from './types';
import {
  getRatingTier,
  INITIAL_BATCHES,
  INITIAL_CONTESTS,
  INITIAL_LEADERBOARD,
  INITIAL_PROBLEMS,
} from './data/platformData';
import { soundEngine } from './utils/soundEngine';
import { LoginGate } from './components/LoginGate';
import { ProblemsListView } from './components/ProblemsListView';
import { ArenaView } from './components/ArenaView';
import { LeaderboardView } from './components/LeaderboardView';
import { StudentDashboard } from './components/StudentDashboard';
import { StaffStudioView } from './components/StaffStudioView';

const NAV_ITEMS: { id: NavView; label: string }[] = [
  { id: 'problems', label: 'Problems' },
  { id: 'arena', label: 'Arena' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'contests', label: 'Contests' },
  { id: 'staff', label: 'Staff Studio' },
];

function sanitizeHandle(raw: string, fallbackUid: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `coder_${fallbackUid.slice(0, 6)}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [activeView, setActiveView] = useState<NavView>('problems');
  const [problems] = useState(INITIAL_PROBLEMS);
  const [selectedProblemId, setSelectedProblemId] = useState<string>('lc-1');
  const [batches, setBatches] = useState<Batch[]>(INITIAL_BATCHES);
  const [cloudContests, setCloudContests] = useState<Contest[]>([]);
  const [activeContestId, setActiveContestId] = useState<string>(INITIAL_CONTESTS[0].id);

  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [replaySubmission, setReplaySubmission] = useState<SubmissionRecord | null>(null);
  const [lastBroadcastNote, setLastBroadcastNote] = useState<string | null>(null);

  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [crtEnabled, setCrtEnabled] = useState<boolean>(false);

  useEffect(() => {
    soundEngine.setEnabled(soundOn);
  }, [soundOn]);

  // 1. Firebase Auth Readiness Gate + Profile Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (!user) {
        setUserProfile(null);
        setSubmissions([]);
        setCloudLeaderboard([]);
        setCloudContests([]);
        setAuthReady(true);
        return;
      }

      const uid = user.uid;
      const email = (user.email || `${uid}@attackoncode.local`).slice(0, 254);
      const displayName = (user.displayName || email.split('@')[0] || 'Scout Coder').slice(0, 80);
      const handle = sanitizeHandle(email.split('@')[0] || displayName, uid);

      try {
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data();
          setUserProfile({
            uid,
            email: data.email || email,
            displayName: data.displayName || displayName,
            handle: data.handle || handle,
            role: data.role === 'staff' ? 'staff' : 'student',
            batchName: data.batchName || 'SCOUT-2026',
            preferredLanguage: (data.preferredLanguage as Language) || 'python',
            photoURL: user.photoURL || undefined,
          });
        } else {
          const newProfile: UserProfile = {
            uid,
            email,
            displayName,
            handle,
            role: 'student',
            batchName: 'SCOUT-2026',
            preferredLanguage: 'python',
            photoURL: user.photoURL || undefined,
          };
          await setDoc(userRef, {
            uid: newProfile.uid,
            email: newProfile.email,
            displayName: newProfile.displayName,
            handle: newProfile.handle,
            role: newProfile.role,
            batchName: newProfile.batchName,
            preferredLanguage: newProfile.preferredLanguage,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        }

        // Ensure public leaderboard entry exists (zero PII)
        const lbRef = doc(db, 'leaderboard', uid);
        const lbSnap = await getDoc(lbRef);
        if (!lbSnap.exists()) {
          await setDoc(lbRef, {
            uid,
            handle,
            displayName,
            batchName: 'SCOUT-2026',
            rating: 1200,
            xp: 0,
            streak: 1,
            solvedCount: 0,
            solvedIds: [],
            livesEarned: 0,
            totalScore: 0,
            avgRuntimeMs: 0,
            primaryLanguage: 'python',
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.error('Profile sync error:', err);
        // Keep local fallback profile so user is never stuck if offline
        setUserProfile({
          uid,
          email,
          displayName,
          handle,
          role: 'student',
          batchName: 'SCOUT-2026',
          preferredLanguage: 'python',
          photoURL: user.photoURL || undefined,
        });
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // 2. Live Firestore Subscriptions (strictly gated on authReady && uid)
  const uid = fbUser?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;

    // Live Public Leaderboard listener (enforces isPublic == true rule)
    const lbQuery = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      limit(50)
    );
    const unsubLb = onSnapshot(
      lbQuery,
      (snapshot) => {
        const rows: LeaderboardEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            userId: d.id,
            handle: data.handle || 'coder',
            displayName: data.displayName || 'Player',
            batchId: 'batch-scouts',
            batchName: data.batchName || 'SCOUT-2026',
            rating: Number(data.rating) || 1200,
            xp: Number(data.xp) || 0,
            streak: Number(data.streak) || 1,
            solvedCount: Number(data.solvedCount) || 0,
            solvedIds: Array.isArray(data.solvedIds) ? data.solvedIds : [],
            totalProblems: 150,
            totalScore: Number(data.totalScore) || 0,
            avgRuntimeMs: Number(data.avgRuntimeMs) || 0,
            bestComplexity: 'O(n)',
            lastSubmissionMin: 1,
            primaryLanguage: (data.primaryLanguage as Language) || 'python',
            rankDelta: 0,
            livesEarned: Number(data.livesEarned) || 0,
            isCurrentUser: d.id === uid,
          };
        });
        setCloudLeaderboard(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'leaderboard');
      }
    );

    // Per-user submissions listener (strictly userId == uid)
    const subQuery = query(
      collection(db, 'submissions'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubSub = onSnapshot(
      subQuery,
      (snapshot) => {
        const list: SubmissionRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: data.userId,
            contestId: data.contestId,
            problemId: data.problemId,
            problemCode: data.problemCode,
            problemTitle: data.problemTitle,
            language: (data.language as Language) || 'python',
            verdict: data.verdict,
            passedCount: Number(data.passedCount) || 0,
            totalCount: Number(data.totalCount) || 6,
            runtimeMs: Number(data.runtimeMs) || 0,
            memoryKb: 4200,
            complexity: data.complexity || 'O(n)',
            score: Number(data.score) || 0,
            submittedAt: data.createdAt?.toDate
              ? data.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Just now',
            code: data.code || '',
          };
        });
        setSubmissions(list.reverse());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'submissions');
      }
    );

    // Public Contests listener
    const contestQuery = query(
      collection(db, 'contests'),
      where('isPublic', '==', true),
      limit(30)
    );
    const unsubContests = onSnapshot(
      contestQuery,
      (snapshot) => {
        const rows: Contest[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title,
            joinCode: data.joinCode,
            inviteUrl: `https://attackoncode.gg/join/${data.joinCode}`,
            status: data.status || 'Live',
            durationMinutes: Number(data.durationMinutes) || 90,
            elapsedMinutes: 0,
            assignedBatchIds: ['batch-scouts'],
            problemIds: Array.isArray(data.problemIds) ? data.problemIds : ['lc-1'],
            scoringWeights: {
              basePoints: 500,
              timeDecayPerMin: 2,
              runtimeBonusMax: 120,
              complexityBonusMax: 150,
            },
            participantCount: Number(data.participantCount) || 1,
            createdBy: data.createdBy,
          };
        });
        setCloudContests(rows);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'contests');
      }
    );

    return () => {
      unsubLb();
      unsubSub();
      unsubContests();
    };
  }, [authReady, uid]);

  const allContests = useMemo(() => {
    const ids = new Set(cloudContests.map((c) => c.id));
    return [...cloudContests, ...INITIAL_CONTESTS.filter((c) => !ids.has(c.id))];
  }, [cloudContests]);

  const activeContest = allContests.find((c) => c.id === activeContestId) || allContests[0];

  const mergedLeaderboard = useMemo(() => {
    const cloudIds = new Set(cloudLeaderboard.map((r) => r.userId));
    const merged = [
      ...cloudLeaderboard,
      ...INITIAL_LEADERBOARD.filter((r) => !cloudIds.has(r.userId)),
    ];
    return merged.sort((a, b) => b.totalScore - a.totalScore || b.rating - a.rating);
  }, [cloudLeaderboard]);

  const currentUserStats = useMemo(
    () => mergedLeaderboard.find((r) => r.isCurrentUser) || null,
    [mergedLeaderboard]
  );

  const solvedIds = currentUserStats?.solvedIds || [];

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      soundEngine.playJoinContest();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    soundEngine.playClick();
    await signOut(auth);
  };

  const handleAttackProblem = (problemId: string) => {
    setSelectedProblemId(problemId);
    setActiveView('arena');
  };

  const handleSubmissionComplete = async (
    record: SubmissionRecord,
    breakdown: ScoreBreakdown
  ) => {
    if (!uid || !userProfile) return;

    const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const truncatedCode = record.code.slice(0, 19900);

    try {
      await setDoc(doc(db, 'submissions', subId), {
        userId: uid,
        contestId: activeContest.id,
        problemId: record.problemId,
        problemCode: record.problemCode.slice(0, 16),
        problemTitle: record.problemTitle.slice(0, 140),
        language: record.language,
        verdict: record.verdict,
        passedCount: record.passedCount,
        totalCount: record.totalCount,
        runtimeMs: Math.min(10000, Math.max(0, Math.round(record.runtimeMs))),
        complexity: record.complexity.slice(0, 32),
        score: Math.min(5000, Math.max(0, Math.round(record.score))),
        code: truncatedCode || '# empty',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `submissions/${subId}`);
    }

    if (record.verdict === 'ACCEPTED' && breakdown.totalScore > 0) {
      const prevSolved = currentUserStats?.solvedIds || [];
      const alreadySolved = prevSolved.includes(record.problemId);
      const nextSolvedIds = alreadySolved
        ? prevSolved
        : [...prevSolved, record.problemId].slice(0, 150);

      const nextXp = (currentUserStats?.xp || 0) + breakdown.xpEarned;
      const nextRating = Math.min(5000, (currentUserStats?.rating || 1200) + (alreadySolved ? 6 : breakdown.ratingDelta));
      const nextScore = (currentUserStats?.totalScore || 0) + breakdown.totalScore;
      const nextLives = (currentUserStats?.livesEarned || 0) + record.passedCount;
      const nextRuntime = currentUserStats?.avgRuntimeMs
        ? Math.round((currentUserStats.avgRuntimeMs + record.runtimeMs) / 2)
        : Math.max(4, Math.round(record.runtimeMs));

      try {
        await updateDoc(doc(db, 'leaderboard', uid), {
          handle: userProfile.handle,
          displayName: userProfile.displayName,
          batchName: userProfile.batchName,
          rating: nextRating,
          xp: nextXp,
          streak: Math.max(1, currentUserStats?.streak || 1),
          solvedCount: nextSolvedIds.length,
          solvedIds: nextSolvedIds,
          livesEarned: nextLives,
          totalScore: nextScore,
          avgRuntimeMs: nextRuntime,
          primaryLanguage: record.language,
          updatedAt: serverTimestamp(),
        });
        soundEngine.playRankUp();
        setLastBroadcastNote(
          `@${userProfile.handle} slew ${record.problemCode} (${record.problemTitle}) for +${breakdown.totalScore} PTS & +${breakdown.xpEarned} XP!`
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${uid}`);
      }
    }
  };

  const handleCreateContest = async (newContest: Contest) => {
    if (!uid) return;
    const contestId = `contest_${Date.now()}`;
    try {
      await setDoc(doc(db, 'contests', contestId), {
        title: newContest.title.slice(0, 120),
        joinCode: newContest.joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16),
        status: newContest.status,
        durationMinutes: Math.min(480, Math.max(15, Math.round(newContest.durationMinutes))),
        problemIds: newContest.problemIds.slice(0, 25),
        createdBy: uid,
        participantCount: 1,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveContestId(contestId);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `contests/${contestId}`);
    }
  };

  const handleJoinByCodeOrLink = (rawInput: string): { ok: boolean; message: string } => {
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

  // Loading state while Firebase Auth resolves
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0E0B1E] text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="font-arcade text-xl text-[#22D3EE]">ATTACK ON CODE</div>
          <div className="text-xs font-mono text-[#A78BFA]">Loading your arena profile...</div>
        </div>
      </div>
    );
  }

  // Require Login so experience is 100% user-specific!
  if (!fbUser || !userProfile) {
    return (
      <LoginGate
        onSignInWithGoogle={handleSignIn}
        loading={authLoading}
        error={authError}
      />
    );
  }

  const rating = currentUserStats?.rating ?? 1200;
  const tier = getRatingTier(rating);

  return (
    <div className="min-h-screen bg-[#0E0B1E] text-[#F8FAFC] flex flex-col">
      {crtEnabled && <div className="crt-overlay" aria-hidden="true" />}

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#2E235C] bg-[#0E0B1E]/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Attack on Code Wordmark */}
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

          {/* Zone 2: 5 Clean Single-Line Nav Links (NO Architecture!) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 overflow-x-auto"
          >
            {NAV_ITEMS.map((item) => {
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

          {/* Zone 3: Signed-In Player Action */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-xs font-semibold text-white">@{userProfile.handle}</span>
              <span className={`text-[11px] font-mono tabular-nums ${tier.color}`}>
                {tier.name} · {rating}
              </span>
            </div>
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
          {NAV_ITEMS.map((item) => {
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

      {/* Secondary Utility Strip (Quick Stats + Audio + CRT) */}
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
            <span className="text-[#34D399]">
              {solvedIds.length}/150 Solved
            </span>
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

      {/* Main Zero-Reload SPA View */}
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
            batches={batches}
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
            contests={allContests}
            batches={batches}
            problems={problems}
            onCreateContest={handleCreateContest}
            onCreateBatch={(b) => setBatches((prev) => [...prev, b])}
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
