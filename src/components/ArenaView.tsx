import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Swords,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  CodeDiagnostic,
  Contest,
  Language,
  Problem,
  ScoreBreakdown,
  SubmissionRecord,
  TestCase,
  TestCaseResult,
  Verdict,
} from '../types';
import { initialTestResults, runRealCompilerJudge } from '../utils/judgeEngine';
import { soundEngine } from '../utils/soundEngine';
import { StickmanStage } from './StickmanStage';

interface ArenaViewProps {
  contest: Contest;
  problems: Problem[];
  selectedProblemId: string;
  solvedIds: string[];
  submissions: SubmissionRecord[];
  defaultLanguage: Language;
  onSelectProblem: (problemId: string) => void;
  onBackToProblems: () => void;
  replaySubmission: SubmissionRecord | null;
  onClearReplay: () => void;
  onSubmissionComplete: (record: SubmissionRecord, scoreBreakdown: ScoreBreakdown) => void;
}

const LANGUAGES: { id: Language; label: string; engine: string }[] = [
  { id: 'python', label: 'Python 3', engine: 'python3 3.11' },
  { id: 'cpp', label: 'C++ 20', engine: 'g++ 12.2 -O2' },
  { id: 'c', label: 'C 17', engine: 'gcc 12.2 -O2' },
  { id: 'java', label: 'Java 21', engine: 'Java Analyzer' },
];

