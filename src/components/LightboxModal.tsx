import { X } from 'lucide-react';
import type { HistoricalSource } from '../types';

interface LightboxModalProps {
  source: HistoricalSource;
  onClose: () => void;
}

export function LightboxModal({ source, onClose }: LightboxModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={source.title}
      onClick={onClose}
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/88"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="hud-surface-strong max-w-4xl w-full rounded-2xl overflow-hidden shadow-2xl text-right"
      >
        <div className="relative bg-black flex items-center justify-center max-h-[68vh] overflow-hidden">
          <img
            src={source.imageUrl}
            alt={source.title}
            referrerPolicy="no-referrer"
            className="max-h-[68vh] w-auto object-contain"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת תצוגה מוגדלת"
            className="absolute top-3 left-3 p-2 rounded-lg bg-slate-950/80 hover:bg-amber-500 hover:text-slate-950 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-1.5">
          <div className="text-xs text-amber-300">
            {source.stationTag} · {source.subtitle}
          </div>
          <h3 className="font-display text-xl font-bold text-stone-100">{source.title}</h3>
          <p className="text-sm text-stone-300 leading-relaxed">{source.description}</p>
          <p className="text-xs text-emerald-300 pt-1">{source.clueNote}</p>
        </div>
      </div>
    </div>
  );
}
