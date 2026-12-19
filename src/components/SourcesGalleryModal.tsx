import { X } from 'lucide-react';
import { HISTORICAL_SOURCES } from '../data/content';
import type { HistoricalSource } from '../types';
import { SourceImageCard } from './SourceImageCard';

interface SourcesGalleryModalProps {
  onZoomSource: (source: HistoricalSource) => void;
  onClose: () => void;
}

export function SourcesGalleryModal({ onZoomSource, onClose }: SourcesGalleryModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="גלריית מקורות ורמזים היסטוריים"
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070c16]/78"
    >
      <div className="hud-surface-strong max-w-5xl w-full rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden text-right">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b hairline-divider">
          <div>
            <p className="text-xs text-amber-300">
              {HISTORICAL_SOURCES.length} מקורות חזותיים מצורפים · לחצו על תמונה להגדלה
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f8f3e8]">
              גלריית מקורות ורמזים היסטוריים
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

        <div className="flex-1 overflow-y-auto subtle-scroll p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {HISTORICAL_SOURCES.map((source) => (
              <SourceImageCard
                key={source.id}
                source={source}
                onZoom={onZoomSource}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
