'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Crown,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Terminal,
  XCircle,
} from 'lucide-react';
import { fetchJudgeCapabilities } from '@/lib/client/apiClient.js';
import {
  buildStarterCodeForLanguage,
  initialTestResults,
  runRealCompilerJudge,
  VERIFIED_FALLBACK_LANGUAGES,
} from '@/lib/client/judgeEngine.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import {
  ARENA_STAGES,
  GAME_MODES,
  getBossGauntletProblems,
} from '@/lib/shared/gameDefinitions.js';
import { StickmanStage } from './StickmanStage.jsx';

const FAILED_STATUSES = new Set(['FAILED', 'TLE', 'MLE', 'OLE', 'RE', 'RESTRICTED', 'ERR']);

function formatClock(sec) {
  const s = Math.max(0, Math.round(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function ArenaView({
  contest,
  problems,
  selectedProblemId,
  solvedIds,
  submissions,
  defaultLanguage,
  onSelectProblem,
  onBackToProblems,
  replaySubmission,
  onClearReplay,
  onSubmissionComplete,
  userProfile,
  activeStage = ARENA_STAGES[0],
  gameMode = 'rescue',
  onChangeGameMode,
  activeGameSession = null,
  onGameSessionAction,
  dailyQuestProblemId,
  onToggleBookmark,
  reducedMotion = false,
  lastRewardNotice = null,
  onClearRewardNotice,
}) {
  const problemIndex = Math.max(
    0,
    problems.findIndex((p) => p.id === selectedProblemId)
  );
  const problem = problems[problemIndex] || problems[0];

  const [availableLanguages, setAvailableLanguages] = useState(VERIFIED_FALLBACK_LANGUAGES);
  const initialLang = VERIFIED_FALLBACK_LANGUAGES.some((l) => l.id === defaultLanguage)
    ? defaultLanguage
    : 'python';
  const [language, setLanguage] = useState(initialLang);
  const [code, setCode] = useState(() => buildStarterCodeForLanguage(problem, initialLang));
  const [leftTab, setLeftTab] = useState('description');
  const [showHint, setShowHint] = useState(false);

  // Real compiler & Stickman state
  const [verdict, setVerdict] = useState('IDLE');
  const [compilerName, setCompilerName] = useState('');
  const [judgeTelemetry, setJudgeTelemetry] = useState(null);
  const [diagnostics, setDiagnostics] = useState([]);
  const [rawCompilerOutput, setRawCompilerOutput] = useState(undefined);
  const [showRawCompiler, setShowRawCompiler] = useState(false);
  const [results, setResults] = useState(() => initialTestResults(problem));
  const [activeStep, setActiveStep] = useState(-1);
  const [lives, setLives] = useState(1);
  const [compileError, setCompileError] = useState(undefined);
  const [scoreBreakdown, setScoreBreakdown] = useState(null);
  const [lastFloatingEvent, setLastFloatingEvent] = useState(null);
  const [shakeKey, setShakeKey] = useState(0);

  // Game Mode session state
  const [survivalWave, setSurvivalWave] = useState(1);
  const [survivalMistakes, setSurvivalMistakes] = useState(0);
  const [timeRemainingSec, setTimeRemainingSec] = useState(480);
  const [problemStartMs, setProblemStartMs] = useState(() => Date.now());
  const [bossStep, setBossStep] = useState(0);
  const [sessionPromptDismissed, setSessionPromptDismissed] = useState(false);

  // Bottom Testcase / Test Result panel
  const [consoleTab, setConsoleTab] = useState('testcase');
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [customCases, setCustomCases] = useState([]);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [customExpected, setCustomExpected] = useState('');

  const textareaRef = useRef(null);
  const timersRef = useRef([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const bossGauntlet = useMemo(
    () => getBossGauntletProblems(problems, activeStage?.stage || 1),
    [problems, activeStage?.stage]
  );

  useEffect(() => {
    let active = true;
    fetchJudgeCapabilities()
      .then((caps) => {
        if (!active || !Array.isArray(caps?.verifiedLanguages) || caps.verifiedLanguages.length === 0) {
          return;
        }
        setAvailableLanguages(caps.verifiedLanguages);
        setLanguage((curr) =>
          caps.verifiedLanguages.some((l) => l.id === curr) ? curr : caps.verifiedLanguages[0].id
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    clearTimers();
    setCode(buildStarterCodeForLanguage(problem, language));
    setVerdict('IDLE');
    setJudgeTelemetry(null);
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setShowRawCompiler(false);
    setResults(initialTestResults(problem));
    setActiveStep(-1);
    setLives(1);
    setCompileError(undefined);
    setScoreBreakdown(null);
    setShowHint(false);
    setCustomCases([]);
    setSelectedCaseIdx(0);
    setConsoleTab('testcase');
    setProblemStartMs(Date.now());
    if (gameMode === 'time_attack') {
      setTimeRemainingSec(480);
    }
  }, [problem.id]);

  // Lightweight 1-second Time Attack countdown
  useEffect(() => {
    if (gameMode !== 'time_attack') return undefined;
    const id = window.setInterval(() => {
      setTimeRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [gameMode, problem.id]);

  useEffect(() => {
    if (replaySubmission && replaySubmission.problemId === problem.id) {
      const nextLang = availableLanguages.some((l) => l.id === replaySubmission.language)
        ? replaySubmission.language
        : 'python';
      setLanguage(nextLang);
      setCode(replaySubmission.code);
      onClearReplay();
    }
  }, [replaySubmission, problem.id, onClearReplay, availableLanguages]);

  useEffect(() => () => clearTimers(), []);

  const errorLineSet = useMemo(
    () => new Set(diagnostics.map((d) => d.line)),
    [diagnostics]
  );

  const jumpToEditorLine = (lineNum) => {
    const el = textareaRef.current;
    if (!el) return;
    const lines = code.split('\n');
    const targetIdx = Math.max(0, Math.min(lines.length - 1, lineNum - 1));
    let offset = 0;
    for (let i = 0; i < targetIdx; i++) {
      offset += lines[i].length + 1;
    }
    el.focus();
    el.setSelectionRange(offset, offset + (lines[targetIdx]?.length || 0));
    soundEngine.playClick();
  };

  const handleLanguageChange = (nextLang) => {
    clearTimers();
    setLanguage(nextLang);
    setCode(buildStarterCodeForLanguage(problem, nextLang));
    setVerdict('IDLE');
    setJudgeTelemetry(null);
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setResults(initialTestResults(problem));
    setCompileError(undefined);
    setScoreBreakdown(null);
    soundEngine.playClick();
  };

  const handleResetStub = () => {
    clearTimers();
    setCode(buildStarterCodeForLanguage(problem, language));
    setVerdict('IDLE');
    setJudgeTelemetry(null);
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setResults(initialTestResults(problem));
    setActiveStep(-1);
    setLives(1);
    setCompileError(undefined);
    setScoreBreakdown(null);
    soundEngine.playClick();
  };

  const handleModeSwitch = (nextModeId) => {
    soundEngine.playClick();
    if (onClearRewardNotice) onClearRewardNotice();
    if (onChangeGameMode) onChangeGameMode(nextModeId);
    setSessionPromptDismissed(true);
    setProblemStartMs(Date.now());

    let nextPid = problem.id;
    if (nextModeId === 'survival') {
      setSurvivalWave(1);
      setSurvivalMistakes(0);
    } else if (nextModeId === 'time_attack') {
      setTimeRemainingSec(480);
    } else if (nextModeId === 'boss') {
      setBossStep(0);
      if (bossGauntlet[0]) {
        nextPid = bossGauntlet[0].id;
        onSelectProblem(bossGauntlet[0].id);
      }
    } else if (nextModeId === 'daily_quest' && dailyQuestProblemId) {
      nextPid = dailyQuestProblemId;
      onSelectProblem(dailyQuestProblemId);
    }

    if (onGameSessionAction) {
      onGameSessionAction({
        action: 'start',
        mode: nextModeId,
        problemId: nextPid,
        stageNumber: activeStage?.stage || 1,
      });
    }
  };

  const handleResumeSession = () => {
    if (!activeGameSession) return;
    soundEngine.playJoinContest();
    const s = activeGameSession.state || {};
    if (onChangeGameMode) onChangeGameMode(activeGameSession.mode);
    if (activeGameSession.mode === 'survival') {
      setSurvivalWave(Math.max(1, Number(s.survivalWave) || 1));
      setSurvivalMistakes(Math.max(0, Number(s.survivalMistakes) || 0));
    } else if (activeGameSession.mode === 'boss') {
      setBossStep(Math.max(0, Number(s.bossStep) || 0));
    } else if (activeGameSession.mode === 'time_attack') {
      const elapsedSinceStart = s.timeAttackStartedMs
        ? Math.floor((Date.now() - Number(s.timeAttackStartedMs)) / 1000)
        : 0;
      setTimeRemainingSec(Math.max(15, 480 - Math.max(0, elapsedSinceStart)));
    }
    if (activeGameSession.problemId && activeGameSession.problemId !== problem.id) {
      onSelectProblem(activeGameSession.problemId);
    }
    setSessionPromptDismissed(true);
  };

  const handleAbandonSession = () => {
    soundEngine.playClick();
    setSessionPromptDismissed(true);
    if (onGameSessionAction) {
      onGameSessionAction({ action: 'abandon' });
    }
  };

  const handleNextSurvivalProblem = () => {
    const unsolved = problems.filter((p) => !solvedIds.includes(p.id) && p.id !== problem.id);
    const pool = unsolved.length > 0 ? unsolved : problems.filter((p) => p.id !== problem.id);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      soundEngine.playJoinContest();
      onSelectProblem(pick.id);
      if (onGameSessionAction) {
        onGameSessionAction({
          action: 'switch_problem',
          sessionId: activeGameSession?.id,
          mode: 'survival',
          problemId: pick.id,
          stageNumber: activeStage?.stage || 1,
        });
      }
    }
  };

  const publicCases = useMemo(
    () => [...problem.testCases.filter((tc) => !tc.isHidden), ...customCases],
    [problem.testCases, customCases]
  );

  const problemSubmissions = useMemo(
    () => submissions.filter((s) => s.problemId === problem.id),
    [submissions, problem.id]
  );

  const handleAddCustomCase = (e) => {
    e.preventDefault();
    if (!customInput.trim()) return;
    const nextCase = {
      id: `custom-${Date.now()}`,
      label: `Custom ${customCases.length + 1}`,
      input: customInput.trim(),
      expectedOutput: customExpected.trim() || 'expected',
      isHidden: false,
      weightMs: 12,
    };
    setCustomCases((prev) => [...prev, nextCase]);
    setSelectedCaseIdx(publicCases.length);
    setCustomInput('');
    setCustomExpected('');
    setAddingCustom(false);
    soundEngine.playClick();
  };

  const runJudge = async (isFullSubmit) => {
    clearTimers();
    if (onClearRewardNotice) onClearRewardNotice();
    soundEngine.playCompileStart();
    setConsoleTab('result');

    const casesToRun = isFullSubmit ? problem.testCases : publicCases;
    setVerdict('COMPILING');
    setJudgeTelemetry(null);
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setShowRawCompiler(false);
    setCompileError(undefined);
    setScoreBreakdown(null);
    setActiveStep(-1);
    setLives(1);
    setResults(
      casesToRun.map((tc) => ({
        testCaseId: tc.id,
        label: tc.label,
        input: tc.input,
        expectedOutput: tc.isHidden ? '[Hidden]' : tc.expectedOutput,
        status: 'PENDING',
        isHidden: tc.isHidden,
      }))
    );

    let streamedCaseEvents = 0;

    const plan = await runRealCompilerJudge(
      code,
      language,
      problem,
      contest,
      isFullSubmit,
      casesToRun,
      {
        onStatus: (evt) => {
          if (evt.status === 'RUNNING') {
            setVerdict('RUNNING');
          } else if (evt.status === 'COMPILING') {
            setVerdict('COMPILING');
          }
          if (evt.compilerName) setCompilerName(evt.compilerName);
        },
        onCaseStart: (evt) => {
          streamedCaseEvents += 1;
          setVerdict('RUNNING');
          setActiveStep(evt.index);
          setResults((prev) =>
            prev.map((r, i) => (i === evt.index ? { ...r, status: 'RUNNING' } : r))
          );
        },
        onCaseDone: (evt) => {
          streamedCaseEvents += 1;
          const idx = evt.index;
          const outcome = evt.outcome;
          if (!outcome) return;
          setResults((prev) =>
            prev.map((r, i) =>
              i === idx
                ? {
                    ...r,
                    input: outcome.input,
                    status: outcome.status,
                    runtimeMs: outcome.runtimeMs,
                    memoryKb: outcome.memoryKb,
                    actualOutput: outcome.actualOutput,
                    expectedOutput: outcome.expectedOutput,
                    stdout: outcome.stdout,
                  }
                : r
            )
          );
          if (outcome.status === 'PASSED') {
            setLives((l) => Math.min(casesToRun.length + 1, l + 1));
            setLastFloatingEvent({
              id: Date.now() + idx,
              text: `+1 LIFE · HOIST ${idx + 1}/${casesToRun.length}!`,
              tone: 'good',
            });
            soundEngine.playTestPass(idx);
          } else {
            setSelectedCaseIdx(Math.min(idx, casesToRun.length - 1));
          }
        },
      }
    );

    setCompilerName(plan.compilerName || '');
    setDiagnostics(plan.diagnostics || []);
    setRawCompilerOutput(plan.rawCompilerOutput);
    setJudgeTelemetry({
      compileTimeMs: Number(plan.compileTimeMs) || 0,
      executionTimeMs: Number(plan.executionTimeMs) || 0,
      totalRuntimeMs: Number(plan.totalRuntimeMs) || 0,
      peakMemoryKb: Number(plan.peakMemoryKb) || 0,
      compilerVersion: plan.compilerVersion || '',
      judgeVersion: plan.judgeVersion || '2.0.0',
      compileCacheHit: Boolean(plan.compileCacheHit),
      queueTimeMs: Number(plan.queueTimeMs) || 0,
      partialScoring: plan.partialScoring || null,
    });

    const elapsedSec =
      gameMode === 'time_attack'
        ? Math.max(1, 480 - timeRemainingSec)
        : Math.max(1, Math.round((Date.now() - problemStartMs) / 1000));

    const isBossFinal =
      gameMode === 'boss' &&
      bossGauntlet.length > 0 &&
      bossStep >= bossGauntlet.length - 1 &&
      bossGauntlet[bossStep]?.id === problem.id;

    const persistFullSubmit = (record, breakdown) => {
      if (!isFullSubmit || (!plan.receiptNonce && !plan.jobId)) return;
      onSubmissionComplete(record, breakdown, {
        jobId: plan.jobId,
        receiptNonce: plan.receiptNonce,
        gameMode,
        elapsedSec,
        survivalWave: gameMode === 'survival' ? survivalWave : 0,
        bossCleared: record.verdict === 'ACCEPTED' && isBossFinal,
      });
    };

    const handleFailureModeRules = () => {
      if (!isFullSubmit) return;
      if (gameMode === 'survival') {
        setSurvivalMistakes((prev) => {
          const next = prev + 1;
          if (next > 2) {
            setSurvivalWave(1);
            return 0;
          }
          return next;
        });
      }
    };

    // Phase 1: Internal error (non-punitive) or Compile / Restricted Error
    if (plan.finalVerdict === 'INTERNAL_ERROR') {
      setVerdict('INTERNAL_ERROR');
      setCompileError(plan.compileErrorMsg || 'Temporary sandbox worker error.');
      setLastFloatingEvent({
        id: Date.now(),
        text: 'WORKER INTERRUPTED · RETRY SAFELY',
        tone: 'bad',
      });
      return;
    }

    if (plan.finalVerdict === 'COMPILE_ERROR' || (plan.finalVerdict === 'RESTRICTED_OPERATION' && plan.diagnostics?.length > 0)) {
      setVerdict(plan.finalVerdict);
      setCompileError(plan.compileErrorMsg);
      setLives(0);
      setShakeKey((k) => k + 1);
      setLastFloatingEvent({
        id: Date.now(),
        text: plan.diagnostics[0]
          ? `${plan.finalVerdict.replace(/_/g, ' ')} · LINE ${plan.diagnostics[0].line}`
          : plan.finalVerdict.replace(/_/g, ' '),
        tone: 'bad',
      });
      soundEngine.playCompileError();

      if (plan.testOutcomes?.length > 0) {
        setResults(plan.testOutcomes);
      }

      handleFailureModeRules();
      persistFullSubmit(
        {
          id: `sub-${Date.now()}`,
          contestId: contest.id,
          problemId: problem.id,
          problemCode: problem.code,
          problemTitle: problem.title,
          language,
          verdict: plan.finalVerdict,
          passedCount: 0,
          totalCount: casesToRun.length,
          runtimeMs: 0,
          memoryKb: 0,
          complexity: 'N/A',
          score: 0,
          submittedAt: 'Just now',
          code,
        },
        plan.scoreBreakdown
      );
      return;
    }

    const applyFinalState = () => {
      if (Array.isArray(plan.testOutcomes) && plan.testOutcomes.length > 0) {
        setResults((prev) =>
          prev.map((r, i) => plan.testOutcomes[i] || r)
        );
      }
      const passed = (plan.testOutcomes || []).filter((o) => o.status === 'PASSED').length;

      if (plan.finalVerdict === 'ACCEPTED') {
        setVerdict('ACCEPTED');
        setScoreBreakdown(plan.scoreBreakdown);
        setLastFloatingEvent({
          id: Date.now() + 99,
          text: isFullSubmit
            ? `TITAN SLAIN! +${plan.scoreBreakdown.xpEarned} XP`
            : 'SAMPLES PASSED! READY TO SUBMIT',
          tone: 'good',
        });
        soundEngine.playVictoryFanfare();

        if (isFullSubmit) {
          if (gameMode === 'survival') {
            setSurvivalWave((w) => w + 1);
          } else if (gameMode === 'boss' && bossStep < bossGauntlet.length - 1) {
            setBossStep((s) => s + 1);
          }

          persistFullSubmit(
            {
              id: `sub-${Date.now()}`,
              contestId: contest.id,
              problemId: problem.id,
              problemCode: problem.code,
              problemTitle: problem.title,
              language,
              verdict: 'ACCEPTED',
              passedCount: passed || casesToRun.length,
              totalCount: casesToRun.length,
              runtimeMs: plan.totalRuntimeMs,
              memoryKb: plan.peakMemoryKb,
              complexity: plan.detectedComplexity,
              score: plan.scoreBreakdown.totalScore,
              submittedAt: 'Just now',
              code,
            },
            plan.scoreBreakdown
          );
        }
      } else {
        setLives(0);
        setVerdict(plan.finalVerdict);
        setShakeKey((k) => k + 1);
        const failIdx = (plan.testOutcomes || []).findIndex((o) => o.status !== 'PASSED');
        if (failIdx >= 0) setSelectedCaseIdx(Math.min(failIdx, casesToRun.length - 1));
        setLastFloatingEvent({
          id: Date.now() + 55,
          text:
            plan.diagnostics?.[0] && plan.finalVerdict === 'RUNTIME_ERROR'
              ? `RUNTIME ERROR · LINE ${plan.diagnostics[0].line}`
              : `${plan.finalVerdict.replace(/_/g, ' ')}!`,
          tone: 'bad',
        });
        soundEngine.playKnockdown();

        handleFailureModeRules();
        persistFullSubmit(
          {
            id: `sub-${Date.now()}`,
            contestId: contest.id,
            problemId: problem.id,
            problemCode: problem.code,
            problemTitle: problem.title,
            language,
            verdict: plan.finalVerdict,
            passedCount: passed,
            totalCount: casesToRun.length,
            runtimeMs: plan.totalRuntimeMs,
            memoryKb: plan.peakMemoryKb,
            complexity: plan.detectedComplexity,
            score: 0,
            submittedAt: 'Just now',
            code,
          },
          plan.scoreBreakdown
        );
      }
    };

    // If SSE already streamed live case events, finalize right away; otherwise play smooth stepped reveal
    if (streamedCaseEvents > 0 || reducedMotion) {
      applyFinalState();
      return;
    }

    setVerdict('RUNNING');
    const stepMs = 260;
    const finishOffsetMs = 150;

    (plan.testOutcomes || []).forEach((outcome, idx) => {
      const startDelay = idx * stepMs;
      const tStart = window.setTimeout(() => {
        setActiveStep(idx);
        setResults((prev) =>
          prev.map((r, i) => (i === idx ? { ...r, status: 'RUNNING' } : r))
        );
      }, startDelay);

      const tFinish = window.setTimeout(() => {
        setResults((prev) =>
          prev.map((r, i) => (i === idx ? outcome : r))
        );
        if (outcome.status === 'PASSED') {
          setLives((l) => Math.min(casesToRun.length + 1, l + 1));
          setLastFloatingEvent({
            id: Date.now() + idx,
            text: `+1 LIFE · HOIST ${idx + 1}/${casesToRun.length}!`,
            tone: 'good',
          });
          soundEngine.playTestPass(idx);
        }
      }, startDelay + finishOffsetMs);

      timersRef.current.push(tStart, tFinish);
    });

    const doneDelay = (plan.testOutcomes?.length || 1) * stepMs + 160;
    const tDone = window.setTimeout(applyFinalState, doneDelay);
    timersRef.current.push(tDone);
  };

  const isBusy = verdict === 'COMPILING' || verdict === 'RUNNING';
  const lineCount = Math.max(12, code.split('\n').length);
  const isSolved = solvedIds.includes(problem.id);
  const isBookmarked = (userProfile?.bookmarkedIds || []).includes(problem.id);
  const isDailyQuest = dailyQuestProblemId === problem.id;
  const activeLangMeta = availableLanguages.find((l) => l.id === language) || availableLanguages[0];

  const handleEditorKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = code.substring(0, start) + '    ' + code.substring(end);
      setCode(updated);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const diffBadgeColor =
    problem.difficulty === 'Easy'
      ? 'text-[#34D399]'
      : problem.difficulty === 'Medium'
      ? 'text-[#FACC15]'
      : 'text-[#F43F8E]';

  const activeResultCase = results[selectedCaseIdx] || results[0];
  const activePublicCase = publicCases[selectedCaseIdx] || publicCases[0];

  return (
    <div className="space-y-5">
      {/* Top Arena Breadcrumb & Prev/Next Mission Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBackToProblems();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#181236] border border-[#34286A] hover:border-[#22D3EE] text-xs font-medium text-[#E9D5FF] transition-colors arcade-press"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>All {problems.length} Problems</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={problemIndex === 0}
              onClick={() => {
                soundEngine.playClick();
                onSelectProblem(problems[problemIndex - 1].id);
              }}
              aria-label="Previous problem"
              className="p-1.5 rounded-lg bg-[#181236] border border-[#34286A] text-[#C4B5FD] hover:text-white disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={problemIndex >= problems.length - 1}
              onClick={() => {
                soundEngine.playClick();
                onSelectProblem(problems[problemIndex + 1].id);
              }}
              aria-label="Next problem"
              className="p-1.5 rounded-lg bg-[#181236] border border-[#34286A] text-[#C4B5FD] hover:text-white disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="text-[#A78BFA] tabular-nums">
            Mission {problem.index || problemIndex + 1}/{problems.length}
          </span>
          <span className="text-[#4C3D86]">·</span>
          <span className={`font-bold ${diffBadgeColor}`}>{problem.difficulty}</span>
          <span className="text-[#4C3D86]">·</span>
          <span className="text-[#FACC15] tabular-nums">+{problem.xpReward} XP</span>
          {isDailyQuest && (
            <>
              <span className="text-[#4C3D86]">·</span>
              <span className="text-[#22D3EE] font-semibold inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Daily Quest
              </span>
            </>
          )}
          {isSolved && (
            <>
              <span className="text-[#4C3D86]">·</span>
              <span className="text-[#34D399] inline-flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Solved
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interrupted Run Recovery Banner */}
      {!sessionPromptDismissed &&
        activeGameSession &&
        (activeGameSession.mode !== gameMode ||
          activeGameSession.problemId !== problem.id ||
          (activeGameSession.state?.survivalWave || 1) > 1 ||
          (activeGameSession.state?.bossStep || 0) > 0) && (
          <div className="rounded-2xl border border-[#22D3EE]/50 bg-[#0F1E36] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-mono text-[#A5F3FC]">
              Recoverable{' '}
              <span className="font-bold text-white uppercase">
                {activeGameSession.mode.replace('_', ' ')}
              </span>{' '}
              session found
              {activeGameSession.state?.survivalWave > 1
                ? ` · Wave ${activeGameSession.state.survivalWave}`
                : ''}
              {activeGameSession.state?.bossStep > 0
                ? ` · Boss ${activeGameSession.state.bossStep + 1}/3`
                : ''}
              .
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResumeSession}
                className="px-3 py-1.5 rounded-lg bg-[#22D3EE] text-[#0E0B1E] font-bold hover:brightness-110"
              >
                Resume Run
              </button>
              <button
                type="button"
                onClick={handleAbandonSession}
                className="px-3 py-1.5 rounded-lg bg-[#181236] border border-[#34286A] text-[#C4B5FD] hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

      {/* 6-Game-Mode Selector Bar + Live Mode HUD */}
      <div className="rounded-2xl border border-[#2E235C] bg-[#140F2D] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {GAME_MODES.map((m) => {
            const active = gameMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeSwitch(m.id)}
                title={m.shortDesc}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all arcade-press ${
                  active
                    ? 'bg-gradient-to-r from-[#8B5CF6] to-[#22D3EE] text-[#0E0B1E]'
                    : 'bg-[#0E0B1E] border border-[#2E235C] text-[#C4B5FD] hover:text-white'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
          {gameMode === 'survival' && (
            <>
              <span className="text-[#34D399] font-bold">Wave {survivalWave}</span>
              <span className="text-[#4C3D86]">·</span>
              <span className="text-[#F43F8E]">Mistakes {survivalMistakes}/2</span>
              {verdict === 'ACCEPTED' && (
                <button
                  type="button"
                  onClick={handleNextSurvivalProblem}
                  className="px-2.5 py-1 rounded-lg bg-[#10B981] text-[#052E16] font-bold hover:brightness-110"
                >
                  Next Survival Boss
                </button>
              )}
            </>
          )}

          {gameMode === 'time_attack' && (
            <span
              className={`inline-flex items-center gap-1.5 font-bold ${
                timeRemainingSec <= 60 ? 'text-[#F43F8E]' : 'text-[#FACC15]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Clock {formatClock(timeRemainingSec)}
            </span>
          )}

          {gameMode === 'boss' && bossGauntlet.length > 0 && (
            <div className="flex items-center gap-2">
              <Crown className="w-3.5 h-3.5 text-[#FACC15]" />
              {bossGauntlet.map((bp, idx) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => {
                    setBossStep(idx);
                    onSelectProblem(bp.id);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-bold ${
                    bp.id === problem.id
                      ? 'bg-[#FACC15] text-[#0E0B1E]'
                      : 'bg-[#0E0B1E] text-[#C4B5FD] border border-[#2E235C]'
                  }`}
                >
                  Boss {idx + 1}/3 ({bp.difficulty})
                </button>
              ))}
            </div>
          )}

          {gameMode === 'daily_quest' && dailyQuestProblemId && problem.id !== dailyQuestProblemId && (
            <button
              type="button"
              onClick={() => onSelectProblem(dailyQuestProblemId)}
              className="px-2.5 py-1 rounded-lg bg-[#22D3EE] text-[#0E0B1E] font-bold"
            >
              Jump to Today&apos;s Daily Quest
            </button>
          )}

          {gameMode === 'practice' && (
            <span className="inline-flex items-center gap-1 text-[#A78BFA]">
              <Shield className="w-3.5 h-3.5 text-[#34D399]" />
              No combo penalty · Unlimited runs
            </span>
          )}
        </div>
      </div>

      {/* SIGNATURE HANGING STICKMAN STAGE AT THE VERY TOP */}
      <StickmanStage
        verdict={verdict}
        results={results}
        activeStep={activeStep}
        lives={lives}
        maxLives={results.length + 1}
        compilerName={compilerName}
        diagnostics={diagnostics}
        compileError={compileError}
        scoreBreakdown={scoreBreakdown}
        partialScoring={judgeTelemetry?.partialScoring || null}
        lastFloatingEvent={lastFloatingEvent}
        shakeKey={shakeKey}
        onJumpToLine={jumpToEditorLine}
        stageMeta={activeStage}
        gameMode={gameMode}
        comboStreak={userProfile?.comboStreak || 0}
        reducedMotion={reducedMotion}
        rewardNotice={lastRewardNotice}
      />

      {/* Split-Pane Battleground */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE: Problem Statement, Examples, Constraints & Submissions */}
        <section className="lg:col-span-5 rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2E235C] bg-[#1B143B]">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setLeftTab('description')}
                className={`text-xs font-semibold pb-1 border-b-2 transition-colors ${
                  leftTab === 'description'
                    ? 'text-[#22D3EE] border-[#22D3EE]'
                    : 'text-[#94A3B8] border-transparent hover:text-white'
                }`}
              >
                Description
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('submissions')}
                className={`text-xs font-semibold pb-1 border-b-2 transition-colors ${
                  leftTab === 'submissions'
                    ? 'text-[#F43F8E] border-[#F43F8E]'
                    : 'text-[#94A3B8] border-transparent hover:text-white'
                }`}
              >
                My Submissions ({problemSubmissions.length})
              </button>
            </div>
            <span className="text-[11px] font-mono text-[#A78BFA] truncate max-w-[170px]">
              {problem.subject}
            </span>
          </div>

          {leftTab === 'description' ? (
            <div className="p-5 space-y-5 max-h-[640px] overflow-y-auto">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-bold text-white flex items-center flex-wrap gap-2">
                    <span className="font-mono text-sm text-[#22D3EE]">{problem.code}</span>
                    <span>{problem.title}</span>
                  </h2>
                  {onToggleBookmark && (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onToggleBookmark(problem.id);
                      }}
                      aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark problem'}
                      title={isBookmarked ? 'Bookmarked' : 'Bookmark for later'}
                      className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                        isBookmarked
                          ? 'bg-[#422006]/70 border-[#FACC15] text-[#FACC15]'
                          : 'bg-[#0E0B1E] border-[#322764] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-[#FACC15]' : ''}`} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-[#C4B5FD] mt-1.5">
                  <span className={`font-bold ${diffBadgeColor}`}>{problem.difficulty}</span>
                  <span>·</span>
                  <span>Time {problem.targetComplexity}</span>
                  {problem.spaceComplexity && (
                    <>
                      <span>·</span>
                      <span>Space {problem.spaceComplexity}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>Acceptance {problem.acceptanceRate}%</span>
                </div>
                {Array.isArray(problem.topics) && problem.topics.length > 0 && (
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-1">
                    Topics: {problem.topics.join(' · ')}
                  </div>
                )}
              </div>

              <p className="text-sm text-[#E2E8F0] leading-relaxed">{problem.statement}</p>

              {(problem.inputFormat || problem.outputFormat) && (
                <div className="rounded-xl bg-[#0E0B1E] border border-[#251C4D] p-3.5 space-y-1.5 text-xs">
                  {problem.inputFormat && (
                    <div>
                      <span className="font-semibold text-[#22D3EE]">Input Format: </span>
                      <span className="text-[#CBD5E1]">{problem.inputFormat}</span>
                    </div>
                  )}
                  {problem.outputFormat && (
                    <div>
                      <span className="font-semibold text-[#34D399]">Output Format: </span>
                      <span className="text-[#CBD5E1]">{problem.outputFormat}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3">
                {problem.examples.map((ex, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-[#0E0B1E] border border-[#2E235C] p-3.5 space-y-1.5 text-xs font-mono"
                  >
                    <div className="text-[#FACC15] font-semibold">Example {i + 1}</div>
                    <div>
                      <span className="text-[#94A3B8]">Input: </span>
                      <span className="text-[#E2E8F0]">{ex.input}</span>
                    </div>
                    <div>
                      <span className="text-[#94A3B8]">Output: </span>
                      <span className="text-[#34D399] font-semibold">{ex.output}</span>
                    </div>
                    <div className="text-[#A78BFA] text-[11px] pt-0.5">
                      Explanation: {ex.explanation}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#E9D5FF]">Constraints</div>
                <ul className="space-y-1 text-xs font-mono text-[#C4B5FD]">
                  {problem.constraints.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-[#F43F8E]">•</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-2 border-t border-[#2E235C]">
                <button
                  type="button"
                  onClick={() => {
                    setShowHint((v) => !v);
                    soundEngine.playClick();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FACC15] hover:text-[#FDE047]"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{showHint ? 'Hide Strategy Hint' : 'Need a Hint?'}</span>
                </button>
                {showHint && (
                  <div className="mt-2 p-3 rounded-xl bg-[#422006]/40 border border-[#FACC15]/40 text-xs text-[#FEF08A] leading-relaxed">
                    {problem.hint}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-2.5 max-h-[640px] overflow-y-auto">
              {problemSubmissions.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#94A3B8]">
                  No submissions on {problem.title} yet. Type your function and launch an attack!
                </div>
              ) : (
                problemSubmissions.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setLanguage(sub.language);
                      setCode(sub.code);
                      soundEngine.playClick();
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[#0E0B1E] border border-[#2E235C] hover:border-[#22D3EE] transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span
                        className={
                          sub.verdict === 'ACCEPTED'
                            ? 'text-[#34D399] font-bold'
                            : 'text-[#F43F8E] font-bold'
                        }
                      >
                        {sub.verdict.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[#94A3B8]">{sub.submittedAt}</span>
                    </div>
                    <div className="text-[11px] font-mono text-[#C4B5FD] tabular-nums">
                      {sub.language.toUpperCase()} · {sub.passedCount}/{sub.totalCount} cases ·{' '}
                      {sub.runtimeMs}ms · {sub.complexity}
                      {sub.gameMode ? ` · ${sub.gameMode}` : ''}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </section>

        {/* RIGHT PANE: Function-Oriented Code Editor + Compiler & Test Result Console */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden shadow-xl">
            {/* Editor Toolbar */}
            <div className="px-4 py-2.5 border-b border-[#2E235C] bg-[#1B143B] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {availableLanguages.map((lang) => {
                  const active = language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => handleLanguageChange(lang.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all arcade-press ${
                        active
                          ? 'bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#0E0B1E]'
                          : 'bg-[#0E0B1E] text-[#C4B5FD] hover:text-white border border-[#2E235C]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]">
                  <Cpu className="w-3.5 h-3.5" />
                  <span>{activeLangMeta?.version || activeLangMeta?.shortLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={handleResetStub}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] hover:border-[#FACC15] text-xs text-[#C4B5FD] hover:text-[#FACC15] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Monospace Editor with Error-Line Highlights in Gutter */}
            <div className="relative flex bg-[#0C091A] font-mono text-[13px] leading-6">
              <div
                aria-hidden="true"
                className="select-none py-4 px-2.5 text-right bg-[#090614] border-r border-[#1F173D] tabular-nums min-w-[46px]"
              >
                {Array.from({ length: lineCount }).map((_, idx) => {
                  const ln = idx + 1;
                  const hasErr = errorLineSet.has(ln);
                  return (
                    <div
                      key={idx}
                      className={`px-1 rounded ${
                        hasErr
                          ? 'bg-[#F43F8E]/30 text-[#FDA4AF] font-bold'
                          : 'text-[#5B4D8A]'
                      }`}
                    >
                      {hasErr ? `!${ln}` : ln}
                    </div>
                  );
                })}
              </div>
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (diagnostics.length > 0) setDiagnostics([]);
                }}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                aria-label="Function-oriented code editor"
                placeholder={`Write your ${problem.methodName} solution here...`}
                className="w-full min-h-[290px] p-4 bg-transparent text-[#F8FAFC] focus:outline-none resize-y leading-6"
              />
            </div>

            {/* Action Footer */}
            <div className="px-4 py-3 border-t border-[#2E235C] bg-[#1B143B] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-mono text-[#A78BFA]">
                Method: <span className="text-[#22D3EE]">{problem.methodName}(...)</span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runJudge(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E0B1E] border-2 border-[#22D3EE] hover:bg-[#22D3EE]/15 text-[#22D3EE] font-semibold text-xs transition-all disabled:opacity-50 arcade-press"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Test Cases</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runJudge(true)}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#22D3EE] hover:brightness-110 text-white font-bold text-xs shadow-lg shadow-[#F43F8E]/25 transition-all disabled:opacity-50 arcade-press"
                >
                  <Swords className="w-4 h-4" />
                  <span>{isBusy ? 'Compiling & Running...' : 'Submit Attack'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Testcase & Compiler Diagnostics Console */}
          <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setConsoleTab('testcase')}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold pb-1 border-b-2 transition-colors ${
                    consoleTab === 'testcase'
                      ? 'text-[#34D399] border-[#34D399]'
                      : 'text-[#94A3B8] border-transparent hover:text-white'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Testcases</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConsoleTab('result')}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold pb-1 border-b-2 transition-colors ${
                    consoleTab === 'result'
                      ? 'text-[#FACC15] border-[#FACC15]'
                      : 'text-[#94A3B8] border-transparent hover:text-white'
                  }`}
                >
                  <span>Test Result</span>
                  {diagnostics.length > 0 && (
                    <span className="text-[#F43F8E] font-mono">({diagnostics.length} err)</span>
                  )}
                </button>
              </div>

              {consoleTab === 'testcase' && (
                <button
                  type="button"
                  onClick={() => setAddingCustom((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#22D3EE] hover:text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Case</span>
                </button>
              )}
              {consoleTab === 'result' && compilerName && (
                <span className="text-[11px] font-mono text-[#A78BFA]">{compilerName}</span>
              )}
            </div>

            <div className="p-4 space-y-4">
              {consoleTab === 'result' && judgeTelemetry && verdict !== 'COMPILING' && verdict !== 'RUNNING' && (
                <div className="rounded-xl border border-[#2E235C] bg-[#0E0B1E] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`font-bold ${
                        verdict === 'ACCEPTED'
                          ? 'text-[#34D399]'
                          : verdict === 'INTERNAL_ERROR'
                          ? 'text-[#FACC15]'
                          : 'text-[#F43F8E]'
                      }`}
                    >
                      {verdict.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[#4C3D86]">·</span>
                    <span className="text-[#C4B5FD]">
                      Compile {judgeTelemetry.compileTimeMs}ms
                      {judgeTelemetry.compileCacheHit ? ' (cached)' : ''}
                    </span>
                    <span className="text-[#4C3D86]">·</span>
                    <span className="text-[#22D3EE]">
                      Exec {judgeTelemetry.totalRuntimeMs || judgeTelemetry.executionTimeMs}ms
                    </span>
                    <span className="text-[#4C3D86]">·</span>
                    <span className="text-[#FACC15]">
                      Peak OS RSS{' '}
                      {judgeTelemetry.peakMemoryKb >= 1024
                        ? `${(judgeTelemetry.peakMemoryKb / 1024).toFixed(1)} MB`
                        : `${judgeTelemetry.peakMemoryKb} KB`}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#94A3B8]">
                    Judge v{judgeTelemetry.judgeVersion}
                  </span>
                </div>
              )}

              {consoleTab === 'result' && diagnostics.length > 0 && (
                <div className="rounded-xl border border-[#F43F8E]/60 bg-[#2B0919] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#FDA4AF]">
                      <AlertTriangle className="w-4 h-4 text-[#F43F8E]" />
                      <span>
                        {diagnostics[0].errorType || 'Compile Error'} ({diagnostics.length}{' '}
                        {diagnostics.length === 1 ? 'issue' : 'issues'})
                      </span>
                    </div>
                    {rawCompilerOutput && (
                      <button
                        type="button"
                        onClick={() => setShowRawCompiler((v) => !v)}
                        className="text-[11px] font-mono text-[#22D3EE] hover:underline"
                      >
                        {showRawCompiler ? 'Hide raw output' : 'Show full compiler output'}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {diagnostics.map((d, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-[#14050E] border border-[#F43F8E]/35 p-3 font-mono text-xs space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => jumpToEditorLine(d.line)}
                            className="text-[#FACC15] hover:underline font-bold"
                          >
                            Line {d.line}
                            {d.column ? `, Col ${d.column}` : ''}
                          </button>
                          <span className="text-[11px] text-[#FDA4AF] uppercase">
                            {d.severity}
                          </span>
                        </div>
                        <div className="text-[#FECDD3]">{d.message}</div>
                        {d.codeLine !== undefined && (
                          <pre className="mt-1 p-2.5 rounded bg-[#090308] border border-[#3F1228] text-[12px] text-[#F8FAFC] overflow-x-auto leading-5">
                            {`${String(d.line).padStart(3, ' ')} | ${d.codeLine}`}
                            {d.caret ? `\n    | ${d.caret}` : ''}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>

                  {showRawCompiler && rawCompilerOutput && (
                    <pre className="p-3 rounded-lg bg-[#090308] border border-[#3F1228] text-[11px] font-mono text-[#FDA4AF] overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap">
                      {rawCompilerOutput}
                    </pre>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {(consoleTab === 'testcase' ? publicCases : results).map((item, idx) => {
                  const active = selectedCaseIdx === idx;
                  const resItem = consoleTab === 'result' ? item : null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedCaseIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition-colors ${
                        active
                          ? 'bg-[#2E235C] text-white border border-[#22D3EE]'
                          : 'bg-[#0E0B1E] text-[#C4B5FD] border border-[#251C4D] hover:text-white'
                      }`}
                    >
                      {resItem && resItem.status === 'PASSED' && (
                        <CheckCircle2 className="w-3 h-3 text-[#34D399]" />
                      )}
                      {resItem && FAILED_STATUSES.has(resItem.status) && (
                        <XCircle className="w-3 h-3 text-[#F43F8E]" />
                      )}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {addingCustom && consoleTab === 'testcase' && (
                <form
                  onSubmit={handleAddCustomCase}
                  className="p-3 rounded-xl bg-[#0E0B1E] border border-[#22D3EE]/40 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Input e.g. nums = [1, 4, 7], target = 8"
                    className="sm:col-span-6 px-3 py-1.5 rounded-lg bg-[#161130] border border-[#322764] text-xs font-mono text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#22D3EE]"
                  />
                  <input
                    type="text"
                    value={customExpected}
                    onChange={(e) => setCustomExpected(e.target.value)}
                    placeholder="Expected e.g. [0, 2]"
                    className="sm:col-span-4 px-3 py-1.5 rounded-lg bg-[#161130] border border-[#322764] text-xs font-mono text-white placeholder-[#7C6FAD] focus:outline-none focus:border-[#34D399]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg bg-[#22D3EE] text-[#0E0B1E] text-xs font-bold"
                  >
                    Add
                  </button>
                </form>
              )}

              {consoleTab === 'testcase' && activePublicCase && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D]">
                    <div className="text-[#94A3B8] mb-1">Input</div>
                    <div className="text-white break-words">{activePublicCase.input}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D]">
                    <div className="text-[#94A3B8] mb-1">Expected Output</div>
                    <div className="text-[#34D399] font-semibold break-words">
                      {activePublicCase.expectedOutput}
                    </div>
                  </div>
                </div>
              )}

              {consoleTab === 'result' && activeResultCase && (
                <div className="space-y-3 text-xs font-mono">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D]">
                      <div className="text-[#94A3B8] mb-1">Input</div>
                      <div className="text-white break-words">
                        {activeResultCase.isHidden ? '[Hidden Boss Case]' : activeResultCase.input}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D]">
                      <div className="text-[#94A3B8] mb-1">Your Output</div>
                      <div
                        className={
                          activeResultCase.status === 'PASSED'
                            ? 'text-[#34D399] font-semibold'
                            : activeResultCase.status === 'PENDING' ||
                              activeResultCase.status === 'RUNNING'
                            ? 'text-[#94A3B8]'
                            : 'text-[#F43F8E] font-semibold'
                        }
                      >
                        {activeResultCase.actualOutput || 'Run or submit to inspect output'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D]">
                      <div className="text-[#94A3B8] mb-1">Expected</div>
                      <div className="text-[#34D399] font-semibold break-words">
                        {activeResultCase.expectedOutput || '[Hidden]'}
                      </div>
                    </div>
                  </div>

                  {activeResultCase.stdout && (
                    <div className="p-3 rounded-xl bg-[#0E0B1E] border border-[#22D3EE]/35">
                      <div className="text-[#22D3EE] mb-1">Stdout</div>
                      <pre className="text-[#E2E8F0] whitespace-pre-wrap break-words">
                        {activeResultCase.stdout}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
