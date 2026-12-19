import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  ListChecks,
  MessageSquare,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LIGHTING_PRESETS } from '../data/content';
import type { CameraMode, LightingMode } from '../types';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  cameraMode: CameraMode;
  onCycleCamera: () => void;
  onResetCamera: () => void;
  lightingMode: LightingMode;
  onCycleLighting: () => void;
  muted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  journalCount: number;
  onOpenRiddles: () => void;
  onOpenDialogue: () => void;
  onOpenGallery: () => void;
  onOpenJournal: () => void;
  onOpenAdmin: () => void;
  onTouchMove: (fwd: number, turn: number) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  0: 'גוף שלישי',
  1: 'מעיני הדמות',
  2: 'מבט על',
};

export function BottomDock({
  collapsed,
  onToggleCollapsed,
  cameraMode,
  onCycleCamera,
  onResetCamera,
  lightingMode,
  onCycleLighting,
  muted,
  onToggleMute,
  volume,
  onVolumeChange,
  journalCount,
  onOpenRiddles,
  onOpenDialogue,
  onOpenGallery,
  onOpenJournal,
  onOpenAdmin,
  onTouchMove,
}: BottomDockProps) {
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-3 sm:pb-4 pointer-events-none">
      {/* Compact mobile steering D-pad (only visible on narrow screens) */}
      <div className="sm:hidden w-full flex justify-between items-end mb-2 px-1 pointer-events-none">
        <div className="pointer-events-auto grid grid-cols-3 gap-1">
          <div />
          <button
            type="button"
            aria-label="קדימה"
            onPointerDown={() => onTouchMove(1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="hud-surface w-11 h-11 rounded-xl flex items-center justify-center text-stone-100 active:bg-amber-500/40"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="שמאלה"
            onPointerDown={() => onTouchMove(0, 1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="hud-surface w-11 h-11 rounded-xl flex items-center justify-center text-stone-100 active:bg-amber-500/40"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="אחורה"
            onPointerDown={() => onTouchMove(-1, 0)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="hud-surface w-11 h-11 rounded-xl flex items-center justify-center text-stone-100 active:bg-amber-500/40"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="ימינה"
            onPointerDown={() => onTouchMove(0, -1)}
            onPointerUp={() => onTouchMove(0, 0)}
            onPointerLeave={() => onTouchMove(0, 0)}
            className="hud-surface w-11 h-11 rounded-xl flex items-center justify-center text-stone-100 active:bg-amber-500/40"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapse / Expand toggle tab */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto hud-surface hover:bg-slate-800/95 px-3.5 py-1 rounded-t-xl border-b-0 text-[11px] font-medium text-stone-300 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
        title="הסתרה או הצגה של סרגל הכלים (H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>הצג פקדים</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>הסתר פקדים</span>
          </>
        )}
      </button>

      {/* Main unified horizontal dock */}
      <nav
        aria-label="סרגל פקדי משחק"
        className={`pointer-events-auto hud-surface rounded-2xl px-2.5 py-2 shadow-2xl max-w-[96vw] transition-transform duration-200 ${
          collapsed ? 'translate-y-[120%] pointer-events-none opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto subtle-scroll">
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="שינוי מצב מצלמה (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>{CAMERA_LABELS[cameraMode]}</span>
          </button>

          <button
            type="button"
            onClick={onResetCamera}
            className="flex items-center gap-1 px-2 py-2 rounded-xl text-xs font-medium text-stone-300 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="איפוס זווית ראייה (R)"
            aria-label="איפוס זווית ראייה"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
            <span className="hidden xl:inline">איפוס זווית</span>
          </button>

          <button
            type="button"
            onClick={onCycleLighting}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="מחזור תאורה קולנועי"
          >
            <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>{LIGHTING_PRESETS[lightingMode].name}</span>
          </button>

          <div className="hidden lg:flex items-center gap-1.5 px-2 border-r border-l hairline-divider shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'הפעלת שמע' : 'השתקת שמע'}
              className="p-1.5 rounded-lg text-stone-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              aria-label="עוצמת שמע מרחבי"
              className="w-16 accent-amber-400 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'הפעלת שמע' : 'השתקת שמע'}
            className="lg:hidden flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 shrink-0 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-300" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
            )}
          </button>

          <div className="h-5 w-px bg-white/15 shrink-0 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenRiddles}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ListChecks className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            <span>מפה וחידות</span>
          </button>

          <button
            type="button"
            onClick={onOpenDialogue}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
            <span>כרטיסי שיח</span>
          </button>

          <button
            type="button"
            onClick={onOpenGallery}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-stone-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-200" aria-hidden="true" />
            <span>מקורות</span>
          </button>

          <button
            type="button"
            onClick={onOpenJournal}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-emerald-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            <span>יומן ({journalCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-amber-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            <span>לוח מרצה</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