export const ArenaView: React.FC<ArenaViewProps> = ({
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
}) => {
  const problemIndex = Math.max(
    0,
    problems.findIndex((p) => p.id === selectedProblemId)
  );
  const problem = problems[problemIndex] || problems[0];

  const [language, setLanguage] = useState<Language>(defaultLanguage);
  const [code, setCode] = useState<string>(problem.starterCode[defaultLanguage]);
  const [leftTab, setLeftTab] = useState<'description' | 'submissions'>('description');
  const [showHint, setShowHint] = useState<boolean>(false);

  // Real compiler & Stickman state
  const [verdict, setVerdict] = useState<Verdict>('IDLE');
  const [compilerName, setCompilerName] = useState<string>('');
  const [diagnostics, setDiagnostics] = useState<CodeDiagnostic[]>([]);
  const [rawCompilerOutput, setRawCompilerOutput] = useState<string | undefined>(undefined);
  const [showRawCompiler, setShowRawCompiler] = useState<boolean>(false);
  const [results, setResults] = useState<TestCaseResult[]>(() => initialTestResults(problem));
  const [activeStep, setActiveStep] = useState<number>(-1);
  const [lives, setLives] = useState<number>(1);
  const [compileError, setCompileError] = useState<string | undefined>(undefined);
  const [scoreBreakdown, setScoreBreakdown] = useState<ScoreBreakdown | null>(null);
  const [lastFloatingEvent, setLastFloatingEvent] = useState<{
    id: number;
    text: string;
    tone: 'good' | 'bad';
  } | null>(null);
  const [shakeKey, setShakeKey] = useState<number>(0);

  // LeetCode-style bottom Testcase / Test Result panel
  const [consoleTab, setConsoleTab] = useState<'testcase' | 'result'>('testcase');
  const [selectedCaseIdx, setSelectedCaseIdx] = useState<number>(0);
  const [customCases, setCustomCases] = useState<TestCase[]>([]);
  const [addingCustom, setAddingCustom] = useState<boolean>(false);
  const [customInput, setCustomInput] = useState<string>('');
  const [customExpected, setCustomExpected] = useState<string>('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    clearTimers();
    setCode(problem.starterCode[language]);
    setVerdict('IDLE');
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
  }, [problem.id]);

  useEffect(() => {
    if (replaySubmission && replaySubmission.problemId === problem.id) {
      setLanguage(replaySubmission.language);
      setCode(replaySubmission.code);
      onClearReplay();
    }
  }, [replaySubmission, problem.id, onClearReplay]);

  useEffect(() => () => clearTimers(), []);

  const errorLineSet = useMemo(
    () => new Set(diagnostics.map((d) => d.line)),
    [diagnostics]
  );

  const jumpToEditorLine = (lineNum: number) => {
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

  const handleLanguageChange = (nextLang: Language) => {
    clearTimers();
    setLanguage(nextLang);
    setCode(problem.starterCode[nextLang]);
    setVerdict('IDLE');
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setResults(initialTestResults(problem));
    setCompileError(undefined);
    setScoreBreakdown(null);
    soundEngine.playClick();
  };

  const handleResetStub = () => {
    clearTimers();
    setCode(problem.starterCode[language]);
    setVerdict('IDLE');
    setDiagnostics([]);
    setRawCompilerOutput(undefined);
    setResults(initialTestResults(problem));
    setActiveStep(-1);
    setLives(1);
    setCompileError(undefined);
    setScoreBreakdown(null);
    soundEngine.playClick();
  };

  const publicCases = useMemo(
    () => [...problem.testCases.filter((tc) => !tc.isHidden), ...customCases],
    [problem.testCases, customCases]
  );

  const problemSubmissions = useMemo(
    () => submissions.filter((s) => s.problemId === problem.id),
    [submissions, problem.id]
  );

  const handleAddCustomCase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customInput.trim()) return;
    const nextCase: TestCase = {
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

  const runJudge = async (isFullSubmit: boolean) => {
    clearTimers();
    soundEngine.playCompileStart();
    setConsoleTab('result');

    const casesToRun = isFullSubmit ? problem.testCases : publicCases;
    setVerdict('COMPILING');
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

    // Real backend compilation & execution via /api/judge!
    const plan = await runRealCompilerJudge(
      code,
      language,
      problem,
      contest,
      isFullSubmit,
      casesToRun
    );

    setCompilerName(plan.compilerName);
    setDiagnostics(plan.diagnostics || []);
    setRawCompilerOutput(plan.rawCompilerOutput);

    // Phase 1: Real Compile Error
    if (plan.finalVerdict === 'COMPILE_ERROR') {
      setVerdict('COMPILE_ERROR');
      setCompileError(plan.compileErrorMsg);
      setLives(0);
      setShakeKey((k) => k + 1);
      setLastFloatingEvent({
        id: Date.now(),
        text: plan.diagnostics[0]
          ? `COMPILE ERROR · LINE ${plan.diagnostics[0].line}`
          : 'COMPILE ERROR!',
        tone: 'bad',
      });
      soundEngine.playCompileError();

      if (isFullSubmit) {
        onSubmissionComplete(
          {
            id: `sub-${Date.now()}`,
            contestId: contest.id,
            problemId: problem.id,
            problemCode: problem.code,
            problemTitle: problem.title,
            language,
            verdict: 'COMPILE_ERROR',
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
      }
      return;
    }

    // Phase 2: Stream each compiled test case verdict to animate the hanging stickman!
    setVerdict('RUNNING');

    plan.testOutcomes.forEach((outcome, idx) => {
      const startDelay = idx * 380;
      const tStart = window.setTimeout(() => {
        setActiveStep(idx);
        setResults((prev) =>
          prev.map((r, i) => (i === idx ? { ...r, status: 'RUNNING' } : r))
        );
      }, startDelay);

      const tFinish = window.setTimeout(() => {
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
          setLives(0);
          setVerdict(plan.finalVerdict);
          setShakeKey((k) => k + 1);
          setSelectedCaseIdx(Math.min(idx, casesToRun.length - 1));
          setLastFloatingEvent({
            id: Date.now() + idx,
            text:
              plan.diagnostics[0] && plan.finalVerdict === 'RUNTIME_ERROR'
                ? `RUNTIME ERROR · LINE ${plan.diagnostics[0].line}`
                : `ROPE SNAPPED ON CASE ${idx + 1}!`,
            tone: 'bad',
          });
          soundEngine.playKnockdown();

          if (isFullSubmit) {
            const passed = plan.testOutcomes.filter((o) => o.status === 'PASSED').length;
            onSubmissionComplete(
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
        }
      }, startDelay + 220);

      timersRef.current.push(tStart, tFinish);
    });

    // Phase 3: Victory Rescue onto Golden Deck!
    if (plan.finalVerdict === 'ACCEPTED') {
      const doneDelay = plan.testOutcomes.length * 380 + 180;
      const tDone = window.setTimeout(() => {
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
          onSubmissionComplete(
            {
              id: `sub-${Date.now()}`,
              contestId: contest.id,
              problemId: problem.id,
              problemCode: problem.code,
              problemTitle: problem.title,
              language,
              verdict: 'ACCEPTED',
              passedCount: casesToRun.length,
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
      }, doneDelay);
      timersRef.current.push(tDone);
    }
  };

  const isBusy = verdict === 'COMPILING' || verdict === 'RUNNING';
  const lineCount = Math.max(12, code.split('\n').length);
  const isSolved = solvedIds.includes(problem.id);
  const activeLangMeta = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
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
            <span>All 150 Problems</span>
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
          <span className="text-[#A78BFA] tabular-nums">Mission {problem.index}/150</span>
          <span className="text-[#4C3D86]">·</span>
          <span className={`font-bold ${diffBadgeColor}`}>{problem.difficulty}</span>
          <span className="text-[#4C3D86]">·</span>
          <span className="text-[#FACC15] tabular-nums">+{problem.xpReward} XP</span>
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
        lastFloatingEvent={lastFloatingEvent}
        shakeKey={shakeKey}
        onJumpToLine={jumpToEditorLine}
      />

      {/* LeetCode-Style Split-Pane Battleground */}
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
            <span className="text-[11px] font-mono text-[#A78BFA]">{problem.subject}</span>
          </div>

          {leftTab === 'description' ? (
            <div className="p-5 space-y-5 max-h-[640px] overflow-y-auto">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span className="font-mono text-sm text-[#22D3EE]">{problem.code}</span>
                  <span>{problem.title}</span>
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#C4B5FD] mt-1.5">
                  <span className={`font-bold ${diffBadgeColor}`}>{problem.difficulty}</span>
                  <span>·</span>
                  <span>Target {problem.targetComplexity}</span>
                  <span>·</span>
                  <span>Acceptance {problem.acceptanceRate}%</span>
                </div>
              </div>

              <p className="text-sm text-[#E2E8F0] leading-relaxed">{problem.statement}</p>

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
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </section>

        {/* RIGHT PANE: Function-Oriented Code Editor + LeetCode Compiler & Test Result Console */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[#2E235C] bg-[#161130] overflow-hidden shadow-xl">
            {/* Editor Toolbar */}
            <div className="px-4 py-2.5 border-b border-[#2E235C] bg-[#1B143B] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {LANGUAGES.map((lang) => {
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
                  <span>{activeLangMeta.engine}</span>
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

            {/* Monospace Editor with Crimson Error-Line Highlights in Gutter */}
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

          {/* LeetCode-Style Interactive Testcase & Compiler Diagnostics Console */}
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
              {/* LeetCode-style Detailed Line/Column Diagnostics Panel */}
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

              {/* Case Selector Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {(consoleTab === 'testcase' ? publicCases : results).map((item, idx) => {
                  const active = selectedCaseIdx === idx;
                  const resItem = consoleTab === 'result' ? (item as TestCaseResult) : null;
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
                      {resItem &&
                        (resItem.status === 'FAILED' ||
                          resItem.status === 'TLE' ||
                          resItem.status === 'RE') && (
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

              {/* Selected Case Details */}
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
};
