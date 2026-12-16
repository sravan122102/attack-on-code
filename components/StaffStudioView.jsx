'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Edit3,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ALL_DSA_SUBJECTS } from '@/data/top150Catalog.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import {
  apiRequest,
  checkPasswordStrength,
  createStaffProblem,
  deleteStaffProblem,
  fetchJudgeMonitor,
  fetchProblemEvalConfig,
  fetchProblemVersions,
  fetchStaffAnalytics,
  fetchStaffProblems,
  fetchStaffStudents,
  finalizeContest,
  importStaffProblems,
  postJudgeMonitorAction,
  rollbackProblemVersion,
  runStaffStressTest,
  saveProblemEvalConfig,
  updateStaffProblem,
} from '@/lib/client/apiClient.js';

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const SAMPLE_CUSTOM_TEMPLATE = {
  code: 'CUST-101',
  title: 'Count Balanced Pairs',
  subject: 'Arrays and Strings',
  topics: ['Arrays and Strings', 'Hashing'],
  difficulty: 'Easy',
  statement:
    'Given an integer array nums and an integer k, return the number of pairs (i, j) with i < j such that nums[i] + nums[j] == k.',
  inputFormat: 'nums: int[], k: int',
  outputFormat: 'int count of valid pairs',
  constraints: ['1 <= len(nums) <= 10^4', '-10^6 <= nums[i], k <= 10^6'],
  examples: [
    { input: 'nums = [1, 5, 7, -1, 5], k = 6', output: '3', explanation: '(1,5), (1,5), (7,-1)' },
    { input: 'nums = [1, 1, 1, 1], k = 2', output: '6', explanation: 'All 6 pairs sum to 2.' },
  ],
  hint: 'Maintain a frequency map of seen numbers while scanning left to right.',
  methodName: 'countBalancedPairs',
  params: [
    { name: 'nums', type: 'int[]' },
    { name: 'k', type: 'int' },
  ],
  returnType: 'int',
  compareMode: 'exact',
  timeComplexity: 'O(n)',
  spaceComplexity: 'O(n)',
  timeLimitMs: 1000,
  publicTestCases: [
    { label: 'Sample 1', args: [[1, 5, 7, -1, 5], 6], expected: 3 },
    { label: 'Sample 2', args: [[1, 1, 1, 1], 2], expected: 6 },
    { label: 'Sample 3', args: [[2, 4, 6], 100], expected: 0 },
  ],
  hiddenTestCases: [
    { label: 'Hidden 1', args: [[0, 0, 0], 0], expected: 3 },
    { label: 'Hidden 2', args: [[-3, 3, -3, 3], 0], expected: 4 },
    { label: 'Hidden 3', args: [[10], 10], expected: 0 },
  ],
  referenceSolution: `class Solution:
    def countBalancedPairs(self, nums, k):
        freq = {}
        ans = 0
        for x in nums:
            ans += freq.get(k - x, 0)
            freq[x] = freq.get(x, 0) + 1
        return ans`,
};

