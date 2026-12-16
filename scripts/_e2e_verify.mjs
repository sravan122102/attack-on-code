import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:3000';
const NGINX_BASE = 'http://127.0.0.1:8080';

function parseSetCookie(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const cookies = {};
  for (const line of raw) {
    const first = line.split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) {
      cookies[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
    }
  }
  return cookies;
}

async function req(path, { method = 'GET', body, token, cookie, headers = {}, base = BASE } = {}) {
  const h = { ...headers };
  if (method !== 'GET' && !('X-Requested-With' in h) && !h._omitXrw) {
    h['X-Requested-With'] = 'XMLHttpRequest';
  }
  delete h._omitXrw;
  if (body !== undefined && !h['Content-Type']) {
    h['Content-Type'] = 'application/json';
  }
  if (token) h['Authorization'] = `Bearer ${token}`;
  if (cookie) h['Cookie'] = cookie;

  const res = await fetch(`${base}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, text, json, cookies: parseSetCookie(res) };
}

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`[PASS] ${name}`);
  } catch (err) {
    console.error(`[FAIL] ${name}:`, err?.stack || err);
    process.exitCode = 1;
    throw err;
  }
}

async function main() {
  // 1. SSR & Clean State
  await test('SSR home page loads on :3000 and :8080 Nginx proxy', async () => {
    const r1 = await fetch(`${BASE}/`);
    assert.equal(r1.status, 200);
    const html = await r1.text();
    assert.ok(html.includes('Attack on Code') || html.includes('ATTACK ON CODE'));

    const r2 = await fetch(`${NGINX_BASE}/`);
    assert.equal(r2.status, 200);
  });

  await test('Health, Auth Me (clean state), and Judge Capabilities', async () => {
    const h = await req('/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.json.ok, true);

    const me = await req('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.json.authenticated, false);
    assert.equal(me.json.adminSetupAvailable, true);

    const cap = await req('/api/judge/capabilities');
    assert.equal(cap.status, 200);
    const ids = cap.json.verifiedLanguages.map((l) => l.id);
    assert.ok(ids.includes('python') && ids.includes('cpp') && ids.includes('javascript') && ids.includes('c'));
  });

  // 2. CSRF & Origin checks
  await test('CSRF blocks missing header & cross-origin, allows Origin:null when same-origin', async () => {
    const noXrw = await req('/api/auth/login', {
      method: 'POST',
      headers: { _omitXrw: true },
      body: { userId: 'a', password: 'b' },
    });
    assert.equal(noXrw.status, 403);

    const badOrigin = await req('/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'https://evil.example.com' },
      body: { userId: 'a', password: 'b' },
    });
    assert.equal(badOrigin.status, 403);

    const nullOriginSame = await req('/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'null', 'Sec-Fetch-Site': 'same-origin' },
      body: { userId: 'nonexistent_user', password: 'Password1' },
    });
    assert.equal(nullOriginSame.status, 401); // Passed CSRF, reached auth check

    const nullOriginCross = await req('/api/auth/login', {
      method: 'POST',
      headers: { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' },
      body: { userId: 'a', password: 'b' },
    });
    assert.equal(nullOriginCross.status, 403);
  });

  // 3. Registration validation & success
  await test('Student registration validation rejections', async () => {
    const basePayload = {
      fullName: 'Test Cadet',
      userId: 'cadet_alpha',
      email: 'cadet@university.edu',
      password: 'Password123',
      confirmPassword: 'Password123',
    };

    const rShortId = await req('/api/auth/register', { method: 'POST', body: { ...basePayload, userId: 'ab' } });
    assert.equal(rShortId.status, 400);

    const rBadChars = await req('/api/auth/register', { method: 'POST', body: { ...basePayload, userId: 'bad user!' } });
    assert.equal(rBadChars.status, 400);

    const rBadEmail = await req('/api/auth/register', { method: 'POST', body: { ...basePayload, email: 'invalid-email' } });
    assert.equal(rBadEmail.status, 400);

    const rWeak = await req('/api/auth/register', { method: 'POST', body: { ...basePayload, password: 'onlyletters', confirmPassword: 'onlyletters' } });
    assert.equal(rWeak.status, 400);

    const rMismatch = await req('/api/auth/register', { method: 'POST', body: { ...basePayload, confirmPassword: 'Password999' } });
    assert.equal(rMismatch.status, 400);
  });

  let studentToken = '';
  let studentCookie = '';
  const longEmail = `${'a'.repeat(55)}.${'b'.repeat(20)}@university.edu`; // > 64 chars

  await test('Student registration succeeds, sets cookie & Bearer token, handles long emails & duplicates', async () => {
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Cadet Alpha',
        userId: 'cadet_alpha',
        email: 'cadet@university.edu',
        batchName: 'SCOUT-2026',
        password: 'Password123',
        confirmPassword: 'Password123',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.sessionToken);
    assert.ok(reg.cookies.aoc_session);
    assert.equal(reg.json.user.role, 'student');
    studentToken = reg.json.sessionToken;
    studentCookie = `aoc_session=${reg.cookies.aoc_session}`;

    // Verify cookie-only auth through Nginx :8080
    const meProxy = await req('/api/auth/me', { base: NGINX_BASE, cookie: studentCookie });
    assert.equal(meProxy.status, 200);
    assert.equal(meProxy.json.authenticated, true);
    assert.equal(meProxy.json.user.userId, 'cadet_alpha');

    // Long email registration (>64 chars) WITH a stale session cookie in browser
    const regLong = await req('/api/auth/register', {
      method: 'POST',
      cookie: 'aoc_session=stale_cookie_token_value_12345678901234567890',
      body: {
        fullName: 'Long Email Cadet',
        userId: 'cadet_long',
        email: longEmail,
        password: 'Password123',
        confirmPassword: 'Password123',
      },
    });
    assert.equal(regLong.status, 201);

    // Duplicate userId & email rejections
    const dupId = await req('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Other User',
        userId: 'cadet_alpha',
        email: 'other@university.edu',
        password: 'Password123',
        confirmPassword: 'Password123',
      },
    });
    assert.equal(dupId.status, 409);

    const dupEmail = await req('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Other User',
        userId: 'other_user',
        email: 'cadet@university.edu',
        password: 'Password123',
        confirmPassword: 'Password123',
      },
    });
    assert.equal(dupEmail.status, 409);
  });

  // 4. Login, Portal Guard, Lockout, Change Password, Forgot Password, Logout
  await test('Login with userId, email, long email (>64 chars), portal enforcement, password change, logout', async () => {
    const loginById = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'cadet_alpha', password: 'Password123', portal: 'student' },
    });
    assert.equal(loginById.status, 200);
    studentToken = loginById.json.sessionToken;

    const loginByEmail = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'CADET@university.edu', password: 'Password123', portal: 'student' },
    });
    assert.equal(loginByEmail.status, 200);
    studentToken = loginByEmail.json.sessionToken;

    const loginByLongEmail = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: longEmail, password: 'Password123', portal: 'student' },
    });
    assert.equal(loginByLongEmail.status, 200);

    // Student cannot log in via staff portal
    const wrongPortal = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'cadet_alpha', password: 'Password123', portal: 'staff' },
    });
    assert.equal(wrongPortal.status, 403);

    // Lockout after 5 failed attempts on cadet_long
    for (let i = 0; i < 5; i++) {
      const bad = await req('/api/auth/login', {
        method: 'POST',
        body: { userId: 'cadet_long', password: 'WrongPassword1', portal: 'student' },
      });
      assert.equal(bad.status, 401);
    }
    const locked = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'cadet_long', password: 'Password123', portal: 'student' },
    });
    assert.equal(locked.status, 429);

    // Change password invalidates old token and activates new password
    const chg = await req('/api/auth/change-password', {
      method: 'POST',
      token: studentToken,
      body: {
        currentPassword: 'Password123',
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456',
      },
    });
    assert.equal(chg.status, 200);
    const newToken = chg.json.sessionToken;
    assert.ok(newToken && newToken !== studentToken);

    const oldCheck = await req('/api/app-state', { token: studentToken });
    assert.equal(oldCheck.status, 401);
    studentToken = newToken;

    // Logout
    const lo = await req('/api/auth/logout', { method: 'POST', token: studentToken });
    assert.equal(lo.status, 200);
    const afterLo = await req('/api/app-state', { token: studentToken });
    assert.equal(afterLo.status, 401);

    // Re-login with new password
    const reLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'cadet_alpha', password: 'NewPassword456', portal: 'student' },
    });
    assert.equal(reLogin.status, 200);
    studentToken = reLogin.json.sessionToken;

    // Forgot password generic 200
    const fp = await req('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'cadet@university.edu' },
    });
    assert.equal(fp.status, 200);
  });

  // 5. Admin Setup & Staff RBAC
  let adminToken = '';
  let organizerToken = '';

  await test('Initial Admin setup, lock after 1st admin, staff creation, RBAC checks', async () => {
    const setup = await req('/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Commander Erwin',
        userId: 'cmd_erwin',
        email: 'erwin@hq.edu',
        password: 'AdminPass123',
        confirmPassword: 'AdminPass123',
      },
    });
    assert.equal(setup.status, 201);
    assert.equal(setup.json.user.role, 'admin');
    adminToken = setup.json.sessionToken;

    // Second setup must be rejected
    const second = await req('/api/auth/setup-admin', {
      method: 'POST',
      body: {
        fullName: 'Fake Admin',
        userId: 'fake_admin',
        email: 'fake@hq.edu',
        password: 'AdminPass123',
        confirmPassword: 'AdminPass123',
      },
    });
    assert.equal(second.status, 403);

    // Admin cannot login via student portal
    const adminStudentPortal = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'cmd_erwin', password: 'AdminPass123', portal: 'student' },
    });
    assert.equal(adminStudentPortal.status, 403);

    // Student blocked from admin & staff APIs
    const stuUsers = await req('/api/admin/users', { token: studentToken });
    assert.equal(stuUsers.status, 403);
    const stuAnalytics = await req('/api/staff/analytics', { token: studentToken });
    assert.equal(stuAnalytics.status, 403);

    // Create organizer
    const org = await req('/api/admin/create-staff', {
      method: 'POST',
      token: adminToken,
      body: {
        fullName: 'Prof Hange',
        userId: 'prof_hange',
        email: 'hange@hq.edu',
        password: 'StaffPass123',
        role: 'organizer',
      },
    });
    assert.equal(org.status, 201);

    const orgLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { userId: 'prof_hange', password: 'StaffPass123', portal: 'staff' },
    });
    assert.equal(orgLogin.status, 200);
    organizerToken = orgLogin.json.sessionToken;

    // Users list & role change
    const usersList = await req('/api/admin/users', { token: adminToken });
    assert.equal(usersList.status, 200);
    const cadetRow = usersList.json.users.find((u) => u.userId === 'cadet_alpha');
    assert.ok(cadetRow);

    const promo = await req(`/api/admin/users/${cadetRow.id}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'organizer' },
    });
    assert.equal(promo.status, 200);
    const demote = await req(`/api/admin/users/${cadetRow.id}/role`, {
      method: 'PATCH',
      token: adminToken,
      body: { role: 'student' },
    });
    assert.equal(demote.status, 200);
  });

  // 6. App State, Catalog, Preferences, Contests & Batches
  await test('App state, 330+ problems filter/pagination, preferences, batches & contests', async () => {
    const state = await req('/api/app-state', { token: studentToken });
    assert.equal(state.status, 200);
    assert.ok(state.json.dailyQuestProblemId);

    const probsAll = await req('/api/problems?page=1&limit=20', { token: studentToken });
    assert.equal(probsAll.status, 200);
    assert.ok(probsAll.json.totalCount >= 330);

    const probsFiltered = await req('/api/problems?difficulty=Easy&search=Two+Sum', { token: studentToken });
    assert.equal(probsFiltered.status, 200);
    assert.ok(probsFiltered.json.items.some((p) => p.id === 'lc-1'));

    // Toggle bookmark & reducedMotion
    const bm = await req('/api/user/preferences', {
      method: 'POST',
      token: studentToken,
      body: { toggleBookmarkProblemId: 'lc-1', reducedMotion: true, currentStage: 1 },
    });
    assert.equal(bm.status, 200);
    assert.ok(bm.json.user.bookmarkedIds.includes('lc-1'));
    assert.equal(bm.json.user.reducedMotion, true);

    // Selecting locked stage rejected
    const lockedStage = await req('/api/user/preferences', {
      method: 'POST',
      token: studentToken,
      body: { currentStage: 5 },
    });
    assert.equal(lockedStage.status, 403);

    // Bookmarked filter
    const bmProbs = await req('/api/problems?bookmarked=true', { token: studentToken });
    assert.equal(bmProbs.status, 200);
    assert.ok(bmProbs.json.items.some((p) => p.id === 'lc-1'));

    // Batches & Contests
    const batch = await req('/api/batches', {
      method: 'POST',
      token: organizerToken,
      body: { name: 'SURVEY-2026', cohort: 'Fall 2026', topLanguage: 'cpp' },
    });
    assert.equal(batch.status, 201);

    const contest = await req('/api/contests', {
      method: 'POST',
      token: organizerToken,
      body: {
        title: 'Wall Maria Sprint',
        joinCode: 'MARIA26',
        durationMinutes: 60,
        problemIds: ['lc-1', 'lc-169'],
      },
    });
    assert.equal(contest.status, 201);
  });

  // 7. Judge V2 Sync, Async, SSE & Verified Submissions / Anti-Tamper
  let twoSumReceiptNonce = '';
  const twoSumPyCode =
    'class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, n in enumerate(nums):\n            if target - n in seen:\n                return [seen[target - n], i]\n            seen[n] = i\n        return []\n';

  await test('Sync Judge V2 (Python, C++20, JavaScript, WA, CE) & Submissions + Anti-Tamper Replay', async () => {
    const pyAccept = await req('/api/judge', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'python',
        isFullSubmit: true,
        code: twoSumPyCode,
      },
    });
    assert.equal(pyAccept.status, 200);
    assert.equal(pyAccept.json.finalVerdict, 'ACCEPTED');
    assert.ok(pyAccept.json.receiptNonce);
    twoSumReceiptNonce = pyAccept.json.receiptNonce;

    const cppAccept = await req('/api/judge', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'cpp',
        isFullSubmit: false,
        code: '#include <unordered_map>\nclass Solution {\npublic:\n  vector<int> twoSum(vector<int>& nums, int target) {\n    unordered_map<int,int> m;\n    for (int i=0;i<(int)nums.size();++i){\n      int d = target - nums[i];\n      if (m.contains(d)) return {m[d], i};\n      m[nums[i]] = i;\n    }\n    return {};\n  }\n};',
      },
    });
    assert.equal(cppAccept.status, 200);
    assert.equal(cppAccept.json.finalVerdict, 'ACCEPTED');

    const jsAccept = await req('/api/judge', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'javascript',
        isFullSubmit: false,
        code: 'var twoSum = function(nums, target) {\n  const m = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const d = target - nums[i];\n    if (m.has(d)) return [m.get(d), i];\n    m.set(nums[i], i);\n  }\n  return [];\n};',
      },
    });
    assert.equal(jsAccept.status, 200);
    assert.equal(jsAccept.json.finalVerdict, 'ACCEPTED');

    const wa = await req('/api/judge', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'python',
        isFullSubmit: true,
        code: 'class Solution:\n    def twoSum(self, nums, target):\n        return [0, 0]\n',
      },
    });
    assert.equal(wa.status, 200);
    assert.equal(wa.json.finalVerdict, 'WRONG_ANSWER');

    const ce = await req('/api/judge', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'python',
        isFullSubmit: false,
        code: 'class Solution:\n    def twoSum(self, nums, target)\n        return []\n',
      },
    });
    assert.equal(ce.status, 200);
    assert.equal(ce.json.finalVerdict, 'COMPILE_ERROR');

    // Submit verified receipt
    const sub = await req('/api/submissions', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'python',
        code: twoSumPyCode,
        gameMode: 'rescue',
        elapsedSec: 12,
        receiptNonce: twoSumReceiptNonce,
      },
    });
    assert.equal(sub.status, 201);
    assert.ok(sub.json.user.solvedIds.includes('lc-1'));
    assert.ok(sub.json.user.xp > 0);
    assert.ok(Array.isArray(sub.json.newlyUnlockedAchievements));

    // Single-use replay rejection
    const replay = await req('/api/submissions', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-1',
        language: 'python',
        code: twoSumPyCode,
        gameMode: 'rescue',
        receiptNonce: twoSumReceiptNonce,
      },
    });
    assert.equal(replay.status, 403);
  });

  await test('Async Judge Submit -> Poll Status & SSE Stream -> Leaderboard', async () => {
    const majPyCode =
      'class Solution:\n    def majorityElement(self, nums):\n        cand, cnt = 0, 0\n        for n in nums:\n            if cnt == 0:\n                cand = n\n            cnt += 1 if n == cand else -1\n        return cand\n';
    const enq = await req('/api/judge/submit', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-169',
        language: 'python',
        isFullSubmit: true,
        code: majPyCode,
      },
    });
    assert.equal(enq.status, 202);
    const jobId = enq.json.jobId;
    assert.ok(jobId);

    // Poll status
    let finalStatus = null;
    for (let i = 0; i < 60; i++) {
      const st = await req(`/api/judge/status/${jobId}`, { token: studentToken });
      assert.equal(st.status, 200);
      if (st.json.status === 'COMPLETED' || st.json.status === 'FAILED') {
        finalStatus = st.json;
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(finalStatus && finalStatus.status === 'COMPLETED');
    assert.equal(finalStatus.verdict, 'ACCEPTED');
    assert.ok(finalStatus.receiptNonce);

    // SSE stream check
    const enq2 = await req('/api/judge/submit', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-169',
        language: 'javascript',
        isFullSubmit: false,
        code: 'var majorityElement = function(nums) { let cand = 0, cnt = 0; for (const n of nums) { if (cnt === 0) cand = n; cnt += (n === cand ? 1 : -1); } return cand; };',
      },
    });
    assert.equal(enq2.status, 202);
    const sseRes = await fetch(`${BASE}/api/judge/stream/${enq2.json.jobId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(sseRes.status, 200);
    const sseText = await sseRes.text();
    assert.ok(sseText.includes('event: completed'));
    assert.ok(sseText.includes('ACCEPTED'));

    // Submit the async-verified jobId
    const sub2 = await req('/api/submissions', {
      method: 'POST',
      token: studentToken,
      body: {
        problemId: 'lc-169',
        language: 'python',
        code: majPyCode,
        gameMode: 'practice',
        jobId,
      },
    });
    assert.equal(sub2.status, 201);

    // Leaderboard tabs
    for (const tab of ['global', 'xp', 'rating', 'weekly', 'monthly']) {
      const lb = await req(`/api/leaderboard?tab=${tab}`, { token: studentToken });
      assert.equal(lb.status, 200);
      assert.ok(Array.isArray(lb.json.entries));
      if (tab === 'global') {
        assert.ok(lb.json.entries.some((r) => r.userId === 'cadet_alpha' && r.totalScore > 0));
      }
    }
  });

  // 8. Staff Studio, Custom Problems, Bulk Import, Eval Config, Stress Test, Analytics, Admin Judge Monitor
  await test('Staff Studio CRUD, Bulk Import, Eval Config, Stress Test, Analytics & Judge Monitor', async () => {
    const customPayload = {
      code: 'AOCTEST1',
      title: 'Sum Two Integers Custom',
      difficulty: 'Easy',
      topics: ['Math & Geometry'],
      statement: 'Given two integers a and b, return the exact integer sum a + b.',
      methodName: 'addTwo',
      params: [
        { name: 'a', type: 'int' },
        { name: 'b', type: 'int' },
      ],
      returnType: 'int',
      examples: [
        { input: 'a = 2, b = 3', output: '5' },
        { input: 'a = -1, b = 4', output: '3' },
      ],
      publicTestCases: [
        { args: [2, 3], expected: 5 },
        { args: [-1, 4], expected: 3 },
        { args: [0, 0], expected: 0 },
      ],
      hiddenTestCases: [
        { args: [-4, 9], expected: 5 },
        { args: [100, 250], expected: 350 },
        { args: [-10, -20], expected: -30 },
      ],
      referenceSolution: 'class Solution:\n    def addTwo(self, a, b):\n        return a + b\n',
    };

    const created = await req('/api/staff/problems', {
      method: 'POST',
      token: organizerToken,
      body: customPayload,
    });
    assert.equal(created.status, 201);
    const customId = created.json.problem.id;

    const toggled = await req(`/api/staff/problems/${customId}`, {
      method: 'PATCH',
      token: organizerToken,
      body: { isPublished: false },
    });
    assert.equal(toggled.status, 200);

    // Bulk import (1 valid + 1 invalid)
    const bulk = await req('/api/staff/problems/import', {
      method: 'POST',
      token: organizerToken,
      body: {
        problems: [
          {
            ...customPayload,
            code: 'AOCTEST2',
            title: 'Multiply Two Custom',
            methodName: 'mulTwo',
            publicTestCases: [
              { args: [3, 4], expected: 12 },
              { args: [0, 5], expected: 0 },
              { args: [-2, 3], expected: -6 },
            ],
            hiddenTestCases: [
              { args: [-2, 5], expected: -10 },
              { args: [7, 8], expected: 56 },
              { args: [-4, -5], expected: 20 },
            ],
            referenceSolution: 'class Solution:\n    def mulTwo(self, a, b):\n        return a * b\n',
          },
          { title: 'Invalid Broken', methodName: 'x' },
        ],
      },
    });
    assert.equal(bulk.status, 201);
    assert.equal(bulk.json.importedCount, 1);
    assert.equal(bulk.json.failedCount, 1);
    const bulkId = bulk.json.imported[0].id;

    // Eval config
    const cfgPatch = await req(`/api/staff/problem-config/${customId}`, {
      method: 'PATCH',
      token: organizerToken,
      body: {
        timeLimitMs: 1500,
        memoryLimitMb: 128,
        checkerType: 'token',
        partialScoringEnabled: true,
      },
    });
    assert.equal(cfgPatch.status, 200);
    const cfgGet = await req(`/api/staff/problem-config/${customId}`, { token: organizerToken });
    assert.equal(cfgGet.status, 200);
    assert.equal(cfgGet.json.config.timeLimitMs, 1500);

    // Differential stress test
    const stress = await req('/api/staff/stress-test', {
      method: 'POST',
      token: organizerToken,
      body: {
        problemId: 'lc-1',
        generatorCode: 'def generate(seed, rng, mode):\n    n = rng.randint(2, 6)\n    nums = [rng.randint(-10, 10) for _ in range(n)]\n    return [nums, nums[0] + nums[-1]]\n',
        candidateLanguage: 'python',
        candidateCode: 'class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, x in enumerate(nums):\n            if target - x in seen:\n                return [seen[target - x], i]\n            seen[x] = i\n        return []\n',
        count: 5,
      },
    });
    assert.equal(stress.status, 200);
    assert.equal(stress.json.passedCount, 5);

    // Staff analytics includes javascript & python
    const analytics = await req('/api/staff/analytics', { token: organizerToken });
    assert.equal(analytics.status, 200);
    assert.ok('javascript' in analytics.json.languageCounts);
    assert.ok(analytics.json.languageCounts.python >= 2);

    // Cleanup custom problems
    assert.equal((await req(`/api/staff/problems/${customId}`, { method: 'DELETE', token: organizerToken })).status, 200);
    assert.equal((await req(`/api/staff/problems/${bulkId}`, { method: 'DELETE', token: organizerToken })).status, 200);

    // Admin judge monitor
    const mon = await req('/api/admin/judge-monitor', { token: adminToken });
    assert.equal(mon.status, 200);
    assert.equal(mon.json.worker.status, 'ACTIVE');
    const pause = await req('/api/admin/judge-monitor', {
      method: 'POST',
      token: adminToken,
      body: { action: 'toggle_worker', enabled: false },
    });
    assert.equal(pause.status, 200);
    assert.equal(pause.json.worker.status, 'DISABLED');
    const resume = await req('/api/admin/judge-monitor', {
      method: 'POST',
      token: adminToken,
      body: { action: 'toggle_worker', enabled: true },
    });
    assert.equal(resume.status, 200);
    assert.equal(resume.json.worker.status, 'ACTIVE');
  });

  console.log(`\nALL ${passed} E2E TESTS PASSED!`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
