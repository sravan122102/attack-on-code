let inMemorySessionToken = null;

export function getClientSessionToken() {
  return inMemorySessionToken;
}

export function setClientSessionToken(token) {
  if (typeof token === 'string' && token.length > 0) {
    inMemorySessionToken = token;
  }
}

export function clearClientSessionToken() {
  inMemorySessionToken = null;
}

export async function apiRequest(url, options = {}) {
  const method = options.method || 'GET';
  const headers = {};

  if (method !== 'GET') {
    headers['X-Requested-With'] = 'XMLHttpRequest';
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const fallbackToken = getClientSessionToken();
  if (fallbackToken) {
    headers['Authorization'] = `Bearer ${fallbackToken}`;
  }

  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (response.status === 401 || url === '/api/auth/logout') {
    clearClientSessionToken();
  }

  if (response.ok && data && typeof data === 'object' && typeof data.sessionToken === 'string') {
    setClientSessionToken(data.sessionToken);
  }

  if (!response.ok) {
    const message =
      (data && typeof data === 'object' && typeof data.error === 'string' ? data.error : null) ||
      `Request failed (HTTP ${response.status})`;
    throw new Error(message);
  }

  return data;
}

export function checkPasswordStrength(password) {
  const checks = [
    { label: 'At least 8 characters', met: password.length >= 8 && password.length <= 128 },
    { label: 'At least one letter (A-Z / a-z)', met: /[a-zA-Z]/.test(password) },
    { label: 'At least one number (0-9)', met: /[0-9]/.test(password) },
  ];
  return {
    valid: checks.every((c) => c.met),
    checks,
  };
}

export async function fetchProblemsCatalog(params = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.difficulty && params.difficulty !== 'All') qs.set('difficulty', params.difficulty);
  if (params.topic && params.topic !== 'All') qs.set('topic', params.topic);
  if (params.status && params.status !== 'All') qs.set('status', params.status);
  if (params.bookmarked) qs.set('bookmarked', 'true');
  if (params.search) qs.set('search', params.search);
  return apiRequest(`/api/problems?${qs.toString()}`);
}

export async function saveUserPreferences(payload) {
  return apiRequest('/api/user/preferences', { method: 'POST', body: payload });
}

export async function fetchLeaderboard(params = {}) {
  const qs = new URLSearchParams();
  if (params.tab) qs.set('tab', params.tab);
  if (params.batch && params.batch !== 'ALL') qs.set('batch', params.batch);
  if (params.language && params.language !== 'ALL') qs.set('language', params.language);
  if (params.contestId) qs.set('contestId', params.contestId);
  if (params.search) qs.set('search', params.search);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  return apiRequest(`/api/leaderboard?${qs.toString()}`);
}

export async function fetchStaffProblems() {
  return apiRequest('/api/staff/problems');
}

export async function createStaffProblem(payload) {
  return apiRequest('/api/staff/problems', { method: 'POST', body: payload });
}

export async function updateStaffProblem(id, payload) {
  return apiRequest(`/api/staff/problems/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function deleteStaffProblem(id) {
  return apiRequest(`/api/staff/problems/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function importStaffProblems(problems) {
  return apiRequest('/api/staff/problems/import', { method: 'POST', body: { problems } });
}

export async function fetchStaffAnalytics() {
  return apiRequest('/api/staff/analytics');
}

export async function fetchJudgeCapabilities() {
  return apiRequest('/api/judge/capabilities');
}

export async function fetchJudgeMonitor() {
  return apiRequest('/api/admin/judge-monitor');
}

export async function postJudgeMonitorAction(payload) {
  return apiRequest('/api/admin/judge-monitor', { method: 'POST', body: payload });
}

export async function fetchProblemEvalConfig(problemId) {
  return apiRequest(`/api/staff/problem-config/${encodeURIComponent(problemId)}`);
}

export async function saveProblemEvalConfig(problemId, payload) {
  return apiRequest(`/api/staff/problem-config/${encodeURIComponent(problemId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function runStaffStressTest(payload) {
  return apiRequest('/api/staff/stress-test', { method: 'POST', body: payload });
}

export async function fetchStudentAnalytics() {
  return apiRequest('/api/analytics/student');
}

export async function fetchLearningRecommendations(topic = 'ALL') {
  const qs = topic && topic !== 'ALL' ? `?topic=${encodeURIComponent(topic)}` : '';
  return apiRequest(`/api/learning/recommendations${qs}`);
}

export async function registerForContest(payload) {
  return apiRequest('/api/contests/register', { method: 'POST', body: payload });
}

export async function fetchContestDetails(contestId) {
  return apiRequest(`/api/contests/${encodeURIComponent(contestId)}`);
}

export async function finalizeContest(contestId) {
  return apiRequest(`/api/contests/${encodeURIComponent(contestId)}/finalize`, {
    method: 'POST',
  });
}

export async function fetchActiveGameSession() {
  return apiRequest('/api/game/session');
}

export async function postGameSessionAction(payload) {
  return apiRequest('/api/game/session', { method: 'POST', body: payload });
}

export async function fetchProblemVersions(problemId) {
  return apiRequest(`/api/staff/problems/${encodeURIComponent(problemId)}/versions`);
}

export async function rollbackProblemVersion(problemId, version) {
  return apiRequest(`/api/staff/problems/${encodeURIComponent(problemId)}/versions`, {
    method: 'POST',
    body: { version },
  });
}

export async function fetchStaffStudents(params = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.search) qs.set('search', params.search);
  if (params.batch && params.batch !== 'ALL') qs.set('batch', params.batch);
  if (params.sort) qs.set('sort', params.sort);
  return apiRequest(`/api/staff/students?${qs.toString()}`);
}

