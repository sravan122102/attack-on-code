import React, { useMemo, useState } from 'react';
import { BarChart3, Check, Copy, Plus, Search, Swords, Users } from 'lucide-react';
import { Batch, Contest, Problem } from '../types';
import { ALL_150_SUBJECTS } from '../data/top150Catalog';
import { soundEngine } from '../utils/soundEngine';

interface StaffStudioViewProps {
  contests: Contest[];
  batches: Batch[];
  problems: Problem[];
  onCreateContest: (contest: Contest) => Promise<void> | void;
  onCreateBatch: (batch: Batch) => void;
  onOpenContest: (contestId: string) => void;
}

function generateJoinCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const StaffStudioView: React.FC<StaffStudioViewProps> = ({
  contests,
  batches,
  problems,
  onCreateContest,
  onCreateBatch,
  onOpenContest,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'analytics'>('create');
  const [title, setTitle] = useState('Scout Regiment Speedrun #15');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([
    batches[0]?.id || 'batch-scouts',
  ]);
  const [selectedProblemIds, setSelectedProblemIds] = useState<string[]>([
    'lc-1',
    'lc-20',
    'lc-53',
    'lc-200',
  ]);
  const [problemSearch, setProblemSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [createdBanner, setCreatedBanner] = useState<Contest | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchCohort, setNewBatchCohort] = useState('');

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

  const toggleBatch = (id: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]
    );
  };

  const toggleProblem = (id: string) => {
    setSelectedProblemIds((prev) =>
      prev.includes(id)
        ? prev.filter((p) => p !== id)
        : prev.length < 20
        ? [...prev, id]
        : prev
    );
  };

  const handleCreateContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || selectedProblemIds.length === 0) return;
    setCreating(true);
    const code = generateJoinCode();
    const newContest: Contest = {
      id: `contest-${Date.now()}`,
      title: title.trim(),
      joinCode: code,
      inviteUrl: `https://attackoncode.gg/join/${code}`,
      status: 'Live',
      durationMinutes,
      elapsedMinutes: 0,
      assignedBatchIds: selectedBatchIds.length > 0 ? selectedBatchIds : [batches[0].id],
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
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = (val: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedCode(val);
    soundEngine.playClick();
    window.setTimeout(() => setCopiedCode(null), 1600);
  };

  const handleAddBatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    const b: Batch = {
      id: `batch-${Date.now()}`,
      name: newBatchName.trim().toUpperCase(),
      cohort: newBatchCohort.trim() || '2026 Competitive Track',
      studentCount: 30,
      avgScore: 1500,
      acceptanceRate: 72,
      topLanguage: 'python',
    };
    onCreateBatch(b);
    setNewBatchName('');
    setNewBatchCohort('');
    soundEngine.playJoinContest();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#2E235C]">
        <div>
          <div className="text-xs font-mono text-[#F43F8E]">
            Organizer Command Center · 150-Problem Bank
          </div>
          <h1 className="font-arcade text-xl sm:text-2xl text-white mt-1">
            Staff Contest Studio
          </h1>
        </div>

        <div className="flex rounded-xl overflow-hidden border border-[#322764] bg-[#161130]">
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
            <span>Squad Analytics</span>
          </button>
        </div>
      </div>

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

      {activeTab === 'create' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Contest Form */}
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

            {/* Assign Squads */}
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

            {/* Select from 150 Problems */}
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
                      placeholder="Filter 150..."
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0E0B1E] border border-[#322764] text-xs text-white focus:outline-none"
                  >
                    <option value="all">All Topics</option>
                    {ALL_150_SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-xl border border-[#251C4D] bg-[#0E0B1E] divide-y divide-[#1D163A]">
                {filteredProblems.slice(0, 60).map((p) => {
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

          {/* Right Sidebar: Create Squad + Active Invite Codes */}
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
              <div className="text-sm font-bold text-white">Active Invite Codes</div>
              <div className="space-y-2.5">
                {contests.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#0E0B1E] border border-[#251C4D] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{c.title}</div>
                      <div className="text-[11px] font-mono text-[#FACC15]">{c.joinCode}</div>
                    </div>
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
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Colorful Batch Performance Analytics */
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
      )}
    </div>
  );
};
