import { Image as ImageIcon, Maximize2 } from 'lucide-react';
import { useState } from 'react';
import type { HistoricalSource } from '../types';

interface SourceImageCardProps {
  source: HistoricalSource;
  onZoom?: (source: HistoricalSource) => void;
  compact?: boolean;
}

export function SourceImageCard({ source, onZoom, compact = false }: SourceImageCardProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="group rounded-xl overflow-hidden bg-slate-900/70 border hairline-divider flex flex-col">
      <div
        className={`relative w-full overflow-hidden bg-slate-950 ${compact ? 'h-36' : 'h-48 sm:h-52'}`}
      >
        {!failed ? (
          <img
            src={source.imageUrl}
            alt={source.title}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-stone-400 p-4 text-center">
            <ImageIcon className="w-8 h-8 mb-2 opacity-60" aria-hidden="true" />
            <span className="text-xs">{source.title}</span>
          </div>
        )}
        <div
          className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        {onZoom && !failed && (
          <button
            type="button"
            onClick={() => onZoom(source)}
            aria-label={`הגדלת התמונה: ${source.title}`}
            className="absolute top-2 left-2 p-1.5 rounded-lg bg-slate-950/75 hover:bg-amber-500 hover:text-slate-950 text-stone-100 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
        <span className="absolute bottom-2 right-2.5 text-[11px] font-medium text-stone-200">
          {source.stationTag}
        </span>
      </div>
      <div className="p-3 text-right space-y-1 flex-1 flex flex-col">
        <h4 className="text-sm font-semibold text-stone-100 leading-snug">{source.title}</h4>
        <p className="text-[11px] text-amber-300/85">{source.subtitle}</p>
        {!compact && (
          <>
            <p className="text-xs text-stone-300 leading-relaxed pt-1">{source.description}</p>
            <p className="text-[11px] text-emerald-300/90 pt-1 mt-auto">{source.clueNote}</p>
          </>
        )}
      </div>
    </div>
  );
}
