import React from 'react';
import {
  CheckCircle2,
  Flame,
  Heart,
  ShieldAlert,
  Skull,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { CodeDiagnostic, ScoreBreakdown, TestCaseResult, Verdict } from '../types';

interface StickmanStageProps {
  verdict: Verdict;
  results: TestCaseResult[];
  activeStep: number;
  lives: number;
  maxLives: number;
  compilerName?: string;
  diagnostics?: CodeDiagnostic[];
  compileError?: string;
  scoreBreakdown: ScoreBreakdown | null;
  lastFloatingEvent: { id: number; text: string; tone: 'good' | 'bad' } | null;
  shakeKey: number;
  onJumpToLine?: (line: number) => void;
}

const VERDICT_META: Record<
  Verdict,
  { label: string; sublabel: string; accent: string; icon: React.ReactNode }
> = {
  IDLE: {
    label: 'Hero Hanging Over Plasma Pit',
    sublabel: 'Pass each test case to reel your stickman UP to safety!',
    accent: 'text-[#22D3EE]',
    icon: <Zap className="w-4 h-4 text-[#FACC15]" />,
  },
  COMPILING: {
    label: 'Charging Blades & Compiling...',
    sublabel: 'Checking function signature & syntax in sandbox',
    accent: 'text-[#FACC15]',
    icon: <Flame className="w-4 h-4 text-[#FACC15]" />,
  },
  RUNNING: {
    label: 'Reeling Up — Attack In Progress!',
    sublabel: 'Every passed test case hoists your hero higher!',
    accent: 'text-[#22D3EE]',
    icon: <Zap className="w-4 h-4 text-[#22D3EE]" />,
  },
  ACCEPTED: {
    label: 'TITAN SLAIN — HERO RESCUED!',
    sublabel: 'All test cases cleared · Escaped onto the Victory Deck!',
    accent: 'text-[#34D399]',
    icon: <Trophy className="w-4 h-4 text-[#FACC15]" />,
  },
  WRONG_ANSWER: {
    label: 'ROPE SNAPPED — WRONG ANSWER!',
    sublabel: 'Output mismatch sliced the grapple cable!',
    accent: 'text-[#F43F8E]',
    icon: <Skull className="w-4 h-4 text-[#F43F8E]" />,
  },
  TIME_LIMIT_EXCEEDED: {
    label: 'ROPE OVERHEATED — TIME LIMIT EXCEEDED!',
    sublabel: 'Algorithm too slow on stress test — optimize complexity!',
    accent: 'text-[#FB923C]',
    icon: <Timer className="w-4 h-4 text-[#FB923C]" />,
  },
  RUNTIME_ERROR: {
    label: 'CABLE EXPLODED — RUNTIME ERROR!',
    sublabel: 'Unhandled exception crashed the grapple winch!',
    accent: 'text-[#F43F8E]',
    icon: <ShieldAlert className="w-4 h-4 text-[#F43F8E]" />,
  },
  COMPILE_ERROR: {
    label: 'GEAR JAMMED — COMPILE ERROR!',
    sublabel: 'Fix your function syntax before launching the attack',
    accent: 'text-[#F43F8E]',
    icon: <ShieldAlert className="w-4 h-4 text-[#F43F8E]" />,
  },
};

export const StickmanStage: React.FC<StickmanStageProps> = ({
  verdict,
  results,
  lives,
  maxLives,
  compilerName,
  diagnostics = [],
  compileError,
  scoreBreakdown,
  lastFloatingEvent,
  shakeKey,
  onJumpToLine,
}) => {
  const totalCases = Math.max(1, results.length);
  const passedCount = results.filter((r) => r.status === 'PASSED').length;
  const failedIndex = results.findIndex(
    (r) => r.status === 'FAILED' || r.status === 'TLE' || r.status === 'RE'
  );

  const isFailed =
    verdict === 'WRONG_ANSWER' ||
    verdict === 'TIME_LIMIT_EXCEEDED' ||
    verdict === 'RUNTIME_ERROR' ||
    verdict === 'COMPILE_ERROR';
  const isVictory = verdict === 'ACCEPTED';
  const isRunning = verdict === 'RUNNING' || verdict === 'COMPILING';

  // Progress ratio 0..1 drives how high the stickman is hoisted on the overhead grappling rope!
  const hoistRatio = Math.min(1, passedCount / totalCases);

  // Overhead rail sits at y = 34.
  // Hanging anchor moves horizontally slightly toward the Golden Victory Platform (x: 340 -> 630)
  // AND rope length shrinks from 118px (dangling right over plasma!) up to 30px (safe height!)
  const anchorX = isVictory ? 654 : 260 + Math.round(hoistRatio * 290);
  const ropeLength = isVictory
    ? 0
    : isFailed
    ? 28 // Snapped short dangling stub at top
    : Math.round(118 - hoistRatio * 74);

  // Stickman body Y position: hangs from end of rope, vaults onto platform on victory, drops into plasma on fail!
  const stickmanX = isVictory ? 672 : anchorX;
  const stickmanY = isVictory
    ? 92
    : isFailed
    ? verdict === 'COMPILE_ERROR'
      ? 150
      : 192
    : 34 + ropeLength + 24;

  const stickmanRotate = isFailed ? (verdict === 'COMPILE_ERROR' ? -22 : 112) : 0;

  // Dynamic hero mood / aura color based on how many test cases passed
  const heroStroke = isFailed
    ? '#F43F8E'
    : isVictory
    ? '#FACC15'
    : passedCount >= 4
    ? '#34D399'
    : passedCount >= 2
    ? '#22D3EE'
    : '#F8FAFC';

  const capeColor = isFailed
    ? '#9F1239'
    : isVictory
    ? '#FACC15'
    : passedCount >= 3
    ? '#10B981'
    : '#F43F8E';

  const meta = VERDICT_META[verdict];

  // Top beam test case crystal X positions
  const crystalXs = [108, 198, 288, 378, 468, 558];

  return (
    <div
      key={shakeKey}
      className={`rounded-2xl border-2 overflow-hidden shadow-2xl transition-colors duration-300 ${
        isVictory
          ? 'border-[#34D399] shadow-[#34D399]/20'
          : isFailed
          ? 'border-[#F43F8E] shadow-[#F43F8E]/20'
          : 'border-[#6D28D9]/70 shadow-[#8B5CF6]/15'
      } bg-[#130E29] ${isFailed && shakeKey > 0 ? 'animate-shake' : ''}`}
    >
      {/* Colorful Gaming HUD Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 border-b border-[#2D225A] bg-gradient-to-r from-[#1A1338] via-[#211647] to-[#1A1338]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#0E0B1E] border border-[#3B2E70] flex items-center justify-center shrink-0">
            {meta.icon}
          </div>
          <div className="min-w-0">
            <div className={`font-arcade text-xs sm:text-sm tracking-wide truncate ${meta.accent}`}>
              {meta.label}
            </div>
            <p className="text-xs text-[#C4B5FD] truncate">{meta.sublabel}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 shrink-0">
          {/* Combo Multiplier */}
          {passedCount > 0 && !isFailed && (
            <div className="font-arcade text-xs text-[#FACC15] tabular-nums">
              {passedCount}x COMBO
            </div>
          )}

          {/* Hearts / Lives HUD */}
          <div className="flex items-center gap-2" aria-label={`Lives ${lives} of ${maxLives}`}>
            <span className="text-xs font-mono text-[#E9D5FF] tabular-nums">
              HP {lives}/{maxLives}
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: maxLives }).map((_, idx) => {
                const filled = idx < lives;
                return (
                  <Heart
                    key={idx}
                    className={`w-4 h-4 transition-all duration-200 ${
                      filled
                        ? 'fill-[#F43F8E] text-[#F43F8E] scale-110 drop-shadow-[0_0_6px_rgba(244,63,142,0.7)]'
                        : 'text-[#3B2E70] scale-90'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Rescue Altitude % */}
          <div className="text-xs font-mono text-[#22D3EE] tabular-nums">
            HOIST {Math.round(hoistRatio * 100)}% · {passedCount}/{totalCases}
          </div>
        </div>
      </div>

      {/* Main Colorful Hanging Stickman Stage */}
      <div className="relative bg-gradient-to-b from-[#161036] via-[#1E1346] to-[#2B1038] px-3 pt-2 pb-1 select-none overflow-hidden">
        {/* Floating Event Callout (+1 LIFE / COMBO / ROPE SNAPPED) */}
        {lastFloatingEvent && (
          <div
            key={lastFloatingEvent.id}
            className={`animate-float-up pointer-events-none absolute top-4 right-6 z-20 font-arcade text-xs sm:text-sm px-3 py-1 rounded-lg border ${
              lastFloatingEvent.tone === 'good'
                ? 'bg-[#064E3B]/80 border-[#34D399] text-[#34D399]'
                : 'bg-[#881337]/85 border-[#F43F8E] text-[#FDA4AF]'
            }`}
          >
            {lastFloatingEvent.text}
          </div>
        )}

        <svg
          viewBox="0 0 780 232"
          className="relative z-10 w-full h-[210px] sm:h-[234px]"
          role="img"
          aria-label={`Attack on Code hanging stickman stage: ${meta.label}`}
        >
          <defs>
            <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#120C2E" />
              <stop offset="55%" stopColor="#241554" />
              <stop offset="100%" stopColor="#3B1045" />
            </linearGradient>
            <linearGradient id="beamGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="50%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#FACC15" />
            </linearGradient>
            <linearGradient id="plasmaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F43F8E" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#FB923C" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#9F1239" stopOpacity="1" />
            </linearGradient>
            <linearGradient id="victoryDeck" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#FACC15" />
            </linearGradient>
            <radialGradient id="heroAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isVictory ? '#FACC15' : '#22D3EE'} stopOpacity="0.55" />
              <stop offset="100%" stopColor={isVictory ? '#FACC15' : '#22D3EE'} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Twilight Gaming Sky Backdrop */}
          <rect x="0" y="0" width="780" height="232" fill="url(#skyGrad)" />

          {/* Colorful Arcade Spotlight Beams */}
          <polygon points="90,232 180,0 240,0 160,232" fill="#22D3EE" opacity="0.06" />
          <polygon points="410,232 490,0 560,0 470,232" fill="#F43F8E" opacity="0.07" />
          <polygon points="620,232 690,0 745,0 685,232" fill="#FACC15" opacity="0.08" />

          {/* Twinkling Starfield */}
          {[
            [45, 58], [135, 74], [228, 56], [330, 68], [442, 52], [534, 72], [610, 56], [738, 48],
          ].map(([sx, sy], i) => (
            <circle
              key={i}
              cx={sx}
              cy={sy}
              r={i % 2 === 0 ? 2 : 1.5}
              fill={i % 3 === 0 ? '#FACC15' : i % 3 === 1 ? '#22D3EE' : '#F472B6'}
              opacity="0.75"
            />
          ))}

          {/* Left Citadel Pillar & Support */}
          <rect x="0" y="22" width="44" height="176" fill="#1C1440" stroke="#4C1D95" strokeWidth="2" />
          <rect x="10" y="48" width="10" height="14" fill="#22D3EE" opacity="0.45" />
          <rect x="24" y="48" width="10" height="14" fill="#F43F8E" opacity="0.45" />
          <rect x="10" y="76" width="10" height="14" fill="#FACC15" opacity="0.45" />
          <rect x="24" y="76" width="10" height="14" fill="#34D399" opacity="0.45" />

          {/* Right Golden Victory Sanctuary Deck */}
          <g>
            <rect x="614" y="114" width="166" height="84" fill="#1B1342" stroke="#4C1D95" strokeWidth="2" />
            <rect x="606" y="104" width="174" height="14" rx="3" fill="url(#victoryDeck)" />
            <text
              x="694"
              y="136"
              textAnchor="middle"
              fill="#FACC15"
              fontSize="10"
              fontWeight="700"
              fontFamily="Silkscreen, monospace"
            >
              SAFE ZONE
            </text>
            <text
              x="694"
              y="152"
              textAnchor="middle"
              fill="#A7F3D0"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
            >
              VICTORY DECK
            </text>
            {/* Glowing Victory Flag */}
            <line x1="744" y1="104" x2="744" y2="56" stroke="#FACC15" strokeWidth="3" />
            <polygon
              points="744,56 772,66 744,76"
              fill={isVictory ? '#34D399' : '#F43F8E'}
            />
          </g>

          {/* Overhead Grappling Rail (Top Beam where Stickman hangs!) */}
          <rect x="28" y="20" width="668" height="14" rx="4" fill="#1E1B4B" stroke="url(#beamGrad)" strokeWidth="2.5" />
          {/* Progress Energy Bar inside Top Beam */}
          <rect
            x="32"
            y="24"
            width={Math.max(12, Math.round(hoistRatio * 660))}
            height="6"
            rx="3"
            fill={isFailed ? '#F43F8E' : isVictory ? '#34D399' : '#22D3EE'}
            style={{ transition: 'width 280ms ease' }}
          />

          {/* 6 Glowing Test Case Crystal Nodes mounted along the Overhead Beam */}
          {results.map((tc, idx) => {
            const cx = crystalXs[idx] || 108 + idx * 88;
            const passed = tc.status === 'PASSED';
            const running = tc.status === 'RUNNING';
            const failed = tc.status === 'FAILED' || tc.status === 'TLE' || tc.status === 'RE';

            const fill = passed
              ? '#34D399'
              : failed
              ? '#F43F8E'
              : running
              ? '#22D3EE'
              : '#312E81';
            const stroke = passed
              ? '#A7F3D0'
              : failed
              ? '#FDA4AF'
              : running
              ? '#FACC15'
              : '#6366F1';

            return (
              <g key={tc.testCaseId} transform={`translate(${cx}, 27)`}>
                {/* Diamond Crystal */}
                <polygon
                  points="0,-13 12,0 0,13 -12,0"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth="2"
                />
                <text
                  x="0"
                  y="3.5"
                  textAnchor="middle"
                  fill={passed || running ? '#0E0B1E' : '#F8FAFC'}
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {idx + 1}
                </text>
                <text
                  x="0"
                  y="-16"
                  textAnchor="middle"
                  fill={passed ? '#34D399' : failed ? '#FDA4AF' : '#C4B5FD'}
                  fontSize="8"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {passed ? 'OK' : failed ? tc.status : `TC${idx + 1}`}
                </text>
              </g>
            );
          })}

          {/* Bubbling Neon Plasma Hazard Pit at Bottom */}
          <g>
            <rect x="44" y="196" width="570" height="36" fill="url(#plasmaGrad)" />
            <g className="animate-plasma">
              <path
                d="M 20 198 Q 50 186 80 198 T 140 198 T 200 198 T 260 198 T 320 198 T 380 198 T 440 198 T 500 198 T 560 198 T 620 198 T 680 198 L 680 214 L 20 214 Z"
                fill="#F43F8E"
                opacity="0.7"
              />
              <path
                d="M 0 202 Q 30 192 60 202 T 120 202 T 180 202 T 240 202 T 300 202 T 360 202 T 420 202 T 480 202 T 540 202 T 600 202 T 660 202 L 660 220 L 0 220 Z"
                fill="#FB923C"
                opacity="0.55"
              />
            </g>
            <text
              x="325"
              y="222"
              textAnchor="middle"
              fill="#FFF1F2"
              fontSize="9"
              fontWeight="700"
              fontFamily="Silkscreen, monospace"
              opacity="0.85"
            >
              DANGER ZONE · BUG PLASMA PIT
            </text>
          </g>

          {/* Overhead Grapple Winch Trolley + Energy Rope */}
          {!isVictory && (
            <g
              style={{
                transform: `translateX(${anchorX}px)`,
                transition: 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {/* Winch Pulley */}
              <rect x="-14" y="26" width="28" height="12" rx="3" fill="#FACC15" stroke="#0E0B1E" strokeWidth="2" />
              <circle cx="0" cy="34" r="4" fill="#22D3EE" />

              {/* Hanging Rope (or snapped cable if failed!) */}
              {isFailed ? (
                <g>
                  <path
                    d="M 0 38 L -5 50 L 4 62 L -2 72"
                    fill="none"
                    stroke="#F43F8E"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  {/* Zap Lightning Bolt slicing the rope */}
                  <polygon
                    points="-14,54 4,54 -4,68 12,68 -8,92 -2,74 -14,74"
                    fill="#FACC15"
                  />
                </g>
              ) : (
                <line
                  x1="0"
                  y1="38"
                  x2="0"
                  y2={38 + ropeLength}
                  stroke={passedCount >= 4 ? '#34D399' : '#22D3EE'}
                  strokeWidth="3.5"
                  strokeDasharray={isRunning ? '6 3' : undefined}
                  style={{ transition: 'all 320ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              )}
            </g>
          )}

          {/* Splash rings when stickman drops into Plasma Pit */}
          {isFailed && verdict !== 'COMPILE_ERROR' && (
            <g transform={`translate(${stickmanX}, 196)`}>
              <ellipse cx="0" cy="4" rx="38" ry="8" fill="#FACC15" opacity="0.55" />
              <circle cx="-26" cy="-12" r="4" fill="#FB923C" />
              <circle cx="24" cy="-16" r="5" fill="#F43F8E" />
              <circle cx="0" cy="-22" r="3.5" fill="#FACC15" />
            </g>
          )}

          {/* Victory Fireworks & Confetti Burst */}
          {isVictory && (
            <g className="animate-confetti">
              <circle cx="622" cy="54" r="4" fill="#F43F8E" />
              <circle cx="654" cy="36" r="5" fill="#FACC15" />
              <circle cx="696" cy="44" r="4.5" fill="#22D3EE" />
              <circle cx="722" cy="64" r="4" fill="#34D399" />
              <rect x="636" y="64" width="6" height="6" fill="#A855F7" transform="rotate(20 636 64)" />
              <rect x="708" y="28" width="7" height="7" fill="#FB923C" transform="rotate(-15 708 28)" />
              <rect x="676" y="22" width="6" height="6" fill="#34D399" />
            </g>
          )}

          {/* THE HANGING STICKMAN HERO! */}
          <g
            style={{
              transform: `translate(${stickmanX}px, ${stickmanY}px) rotate(${stickmanRotate}deg)`,
              transition: 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <g
              className={
                isVictory
                  ? 'animate-victory-hop'
                  : isFailed
                  ? ''
                  : isRunning
                  ? 'animate-rope-swing-fast'
                  : 'animate-rope-swing'
              }
            >
              {/* Energy Shield Aura grows as test cases pass */}
              {(passedCount >= 2 || isVictory) && !isFailed && (
                <circle
                  cx="0"
                  cy="-4"
                  r={isVictory ? 34 : 22 + passedCount * 2}
                  fill="url(#heroAura)"
                />
              )}

              {/* Fluttering Scout Cape (Attack on Code signature look!) */}
              <polygon
                points={
                  isVictory
                    ? '0,-14 -22,6 -10,12 0,2'
                    : isFailed
                    ? '0,-14 -18,-4 -12,10 0,0'
                    : '0,-14 -18,4 -6,12 0,2'
                }
                fill={capeColor}
                opacity="0.9"
              />

              {/* Hands gripping the rope overhead when hanging! */}
              {!isVictory && !isFailed && (
                <>
                  <line x1="0" y1="-10" x2="-9" y2="-28" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="-10" x2="9" y2="-28" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                  <circle cx="0" cy="-29" r="4" fill="#FACC15" />
                </>
              )}

              {/* Victory raised arms */}
              {isVictory && (
                <>
                  <line x1="0" y1="-10" x2="-16" y2="-26" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="-10" x2="16" y2="-26" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
                </>
              )}

              {/* Flailing arms when rope snaps */}
              {isFailed && (
                <>
                  <line x1="0" y1="-10" x2="-18" y2="-18" stroke="#F43F8E" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="-10" x2="18" y2="-2" stroke="#F43F8E" strokeWidth="3.5" strokeLinecap="round" />
                </>
              )}

              {/* Head */}
              <circle
                cx="0"
                cy="-18"
                r="10.5"
                fill="#130E29"
                stroke={heroStroke}
                strokeWidth="3"
              />

              {/* Neon Headband */}
              <line x1="-10" y1="-21" x2="10" y2="-21" stroke="#FACC15" strokeWidth="3" />
              <line x1="9" y1="-21" x2="17" y2="-17" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />

              {/* Expressive Eyes based on state */}
              {isFailed ? (
                <g stroke="#F43F8E" strokeWidth="2">
                  <line x1="-5" y1="-19" x2="-2" y2="-16" />
                  <line x1="-2" y1="-19" x2="-5" y2="-16" />
                  <line x1="2" y1="-19" x2="5" y2="-16" />
                  <line x1="5" y1="-19" x2="2" y2="-16" />
                </g>
              ) : isVictory ? (
                <g fill="#34D399">
                  <circle cx="-3.5" cy="-17" r="2" />
                  <circle cx="3.5" cy="-17" r="2" />
                </g>
              ) : (
                <g fill={passedCount >= 3 ? '#34D399' : '#22D3EE'}>
                  <rect x="-5" y="-19" width="3" height="3.2" rx="1" />
                  <rect x="2" y="-19" width="3" height="3.2" rx="1" />
                </g>
              )}

              {/* Nervous sweat drop when hanging low at 0 passed */}
              {passedCount === 0 && !isFailed && !isVictory && (
                <circle cx="14" cy="-22" r="2.2" fill="#22D3EE" />
              )}

              {/* Torso */}
              <line
                x1="0"
                y1="-7"
                x2="0"
                y2="11"
                stroke={heroStroke}
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Legs — kicking dynamically as test cases pass! */}
              {isVictory ? (
                <>
                  <line x1="0" y1="11" x2="-10" y2="27" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="11" x2="10" y2="27" stroke="#FACC15" strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : isRunning || passedCount % 2 === 1 ? (
                <>
                  <line x1="0" y1="11" x2="-12" y2="24" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="11" x2="13" y2="21" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <line x1="0" y1="11" x2="-7" y2="27" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="0" y1="11" x2="7" y2="27" stroke={heroStroke} strokeWidth="3.5" strokeLinecap="round" />
                </>
              )}
            </g>
          </g>
        </svg>
      </div>

      {/* LeetCode-Style Structured Line Error Bar */}
      {(diagnostics.length > 0 || compileError) && (
        <div className="px-5 py-3 border-t border-[#F43F8E]/50 bg-[#4C0519]/65 font-mono text-xs text-[#FECDD3] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#FDA4AF]">
              {diagnostics[0]?.errorType || 'Compile Error'}
              {compilerName ? ` · ${compilerName}` : ''}
            </span>
            {diagnostics[0] && onJumpToLine && (
              <button
                type="button"
                onClick={() => onJumpToLine(diagnostics[0].line)}
                className="px-2.5 py-1 rounded bg-[#F43F8E] text-white text-[11px] font-bold hover:brightness-110"
              >
                Jump to Line {diagnostics[0].line}
                {diagnostics[0].column ? `:${diagnostics[0].column}` : ''}
              </button>
            )}
          </div>
          {diagnostics.length > 0 ? (
            <div className="space-y-1.5">
              {diagnostics.slice(0, 2).map((d, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div>
                    <span className="text-[#FACC15] font-semibold">
                      Line {d.line}
                      {d.column ? `, Col ${d.column}` : ''}:
                    </span>{' '}
                    <span>{d.message}</span>
                  </div>
                  {d.codeLine !== undefined && (
                    <pre className="text-[11px] bg-[#1A0510] border border-[#F43F8E]/30 rounded px-3 py-1.5 overflow-x-auto text-[#F8FAFC]">
                      {`${String(d.line).padStart(3, ' ')} | ${d.codeLine}`}
                      {d.caret ? `\n    | ${d.caret}` : ''}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div>{compileError}</div>
          )}
        </div>
      )}

      {/* Failed Test Case Diagnostic Callout */}
      {diagnostics.length === 0 && !compileError && failedIndex >= 0 && results[failedIndex]?.actualOutput && (
        <div className="px-5 py-2.5 border-t border-[#F43F8E]/40 bg-[#4C0519]/40 font-mono text-xs text-[#FECDD3] flex flex-wrap items-center justify-between gap-2">
          <span>
            Stopped at <strong>{results[failedIndex].label}</strong>: Output{' '}
            <span className="text-[#FDA4AF]">{results[failedIndex].actualOutput}</span>
          </span>
          {!results[failedIndex].isHidden && results[failedIndex].expectedOutput && (
            <span className="text-[#34D399]">
              Expected: {results[failedIndex].expectedOutput}
            </span>
          )}
        </div>
      )}

      {/* Victory Score & XP Breakdown Strip */}
      {scoreBreakdown && verdict === 'ACCEPTED' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 px-5 py-3 border-t border-[#34D399]/40 bg-gradient-to-r from-[#064E3B]/40 via-[#171236] to-[#422006]/40 text-xs font-mono tabular-nums">
          <div>
            <div className="text-[#A7F3D0]">XP Earned</div>
            <div className="text-[#FACC15] font-bold mt-0.5">+{scoreBreakdown.xpEarned} XP</div>
          </div>
          <div>
            <div className="text-[#A7F3D0]">Rating Gain</div>
            <div className="text-[#22D3EE] font-bold mt-0.5">+{scoreBreakdown.ratingDelta} ELO</div>
          </div>
          <div>
            <div className="text-[#A7F3D0]">Runtime Bonus</div>
            <div className="text-[#34D399] font-bold mt-0.5">+{scoreBreakdown.runtimeBonus}</div>
          </div>
          <div>
            <div className="text-[#A7F3D0]">Complexity ({scoreBreakdown.detectedComplexity})</div>
            <div className="text-[#C084FC] font-bold mt-0.5">+{scoreBreakdown.complexityBonus}</div>
          </div>
          <div>
            <div className="text-[#FDE68A] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
              <span>Total Score</span>
            </div>
            <div className="font-arcade text-sm text-[#FACC15] mt-0.5">
              +{scoreBreakdown.totalScore} PTS
            </div>
          </div>
        </div>
      )}

      {/* Live 6-Test-Case Status Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border-t border-[#2D225A] divide-x divide-[#261D4D] bg-[#100C24]">
        {results.map((r, i) => {
          const isPass = r.status === 'PASSED';
          const isBad = r.status === 'FAILED' || r.status === 'TLE' || r.status === 'RE';
          const isRun = r.status === 'RUNNING';
          return (
            <div key={r.testCaseId} className="px-3.5 py-2 text-xs">
              <div className="flex items-center justify-between gap-1 font-mono">
                <span className="text-[#E9D5FF] font-semibold">Case {i + 1}</span>
                <span
                  className={
                    isPass
                      ? 'text-[#34D399] flex items-center gap-1 font-semibold'
                      : isBad
                      ? 'text-[#F43F8E] font-semibold'
                      : isRun
                      ? 'text-[#22D3EE] font-semibold'
                      : 'text-[#64748B]'
                  }
                >
                  {isPass && <CheckCircle2 className="w-3 h-3" />}
                  {r.status === 'PENDING'
                    ? 'Ready'
                    : r.status === 'RUNNING'
                    ? 'Testing'
                    : r.status === 'PASSED'
                    ? 'Pass'
                    : r.status}
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#94A3B8] mt-0.5 truncate tabular-nums">
                {r.runtimeMs
                  ? `${r.runtimeMs}ms · ${Math.round(((r.memoryKb || 0) / 1024) * 10) / 10}MB`
                  : r.isHidden
                  ? 'Hidden Boss Case'
                  : 'Public Sample'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
