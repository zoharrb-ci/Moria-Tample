import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import { STATIONS } from '../data/content';

interface TopBarProps {
  completedStations: [boolean, boolean, boolean, boolean];
  riddlesSolvedCount: number;
  gateUnlocked: boolean;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TopBar({
  completedStations,
  riddlesSolvedCount,
  gateUnlocked,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const codeDisplay = STATIONS.map((st, i) => (completedStations[i] ? st.codeChar : '·')).join(' ');

  return (
    <header className="no-print fixed inset-x-0 top-0 z-20 px-4 py-3 pointer-events-none">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Zone 1: Clean single-line brand wordmark */}
        <div className="hud-surface pointer-events-auto rounded-xl px-4 py-2 flex items-center gap-3 shrink-0">
          <span className="font-display text-base sm:text-lg font-bold text-[#f8f3e8] whitespace-nowrap">
            מכל קצוות הלב אל ההר
          </span>
        </div>

        {/* Zone 2: Collected rings & Bloom progress */}
        <div className="hidden md:flex hud-surface pointer-events-auto rounded-xl px-4 py-2 items-center gap-4 text-xs text-stone-200 whitespace-nowrap shrink-0">
          <div className="flex items-center gap-2">
            {STATIONS.map((st, i) => (
              <span
                key={st.id}
                title={`${st.ringName} (${completedStations[i] ? 'הושלם' : 'ממתין'})`}
                className="w-3.5 h-3.5 rounded-full border border-white/30 transition-colors"
                style={{
                  backgroundColor: completedStations[i] ? st.hex : 'rgba(255,255,255,0.08)',
                }}
                aria-label={`${st.ringName}: ${completedStations[i] ? 'נאסף' : 'טרם נאסף'}`}
              />
            ))}
          </div>
          <span className="text-stone-500" aria-hidden="true">·</span>
          <span className="tabular-nums">
            צופן: <strong className="text-amber-300 tracking-wider">{codeDisplay}</strong>
          </span>
          <span className="text-stone-500" aria-hidden="true">·</span>
          <span className="tabular-nums">
            חידות: <strong className="text-stone-100">{riddlesSolvedCount}/8</strong>
          </span>
          {gateUnlocked && (
            <>
              <span className="text-stone-500" aria-hidden="true">·</span>
              <span className="text-emerald-300 font-semibold">שער פתוח</span>
            </>
          )}
        </div>

        {/* Zone 3: Auth action */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="hud-surface hover:bg-slate-800/95 rounded-xl px-3.5 py-2 text-xs font-medium text-stone-200 flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              title="יציאה מהחשבון"
            >
              {isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />}
              <span className="max-w-[110px] truncate">{user.displayName || user.email}</span>
              <LogOut className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="hud-surface hover:bg-slate-800/95 rounded-xl px-3.5 py-2 text-xs font-medium text-amber-200 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>התחברות</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
