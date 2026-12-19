import { Hand, Lightbulb, X } from 'lucide-react';
import { STATIONS } from '../data/content';

interface ArcadeHUDProps {
  stationId: number;
  progress: number;
  statusText: string;
  onHoldStone: (active: boolean) => void;
  onReplaySimon: () => void;
  onSimonPad: (idx: number) => void;
  onExit: () => void;
}

export function ArcadeHUD({
  stationId,
  progress,
  statusText,
  onHoldStone,
  onReplaySimon,
  onSimonPad,
  onExit,
}: ArcadeHUDProps) {
  const st = STATIONS[stationId];
  if (!st) return null;

  return (
    <div className="no-print fixed inset-x-0 top-16 z-30 flex justify-center px-4 pointer-events-none">
      <div className="hud-surface-strong pointer-events-auto max-w-lg w-full rounded-2xl p-4 shadow-2xl text-center space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border hairline-divider hover:bg-white/10 text-xs text-stone-200 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>חזרה לעולם</span>
          </button>
          <div className="text-right">
            <div className="font-display text-base font-bold text-amber-300">{st.arcadeTitle}</div>
            <div className="text-[11px] text-stone-400 tabular-nums">התקדמות: {progress}%</div>
          </div>
        </div>

        <p className="text-xs text-stone-200 leading-relaxed">{statusText}</p>

        {/* Progress track */}
        <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border hairline-divider">
          <div
            className="h-full transition-transform duration-150 origin-right"
            style={{
              backgroundColor: st.hex,
              transform: `scaleX(${Math.max(0, Math.min(1, progress / 100))})`,
            }}
          />
        </div>

        {/* Game-specific touch/mouse controls */}
        {stationId === 0 && (
          <button
            type="button"
            onPointerDown={() => onHoldStone(true)}
            onPointerUp={() => onHoldStone(false)}
            onPointerLeave={() => onHoldStone(false)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-sm font-bold transition-transform cursor-pointer"
          >
            <Hand className="w-4 h-4" aria-hidden="true" />
            <span>החזק אבן לייצוב (או רווח)</span>
          </button>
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
      </div>
    </div>
  );
}