export function StaffStudioView({
  userRole,
  contests,
  batches,
  problems,
  onCreateContest,
  onCreateBatch,
  onOpenContest,
  onProblemsChanged,
}) {
  const isStaff = userRole === 'organizer' || userRole === 'admin';
  const isAdmin = userRole === 'admin';

  const [activeTab, setActiveTab] = useState('create');
  const [title, setTitle] = useState('Scout Regiment Speedrun #15');
  const [contestDescription, setContestDescription] = useState('Competitive multi-topic DSA contest.');
  const [contestStartTime, setContestStartTime] = useState('');
  const [contestRatingEnabled, setContestRatingEnabled] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [selectedBatchIds, setSelectedBatchIds] = useState([
    batches[0]?.id || 'batch-scouts',
  ]);
  const [selectedProblemIds, setSelectedProblemIds] = useState([
    'lc-1',
    'lc-20',
    'lc-53',
    'lc-200',
  ]);
  const [problemSearch, setProblemSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [createdBanner, setCreatedBanner] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [creating, setCreating] = useState(false);
  const [studioError, setStudioError] = useState(null);
  const [studioNotice, setStudioNotice] = useState(null);

  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchCohort, setNewBatchCohort] = useState('');

  // Staff Problem Manager, Versioning & Bulk Import state
  const [staffCustomProblems, setStaffCustomProblems] = useState([]);
  const [loadingProblems, setLoadingProblems] = useState(false);
  const [savingProblem, setSavingProblem] = useState(false);
  const [editingProblemId, setEditingProblemId] = useState(null);
  const [pCode, setPCode] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pSubject, setPSubject] = useState(ALL_DSA_SUBJECTS[0]);
  const [pDifficulty, setPDifficulty] = useState('Medium');
  const [pStatus, setPStatus] = useState('published');
  const [pChangeSummary, setPChangeSummary] = useState('');
  const [pStatement, setPStatement] = useState('');
  const [pMethodName, setPMethodName] = useState('');
  const [pParamsJson, setPParamsJson] = useState('[{"name":"nums","type":"int[]"}]');
  const [pReturnType, setPReturnType] = useState('int');
  const [pTimeComplex, setPTimeComplex] = useState('O(n)');
  const [pSpaceComplex, setPSpaceComplex] = useState('O(n)');
  const [pExamplesJson, setPExamplesJson] = useState('[]');
  const [pPublicJson, setPPublicJson] = useState('[]');
  const [pHiddenJson, setPHiddenJson] = useState('[]');
  const [pRefSolution, setPRefSolution] = useState('');
  const [showProblemPreview, setShowProblemPreview] = useState(false);
  const [bulkJsonText, setBulkJsonText] = useState('');
  const [importingBulk, setImportingBulk] = useState(false);
  const [bulkReport, setBulkReport] = useState(null);
  const [versionModalProblem, setVersionModalProblem] = useState(null);
  const [versionHistory, setVersionHistory] = useState([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [rollingBackVersion, setRollingBackVersion] = useState(null);

  // Staff Telemetry Analytics & Student Drilldown
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [studentsData, setStudentsData] = useState({ items: [], page: 1, totalPages: 1, totalCount: 0 });
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentBatchFilter, setStudentBatchFilter] = useState('ALL');
  const [studentSort, setStudentSort] = useState('totalScore');
  const [studentPage, setStudentPage] = useState(1);

  // Admin Role Management state
  const [adminUsers, setAdminUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [adminNotice, setAdminNotice] = useState(null);
  const [adminError, setAdminError] = useState(null);
  const [staffFullName, setStaffFullName] = useState('');
  const [staffUserId, setStaffUserId] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState('organizer');
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Judge V2 Eval Config & Stress Lab state
  const [evalProblemId, setEvalProblemId] = useState(problems[0]?.id || 'lc-1');
  const [evalTimeLimitMs, setEvalTimeLimitMs] = useState(1000);
  const [evalMemoryLimitMb, setEvalMemoryLimitMb] = useState(256);
  const [evalOutputLimitKb, setEvalOutputLimitKb] = useState(256);
  const [evalCheckerType, setEvalCheckerType] = useState('exact');
  const [evalEpsilon, setEvalEpsilon] = useState('1e-5');
  const [evalCustomCheckerCode, setEvalCustomCheckerCode] = useState(
    'def check(input_data, actual, expected):\n    return actual == expected'
  );
  const [evalPartialEnabled, setEvalPartialEnabled] = useState(false);
  const [evalGroupsJson, setEvalGroupsJson] = useState(
    '[{"id":"sub_1","name":"Basic","weight":40,"caseIndices":[0,1],"dependsOn":[]},{"id":"sub_2","name":"Full","weight":60,"caseIndices":[2,3,4],"dependsOn":["sub_1"]}]'
  );
  const [evalConfigMeta, setEvalConfigMeta] = useState({ isOverride: false, totalCases: 0 });
  const [loadingEvalConfig, setLoadingEvalConfig] = useState(false);
  const [savingEvalConfig, setSavingEvalConfig] = useState(false);

  // Stress Tester state
  const [stressProblemId, setStressProblemId] = useState(problems[0]?.id || 'lc-1');
  const [stressGeneratorCode, setStressGeneratorCode] = useState(
    'def generate(seed, rng, mode):\n    n = rng.randint(3, 10)\n    nums = [rng.randint(-20, 20) for _ in range(n)]\n    i, j = rng.sample(range(n), 2)\n    target = nums[i] + nums[j]\n    return [nums, target]'
  );
  const [stressCount, setStressCount] = useState(10);
  const [stressSeed, setStressSeed] = useState(1337);
  const [stressLanguage, setStressLanguage] = useState('python');
  const [stressCandidateCode, setStressCandidateCode] = useState(
    'class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, n in enumerate(nums):\n            if target - n in seen:\n                return [seen[target - n], i]\n            seen[n] = i\n        return []'
  );
  const [runningStress, setRunningStress] = useState(false);
  const [stressResult, setStressResult] = useState(null);

  // Judge V2 Monitor state
  const [monitorData, setMonitorData] = useState(null);
  const [loadingMonitor, setLoadingMonitor] = useState(false);
  const [monitorActionLoading, setMonitorActionLoading] = useState(false);

  const loadAdminUsers = async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setAdminError(null);
    try {
      const res = await apiRequest('/api/admin/users');
      setAdminUsers(res.users);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadStaffProblemManager = async () => {
    setLoadingProblems(true);
    try {
      const res = await fetchStaffProblems();
      setStaffCustomProblems(res.customProblems || []);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load custom problems.');
    } finally {
      setLoadingProblems(false);
    }
  };

  const loadAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await fetchStaffAnalytics();
      setAnalyticsData(res);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const loadStudentsDrilldown = async (opts = {}) => {
    setLoadingStudents(true);
    try {
      const res = await fetchStaffStudents({
        page: opts.page ?? studentPage,
        limit: 10,
        search: opts.search ?? studentSearch,
        batch: opts.batch ?? studentBatchFilter,
        sort: opts.sort ?? studentSort,
      });
      setStudentsData(res);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load student analytics.');
    } finally {
      setLoadingStudents(false);
    }
  };

  const loadProblemConfig = async (pid) => {
    if (!pid) return;
    setLoadingEvalConfig(true);
    setStudioError(null);
    try {
      const res = await fetchProblemEvalConfig(pid);
      const cfg = res.config || {};
      setEvalTimeLimitMs(Number(cfg.timeLimitMs) || 1000);
      setEvalMemoryLimitMb(Number(cfg.memoryLimitMb) || 256);
      setEvalOutputLimitKb(Number(cfg.outputLimitKb) || 256);
      setEvalCheckerType(cfg.checkerType || 'exact');
      setEvalEpsilon(String(cfg.checkerConfig?.epsilon ?? '1e-5'));
      if (cfg.checkerConfig?.customCheckerCode) {
        setEvalCustomCheckerCode(cfg.checkerConfig.customCheckerCode);
      }
      setEvalPartialEnabled(Boolean(cfg.partialScoringEnabled));
      if (Array.isArray(cfg.testCaseGroups) && cfg.testCaseGroups.length > 0) {
        setEvalGroupsJson(JSON.stringify(cfg.testCaseGroups, null, 2));
      }
      setEvalConfigMeta({ isOverride: Boolean(res.isOverride), totalCases: Number(res.totalCases) || 0 });
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load problem evaluation config.');
    } finally {
      setLoadingEvalConfig(false);
    }
  };

  const loadJudgeMonitorData = async () => {
    setLoadingMonitor(true);
    setStudioError(null);
    try {
      const res = await fetchJudgeMonitor();
      setMonitorData(res);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load Judge V2 monitor.');
    } finally {
      setLoadingMonitor(false);
    }
  };

  useEffect(() => {
    if (isAdmin && activeTab === 'admin') {
      loadAdminUsers();
    } else if (isStaff && activeTab === 'problems') {
      loadStaffProblemManager();
    } else if (isStaff && activeTab === 'analytics') {
      loadAnalytics();
      loadStudentsDrilldown({ page: 1 });
    } else if (isStaff && activeTab === 'eval_lab') {
      loadProblemConfig(evalProblemId);
    } else if (isStaff && activeTab === 'judge_monitor') {
      loadJudgeMonitorData();
    }
  }, [isAdmin, isStaff, activeTab]);

  const filteredProblems = useMemo(() => {
    return problems.filter((p) => {
      if (subjectFilter !== 'all' && p.subject !== subjectFilter) return false;
      if (problemSearch.trim()) {
        const q = problemSearch.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [problems, problemSearch, subjectFilter]);

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto my-12 rounded-2xl border-2 border-[#F43F8E]/60 bg-[#161130] p-8 text-center space-y-3">
        <Lock className="w-8 h-8 text-[#F43F8E] mx-auto" />
        <h2 className="font-arcade text-lg text-white">ACCESS RESTRICTED</h2>
        <p className="text-sm text-[#C4B5FD]">
          Staff Studio is restricted to authorized Organizers and Admins. Sign in through the Staff
          & Admin Portal to manage contests, squads, problems, and user roles.
        </p>
      </div>
    );
  }

  const toggleBatch = (id) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]
    );
  };

  const toggleProblem = (id) => {
    setSelectedProblemIds((prev) =>
      prev.includes(id)
        ? prev.filter((p) => p !== id)
        : prev.length < 20
        ? [...prev, id]
        : prev
    );
  };

  const handleCreateContest = async (e) => {
    e.preventDefault();
    if (!title.trim() || selectedProblemIds.length === 0) return;
    setCreating(true);
    setStudioError(null);
    const code = generateJoinCode();
    const startIso = contestStartTime ? new Date(contestStartTime).toISOString() : undefined;
    const endIso = startIso
      ? new Date(new Date(startIso).getTime() + durationMinutes * 60000).toISOString()
      : undefined;
    const newContest = {
      id: `contest-${Date.now()}`,
      title: title.trim(),
      description: contestDescription.trim(),
      joinCode: code,
      inviteUrl: `https://attackoncode.gg/join/${code}`,
      status: startIso && new Date(startIso) > new Date() ? 'Upcoming' : 'Live',
      durationMinutes,
      startTime: startIso,
      endTime: endIso,
      ratingEnabled: contestRatingEnabled,
      elapsedMinutes: 0,
      assignedBatchIds: selectedBatchIds.length > 0 ? selectedBatchIds : [batches[0]?.id || 'batch-scouts'],
      problemIds: selectedProblemIds,
      scoringWeights: {
        basePoints: 500,
        timeDecayPerMin: 2,
        runtimeBonusMax: 120,
        complexityBonusMax: 150,
      },
      participantCount: 1,
    };
    try {
      await onCreateContest(newContest);
      setCreatedBanner(newContest);
      soundEngine.playVictoryFanfare();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to publish contest.');
    } finally {
      setCreating(false);
    }
  };

  const handleFinalizeContestFromStudio = async (contestId) => {
    setStudioError(null);
    setStudioNotice(null);
    try {
      const res = await finalizeContest(contestId);
      setStudioNotice(
        `Finalized ratings for ${res.updatedParticipants ?? 0} contest participants!`
      );
      soundEngine.playVictoryFanfare();
      if (onProblemsChanged) await onProblemsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to finalize contest ratings.');
    }
  };

  const handleCopy = (val) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedCode(val);
    soundEngine.playClick();
    window.setTimeout(() => setCopiedCode(null), 1600);
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    setStudioError(null);
    try {
      await onCreateBatch({
        name: newBatchName.trim().toUpperCase(),
        cohort: newBatchCohort.trim() || '2026 Competitive Track',
      });
      setNewBatchName('');
      setNewBatchCohort('');
      soundEngine.playJoinContest();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to create squad.');
    }
  };

  const resetProblemForm = () => {
    setEditingProblemId(null);
    setPCode('');
    setPTitle('');
    setPSubject(ALL_DSA_SUBJECTS[0]);
    setPDifficulty('Medium');
    setPStatus('published');
    setPChangeSummary('');
    setPStatement('');
    setPMethodName('');
    setPParamsJson('[{"name":"nums","type":"int[]"}]');
    setPReturnType('int');
    setPTimeComplex('O(n)');
    setPSpaceComplex('O(n)');
    setPExamplesJson('[]');
    setPPublicJson('[]');
    setPHiddenJson('[]');
    setPRefSolution('');
  };

  const loadSampleTemplate = () => {
    const suffix = String(Date.now()).slice(-3);
    setEditingProblemId(null);
    setPCode(`CUST-${suffix}`);
    setPTitle(`${SAMPLE_CUSTOM_TEMPLATE.title} #${suffix}`);
    setPSubject(SAMPLE_CUSTOM_TEMPLATE.subject);
    setPDifficulty(SAMPLE_CUSTOM_TEMPLATE.difficulty);
    setPStatus('published');
    setPChangeSummary('Initial verified challenge');
    setPStatement(SAMPLE_CUSTOM_TEMPLATE.statement);
    setPMethodName(SAMPLE_CUSTOM_TEMPLATE.methodName);
    setPParamsJson(JSON.stringify(SAMPLE_CUSTOM_TEMPLATE.params));
    setPReturnType(SAMPLE_CUSTOM_TEMPLATE.returnType);
    setPTimeComplex(SAMPLE_CUSTOM_TEMPLATE.timeComplexity);
    setPSpaceComplex(SAMPLE_CUSTOM_TEMPLATE.spaceComplexity);
    setPExamplesJson(JSON.stringify(SAMPLE_CUSTOM_TEMPLATE.examples, null, 2));
    setPPublicJson(JSON.stringify(SAMPLE_CUSTOM_TEMPLATE.publicTestCases, null, 2));
    setPHiddenJson(JSON.stringify(SAMPLE_CUSTOM_TEMPLATE.hiddenTestCases, null, 2));
    setPRefSolution(SAMPLE_CUSTOM_TEMPLATE.referenceSolution);
    soundEngine.playClick();
  };

  const handleLoadForEdit = (cp) => {
    setEditingProblemId(cp.id);
    setPCode(cp.code || '');
    setPTitle(cp.title || '');
    setPSubject(cp.subject || ALL_DSA_SUBJECTS[0]);
    setPDifficulty(cp.difficulty || 'Medium');
    setPStatus(cp.status || (cp.isPublished ? 'published' : 'draft'));
    setPChangeSummary('');
    setPStatement(cp.statement || '');
    setPMethodName(cp.methodName || '');
    setPParamsJson(JSON.stringify(cp.params || []));
    setPReturnType(cp.returnType || 'int');
    setPTimeComplex(cp.timeComplexity || 'O(n)');
    setPSpaceComplex(cp.spaceComplexity || 'O(n)');
    setPExamplesJson(JSON.stringify(cp.examples || [], null, 2));
    setPPublicJson(JSON.stringify(cp.publicTestCases || [], null, 2));
    setPHiddenJson(JSON.stringify(cp.hiddenTestCases || [], null, 2));
    setPRefSolution(cp.referenceSolution || '');
    soundEngine.playClick();
  };

  const handleCreateProblem = async (e) => {
    e.preventDefault();
    setStudioError(null);
    setStudioNotice(null);
    setSavingProblem(true);
    try {
      const payload = {
        code: pCode.trim(),
        title: pTitle.trim(),
        subject: pSubject,
        topics: [pSubject],
        difficulty: pDifficulty,
        status: pStatus,
        isPublished: pStatus === 'published',
        changeSummary: pChangeSummary.trim() || undefined,
        statement: pStatement.trim(),
        methodName: pMethodName.trim(),
        params: JSON.parse(pParamsJson),
        returnType: pReturnType.trim(),
        timeComplexity: pTimeComplex.trim(),
        spaceComplexity: pSpaceComplex.trim(),
        examples: JSON.parse(pExamplesJson),
        publicTestCases: JSON.parse(pPublicJson),
        hiddenTestCases: JSON.parse(pHiddenJson),
        referenceSolution: pRefSolution,
      };
      if (editingProblemId) {
        const res = await updateStaffProblem(editingProblemId, payload);
        setStudioNotice(
          `Updated ${payload.code} to v${res?.problem?.version || '?'} (${pStatus})!`
        );
        resetProblemForm();
      } else {
        await createStaffProblem(payload);
        setStudioNotice(`Saved problem ${payload.code} (${pStatus})!`);
        resetProblemForm();
      }
      soundEngine.playVictoryFanfare();
      await loadStaffProblemManager();
      if (onProblemsChanged) await onProblemsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Invalid JSON or verification failed.');
    } finally {
      setSavingProblem(false);
    }
  };

  const handleTogglePublish = async (cp) => {
    setStudioError(null);
    try {
      const nextPub = !cp.isPublished;
      await updateStaffProblem(cp.id, {
        isPublished: nextPub,
        status: nextPub ? 'published' : 'draft',
      });
      await loadStaffProblemManager();
      if (onProblemsChanged) await onProblemsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to toggle visibility.');
    }
  };

  const handleDeleteCustomProblem = async (id) => {
    setStudioError(null);
    try {
      await deleteStaffProblem(id);
      if (editingProblemId === id) resetProblemForm();
      setStudioNotice('Deleted custom problem.');
      await loadStaffProblemManager();
      if (onProblemsChanged) await onProblemsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to delete custom problem.');
    }
  };

  const handleOpenVersionHistory = async (cp) => {
    setVersionModalProblem(cp);
    setLoadingVersions(true);
    setStudioError(null);
    try {
      const res = await fetchProblemVersions(cp.id);
      setVersionHistory(res.versions || []);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load version history.');
      setVersionHistory([]);
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRollbackVersion = async (problemId, version) => {
    setRollingBackVersion(version);
    setStudioError(null);
    try {
      await rollbackProblemVersion(problemId, version);
      setStudioNotice(`Rolled back problem to v${version}.`);
      soundEngine.playVictoryFanfare();
      const res = await fetchProblemVersions(problemId);
      setVersionHistory(res.versions || []);
      await loadStaffProblemManager();
      if (onProblemsChanged) await onProblemsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Rollback failed.');
    } finally {
      setRollingBackVersion(null);
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    setStudioError(null);
    setStudioNotice(null);
    setBulkReport(null);
    setImportingBulk(true);
    try {
      const parsed = JSON.parse(bulkJsonText);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const res = await importStaffProblems(list);
      setBulkReport(res);
      const importedCount = res.importedCount ?? res.createdCount ?? 0;
      const failedCount = res.failedCount ?? res.errorCount ?? 0;
      setStudioNotice(
        `Bulk import finished: ${importedCount} verified & added, ${failedCount} rejected.`
      );
      if (importedCount > 0) {
        soundEngine.playVictoryFanfare();
        await loadStaffProblemManager();
        if (onProblemsChanged) await onProblemsChanged();
      }
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImportingBulk(false);
    }
  };

  const handleRoleChange = async (userIdNum, role) => {
    setAdminError(null);
    setAdminNotice(null);
    try {
      await apiRequest(`/api/admin/users/${userIdNum}/role`, {
        method: 'PATCH',
        body: { role },
      });
      setAdminUsers((prev) => prev.map((u) => (u.id === userIdNum ? { ...u, role } : u)));
      setAdminNotice('User role updated securely.');
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setAdminError(null);
    setAdminNotice(null);

    if (!checkPasswordStrength(staffPassword).valid) {
      setAdminError('Password must be 8+ characters and include at least one letter and one number.');
      return;
    }

    setCreatingStaff(true);
    try {
      await apiRequest('/api/admin/create-staff', {
        method: 'POST',
        body: {
          fullName: staffFullName.trim(),
          userId: staffUserId.trim(),
          email: staffEmail.trim(),
          password: staffPassword,
          role: staffRole,
        },
      });
      setStaffFullName('');
      setStaffUserId('');
      setStaffEmail('');
      setStaffPassword('');
      setAdminNotice(`Created ${staffRole} account successfully.`);
      await loadAdminUsers();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Failed to create staff account.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleSaveEvalConfig = async (e) => {
    e.preventDefault();
    setStudioError(null);
    setStudioNotice(null);
    setSavingEvalConfig(true);
    try {
      const testCaseGroups = evalPartialEnabled ? JSON.parse(evalGroupsJson) : [];
      const checkerConfig = {};
      if (evalCheckerType === 'float') {
        checkerConfig.epsilon = Number(evalEpsilon) || 1e-5;
      }
      if (evalCheckerType === 'custom') {
        checkerConfig.customCheckerCode = evalCustomCheckerCode;
      }
      await saveProblemEvalConfig(evalProblemId, {
        timeLimitMs: Number(evalTimeLimitMs),
        memoryLimitMb: Number(evalMemoryLimitMb),
        outputLimitKb: Number(evalOutputLimitKb),
        checkerType: evalCheckerType,
        checkerConfig,
        partialScoringEnabled: evalPartialEnabled,
        testCaseGroups,
      });
      setStudioNotice(`Saved V2 evaluation config for ${evalProblemId}.`);
      soundEngine.playVictoryFanfare();
      await loadProblemConfig(evalProblemId);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to save evaluation config.');
    } finally {
      setSavingEvalConfig(false);
    }
  };

  const handleRunStressTest = async (e) => {
    e.preventDefault();
    setStudioError(null);
    setStudioNotice(null);
    setRunningStress(true);
    try {
      const res = await runStaffStressTest({
        problemId: stressProblemId,
        generatorCode: stressGeneratorCode,
        candidateLanguage: stressLanguage,
        candidateCode: stressCandidateCode,
        count: Number(stressCount) || 10,
        baseSeed: Number(stressSeed) || 1337,
      });
      setStressResult(res);
      soundEngine.playClick();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Stress test execution failed.');
    } finally {
      setRunningStress(false);
    }
  };

  const handleRequeueJob = async (jobId) => {
    if (!isAdmin) return;
    setMonitorActionLoading(true);
    setStudioError(null);
    setStudioNotice(null);
    try {
      await postJudgeMonitorAction({ action: 'requeue', jobId });
      setStudioNotice(`Requeued evaluation job ${jobId}.`);
      await loadJudgeMonitorData();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to requeue job.');
    } finally {
      setMonitorActionLoading(false);
    }
  };

  const handleToggleWorker = async (enabled) => {
    if (!isAdmin) return;
    setMonitorActionLoading(true);
    setStudioError(null);
    setStudioNotice(null);
    try {
      await postJudgeMonitorAction({ action: 'toggle_worker', enabled });
      setStudioNotice(enabled ? 'Judge V2 worker resumed.' : 'Judge V2 worker paused.');
      await loadJudgeMonitorData();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to update worker state.');
    } finally {
      setMonitorActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#2E235C]">
        <div>
          <div className="text-xs font-mono text-[#F43F8E]">
            {isAdmin ? 'Admin & Organizer Command Center' : 'Organizer Command Center'} · {problems.length}-Problem Bank
          </div>
          <h1 className="font-arcade text-xl sm:text-2xl text-white mt-1">
            Staff Contest Studio
          </h1>
        </div>

        <div className="flex flex-wrap rounded-xl overflow-hidden border border-[#322764] bg-[#161130]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('create');
              soundEngine.playClick();
            }}
            className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              activeTab === 'create'
                ? 'bg-gradient-to-r from-[#F43F8E] to-[#A855F7] text-white'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Contest</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('problems');
              soundEngine.playClick();
            }}
            className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              activeTab === 'problems'
                ? 'bg-gradient-to-r from-[#10B981] to-[#22D3EE] text-[#052E16]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Problem Bank</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('analytics');
              soundEngine.playClick();
            }}
            className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              activeTab === 'analytics'
                ? 'bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6] text-[#0E0B1E]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Telemetry & Squads</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('eval_lab');
              soundEngine.playClick();
            }}
            className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              activeTab === 'eval_lab'
                ? 'bg-gradient-to-r from-[#A855F7] to-[#22D3EE] text-[#0E0B1E]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>Eval & Stress Lab</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('judge_monitor');
              soundEngine.playClick();
            }}
            className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
              activeTab === 'judge_monitor'
                ? 'bg-gradient-to-r from-[#34D399] to-[#FACC15] text-[#0E0B1E]'
                : 'text-[#C4B5FD] hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Judge V2 Monitor</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setActiveTab('admin');
                soundEngine.playClick();
              }}
              className={`px-4 py-2 text-xs font-semibold flex items-center gap-1.5 ${
                activeTab === 'admin'
                  ? 'bg-gradient-to-r from-[#FACC15] to-[#F43F8E] text-[#0E0B1E]'
                  : 'text-[#C4B5FD] hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin & Roles</span>
            </button>
          )}
        </div>
      </div>

      {studioError && (
        <div className="p-3.5 rounded-xl bg-[#4C0519]/75 border border-[#F43F8E]/60 text-xs text-[#FECDD3]">
          {studioError}
        </div>
      )}
      {studioNotice && (
        <div className="p-3.5 rounded-xl bg-[#064E3B]/70 border border-[#34D399]/60 text-xs text-[#A7F3D0]">
          {studioNotice}
        </div>
      )}

      {createdBanner && (
        <div className="rounded-2xl border-2 border-[#34D399] bg-[#064E3B]/40 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-arcade text-xs text-[#34D399]">CONTEST LAUNCHED LIVE!</div>
            <div className="text-base font-bold text-white mt-1">{createdBanner.title}</div>
            <div className="text-xs font-mono text-[#A7F3D0] mt-1">
              Join Code: <strong>{createdBanner.joinCode}</strong> · {createdBanner.inviteUrl}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(createdBanner.joinCode)}
              className="px-3.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#34D399] text-xs font-mono text-[#34D399] inline-flex items-center gap-1.5"
            >
              {copiedCode === createdBanner.joinCode ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>Copy Code</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenContest(createdBanner.id)}
              className="px-4 py-2 rounded-xl bg-[#34D399] text-[#052E16] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Launch Arena</span>
            </button>
          </div>
        </div>
      )}

      {activeTab === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateContest}
            className="lg:col-span-8 rounded-2xl border border-[#2E235C] bg-[#161130] p-6 space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1.5">
                  Contest Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1.5">
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={15}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1.5">
                  Scheduled Start (optional)
                </label>
                <input
                  type="datetime-local"
                  value={contestStartTime}
                  onChange={(e) => setContestStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1.5">
                  Contest Notes
                </label>
                <input
                  type="text"
                  value={contestDescription}
                  onChange={(e) => setContestDescription(e.target.value)}
                  placeholder="Competitive track..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#E9D5FF] py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contestRatingEnabled}
                  onChange={(e) => setContestRatingEnabled(e.target.checked)}
                  className="rounded border-[#322764] bg-[#0E0B1E]"
                />
                <span>Rated Competitive ELO</span>
              </label>
            </div>

            <div>
              <div className="text-xs font-semibold text-[#E9D5FF] mb-2">Assign Student Squads</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {batches.map((b) => {
                  const sel = selectedBatchIds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleBatch(b.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        sel
                          ? 'bg-[#2E1065]/70 border-[#22D3EE] text-white'
                          : 'bg-[#0E0B1E] border-[#251C4D] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold">{b.name}</div>
                      <div className="text-[11px] text-[#A78BFA] mt-0.5 tabular-nums">
                        {b.studentCount} students
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#E9D5FF]">
                  Select Contest Problems ({selectedProblemIds.length} selected)
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#A78BFA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={problemSearch}
                      onChange={(e) => setProblemSearch(e.target.value)}
                      placeholder={`Filter ${problems.length}...`}
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none"
                  >
                    <option value="all">All Topics</option>
                    {ALL_DSA_SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-xl border border-[#251C4D] bg-[#0E0B1E] divide-y divide-[#1D163A]">
                {filteredProblems.slice(0, 80).map((p) => {
                  const checked = selectedProblemIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProblem(p.id)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between text-left text-xs transition-colors ${
                        checked ? 'bg-[#2E1065]/50 text-white' : 'text-[#C4B5FD] hover:bg-[#161130]'
                      }`}
                    >
                      <div className="truncate pr-3">
                        <span className="font-mono text-[#22D3EE] mr-2">{p.code}</span>
                        <span className="font-medium">{p.title}</span>
                        <span className="text-[#7C6FAD] ml-2">· {p.subject}</span>
                      </div>
                      <span
                        className={`font-bold shrink-0 ${
                          checked
                            ? 'text-[#34D399]'
                            : p.difficulty === 'Easy'
                            ? 'text-[#34D399]/70'
                            : p.difficulty === 'Medium'
                            ? 'text-[#FACC15]/70'
                            : 'text-[#F43F8E]/70'
                        }`}
                      >
                        {checked ? 'Selected' : p.difficulty}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating || selectedProblemIds.length === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#22D3EE] hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-[#F43F8E]/20 disabled:opacity-50 arcade-press"
            >
              {creating ? 'Publishing Contest...' : 'Publish Contest & Generate Invite Code'}
            </button>
          </form>

          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleAddBatch}
              className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="w-4 h-4 text-[#22D3EE]" />
                <span>Create Student Squad</span>
              </div>
              <input
                type="text"
                value={newBatchName}
                onChange={(e) => setNewBatchName(e.target.value)}
                placeholder="Squad Code (e.g. CYBER-26)"
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white focus:outline-none focus:border-[#22D3EE]"
              />
              <input
                type="text"
                value={newBatchCohort}
                onChange={(e) => setNewBatchCohort(e.target.value)}
                placeholder="Track Name (e.g. Algorithms Lab)"
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#22D3EE] text-[#0E0B1E] text-xs font-bold arcade-press"
              >
                Add Squad
              </button>
            </form>

            <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
              <div className="text-sm font-bold text-white">Active & Scheduled Contests</div>
              <div className="space-y-2.5">
                {contests.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{c.title}</div>
                      <div className="text-[11px] font-mono text-[#FACC15]">
                        {c.joinCode} · <span className="text-[#22D3EE]">{c.status}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {c.ratingEnabled && !c.ratingFinalizedAt && !c.id.startsWith('contest-titan') && (
                        <button
                          type="button"
                          onClick={() => handleFinalizeContestFromStudio(c.id)}
                          className="px-2 py-1 rounded-lg bg-[#161130] border border-[#FACC15]/50 text-[10px] font-mono text-[#FACC15] hover:bg-[#422006]/50"
                        >
                          Finalize ELO
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(c.joinCode)}
                        className="p-2 rounded-lg bg-[#161130] border border-[#322764] text-[#22D3EE] hover:text-white shrink-0"
                        aria-label={`Copy ${c.joinCode}`}
                      >
                        {copiedCode === c.joinCode ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'problems' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreateProblem}
              className="lg:col-span-7 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-white">
                  {editingProblemId
                    ? `Editing Problem (${pCode || editingProblemId})`
                    : 'Create Verified Custom Problem'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProblemPreview((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#3B2E70] text-xs font-mono text-[#C4B5FD] hover:text-white inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#22D3EE]" />
                    <span>{showProblemPreview ? 'Hide Preview' : 'Preview'}</span>
                  </button>
                  {editingProblemId && (
                    <button
                      type="button"
                      onClick={resetProblemForm}
                      className="px-3 py-1.5 rounded-lg bg-[#4C0519]/60 border border-[#F43F8E]/60 text-xs font-mono text-[#FECDD3]"
                    >
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={loadSampleTemplate}
                    className="px-3 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#22D3EE] text-xs font-mono text-[#22D3EE] hover:bg-[#22D3EE]/15"
                  >
                    Load Sample Template
                  </button>
                </div>
              </div>
              <p className="text-xs text-[#A78BFA]">
                Published problems run the Python reference solution against all public and hidden test
                cases server-side and record immutable version history snapshots.
              </p>

              {showProblemPreview && (
                <div className="rounded-xl border border-[#22D3EE]/50 bg-[#0E0B1E] p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white text-sm">
                      <span className="font-mono text-[#22D3EE] mr-2">{pCode || 'CODE'}</span>
                      {pTitle || 'Untitled Problem'}
                    </span>
                    <span className="font-mono text-[#FACC15]">
                      {pDifficulty} · {pSubject} · {pTimeComplex}/{pSpaceComplex}
                    </span>
                  </div>
                  <p className="text-[#CBD5E1] leading-relaxed">
                    {pStatement || 'No problem statement entered yet.'}
                  </p>
                  <div className="font-mono text-[11px] text-[#34D399]">
                    Signature: {pMethodName || 'solve'} ({pParamsJson}) -&gt; {pReturnType}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={pCode}
                  onChange={(e) => setPCode(e.target.value)}
                  required
                  placeholder="Code (e.g. CUST-101)"
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  required
                  placeholder="Problem Title"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white"
                />
                <select
                  value={pStatus}
                  onChange={(e) => setPStatus(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={pSubject}
                  onChange={(e) => setPSubject(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white"
                >
                  {ALL_DSA_SUBJECTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={pDifficulty}
                  onChange={(e) => setPDifficulty(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <input
                  type="text"
                  value={pMethodName}
                  onChange={(e) => setPMethodName(e.target.value)}
                  required
                  placeholder="Method (e.g. solve)"
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
              </div>

              <textarea
                value={pStatement}
                onChange={(e) => setPStatement(e.target.value)}
                required
                rows={3}
                placeholder="Original problem statement (min 20 characters)..."
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white"
              />

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={pReturnType}
                  onChange={(e) => setPReturnType(e.target.value)}
                  placeholder="Return (int, int[])"
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={pTimeComplex}
                  onChange={(e) => setPTimeComplex(e.target.value)}
                  placeholder="Time e.g. O(n)"
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={pSpaceComplex}
                  onChange={(e) => setPSpaceComplex(e.target.value)}
                  placeholder="Space e.g. O(n)"
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
                <input
                  type="text"
                  value={pParamsJson}
                  onChange={(e) => setPParamsJson(e.target.value)}
                  placeholder='[{"name":"nums","type":"int[]"}]'
                  className="px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">Examples JSON (&ge;2)</label>
                  <textarea
                    value={pExamplesJson}
                    onChange={(e) => setPExamplesJson(e.target.value)}
                    rows={4}
                    className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#34D399] mb-1">Public Cases JSON (&ge;3)</label>
                  <textarea
                    value={pPublicJson}
                    onChange={(e) => setPPublicJson(e.target.value)}
                    rows={4}
                    className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#F43F8E] mb-1">Hidden Cases JSON (&ge;3)</label>
                  <textarea
                    value={pHiddenJson}
                    onChange={(e) => setPHiddenJson(e.target.value)}
                    rows={4}
                    className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#FACC15] mb-1">
                  Verified Python Reference Solution
                </label>
                <textarea
                  value={pRefSolution}
                  onChange={(e) => setPRefSolution(e.target.value)}
                  required
                  rows={4}
                  placeholder="class Solution:\n    def solve(self, ...):"
                  className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
              </div>

              <input
                type="text"
                value={pChangeSummary}
                onChange={(e) => setPChangeSummary(e.target.value)}
                placeholder="Version change summary (optional)..."
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white"
              />

              <button
                type="submit"
                disabled={savingProblem}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#10B981] to-[#22D3EE] text-[#052E16] font-bold text-xs disabled:opacity-60 arcade-press"
              >
                {savingProblem
                  ? 'Verifying & Saving...'
                  : editingProblemId
                  ? `Save New Version (${pStatus})`
                  : `Save & Verify Problem (${pStatus})`}
              </button>
            </form>

            <div className="lg:col-span-5 space-y-5">
              {/* Bulk JSON Import */}
              <form
                onSubmit={handleBulkImport}
                className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Upload className="w-4 h-4 text-[#22D3EE]" />
                  <span>Bulk JSON Problem Import</span>
                </div>
                <textarea
                  value={bulkJsonText}
                  onChange={(e) => setBulkJsonText(e.target.value)}
                  rows={5}
                  placeholder="Paste a JSON array of problem objects (up to 50)..."
                  className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                />
                <button
                  type="submit"
                  disabled={importingBulk || !bulkJsonText.trim()}
                  className="w-full py-2 rounded-xl bg-[#22D3EE] text-[#0E0B1E] text-xs font-bold disabled:opacity-50 arcade-press"
                >
                  {importingBulk ? 'Validating & Importing...' : 'Validate & Bulk Import'}
                </button>

                {bulkReport && (
                  <div className="rounded-xl bg-[#0E0B1E] border border-[#251C4D] p-3 text-[11px] font-mono space-y-1.5">
                    <div className="text-[#34D399]">
                      Imported: {bulkReport.importedCount} · Rejected: {bulkReport.failedCount}
                    </div>
                    {(bulkReport.failed || []).map((f, idx) => (
                      <div key={idx} className="text-[#FDA4AF]">
                        #{f.index + 1} ({f.title}): {f.error}
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Existing Custom Problems */}
              <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-bold text-white">Custom Staff Problems</div>
                  <span className="text-xs font-mono text-[#A78BFA] tabular-nums">
                    {staffCustomProblems.length} custom
                  </span>
                </div>
                {loadingProblems ? (
                  <div className="py-6 text-center text-xs text-[#94A3B8]">Loading custom bank...</div>
                ) : staffCustomProblems.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#94A3B8]">
                    No custom staff problems yet. Use the form or bulk importer to add one!
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {staffCustomProblems.map((cp) => (
                      <div
                        key={cp.id}
                        className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            <span className="font-mono text-[#22D3EE] mr-1.5">{cp.code}</span>
                            {cp.title}
                          </div>
                          <div className="text-[11px] font-mono text-[#94A3B8] flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{cp.difficulty}</span>
                            <span>·</span>
                            <span className={cp.isPublished ? 'text-[#34D399]' : 'text-[#FACC15]'}>
                              {cp.isPublished ? 'Published' : 'Draft'}
                            </span>
                            <span>·</span>
                            <span>v{cp.version || 1}</span>
                            <span>·</span>
                            <span
                              className={
                                cp.qualityStatus === 'verified' ? 'text-[#34D399]' : 'text-[#F43F8E]'
                              }
                            >
                              {cp.qualityStatus || 'verified'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadForEdit(cp)}
                            title="Edit problem"
                            className="p-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#22D3EE] hover:text-white"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenVersionHistory(cp)}
                            title="Version history & rollback"
                            className="p-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#FACC15] hover:text-white"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(cp)}
                            title={cp.isPublished ? 'Move to Draft' : 'Publish'}
                            className="p-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#C4B5FD] hover:text-white"
                          >
                            {cp.isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomProblem(cp.id)}
                            title="Delete custom problem"
                            className="p-1.5 rounded-lg bg-[#161130] border border-[#322764] text-[#F43F8E] hover:bg-[#4C0519]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Version History Modal */}
          {versionModalProblem && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-2xl max-h-[82vh] rounded-2xl border-2 border-[#3B2E70] bg-[#140F2D] overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-[#2E235C] bg-[#1B143B] flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-mono text-[#FACC15]">PROBLEM VERSION HISTORY</div>
                    <h3 className="text-sm font-bold text-white">
                      {versionModalProblem.code} — {versionModalProblem.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVersionModalProblem(null)}
                    className="p-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-[#C4B5FD]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 overflow-y-auto space-y-2.5 text-xs font-mono">
                  {loadingVersions ? (
                    <div className="py-6 text-center text-[#A78BFA]">Loading version history...</div>
                  ) : versionHistory.length === 0 ? (
                    <div className="py-6 text-center text-[#94A3B8]">
                      No historical versions recorded for this problem yet.
                    </div>
                  ) : (
                    versionHistory.map((v) => (
                      <div
                        key={v.id}
                        className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-white font-bold">
                            v{v.version} ·{' '}
                            <span className={v.status === 'published' ? 'text-[#34D399]' : 'text-[#FACC15]'}>
                              {v.status}
                            </span>{' '}
                            · <span className="text-[#22D3EE]">{v.qualityStatus}</span>
                          </div>
                          <div className="text-[#A78BFA] truncate">{v.changeSummary}</div>
                          <div className="text-[10px] text-[#64748B]">
                            {String(v.createdAt).slice(0, 19).replace('T', ' ')} UTC
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={rollingBackVersion === v.version}
                          onClick={() => handleRollbackVersion(versionModalProblem.id, v.version)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#161130] border border-[#22D3EE]/60 text-[#22D3EE] hover:bg-[#22D3EE]/15 shrink-0 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{rollingBackVersion === v.version ? 'Restoring...' : 'Restore'}</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Live Platform Intelligence Overview */}
          {loadingAnalytics ? (
            <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-6 text-center text-xs font-mono text-[#A78BFA]">
              Loading platform intelligence...
            </div>
          ) : analyticsData?.overview ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-xs font-mono text-[#94A3B8]">Active Users (24h / 7d)</div>
                  <div className="font-arcade text-lg text-white mt-1 tabular-nums">
                    {analyticsData.overview.activeTodayCount} / {analyticsData.overview.activeWeekCount ?? analyticsData.overview.activeTodayCount}
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5">
                    {analyticsData.overview.totalUsers} total accounts
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-xs font-mono text-[#94A3B8]">Submissions & Acceptance</div>
                  <div className="font-arcade text-lg text-[#34D399] mt-1 tabular-nums">
                    {analyticsData.overview.acceptanceRate}%
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5">
                    {analyticsData.overview.acceptedSubmissions}/{analyticsData.overview.totalSubmissions} accepted
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-xs font-mono text-[#94A3B8]">Contests & Participation</div>
                  <div className="font-arcade text-lg text-[#22D3EE] mt-1 tabular-nums">
                    {analyticsData.overview.totalContestParticipants ?? 0}
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5">
                    {analyticsData.overview.totalContests ?? contests.length} DB contests
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-xs font-mono text-[#94A3B8]">Judge Error Rate</div>
                  <div
                    className={`font-arcade text-lg mt-1 tabular-nums ${
                      (analyticsData.platformHealth?.judge?.errorRatePct || 0) > 5
                        ? 'text-[#F43F8E]'
                        : 'text-[#34D399]'
                    }`}
                  >
                    {analyticsData.platformHealth?.judge?.errorRatePct ?? 0}%
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5">
                    Avg exec {analyticsData.platformHealth?.judge?.avgExecMs ?? 0} ms
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-xs font-mono text-[#94A3B8]">DB & Platform Health</div>
                  <div
                    className={`font-arcade text-lg mt-1 flex items-center gap-1.5 ${
                      analyticsData.platformHealth?.database?.ok ? 'text-[#34D399]' : 'text-[#F43F8E]'
                    }`}
                  >
                    {analyticsData.platformHealth?.database?.ok ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                    <span>{analyticsData.platformHealth?.status?.toUpperCase() || 'HEALTHY'}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5 tabular-nums">
                    {analyticsData.platformHealth?.database?.latencyMs ?? 0}ms ping ·{' '}
                    {analyticsData.platformHealth?.database?.mode}
                  </div>
                </div>
              </div>

              {/* Daily / Weekly Activity + Language / Difficulty Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold text-white">14-Day Daily Activity</div>
                    <span className="text-xs font-mono text-[#22D3EE]">
                      {analyticsData.overview.totalCatalogProblems} Challenges (E:
                      {analyticsData.overview.catalogByDifficulty?.Easy} · M:
                      {analyticsData.overview.catalogByDifficulty?.Medium} · H:
                      {analyticsData.overview.catalogByDifficulty?.Hard})
                    </span>
                  </div>
                  <div className="grid grid-cols-14 gap-1.5 items-end h-28 pt-3">
                    {(analyticsData.dailyActivity || []).map((d) => {
                      const maxVal = Math.max(
                        1,
                        ...(analyticsData.dailyActivity || []).map((x) => x.total || 0)
                      );
                      const pct = Math.max(8, Math.round(((d.total || 0) / maxVal) * 100));
                      return (
                        <div
                          key={d.date}
                          title={`${d.date}: ${d.accepted}/${d.total} accepted`}
                          className="flex flex-col items-center justify-end h-full gap-1"
                        >
                          <div
                            className="w-full rounded-t bg-gradient-to-t from-[#8B5CF6] to-[#22D3EE]"
                            style={{ height: `${pct}%` }}
                          />
                          <span className="text-[9px] font-mono text-[#7C6FAD]">
                            {d.date.slice(8)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                  <div className="text-sm font-bold text-white">Language & Mode Usage</div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    {Object.entries(analyticsData.languageCounts || {}).map(([lang, count]) => (
                      <div key={lang} className="p-2 rounded-lg bg-[#0E0B1E] border border-[#251C4D]">
                        <div className="text-[#A78BFA] uppercase text-[10px]">{lang}</div>
                        <div className="text-sm font-bold text-white">{count}</div>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
                    {Object.entries(analyticsData.modeCounts || {}).map(([mode, count]) => (
                      <div key={mode} className="p-2 rounded-lg bg-[#0E0B1E] border border-[#251C4D]">
                        <div className="text-[#22D3EE] uppercase text-[10px] truncate">
                          {mode.replace('_', ' ')}
                        </div>
                        <div className="text-sm font-bold text-white">{count}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Topic Popularity & Problem Failure Rates */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                  <div className="text-sm font-bold text-white">Top Problem Failure Rates</div>
                  <div className="max-h-60 overflow-y-auto space-y-2 text-xs font-mono tabular-nums">
                    {(analyticsData.problemFailureRates || []).length === 0 ? (
                      <div className="text-[#94A3B8]">No submission attempts recorded yet.</div>
                    ) : (
                      analyticsData.problemFailureRates.map((pf) => (
                        <div
                          key={pf.problemId}
                          className="p-2.5 rounded-lg bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 truncate">
                            <span className="text-[#22D3EE] mr-1.5">{pf.code}</span>
                            <span className="text-white font-sans">{pf.title}</span>
                          </div>
                          <div className="shrink-0">
                            <span className="text-[#F43F8E] font-bold">{pf.failureRatePct}% fail</span>{' '}
                            <span className="text-[#94A3B8]">({pf.attempts} tries)</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                  <div className="text-sm font-bold text-white">Topic Popularity</div>
                  <div className="max-h-60 overflow-y-auto space-y-2 text-xs font-mono tabular-nums">
                    {(analyticsData.topicPopularity || []).slice(0, 12).map((tp) => (
                      <div
                        key={tp.topic}
                        className="p-2.5 rounded-lg bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-2"
                      >
                        <span className="text-white font-sans truncate">{tp.topic}</span>
                        <span className="text-[#22D3EE] shrink-0">
                          {tp.submissions} subs
                          {tp.acceptanceRatePct !== null ? ` · ${tp.acceptanceRatePct}% AC` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Paginated & Filtered Student-Level Analytics (Authorized Staff Only) */}
              <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-white">Student Performance Intelligence</div>
                    <div className="text-[11px] font-mono text-[#A78BFA]">
                      Paginated SQL aggregation · Authorized Staff Access Only
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => {
                        setStudentSearch(e.target.value);
                        setStudentPage(1);
                        loadStudentsDrilldown({ page: 1, search: e.target.value });
                      }}
                      placeholder="Search handle/name..."
                      className="px-3 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-white"
                    />
                    <select
                      value={studentBatchFilter}
                      onChange={(e) => {
                        setStudentBatchFilter(e.target.value);
                        setStudentPage(1);
                        loadStudentsDrilldown({ page: 1, batch: e.target.value });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-white"
                    >
                      <option value="ALL">All Squads</option>
                      {batches.map((b) => (
                        <option key={b.id} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={studentSort}
                      onChange={(e) => {
                        setStudentSort(e.target.value);
                        setStudentPage(1);
                        loadStudentsDrilldown({ page: 1, sort: e.target.value });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-white"
                    >
                      <option value="totalScore">Sort: Score</option>
                      <option value="xp">Sort: XP</option>
                      <option value="rating">Sort: Rating</option>
                      <option value="solved">Sort: Solved</option>
                      <option value="acceptance">Sort: Acceptance %</option>
                    </select>
                  </div>
                </div>

                {loadingStudents ? (
                  <div className="py-6 text-center text-xs font-mono text-[#A78BFA]">
                    Loading student records...
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#251C4D] text-[#A78BFA]">
                          <th className="py-2 px-3">Student</th>
                          <th className="py-2 px-3">Squad</th>
                          <th className="py-2 px-3 text-right">Rating</th>
                          <th className="py-2 px-3 text-right">XP</th>
                          <th className="py-2 px-3 text-right">Solved</th>
                          <th className="py-2 px-3 text-right">Subs</th>
                          <th className="py-2 px-3 text-right">AC Rate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1D153F] tabular-nums">
                        {(studentsData.items || []).map((st) => (
                          <tr key={st.userId} className="hover:bg-[#1B143B]">
                            <td className="py-2 px-3 text-white font-sans">
                              <span className="font-semibold">{st.fullName}</span>{' '}
                              <span className="font-mono text-[#22D3EE]">@{st.userId}</span>
                            </td>
                            <td className="py-2 px-3 text-[#C4B5FD]">{st.batchName}</td>
                            <td className="py-2 px-3 text-right text-[#FACC15]">{st.rating}</td>
                            <td className="py-2 px-3 text-right text-[#34D399]">{st.xp}</td>
                            <td className="py-2 px-3 text-right text-white">{st.solvedCount}</td>
                            <td className="py-2 px-3 text-right text-[#94A3B8]">
                              {st.acceptedSubmissions}/{st.totalSubmissions}
                            </td>
                            <td className="py-2 px-3 text-right text-[#22D3EE]">
                              {st.acceptanceRatePct !== null ? `${st.acceptanceRatePct}%` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8]">
                  <span>
                    Page {studentsData.page || 1} of {studentsData.totalPages || 1} ({studentsData.totalCount || 0} accounts)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={(studentsData.page || 1) <= 1}
                      onClick={() => {
                        const prev = Math.max(1, (studentsData.page || 1) - 1);
                        setStudentPage(prev);
                        loadStudentsDrilldown({ page: prev });
                      }}
                      className="px-3 py-1 rounded-lg bg-[#0E0B1E] border border-[#322764] disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={(studentsData.page || 1) >= (studentsData.totalPages || 1)}
                      onClick={() => {
                        const next = (studentsData.page || 1) + 1;
                        setStudentPage(next);
                        loadStudentsDrilldown({ page: next });
                      }}
                      className="px-3 py-1 rounded-lg bg-[#0E0B1E] border border-[#322764] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* Squad Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {batches.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-arcade text-sm text-[#22D3EE]">{b.name}</div>
                    <div className="text-xs text-[#C4B5FD] mt-0.5">{b.cohort}</div>
                  </div>
                  <span className="text-xs font-mono text-[#FACC15] tabular-nums">
                    {b.studentCount} players
                  </span>
                </div>

                <div className="space-y-2 text-xs font-mono">
                  <div className="flex justify-between text-[#E2E8F0]">
                    <span>Acceptance Rate</span>
                    <span className="text-[#34D399] font-bold tabular-nums">{b.acceptanceRate}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#0E0B1E] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-[#22D3EE]"
                      style={{ width: `${b.acceptanceRate}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#251C4D] text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[#94A3B8]">Avg Score</div>
                    <div className="text-base font-bold text-[#FACC15]">{b.avgScore}</div>
                  </div>
                  <div>
                    <div className="text-[#94A3B8]">Top Language</div>
                    <div className="text-base font-bold text-[#F43F8E] uppercase">
                      {b.topLanguage}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'eval_lab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Per-Problem Evaluation Configurator */}
          <form
            onSubmit={handleSaveEvalConfig}
            className="lg:col-span-5 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Sliders className="w-4 h-4 text-[#22D3EE]" />
                <span>Problem Eval & Checker Config</span>
              </div>
              <span className="text-[11px] font-mono text-[#A78BFA] tabular-nums">
                {evalConfigMeta.isOverride ? 'Custom Override' : 'Default'} · {evalConfigMeta.totalCases} cases
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                Target Challenge
              </label>
              <select
                value={evalProblemId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setEvalProblemId(nextId);
                  loadProblemConfig(nextId);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
              >
                {problems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>

            {loadingEvalConfig ? (
              <div className="py-6 text-center text-xs font-mono text-[#A78BFA]">
                Loading evaluation settings...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">
                      Time Limit (ms)
                    </label>
                    <input
                      type="number"
                      min={300}
                      max={5000}
                      value={evalTimeLimitMs}
                      onChange={(e) => setEvalTimeLimitMs(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">
                      Mem Limit (MB)
                    </label>
                    <input
                      type="number"
                      min={64}
                      max={512}
                      value={evalMemoryLimitMb}
                      onChange={(e) => setEvalMemoryLimitMb(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">
                      Output Cap (KB)
                    </label>
                    <input
                      type="number"
                      min={32}
                      max={1024}
                      value={evalOutputLimitKb}
                      onChange={(e) => setEvalOutputLimitKb(Number(e.target.value))}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">
                      Checker Strategy
                    </label>
                    <select
                      value={evalCheckerType}
                      onChange={(e) => setEvalCheckerType(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                    >
                      <option value="exact">exact (JSON / Strict)</option>
                      <option value="token">token (Whitespace Tolerant)</option>
                      <option value="float">float (Epsilon Tolerance)</option>
                      <option value="custom">custom (Sandboxed Python)</option>
                      <option value="unordered_int">unordered_int</option>
                      <option value="unordered_str">unordered_str</option>
                      <option value="unordered_2d_int">unordered_2d_int</option>
                      <option value="unordered_2d_str">unordered_2d_str</option>
                    </select>
                  </div>

                  {evalCheckerType === 'float' && (
                    <div>
                      <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">
                        Epsilon Tolerance
                      </label>
                      <input
                        type="text"
                        value={evalEpsilon}
                        onChange={(e) => setEvalEpsilon(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                      />
                    </div>
                  )}
                </div>

                {evalCheckerType === 'custom' && (
                  <div>
                    <label className="block text-[11px] font-mono text-[#FACC15] mb-1">
                      Python Custom Checker (def check(input_data, actual, expected))
                    </label>
                    <textarea
                      value={evalCustomCheckerCode}
                      onChange={(e) => setEvalCustomCheckerCode(e.target.value)}
                      rows={5}
                      className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-[#E9D5FF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evalPartialEnabled}
                    onChange={(e) => setEvalPartialEnabled(e.target.checked)}
                    className="rounded border-[#322764] bg-[#0E0B1E]"
                  />
                  <span>Enable Weighted Subtask Partial Scoring</span>
                </label>

                {evalPartialEnabled && (
                  <div>
                    <label className="block text-[11px] font-mono text-[#34D399] mb-1">
                      Subtask Groups JSON
                    </label>
                    <textarea
                      value={evalGroupsJson}
                      onChange={(e) => setEvalGroupsJson(e.target.value)}
                      rows={5}
                      className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingEvalConfig}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#22D3EE] text-[#0E0B1E] font-bold text-xs disabled:opacity-60 arcade-press"
                >
                  {savingEvalConfig ? 'Saving Config...' : 'Save Evaluation Config'}
                </button>
              </>
            )}
          </form>

          {/* Generator & Differential Stress Tester */}
          <form
            onSubmit={handleRunStressTest}
            className="lg:col-span-7 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <FlaskConical className="w-4 h-4 text-[#FACC15]" />
                <span>Generator & Differential Stress Tester</span>
              </div>
              <span className="text-[11px] font-mono text-[#94A3B8]">
                Sandboxed Python generator vs oracle reference
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">Problem</label>
                <select
                  value={stressProblemId}
                  onChange={(e) => setStressProblemId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                >
                  {problems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">Cases (1-30)</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={stressCount}
                  onChange={(e) => setStressCount(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#A78BFA] mb-1">Base Seed</label>
                <input
                  type="number"
                  value={stressSeed}
                  onChange={(e) => setStressSeed(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-[#22D3EE] mb-1">
                  Python Generator (def generate(seed, rng, mode))
                </label>
                <textarea
                  value={stressGeneratorCode}
                  onChange={(e) => setStressGeneratorCode(e.target.value)}
                  rows={7}
                  className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-mono text-[#34D399]">Candidate Solution</label>
                  <select
                    value={stressLanguage}
                    onChange={(e) => setStressLanguage(e.target.value)}
                    className="px-2 py-0.5 rounded bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                  >
                    <option value="python">Python 3</option>
                    <option value="cpp">C++ 20</option>
                    <option value="cpp17">C++ 17</option>
                    <option value="cpp23">C++ 23</option>
                    <option value="c">C 17</option>
                    <option value="javascript">JavaScript</option>
                  </select>
                </div>
                <textarea
                  value={stressCandidateCode}
                  onChange={(e) => setStressCandidateCode(e.target.value)}
                  rows={7}
                  className="w-full p-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-[11px] font-mono text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={runningStress}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#10B981] text-[#052E16] font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-60 arcade-press"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningStress ? 'Running Differential Stress Test...' : 'Run Differential Stress Test'}</span>
            </button>

            {stressResult && (
              <div className="rounded-xl border border-[#322764] bg-[#0E0B1E] p-4 space-y-2.5 text-xs font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`font-bold ${
                      stressResult.candidateVerdict === 'ACCEPTED' ? 'text-[#34D399]' : 'text-[#F43F8E]'
                    }`}
                  >
                    {stressResult.candidateVerdict} · {stressResult.passedCount}/{stressResult.totalGenerated} Passed
                  </span>
                  <span className="text-[#94A3B8]">
                    {stressResult.compilerName} · {stressResult.totalRuntimeMs} ms · {stressResult.peakMemoryKb} KB
                  </span>
                </div>
                {stressResult.failingCase && (
                  <div className="p-3 rounded-lg bg-[#4C0519]/40 border border-[#F43F8E]/50 space-y-1 text-[11px]">
                    <div className="text-[#F43F8E] font-bold">
                      Counterexample Found at Seed {stressResult.mismatchSeed ?? 'N/A'} ({stressResult.failingCase.status})
                    </div>
                    <div className="text-[#E2E8F0] break-all">
                      Input: {stressResult.failingCase.input}
                    </div>
                    <div className="text-[#34D399] break-all">
                      Oracle Expected: {stressResult.failingCase.expectedOutput}
                    </div>
                    <div className="text-[#FECDD3] break-all">
                      Candidate Output: {stressResult.failingCase.actualOutput}
                    </div>
                  </div>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'judge_monitor' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Cpu className="w-4 h-4 text-[#34D399]" />
              <span>Judge V2 Queue, Worker & Sandbox Monitor</span>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && monitorData?.worker && (
                <button
                  type="button"
                  disabled={monitorActionLoading}
                  onClick={() => handleToggleWorker(monitorData.worker.status !== 'ACTIVE')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    monitorData.worker.status === 'ACTIVE'
                      ? 'bg-[#4C0519]/70 border-[#F43F8E]/60 text-[#FECDD3]'
                      : 'bg-[#064E3B]/70 border-[#34D399]/60 text-[#A7F3D0]'
                  }`}
                >
                  {monitorData.worker.status === 'ACTIVE' ? 'Pause Worker' : 'Resume Worker'}
                </button>
              )}
              <button
                type="button"
                disabled={loadingMonitor}
                onClick={loadJudgeMonitorData}
                className="px-3 py-1.5 rounded-xl bg-[#161130] border border-[#322764] text-xs font-mono text-[#22D3EE] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMonitor ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {loadingMonitor && !monitorData ? (
            <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-8 text-center text-xs font-mono text-[#A78BFA]">
              Probing Judge V2 worker and queue metrics...
            </div>
          ) : monitorData ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-[11px] font-mono text-[#94A3B8]">Worker State</div>
                  <div
                    className={`font-arcade text-base mt-1 ${
                      monitorData.worker?.status === 'ACTIVE' ? 'text-[#34D399]' : 'text-[#FACC15]'
                    }`}
                  >
                    {monitorData.worker?.status || 'UNKNOWN'}
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5 tabular-nums">
                    Active {monitorData.worker?.activeJobs ?? 0}/{monitorData.worker?.concurrencyLimit ?? 4}
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-[11px] font-mono text-[#94A3B8]">Queue Depth</div>
                  <div className="font-arcade text-base text-[#22D3EE] mt-1 tabular-nums">
                    {monitorData.queueDepth ?? 0}
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5 tabular-nums">
                    Avg Queue {monitorData.totals?.avgQueueMs ?? 0} ms
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-[11px] font-mono text-[#94A3B8]">Total Jobs</div>
                  <div className="font-arcade text-base text-white mt-1 tabular-nums">
                    {monitorData.totals?.totalJobs ?? 0}
                  </div>
                  <div className="text-[11px] font-mono text-[#34D399] mt-0.5 tabular-nums">
                    {monitorData.totals?.acceptedCount ?? 0} Accepted
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-[11px] font-mono text-[#94A3B8]">Avg Exec Latency</div>
                  <div className="font-arcade text-base text-[#FACC15] mt-1 tabular-nums">
                    {monitorData.totals?.avgExecutionMs ?? 0} ms
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5 tabular-nums">
                    Judge v{monitorData.judgeVersion}
                  </div>
                </div>
                <div className="rounded-xl border border-[#2E235C] bg-[#161130] p-4">
                  <div className="text-[11px] font-mono text-[#94A3B8]">Internal Errors</div>
                  <div className="font-arcade text-base text-[#F43F8E] mt-1 tabular-nums">
                    {monitorData.worker?.internalErrorCount ?? 0}
                  </div>
                  <div className="text-[11px] font-mono text-[#A78BFA] mt-0.5 tabular-nums">
                    Processed {monitorData.worker?.processedCount ?? 0}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Capabilities & Verdict Breakdown */}
                <div className="lg:col-span-5 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-4">
                  <div>
                    <div className="text-xs font-bold text-white mb-2">
                      Verified Host Toolchains & Sandbox Flags
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                      {Object.entries(monitorData.capabilities?.sandbox || {}).map(([k, v]) => (
                        <span
                          key={k}
                          className={`px-2 py-1 rounded-lg border ${
                            v
                              ? 'bg-[#064E3B]/50 border-[#34D399]/50 text-[#A7F3D0]'
                              : 'bg-[#0E0B1E] border-[#322764] text-[#94A3B8]'
                          }`}
                        >
                          {k}: {v ? 'ON' : 'OFF'}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2.5 space-y-1 text-[11px] font-mono text-[#C4B5FD]">
                      {(monitorData.capabilities?.verifiedLanguages || []).map((lang) => (
                        <div key={lang.id} className="flex justify-between">
                          <span className="text-[#22D3EE]">{lang.label}</span>
                          <span className="truncate ml-2 text-[#94A3B8]">{lang.version}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#251C4D]">
                    <div className="text-xs font-bold text-white mb-2">Verdict Distribution</div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                      {Object.entries(monitorData.countsByVerdict || {}).map(([v, c]) => (
                        <div key={v} className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] flex justify-between">
                          <span className="text-[#A78BFA] truncate">{v}</span>
                          <span className="text-white font-bold">{c}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recent Jobs & Failures */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                    <div className="text-xs font-bold text-white">Recent Evaluation Jobs</div>
                    <div className="max-h-60 overflow-y-auto divide-y divide-[#251C4D] text-[11px] font-mono tabular-nums">
                      {(monitorData.recentJobs || []).length === 0 ? (
                        <div className="py-4 text-[#94A3B8]">No async evaluation jobs recorded yet.</div>
                      ) : (
                        monitorData.recentJobs.map((j) => (
                          <div key={j.id} className="py-2 flex items-center justify-between gap-2">
                            <div className="min-w-0 truncate">
                              <span className="text-[#22D3EE] mr-2">{j.problemId}</span>
                              <span className="text-white uppercase mr-2">{j.language}</span>
                              <span className="text-[#94A3B8]">
                                {j.passedCount}/{j.totalCount}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[#94A3B8]">
                                {j.executionTimeMs ?? 0}ms · {j.peakMemoryKb ?? 0}KB
                              </span>
                              <span
                                className={`font-bold ${
                                  j.verdict === 'ACCEPTED'
                                    ? 'text-[#34D399]'
                                    : j.verdict === 'INTERNAL_ERROR'
                                    ? 'text-[#FACC15]'
                                    : 'text-[#F43F8E]'
                                }`}
                              >
                                {j.verdict || j.status}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
                    <div className="text-xs font-bold text-white">
                      Infra & Security Failures
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-2 text-[11px] font-mono">
                      {(monitorData.recentFailures || []).length === 0 ? (
                        <div className="text-[#34D399]">Zero sandbox or worker infrastructure failures.</div>
                      ) : (
                        monitorData.recentFailures.map((f) => (
                          <div
                            key={f.id}
                            className="p-2.5 rounded-lg bg-[#0E0B1E] border border-[#F43F8E]/40 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[#F43F8E] font-bold truncate">
                                {f.verdict || f.status} · {f.problemId} ({f.language})
                              </div>
                              <div className="text-[#94A3B8] truncate">{f.errorMessage || f.errorCategory}</div>
                            </div>
                            {isAdmin && f.canRequeue && (
                              <button
                                type="button"
                                disabled={monitorActionLoading}
                                onClick={() => handleRequeueJob(f.id)}
                                className="px-2.5 py-1 rounded-lg bg-[#22D3EE] text-[#0E0B1E] font-bold shrink-0"
                              >
                                Requeue
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {activeTab === 'admin' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Provision Organizer / Admin Account */}
          <form
            onSubmit={handleCreateStaff}
            className="lg:col-span-5 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <UserPlus className="w-4 h-4 text-[#FACC15]" />
              <span>Provision Organizer / Admin Account</span>
            </div>
            <p className="text-xs text-[#A78BFA]">
              Staff accounts sign in through the Staff & Admin Portal using their User ID and
              password.
            </p>

            {adminError && (
              <div className="p-2.5 rounded-xl bg-[#4C0519]/75 border border-[#F43F8E]/60 text-xs text-[#FECDD3]">
                {adminError}
              </div>
            )}
            {adminNotice && (
              <div className="p-2.5 rounded-xl bg-[#064E3B]/65 border border-[#34D399]/60 text-xs text-[#A7F3D0]">
                {adminNotice}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">Full Name</label>
              <input
                type="text"
                value={staffFullName}
                onChange={(e) => setStaffFullName(e.target.value)}
                required
                placeholder="Dr. Meera Nair"
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">User ID</label>
                <input
                  type="text"
                  value={staffUserId}
                  onChange={(e) => setStaffUserId(e.target.value)}
                  required
                  placeholder="prof_nair"
                  className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">Role</label>
                <select
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none"
                >
                  <option value="organizer">Organizer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">Email</label>
              <input
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                required
                placeholder="meera@university.edu"
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                Temporary Strong Password
              </label>
              <input
                type="password"
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                required
                placeholder="8+ chars, letters & numbers"
                className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
              />
            </div>

            <button
              type="submit"
              disabled={creatingStaff}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#FACC15] to-[#F43F8E] text-[#0E0B1E] font-bold text-xs disabled:opacity-60 arcade-press"
            >
              {creatingStaff ? 'Creating Staff Account...' : 'Create Staff Account'}
            </button>
          </form>

          {/* Directory & Role Management */}
          <div className="lg:col-span-7 rounded-2xl border border-[#2E235C] bg-[#161130] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Shield className="w-4 h-4 text-[#22D3EE]" />
                <span>Registered Accounts & Role Assignment</span>
              </div>
              <span className="text-xs font-mono text-[#A78BFA]">{adminUsers.length} users</span>
            </div>

            {loadingUsers ? (
              <div className="py-8 text-center text-xs font-mono text-[#A78BFA]">
                Loading accounts...
              </div>
            ) : (
              <div className="divide-y divide-[#251C4D] max-h-[420px] overflow-y-auto">
                {adminUsers.map((u) => (
                  <div
                    key={u.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white">
                        {u.fullName}{' '}
                        <span className="font-mono text-[#22D3EE]">@{u.userId}</span>
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">{u.email}</div>
                    </div>
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      aria-label={`Role for ${u.userId}`}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-xs font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                    >
                      <option value="student">student</option>
                      <option value="organizer">organizer</option>
                      <option value="admin">admin</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
