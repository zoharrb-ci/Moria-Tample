import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BreathingPacerProps {
  accentHex: string;
  inhale: number;
  hold: number;
  exhale: number;
}

export function BreathingPacer({ accentHex, inhale, hold, exhale }: BreathingPacerProps) {
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'inhale' | 'hold' | 'exhale'>('idle');
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!running) {
      setPhase('idle');
      setSecondsLeft(0);
      return;
    }

    let current: 'inhale' | 'hold' | 'exhale' = 'inhale';
    let remaining = inhale;
    setPhase(current);
    setSecondsLeft(remaining);

    const id = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (current === 'inhale') {
          current = 'hold';
          remaining = hold;
        } else if (current === 'hold') {
          current = 'exhale';
          remaining = exhale;
        } else {
          current = 'inhale';
          remaining = inhale;
        }
        setPhase(current);
      }
      setSecondsLeft(remaining);
    }, 1000);

    return () => window.clearInterval(id);
  }, [running, inhale, hold, exhale]);

  const phaseLabel =
    phase === 'inhale'
      ? 'שאיפה איטית'
      : phase === 'hold'
        ? 'השהיה רכה'
        : phase === 'exhale'
          ? 'נשיפה משחררת'
          : 'קצב נשימה מודרך';

  const scale = phase === 'inhale' || phase === 'hold' ? 1.25 : 0.85;
  const durationSec = phase === 'inhale' ? inhale : phase === 'exhale' ? exhale : 0.6;

  return (
    <div className="flex items-center justify-between gap-4 pt-2 border-t hairline-divider">
      <div className="flex items-center gap-3">
        <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
          <div
            className="w-8 h-8 rounded-full opacity-35"
            style={{
              backgroundColor: accentHex,
              transform: `scale(${scale})`,
              transition: `transform ${durationSec}s ease-in-out`,
            }}
          />
          <span className="absolute text-xs font-semibold text-white tabular-nums">
            {running ? secondsLeft : '·'}
          </span>
        </div>
        <div className="text-right">
          <div className="text-xs font-semibold text-stone-100">{phaseLabel}</div>
          <div className="text-[11px] text-stone-400 tabular-nums">
            שאיפה {inhale} שנ׳ · החזקה {hold} · נשיפה {exhale}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setRunning((r) => !r)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border hairline-divider hover:bg-white/10 text-xs font-medium text-stone-200 transition-colors cursor-pointer whitespace-nowrap"
      >
        {running ? (
          <>
            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            <span>עצירה</span>
          </>
        ) : (
          <>
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>הפעל מדריך נשימה</span>
          </>
        )}
      </button>
    </div>
  );
}
