import React, { useState } from 'react';
import { Flame, LogIn, ShieldCheck, Swords, Trophy, Zap } from 'lucide-react';

interface LoginGateProps {
  onSignInWithGoogle: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  onSignInWithGoogle,
  loading,
  error,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#0E0B1E] text-white flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      {/* Subtle colorful gaming corner spotlights */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#F43F8E]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#22D3EE]/20 blur-3xl" />

      <div className="relative z-10 max-w-4xl w-full rounded-3xl border-2 border-[#6D28D9]/70 bg-[#161130] overflow-hidden shadow-2xl grid grid-cols-1 lg:grid-cols-12">
        {/* Left Visual Showcase */}
        <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[500px] overflow-hidden bg-[#120D28]">
          {!imgFailed ? (
            <img
              src="/src/assets/images/attack_on_code_arena_1796970383843.jpg"
              alt="Attack on Code esports battle stage"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#3B0764] via-[#831843] to-[#0E7490]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E0B1E] via-[#0E0B1E]/55 to-transparent" />
          <div className="absolute inset-0 p-6 sm:p-8 flex flex-col justify-end space-y-3">
            <div className="font-arcade text-xs text-[#FACC15] tracking-widest">
              SEASON 2026 · 150 CODING BOSSES
            </div>
            <h1 className="font-arcade text-2xl sm:text-3xl text-white leading-snug">
              ATTACK ON CODE
            </h1>
            <p className="text-sm text-[#E2E8F0] leading-relaxed">
              Type function-oriented code in Python, C++, Java, or C. Every passing test case hoists
              your hanging stickman higher to escape the plasma pit!
            </p>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-[#22D3EE]">
              <Swords className="w-4 h-4 text-[#F43F8E]" />
              <span>PLAYER LOGIN REQUIRED</span>
            </div>
            <h2 className="text-2xl font-bold text-white">
              Enter the Coding Arena
            </h2>
            <p className="text-sm text-[#C4B5FD] leading-relaxed">
              Sign in with your Google account to save your personal solved problems, earn XP &
              rating tiers, keep your daily battle streak, and compete on the live leaderboard.
            </p>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: <Zap className="w-4 h-4 text-[#22D3EE]" />,
                  text: '150 LeetCode-style function challenges with concrete test cases',
                },
                {
                  icon: <Flame className="w-4 h-4 text-[#F43F8E]" />,
                  text: 'Animated hanging stickman rescue stage synced to every test case',
                },
                {
                  icon: <Trophy className="w-4 h-4 text-[#FACC15]" />,
                  text: 'User-specific rating, submission history & live class leaderboards',
                },
              ].map((feat, idx) => (
                <div key={idx} className="flex items-start gap-3 text-xs text-[#E2E8F0]">
                  <div className="mt-0.5 shrink-0">{feat.icon}</div>
                  <span>{feat.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-[#4C0519]/70 border border-[#F43F8E]/60 text-xs text-[#FECDD3]">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={onSignInWithGoogle}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#F43F8E] via-[#A855F7] to-[#22D3EE] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-xl shadow-[#A855F7]/25 transition-all disabled:opacity-60 arcade-press"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Connecting to Arena...' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center justify-center gap-2 text-[11px] text-[#94A3B8]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
              <span>Your progress, rating, and submissions sync privately to your account.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
