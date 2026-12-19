import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useState } from 'react';
import { DIALOGUE_CARDS, HISTORICAL_SOURCES } from '../data/content';
import type { HistoricalSource } from '../types';
import { SourceImageCard } from './SourceImageCard';

interface DialogueCardsModalProps {
  onZoomSource: (source: HistoricalSource) => void;
  onClose: () => void;
}

export function DialogueCardsModal({ onZoomSource, onClose }: DialogueCardsModalProps) {
  const [index, setIndex] = useState(0);
  const card = DIALOGUE_CARDS[index];
  const source = HISTORICAL_SOURCES.find((s) => s.id === card.sourceId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="כרטיסי שיח — סמלי המורשת"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/75"
    >
      <div className="hud-surface-strong max-w-2xl w-full rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto subtle-scroll p-6 text-right space-y-5">
        <div className="flex items-start justify-between gap-3 border-b hairline-divider pb-3">
          <div>
            <p className="text-xs text-sky-300 tabular-nums">
              כרטיס {index + 1} מתוך {DIALOGUE_CARDS.length}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#f8f3e8]">
              כרטיסי שיח — סמלי המורשת
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת החלון"
            className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          <div className="space-y-3">
            <div className="text-xs text-stone-400">{card.tag}</div>
            <h3 className="font-display text-xl font-bold text-amber-300">{card.title}</h3>
            <p className="text-xs text-stone-400">{card.sourceCite}</p>
            <p className="text-sm text-stone-200 leading-relaxed">{card.story}</p>
            <div className="pt-3 border-t hairline-divider space-y-1">
              <div className="text-[11px] font-semibold text-emerald-300">
                שאלת שיח לקבוצה או לרפלקציה:
              </div>
              <p className="text-xs text-stone-100 leading-relaxed">{card.question}</p>
            </div>
          </div>

          {source && (
            <SourceImageCard source={source} onZoom={onZoomSource} />
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t hairline-divider">
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + DIALOGUE_CARDS.length) % DIALOGUE_CARDS.length)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border hairline-divider hover:bg-white/10 text-xs font-medium text-stone-200 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            <span>כרטיס קודם</span>
          </button>
          <div className="flex items-center gap-1.5">
            {DIALOGUE_CARDS.map((c, i) => (
              <button
                key={c.id}
                type="button"
                aria-label={`מעבר לכרטיס ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`w-2.5 h-2.5 rounded-full transition-colors cursor-pointer ${
                  i === index ? 'bg-amber-400' : 'bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % DIALOGUE_CARDS.length)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold cursor-pointer"
          >
            <span>כרטיס הבא</span>
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
