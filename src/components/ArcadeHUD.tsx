import { Clock, Hand, Heart, Lightbulb, Lock, RotateCcw, X } from 'lucide-react';
import { STATIONS } from '../data/content';
import type { ArcadeSnapshot } from '../three/TempleWorldEngine';

interface ArcadeHUDProps {
  stationId: number;
  snapshot: ArcadeSnapshot;
  onHoldStone: (active: boolean) => void;
  onLockLayer: () => void;
  onReplaySimon: () => void;
  onSimonPad: (idx: number) => void;
  onRestart: () => void;
  onExit: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function ArcadeHUD({
  stationId,
  snapshot,
  onHoldStone,
  onLockLayer,
  onReplaySimon,
  onSimonPad,
  onRestart,
  onExit,
}: ArcadeHUDProps) {
  const st = STATIONS[stationId];
  if (!st) return null;

  const lowTime = snapshot.timeLeft <= 20;
  const lowStability = snapshot.stability <= 30;
  const showStability = stationId === 0 || stationId === 2 || stationId === 3;
  const stabilityLabel =
    stationId === 0 ? 'יציבות אבן השתייה' : stationId === 2 ? 'שיווי משקל' : 'מד תהודה וסנכרון';

  return (
    <div className="no-print fixed inset-x-0 top-14 sm:top-16 z-30 flex justify-center px-3 pointer-events-none">
      <div
        className={`hud-surface-strong pointer-events-auto max-w-xl w-full rounded-2xl p-4 shadow-2xl text-center space-y-2.5 border transition-colors ${
          snapshot.strikeFlash ? 'border-rose-500 ring-2 ring-rose-500/40' : 'hairline-divider'
        }`}
      >
        {/* Top row: Exit + Title + Restart */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border hairline-divider hover:bg-white/10 text-xs text-stone-200 cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>חזרה לעולם</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              title="התחלה מחדש"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border hairline-divider hover:bg-white/10 text-xs text-amber-200 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">מחדש</span>
            </button>
          </div>

          <div className="text-right">
            <div className="font-display text-sm sm:text-base font-bold text-amber-300 leading-tight">
              {st.arcadeTitle}
            </div>
            {snapshot.phaseLabel && (
              <div className="text-[11px] text-emerald-200/90 font-medium">{snapshot.phaseLabel}</div>
            )}
          </div>
        </div>

        {/* Status strip: Timer + Lives + Progress */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-900/75 border hairline-divider text-xs">
          <div className={`flex items-center gap-1.5 font-bold tabular-nums ${lowTime ? 'text-rose-400' : 'text-amber-200'}`}>
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{formatTime(snapshot.timeLeft)}</span>
          </div>

          <div className="flex items-center gap-1" aria-label={`נותרו ${snapshot.lives} מתוך ${snapshot.maxLives} פסילות`}>
            {Array.from({ length: snapshot.maxLives }).map((_, i) => (
              <Heart
                key={i}
                className={`w-4 h-4 transition-colors ${
                  i < snapshot.lives
                    ? 'fill-rose-500 text-rose-400'
                    : 'fill-transparent text-slate-600'
                }`}
              />
            ))}
            <span className="text-[11px] text-stone-300 mr-1 tabular-nums">
              {snapshot.lives}/{snapshot.maxLives}
            </span>
          </div>

          <div className="text-stone-200 font-semibold tabular-nums">
            התקדמות: {snapshot.progress}%
          </div>
        </div>

        <p
          className={`text-xs leading-relaxed ${
            snapshot.strikeFlash ? 'text-rose-300 font-semibold' : 'text-stone-200'
          }`}
        >
          {snapshot.statusText}
        </p>

        {/* Progress track */}
        <div className="space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border hairline-divider">
            <div
              className="h-full transition-transform duration-150 origin-right"
              style={{
                backgroundColor: st.hex,
                transform: `scaleX(${Math.max(0, Math.min(1, snapshot.progress / 100))})`,
              }}
            />
          </div>

          {/* Stability / Resonance track */}
          {showStability && (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] text-stone-400 px-0.5">
                <span>{stabilityLabel}</span>
                <span className={`tabular-nums font-semibold ${lowStability ? 'text-rose-400' : 'text-sky-300'}`}>
                  {snapshot.stability}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-transform duration-100 origin-right ${
                    lowStability ? 'bg-rose-500' : 'bg-sky-400'
                  }`}
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, snapshot.stability / 100))})`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Game-specific mouse/touch controls */}
        {stationId === 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onPointerDown={() => onHoldStone(true)}
              onPointerUp={() => onHoldStone(false)}
              onPointerLeave={() => onHoldStone(false)}
              onPointerCancel={() => onHoldStone(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs sm:text-sm font-bold transition-transform cursor-pointer"
            >
              <Hand className="w-4 h-4" aria-hidden="true" />
              <span>החזק לייצוב (רווח)</span>
            </button>
            <button
              type="button"
              onClick={onLockLayer}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer ${
                snapshot.inWindow
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 ring-2 ring-amber-200/80 shadow-lg'
                  : 'bg-slate-700 hover:bg-slate-600 text-stone-200 border hairline-divider'
              }`}
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{snapshot.inWindow ? 'נעל שכבה עכשיו! (Enter)' : 'נעל שכבה בהתאמת זהב'}</span>
            </button>
          </div>
        )}

        {stationId === 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {[
              { idx: 0, label: '1', bg: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950' },
              { idx: 1, label: '2', bg: 'bg-amber-500 hover:bg-amber-400 text-slate-950' },
              { idx: 2, label: '3', bg: 'bg-sky-500 hover:bg-sky-400 text-slate-950' },
            ].map((pad) => (
              <button
                key={pad.idx}
                type="button"
                onClick={() => onSimonPad(pad.idx)}
                className={`w-12 h-12 rounded-xl font-extrabold text-base transition-transform active:scale-95 cursor-pointer ${pad.bg}`}
              >
                {pad.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onReplaySimon}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-amber-400/40 text-amber-200 hover:bg-amber-500/15 text-xs font-semibold cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              <span>רמז · האר שוב</span>
            </button>
          </div>
        )}

        {(stationId === 2 || stationId === 3) && (
          <div className="text-[11px] text-stone-300/90">
            הזיזו את העכבר ימינה ושמאלה מעל המסך (או השתמשו בחצים ← / → ו־A / D)
          </div>
        )}
      </div>
    </div>
  );
}
