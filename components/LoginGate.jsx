'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Flame,
  GraduationCap,
  KeyRound,
  LogIn,
  Mail,
  Shield,
  ShieldCheck,
  Swords,
  Trophy,
  UserPlus,
  Zap,
} from 'lucide-react';
import { apiRequest, checkPasswordStrength } from '@/lib/client/apiClient.js';
import { getGoogleSignInIdToken } from '@/lib/client/googleAuth.js';

export function LoginGate({
  adminSetupAvailable,
  bootstrapSecretRequired,
  emailResetConfigured,
  initialResetToken,
  onAuthenticated,
  onClearResetToken,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [portal, setPortal] = useState('student');
  const [screen, setScreen] = useState(initialResetToken ? 'reset' : 'login');

  // Login fields
  const [loginUserId, setLoginUserId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Registration & Admin Setup fields
  const [fullName, setFullName] = useState('');
  const [regUserId, setRegUserId] = useState('');
  const [email, setEmail] = useState('');
  const [batchName, setBatchName] = useState('SCOUT-2026');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [bootstrapSecret, setBootstrapSecret] = useState('');

  // Forgot & Reset Password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setScreen('reset');
    }
  }, [initialResetToken]);

  const regStrength = checkPasswordStrength(regPassword);
  const resetStrength = checkPasswordStrength(newPassword);

  const switchScreen = (next) => {
    setError(null);
    setNotice(null);
    setScreen(next);
  };

  const handlePortalSwitch = (nextPortal) => {
    setPortal(nextPortal);
    setError(null);
    setNotice(null);
    if (screen === 'register' && nextPortal === 'staff') {
      setScreen('login');
    }
    if (screen === 'setup-admin' && nextPortal === 'student') {
      setScreen('login');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!loginUserId.trim() || !loginPassword) {
      setError('Please enter both your User ID (or email) and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: {
          userId: loginUserId.trim(),
          password: loginPassword,
          portal,
          rememberMe,
        },
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const idToken = await getGoogleSignInIdToken();
      const res = await apiRequest('/api/auth/google', {
        method: 'POST',
        body: {
          idToken,
          portal,
          rememberMe,
        },
      });
      onAuthenticated(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Google Sign-In popup was closed.');
      } else if (msg.includes('unauthorized-domain')) {
        setError(
          'Google Sign-In popup is not authorized on this preview domain. Please sign in or register with User ID & password below.'
        );
      } else if (msg.includes('popup-blocked')) {
        setError(
          'Browser blocked the Google Sign-In popup. Please allow popups or sign in with User ID & password.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9_-]{3,32}$/.test(regUserId.trim())) {
      setError('User ID must be 3–32 characters using only letters, numbers, underscores, or hyphens.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!regStrength.valid) {
      setError('Please choose a stronger password meeting all checklist items.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = screen === 'setup-admin' ? '/api/auth/setup-admin' : '/api/auth/register';
      const payload =
        screen === 'setup-admin'
          ? {
              fullName: fullName.trim(),
              userId: regUserId.trim(),
              email: email.trim(),
              password: regPassword,
              confirmPassword,
              bootstrapSecret: bootstrapSecret || undefined,
            }
          : {
              fullName: fullName.trim(),
              userId: regUserId.trim(),
              email: email.trim(),
              batchName: batchName.trim() || 'SCOUT-2026',
              password: regPassword,
              confirmPassword,
            };

      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: payload,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(forgotEmail.trim())) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email: forgotEmail.trim() },
      });
      setNotice(res.message);
      setForgotEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!resetToken.trim()) {
      setError('Reset token is missing. Please open the link from your email.');
      return;
    }
    if (!resetStrength.valid) {
      setError('New password must satisfy every strength requirement.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: {
          token: resetToken.trim(),
          newPassword,
          confirmPassword: confirmNewPassword,
        },
      });
      onClearResetToken();
      setResetToken('');
      setNewPassword('');
      setConfirmNewPassword('');
      setScreen('login');
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E0B1E] text-white flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#F43F8E]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#22D3EE]/20 blur-3xl" />

      <div className="relative z-10 max-w-5xl w-full rounded-3xl border-2 border-[#6D28D9]/70 bg-[#161130] overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Visual Showcase */}
        <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-[600px] overflow-hidden bg-[#120D28]">
          {!imgFailed ? (
            <img
              src="/images/attack_on_code_arena_1796970383843.jpg"
              alt="Attack on Code esports battle stage"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#3B0764] via-[#831843] to-[#0E7490]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E0B1E] via-[#0E0B1E]/70 to-transparent" />
          <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end space-y-4">
            <div className="font-arcade text-[11px] text-[#FACC15] tracking-widest">
              SEASON 2026 · 330+ CODING BOSSES
            </div>
            <h1 className="font-arcade text-2xl text-white leading-snug">ATTACK ON CODE</h1>
            <p className="text-xs sm:text-sm text-[#E2E8F0] leading-relaxed">
              Compile real Python, C++, C, and Java code. Every passing test case hoists your
              hanging stickman higher out of the plasma pit.
            </p>
            <div className="space-y-2 pt-2 border-t border-white/10">
              {[
                {
                  icon: <Zap className="w-3.5 h-3.5 text-[#22D3EE]" />,
                  text: 'Real server-side compilers with exact line/column errors',
                },
                {
                  icon: <Flame className="w-3.5 h-3.5 text-[#F43F8E]" />,
                  text: 'Separate Student Arena & Staff/Admin Contest Portals',
                },
                {
                  icon: <Trophy className="w-3.5 h-3.5 text-[#FACC15]" />,
                  text: 'Live PostgreSQL leaderboards & role-protected contests',
                },
              ].map((item, i) => (
                <div key={i} className="flex items-center gap-2 text-[11px] text-[#CBD5E1]">
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Authentication Workspace */}
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
          {(screen === 'login' || screen === 'register' || screen === 'setup-admin') && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#0E0B1E] border border-[#2E235C]">
              <button
                type="button"
                onClick={() => handlePortalSwitch('student')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  portal === 'student'
                    ? 'bg-gradient-to-r from-[#22D3EE] to-[#6366F1] text-[#0E0B1E] shadow-lg'
                    : 'text-[#C4B5FD] hover:text-white'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                <span>Student Portal</span>
              </button>
              <button
                type="button"
                onClick={() => handlePortalSwitch('staff')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  portal === 'staff'
                    ? 'bg-gradient-to-r from-[#F43F8E] to-[#FACC15] text-[#0E0B1E] shadow-lg'
                    : 'text-[#C4B5FD] hover:text-white'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>Staff & Admin Portal</span>
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-[#4C0519]/75 border border-[#F43F8E]/60 text-xs text-[#FECDD3]">
              {error}
            </div>
          )}
          {notice && (
            <div role="status" className="p-3 rounded-xl bg-[#064E3B]/65 border border-[#34D399]/60 text-xs text-[#A7F3D0]">
              {notice}
            </div>
          )}

          {screen === 'login' && (
            <form onSubmit={handleLogin} noValidate className="space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#22D3EE]">
                  <Swords className="w-3.5 h-3.5 text-[#F43F8E]" />
                  <span>
                    {portal === 'student' ? 'STUDENT ARENA LOGIN' : 'ORGANIZER & ADMIN LOGIN'}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mt-1">
                  {portal === 'student' ? 'Sign in as Student' : 'Sign in to Staff Command'}
                </h2>
                <p className="text-xs text-[#A78BFA] mt-0.5">
                  {portal === 'student'
                    ? 'Use your unique Student User ID and password to enter contests and solve challenges.'
                    : 'Authorized Organizers and Admins only. Manage contests, squads, and user roles.'}
                </p>
              </div>

              <div>
                <label htmlFor="login-userid" className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                  User ID or Email
                </label>
                <input
                  id="login-userid"
                  type="text"
                  value={loginUserId}
                  onChange={(e) => setLoginUserId(e.target.value)}
                  placeholder={portal === 'student' ? 'e.g. arjun_dev or you@university.edu' : 'e.g. prof_sharma'}
                  autoComplete="username"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm font-mono text-white placeholder-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showLoginPass ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white placeholder-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A78BFA] hover:text-white"
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#322764] bg-[#0E0B1E] accent-[#22D3EE]"
                  />
                  <span>Remember me (14 days)</span>
                </label>

                <button
                  type="button"
                  onClick={() => switchScreen('forgot')}
                  className="text-[#22D3EE] hover:text-[#67E8F9] font-medium"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-60 arcade-press ${
                  portal === 'student'
                    ? 'bg-gradient-to-r from-[#22D3EE] via-[#6366F1] to-[#A855F7] text-white'
                    : 'bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#FACC15] text-white'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Verifying Credentials...'
                    : portal === 'student'
                    ? 'Login to Student Arena'
                    : 'Login to Staff Studio'}
                </span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#2E235C]" />
                <span className="shrink mx-3 text-[11px] font-mono text-[#94A3B8]">OR</span>
                <div className="flex-grow border-t border-[#2E235C]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0E0B1E] border border-[#3B2F78] hover:border-[#22D3EE] text-white font-semibold text-xs flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 arcade-press"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                  />
                </svg>
                <span>
                  {portal === 'student'
                    ? 'Continue with Google (Student)'
                    : 'Continue with Google (Staff / Admin)'}
                </span>
              </button>

              {portal === 'student' ? (
                <div className="text-center text-xs text-[#C4B5FD] pt-1">
                  New to Attack on Code?{' '}
                  <button
                    type="button"
                    onClick={() => switchScreen('register')}
                    className="text-[#22D3EE] hover:underline font-bold"
                  >
                    Register Student Account
                  </button>
                </div>
              ) : (
                <div className="pt-1 space-y-2 text-center">
                  {adminSetupAvailable ? (
                    <button
                      type="button"
                      onClick={() => switchScreen('setup-admin')}
                      className="w-full py-2.5 px-4 rounded-xl border border-[#FACC15]/60 bg-[#FACC15]/10 text-xs font-bold text-[#FACC15] hover:bg-[#FACC15]/20 transition-colors"
                    >
                      First-Time Setup: Claim Initial Admin Account
                    </button>
                  ) : (
                    <p className="text-[11px] text-[#94A3B8]">
                      Organizer and Admin accounts are provisioned by an existing Admin inside Staff
                      Studio.
                    </p>
                  )}
                </div>
              )}
            </form>
          )}

          {(screen === 'register' || screen === 'setup-admin') && (
            <form onSubmit={handleRegister} noValidate className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#FACC15]">
                    {screen === 'setup-admin' ? (
                      <Shield className="w-3.5 h-3.5 text-[#F43F8E]" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5 text-[#22D3EE]" />
                    )}
                    <span>
                      {screen === 'setup-admin'
                        ? 'ONE-TIME ADMIN INITIALIZATION'
                        : 'NEW STUDENT REGISTRATION'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">
                    {screen === 'setup-admin'
                      ? 'Create Initial Admin Account'
                      : 'Create Your Student Account'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => switchScreen('login')}
                  className="text-xs text-[#22D3EE] hover:underline inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Login</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                    Unique User ID
                  </label>
                  <input
                    type="text"
                    value={regUserId}
                    onChange={(e) => setRegUserId(e.target.value)}
                    placeholder={screen === 'setup-admin' ? 'admin_hq' : 'alex_coder'}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                  <p className="text-[10px] text-[#94A3B8] mt-1">
                    3–32 chars: letters, numbers, _ or -
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                </div>
                {screen === 'register' ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                      Student Squad / Batch
                    </label>
                    <input
                      type="text"
                      value={batchName}
                      onChange={(e) => setBatchName(e.target.value)}
                      placeholder="SCOUT-2026"
                      className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm font-mono text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                ) : bootstrapSecretRequired ? (
                  <div>
                    <label className="block text-xs font-semibold text-[#FACC15] mb-1">
                      Admin Setup Passcode
                    </label>
                    <input
                      type="password"
                      value={bootstrapSecret}
                      onChange={(e) => setBootstrapSecret(e.target.value)}
                      placeholder="Configured server passcode"
                      required
                      className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#FACC15]/50 text-sm text-white focus:outline-none focus:border-[#FACC15]"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-1 text-[11px] text-[#FACC15]">
                    Locks permanently after the first Admin is created.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showRegPass ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="8+ chars, letters & numbers"
                      autoComplete="new-password"
                      required
                      className="w-full pl-3 pr-9 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPass((v) => !v)}
                      aria-label={showRegPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A78BFA] hover:text-white"
                    >
                      {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                    Confirm Password
                  </label>
                  <input
                    type={showRegPass ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-0.5">
                {regStrength.checks.map((c) => (
                  <div
                    key={c.label}
                    className={`text-[11px] flex items-center gap-1 ${
                      c.met ? 'text-[#34D399]' : 'text-[#94A3B8]'
                    }`}
                  >
                    <Check className={`w-3 h-3 shrink-0 ${c.met ? 'opacity-100' : 'opacity-30'}`} />
                    <span className="truncate">{c.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#22D3EE] hover:brightness-110 text-white font-bold text-sm shadow-lg disabled:opacity-60 arcade-press"
              >
                {loading
                  ? 'Creating Account...'
                  : screen === 'setup-admin'
                  ? 'Initialize Admin Account'
                  : 'Create Student Account'}
              </button>
            </form>
          )}

          {screen === 'forgot' && (
            <form onSubmit={handleForgotPassword} noValidate className="space-y-4">
              <button
                type="button"
                onClick={() => switchScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs text-[#22D3EE] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </button>

              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#FACC15]">
                  <Mail className="w-3.5 h-3.5" />
                  <span>SECURE PASSWORD RECOVERY</span>
                </div>
                <h2 className="text-xl font-bold text-white mt-1">Reset Forgotten Password</h2>
                <p className="text-xs text-[#A78BFA] mt-1">
                  Enter your registered email address. If an account matches, we will email a
                  single-use reset link valid for 30 minutes.
                </p>
              </div>

              {!emailResetConfigured && (
                <div className="p-3 rounded-xl bg-[#422006]/50 border border-[#FACC15]/40 text-[11px] text-[#FEF08A]">
                  Email delivery requires configuring <code>RESEND_API_KEY</code> or{' '}
                  <code>SMTP_HOST</code>/<code>SMTP_USER</code>/<code>SMTP_PASS</code> in server
                  environment secrets.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="you@university.edu"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#22D3EE] to-[#A855F7] text-white font-bold text-sm disabled:opacity-60 arcade-press"
              >
                {loading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
              </button>
            </form>
          )}

          {screen === 'reset' && (
            <form onSubmit={handleResetPassword} noValidate className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  onClearResetToken();
                  switchScreen('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[#22D3EE] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </button>

              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#34D399]">
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>SET NEW PASSWORD</span>
                </div>
                <h2 className="text-xl font-bold text-white mt-1">Choose a New Password</h2>
                <p className="text-xs text-[#A78BFA] mt-1">
                  This reset link is single-use and will sign out all existing sessions once
                  completed.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showResetPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A78BFA] hover:text-white"
                  >
                    {showResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {resetStrength.checks.map((c) => (
                    <div
                      key={c.label}
                      className={`text-[11px] flex items-center gap-1 ${
                        c.met ? 'text-[#34D399]' : 'text-[#94A3B8]'
                      }`}
                    >
                      <Check className={`w-3 h-3 ${c.met ? 'opacity-100' : 'opacity-30'}`} />
                      <span>{c.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#E9D5FF] mb-1">
                  Confirm New Password
                </label>
                <input
                  type={showResetPass ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E0B1E] border border-[#322764] text-sm text-white focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-[#34D399] to-[#22D3EE] text-[#0E0B1E] font-bold text-sm disabled:opacity-60 arcade-press"
              >
                {loading ? 'Resetting Password...' : 'Confirm New Password'}
              </button>
            </form>
          )}

          <div className="flex items-center justify-center gap-2 text-[11px] text-[#94A3B8] pt-2 border-t border-[#251C4D]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span>
              Salted scrypt password hashing · HttpOnly session cookies · Server-enforced RBAC
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function mapAuthUserToProfile(u) {
  return {
    id: u.id,
    uid: u.userId,
    userId: u.userId,
    email: u.email,
    displayName: u.fullName,
    handle: u.userId,
    role: u.role,
    batchName: u.batchName,
    preferredLanguage: u.preferredLanguage || 'python',
    rating: Number(u.rating) || 1200,
    xp: Number(u.xp) || 0,
    streak: Number(u.streak) || 1,
    solvedIds: Array.isArray(u.solvedIds) ? u.solvedIds : [],
    livesEarned: Number(u.livesEarned) || 0,
    totalScore: Number(u.totalScore) || 0,
    avgRuntimeMs: Number(u.avgRuntimeMs) || 0,
    currentStage: Number(u.currentStage) || 1,
    unlockedStages:
      Array.isArray(u.unlockedStages) && u.unlockedStages.length > 0 ? u.unlockedStages : [1],
    comboStreak: Number(u.comboStreak) || 0,
    bestCombo: Number(u.bestCombo) || 0,
    survivalBest: Number(u.survivalBest) || 0,
    timeAttackBest: Number(u.timeAttackBest) || 0,
    bossesDefeated: Number(u.bossesDefeated) || 0,
    achievements: Array.isArray(u.achievements) ? u.achievements : [],
    dailyQuestDate: u.dailyQuestDate || '',
    dailyMissions: u.dailyMissions || {},
    weeklyChallenge: u.weeklyChallenge || {},
    bookmarkedIds: Array.isArray(u.bookmarkedIds) ? u.bookmarkedIds : [],
    topicProgress: u.topicProgress || {},
    dailyActivity: u.dailyActivity || {},
    personalBests: u.personalBests || {},
    reducedMotion: Boolean(u.reducedMotion),
    lastActiveDate: u.lastActiveDate || '',
  };
}
