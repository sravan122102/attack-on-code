'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Lock,
  Plus,
  Search,
  Shield,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react';
import { ALL_150_SUBJECTS } from '@/data/top150Catalog.js';
import { soundEngine } from '@/lib/client/soundEngine.js';
import { apiRequest, checkPasswordStrength } from '@/lib/client/apiClient.js';

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function StaffStudioView({
  userRole,
  contests,
  batches,
  problems,
  onCreateContest,
  onCreateBatch,
  onOpenContest,
}) {
  const isStaff = userRole === 'organizer' || userRole === 'admin';
  const isAdmin = userRole === 'admin';

  const [activeTab, setActiveTab] = useState('create');
  const [title, setTitle] = useState('Scout Regiment Speedrun #15');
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

  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchCohort, setNewBatchCohort] = useState('');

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

  useEffect(() => {
    if (isAdmin && activeTab === 'admin') {
      loadAdminUsers();
    }
  }, [isAdmin, activeTab]);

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
          & Admin Portal to manage contests, squads, and user roles.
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
    const newContest = {
      id: `contest-${Date.now()}`,
      title: title.trim(),
      joinCode: code,
      inviteUrl: `https://attackoncode.gg/join/${code}`,
      status: 'Live',
      durationMinutes,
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
      setAdminError('Password must be 10+ chars with uppercase, lowercase, number, and symbol.');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[#2E235C]">
        <div>
          <div className="text-xs font-mono text-[#F43F8E]">
            {isAdmin ? 'Admin & Organizer Command Center' : 'Organizer Command Center'} · 150-Problem Bank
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
      )}

      {activeTab === 'analytics' && (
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
                placeholder="10+ chars, upper/lower/num/symbol"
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
